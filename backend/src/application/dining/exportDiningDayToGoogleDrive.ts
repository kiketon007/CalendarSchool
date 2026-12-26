import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import { buildDiningDaySheet } from '../../domain/dining/diningDaySheet.js';
import { DiningCalendarNotFound } from '../../domain/dining/diningErrors.js';
import { buildDiningReport, diningDaysBetween } from '../../domain/dining/diningReport.js';
import type { DiningReportRepository } from '../../domain/dining/diningReportRepository.js';
import type { GoogleDriveConnectionRepository } from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import {
  GoogleDriveConnectionInvalid,
  GoogleDriveFolderUnavailable,
  GoogleDriveNotConfigured,
  GoogleDriveNotConnected,
  GoogleDriveUnavailable,
  GoogleFileNotFound,
  GoogleUnavailable,
} from '../../domain/googleDrive/googleErrors.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import type { SchoolNameReader } from '../../domain/school/schoolNameReader.js';
import type { Clock } from '../../domain/time/clock.js';
import type { IsoDate } from '../../domain/time/isoDate.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { compareText } from '../courses/courseOrdering.js';
import { googleAccessTokenFor } from '../googleDrive/googleAccessToken.js';
import type { GoogleDriveGateway } from '../googleDrive/googleDriveGateway.js';
import type { TokenCipher } from '../googleDrive/tokenCipher.js';
import { ValidationError, type FieldError } from '../validationError.js';
import { parseIsoDateField } from './diningFields.js';

/**
 * Plazo conjunto de todas las llamadas a Google de una exportación. La API corta cada petición a los 10 s
 * (`REQUEST_TIMEOUT_MS`) y la Lambda a los 15 s, así que 8 s deja margen para leer el informe y responder.
 */
export const DRIVE_EXPORT_DEADLINE_MS = 8_000;

export interface ExportDiningDayToGoogleDriveDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findById'>;
  diningReportRepository: Pick<DiningReportRepository, 'getData' | 'getDayMealTypesByClass'>;
  mealTypeRepository: Pick<MealTypeRepository, 'listBySchool'>;
  schoolNameReader: SchoolNameReader;
  connectionRepository: Pick<
    GoogleDriveConnectionRepository,
    'find' | 'markInvalid' | 'replaceSpreadsheet'
  >;
  tokenCipher: Pick<TokenCipher, 'decrypt'>;
  /** Ausente si el despliegue no tiene credenciales de Google. */
  gateway: GoogleDriveGateway | undefined;
  clock: Clock;
  logger: ApplicationLogger;
  /** Solo para los tests; por defecto, `DRIVE_EXPORT_DEADLINE_MS`. */
  deadlineMs?: number;
}

export interface ExportDiningDayToGoogleDriveInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  actorId: string;
  calendarId: string;
  /** La fecha de la ruta tal como llegó: este caso de uso la valida. */
  date: unknown;
}

export interface DiningDriveExport {
  date: IsoDate;
  spreadsheetUrl: string;
  /** Filas de clase escritas, sin la cabecera ni la fila «TOTAL». */
  rowCount: number;
  /** Si esta exportación creó la hoja. */
  createdSpreadsheet: boolean;
}

type RejectionReason =
  | 'not_configured'
  | 'not_connected'
  | 'connection_invalid'
  | 'folder_unavailable'
  | 'google_unavailable';

/**
 * Caso de uso: exporta el informe de un día del comedor a la hoja de Google del colegio (US-COMEDOR-20).
 * Lanza `ValidationError` si la fecha no es real, está fuera del periodo (`OUT_OF_RANGE`) o no es un día de
 * comedor (`NOT_ALLOWED`) y `DiningCalendarNotFound` si el calendario no es del colegio; ninguno llama a
 * Google ni deja evento. Después, por este orden: `GoogleDriveNotConfigured`, `GoogleDriveNotConnected` (sin
 * conexión o sin carpeta), `GoogleDriveConnectionInvalid`, `GoogleDriveFolderUnavailable` y
 * `GoogleDriveUnavailable` (Google falla o las llamadas superan el plazo); cada uno deja
 * `DINING_REPORT_DRIVE_EXPORT_REJECTED`.
 *
 * Los datos del informe se leen antes de llamar a Google. La hoja recordada se reutiliza; si falta o está en
 * la papelera se crea otra y se recuerda con un compara-y-sustituye sin bloqueos largos: si otra exportación
 * ganó, se borra la hoja sobrante (mejor esfuerzo) y se escribe en la que quedó. La escritura va después, en
 * una sola operación de la API de Sheets. El log solo lleva identificadores propios, la fecha y recuentos.
 */
