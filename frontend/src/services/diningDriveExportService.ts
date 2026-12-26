import type { components } from '../api/generated/schema';
import type { AuthorizedFetch } from '../session/authorizedFetch';
import { errorCodeOf, isRecord, readJson } from './httpResponse';

export type DiningDriveExport = components['schemas']['DiningDriveExport'];

/** Resultado de exportar un día del informe a Google Drive (US-COMEDOR-20), ya interpretado. */
export type DiningDriveExportOutcome =
  | { status: 'exported'; export: DiningDriveExport }
  /** El colegio no ha conectado Google Drive o no eligió carpeta (`409 GOOGLE_DRIVE_NOT_CONNECTED`). */
  | { status: 'notConnected' }
  /** El despliegue no tiene credenciales de Google (`409 GOOGLE_DRIVE_NOT_CONFIGURED`). */
  | { status: 'notConfigured' }
  /** El permiso de Google ya no vale (`409 GOOGLE_DRIVE_CONNECTION_INVALID`). */
  | { status: 'connectionInvalid' }
  /** La carpeta de destino ya no existe o no se puede ver (`409 GOOGLE_DRIVE_FOLDER_UNAVAILABLE`). */
  | { status: 'folderUnavailable' }
  /** El rol de la sesión no es `ADMIN` (`403 FORBIDDEN`). */
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  /** Google no responde, un fallo de red o cualquier otra respuesta que la interfaz no distingue. */
  | { status: 'failed' };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

const CONFLICTS: Record<string, DiningDriveExportOutcome> = {
  GOOGLE_DRIVE_NOT_CONNECTED: { status: 'notConnected' },
  GOOGLE_DRIVE_NOT_CONFIGURED: { status: 'notConfigured' },
  GOOGLE_DRIVE_CONNECTION_INVALID: { status: 'connectionInvalid' },
  GOOGLE_DRIVE_FOLDER_UNAVAILABLE: { status: 'folderUnavailable' },
};

/**
 * Solo se enlaza a una hoja de `https://docs.google.com/spreadsheets/…`: nunca a otro esquema ni a otro
 * servidor aunque llegara en la respuesta.
 */
function isSpreadsheetUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return (
    url.protocol === 'https:' &&
    url.hostname === 'docs.google.com' &&
    url.pathname.startsWith('/spreadsheets/')
  );
}

function isExport(value: unknown): value is DiningDriveExport {
  return (
    isRecord(value) &&
    typeof value.date === 'string' &&
    ISO_DATE.test(value.date) &&
    isSpreadsheetUrl(value.spreadsheetUrl) &&
    typeof value.rowCount === 'number' &&
    Number.isInteger(value.rowCount) &&
    value.rowCount >= 0 &&
    typeof value.createdSpreadsheet === 'boolean'
  );
}

export const diningDriveExportService = {
  /**
   * Exporta el informe de un día a la hoja de Google del colegio con
   * `POST /api/dining/calendars/{id}/report/days/{date}/google-drive-export` (solo el `ADMIN`). Nunca rechaza.
   */
  async exportDay(
    authorizedFetch: AuthorizedFetch,
    calendarId: string,
    date: string,
  ): Promise<DiningDriveExportOutcome> {
    try {
      const response = await authorizedFetch(
        `/api/dining/calendars/${encodeURIComponent(calendarId)}/report/days/${encodeURIComponent(date)}/google-drive-export`,
        { method: 'POST' },
      );
      if (response.status === 200) {
        const body = await readJson(response);
        const result = isRecord(body) && isRecord(body.data) ? body.data.export : undefined;
        return isExport(result) ? { status: 'exported', export: result } : { status: 'failed' };
      }
      if (response.status === 401) {
        return { status: 'unauthenticated' };
      }
      const code = errorCodeOf(await readJson(response));
      if (response.status === 403) {
        return code === 'FORBIDDEN' ? { status: 'forbidden' } : { status: 'failed' };
      }
      if (response.status === 409 && typeof code === 'string' && Object.hasOwn(CONFLICTS, code)) {
        return CONFLICTS[code] ?? { status: 'failed' };
      }
      return { status: 'failed' };
    } catch {
      return { status: 'failed' };
    }
  },
};