export class ExportDiningDayToGoogleDrive {
  constructor(private readonly dependencies: ExportDiningDayToGoogleDriveDependencies) {}

  async execute({
    schoolId,
    actorId,
    calendarId,
    date,
  }: ExportDiningDayToGoogleDriveInput): Promise<DiningDriveExport> {
    const {
      diningCalendarRepository,
      diningReportRepository,
      mealTypeRepository,
      schoolNameReader,
      connectionRepository,
      gateway,
      clock,
      logger,
    } = this.dependencies;

    const details: FieldError[] = [];
    const day = parseIsoDateField(date, 'date', details);
    if (day === undefined) {
      throw new ValidationError(details);
    }
    const calendar = await diningCalendarRepository.findById(schoolId, calendarId);
    if (calendar === null) {
      throw new DiningCalendarNotFound();
    }
    if (day < calendar.startDate || day > calendar.endDate) {
      throw new ValidationError([{ field: 'date', code: 'OUT_OF_RANGE' }]);
    }
    if (diningDaysBetween(calendar, day, day).length === 0) {
      throw new ValidationError([{ field: 'date', code: 'NOT_ALLOWED' }]);
    }

    const context = { school_id: schoolId, actor_id: actorId, calendar_id: calendarId, date: day };
    const reject = (reason: RejectionReason) => {
      logger.warn(
        { event: 'DINING_REPORT_DRIVE_EXPORT_REJECTED', ...context, reason },
        'No se pudo exportar el informe del comedor a Google Drive',
      );
    };

    if (gateway === undefined) {
      reject('not_configured');
      throw new GoogleDriveNotConfigured();
    }
    const connection = await connectionRepository.find(schoolId);
    if (connection === null || connection.folder === null) {
      reject('not_connected');
      throw new GoogleDriveNotConnected();
    }
    if (connection.invalidAt !== null) {
      reject('connection_invalid');
      throw new GoogleDriveConnectionInvalid();
    }
    const folder = connection.folder;

    const [data, counts, mealTypes, schoolName] = await Promise.all([
      diningReportRepository.getData(schoolId, calendarId, day, day),
      diningReportRepository.getDayMealTypesByClass(schoolId, calendarId, day),
      mealTypeRepository.listBySchool(schoolId),
      schoolNameReader.nameOf(schoolId),
    ]);
    const report = buildDiningReport({
      calendar,
      from: day,
      to: day,
      today: clock.today(),
      lists: data.lists,
      classes: data.classes,
      mealTypes: data.mealTypes,
    });
    const sheet = buildDiningDaySheet({
      date: day,
      // El orden es el de `GET /api/meal-types`: por nombre en castellano y, a igual nombre, por `id`.
      mealTypes: [...mealTypes]
        .sort((a, b) => compareText(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map(({ id, name }) => ({ id, name })),
      classes: (report.days[0]?.classes ?? []).map(({ classId, className, courseName }) => ({
        classId,
        className,
        courseName,
      })),
      counts,
    });
    const title = `Comedor · ${schoolName ?? ''}`.trimEnd();

    const signal = AbortSignal.timeout(this.dependencies.deadlineMs ?? DRIVE_EXPORT_DEADLINE_MS);
    let outcome: { spreadsheetId: string; created: boolean };
    try {
      outcome = await this.writeSheet({
        gateway,
        schoolId,
        actorId,
        refreshTokenCiphertext: connection.refreshTokenCiphertext,
        folderId: folder.id,
        spreadsheetId: connection.spreadsheetId,
        title,
        rows: sheet.rows,
        signal,
      });
    } catch (error) {
      if (error instanceof GoogleDriveConnectionInvalid) reject('connection_invalid');
      else if (error instanceof GoogleDriveFolderUnavailable) reject('folder_unavailable');
      else if (error instanceof GoogleDriveNotConnected) reject('not_connected');
      else if (error instanceof GoogleUnavailable || error instanceof GoogleFileNotFound) {
        reject('google_unavailable');
        throw new GoogleDriveUnavailable();
      }
      throw error;
    }

    logger.info(
      {
        event: 'DINING_REPORT_DRIVE_EXPORTED',
        ...context,
        row_count: sheet.rowCount,
        created_spreadsheet: outcome.created,
      },
      'Informe del comedor exportado a Google Drive',
    );
    return {
      date: day,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(outcome.spreadsheetId)}/edit`,
      rowCount: sheet.rowCount,
      createdSpreadsheet: outcome.created,
    };
  }

  /**
   * Las llamadas a Google de la exportación, todas con el mismo plazo: renovar el token, comprobar la carpeta y
   * la hoja recordada, crear y recordar otra si falta, y escribir. Lanza los errores de dominio de Google
   * (`GoogleUnavailable` y `GoogleFileNotFound` incluidos) y deja que `execute` los traduzca.
   */
  private async writeSheet(input: {
    gateway: GoogleDriveGateway;
    schoolId: string;
    actorId: string;
    refreshTokenCiphertext: Buffer;
    folderId: string;
    spreadsheetId: string | null;
    title: string;
    rows: Parameters<GoogleDriveGateway['writeFirstSheet']>[2];
    signal: AbortSignal;
  }): Promise<{ spreadsheetId: string; created: boolean }> {
    const { gateway, schoolId, folderId, signal } = input;
    const { connectionRepository, tokenCipher, clock, logger } = this.dependencies;

    const token = await googleAccessTokenFor(
      { gateway, connectionRepository, tokenCipher, clock, logger },
      {
        schoolId,
        actorId: input.actorId,
        refreshTokenCiphertext: input.refreshTokenCiphertext,
        signal,
      },
    );
    if ((await gateway.fileState(token, folderId, signal)) === 'MISSING') {
      throw new GoogleDriveFolderUnavailable();
    }

    let spreadsheetId = input.spreadsheetId;
    let created = false;
    if (
      spreadsheetId === null ||
      (await gateway.fileState(token, spreadsheetId, signal)) === 'MISSING'
    ) {
      const expected = spreadsheetId;
      let newId: string;
      try {
        newId = await gateway.createSpreadsheet(token, { title: input.title, folderId }, signal);
      } catch (error) {
        if (error instanceof GoogleFileNotFound) throw new GoogleDriveFolderUnavailable();
        throw error;
      }
      if (await connectionRepository.replaceSpreadsheet(schoolId, expected, newId)) {
        spreadsheetId = newId;
        created = true;
      } else {
        // Otra exportación (o volver a conectar la cuenta) se adelantó: esta hoja sobra.
        await this.discard(gateway, token, newId, schoolId, signal);
        const current = await connectionRepository.find(schoolId);
        if (current === null || current.folder === null) throw new GoogleDriveNotConnected();
        if (current.spreadsheetId === null) throw new GoogleUnavailable();
        spreadsheetId = current.spreadsheetId;
      }
    }

    await gateway.writeFirstSheet(token, spreadsheetId, input.rows, signal);
    return { spreadsheetId, created };
  }

  /** Borra una hoja sobrante con el mejor esfuerzo: si falla, solo se avisa (sin el id de Google). */
  private async discard(
    gateway: GoogleDriveGateway,
    token: string,
    spreadsheetId: string,
    schoolId: string,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      await gateway.deleteFile(token, spreadsheetId, signal);
    } catch {
      this.dependencies.logger.warn(
        { event: 'orphan_spreadsheet_not_deleted', school_id: schoolId },
        'No se pudo borrar una hoja sobrante de Google Drive',
      );
    }
  }
}
