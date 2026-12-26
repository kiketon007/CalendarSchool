import { describe, expect, it, vi } from 'vitest';
import { InMemoryDiningRepository } from '../../../test/support/inMemoryDiningRepository.js';
import type { SheetCell } from '../../domain/dining/diningDaySheet.js';
import { DiningCalendarNotFound } from '../../domain/dining/diningErrors.js';
import type { DiningReportRepository } from '../../domain/dining/diningReportRepository.js';
import type {
  GoogleDriveConnectionRecord,
  GoogleDriveConnectionRepository,
} from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import {
  GoogleDriveConnectionInvalid,
  GoogleDriveFolderUnavailable,
  GoogleDriveNotConfigured,
  GoogleDriveNotConnected,
  GoogleDriveUnavailable,
  GoogleFileNotFound,
  GoogleGrantInvalid,
  GoogleUnavailable,
} from '../../domain/googleDrive/googleErrors.js';
import type { MealType } from '../../domain/mealType/mealType.js';
import { FakeGoogleDriveGateway } from '../../infrastructure/fakeGoogleDriveGateway.js';
import { ValidationError } from '../validationError.js';
import { TokenCipherError } from '../googleDrive/tokenCipher.js';
import { ExportDiningDayToGoogleDrive } from './exportDiningDayToGoogleDrive.js';

const SCHOOL = 'school-1';
const ACTOR = 'user-1';
const DAY = '2026-12-24';
const NOW = new Date('2026-12-26T09:00:00.000Z');

/** Conexiones en memoria con el mismo compara-y-sustituye que el repositorio de Prisma. */
class InMemoryConnections implements Pick<
  GoogleDriveConnectionRepository,
  'find' | 'markInvalid' | 'replaceSpreadsheet'
> {
  record: GoogleDriveConnectionRecord | null;
  /** Para simular una carrera: se ejecuta justo antes de comparar y sustituir. */
  beforeReplace: (() => void) | undefined;

  constructor(record: GoogleDriveConnectionRecord | null) {
    this.record = record;
  }

  find(schoolId: string): Promise<GoogleDriveConnectionRecord | null> {
    return Promise.resolve(this.record?.schoolId === schoolId ? { ...this.record } : null);
  }

  markInvalid(schoolId: string, at: Date): Promise<void> {
    if (this.record?.schoolId === schoolId && this.record.invalidAt === null) {
      this.record = { ...this.record, invalidAt: at };
    }
    return Promise.resolve();
  }

  replaceSpreadsheet(schoolId: string, expected: string | null, next: string): Promise<boolean> {
    this.beforeReplace?.();
    if (this.record?.schoolId !== schoolId || this.record.spreadsheetId !== expected) {
      return Promise.resolve(false);
    }
    this.record = { ...this.record, spreadsheetId: next };
    return Promise.resolve(true);
  }
}

function connection(
  overrides: Partial<GoogleDriveConnectionRecord> = {},
): GoogleDriveConnectionRecord {
  return {
    schoolId: SCHOOL,
    accountEmail: 'secreto@example.com',
    folder: { id: 'fake-folder', name: 'Carpeta secreta' },
    spreadsheetId: null,
    invalidAt: null,
    connectedAt: new Date('2026-12-25T10:00:00.000Z'),
    refreshTokenCiphertext: Buffer.from('enc:refresh-1'),
    ...overrides,
  };
}

function mealType(id: string, name: string): MealType {
  return { id, name, color: 'blue', isDefault: false, createdAt: NOW };
}

const text = (value: string): SheetCell => ({ kind: 'text', value });
const number = (value: number): SheetCell => ({ kind: 'number', value });
const empty: SheetCell = { kind: 'empty' };

interface Options {
  record?: GoogleDriveConnectionRecord | null;
  configured?: boolean;
  deadlineMs?: number;
  decrypt?: (ciphertext: Buffer) => string;
  schoolName?: string | null;
  /** Los tipos del catálogo, en el orden en que los da el repositorio. */
  mealTypes?: MealType[];
}

async function setup(options: Options = {}) {
  const calendars = new InMemoryDiningRepository('2026-12-26');
  const calendar = await calendars.create(SCHOOL, {
    id: 'cal-1',
    name: '2026-2027',
    normalizedName: '2026-2027',
    startDate: '2026-09-01',
    endDate: '2027-06-30',
    priceCents: 650,
  });
  await calendars.replaceClosedDays(SCHOOL, calendar.id, ['2026-12-25']);

  const reportRepository = {
    getData: vi.fn<DiningReportRepository['getData']>().mockResolvedValue({
      lists: [
        { date: DAY, classId: 'c1', className: 'A', courseName: '1º Primaria', attendees: 13 },
      ],
      classes: [
        { id: 'c1', name: 'A', courseName: '1º Primaria', createdOn: '2026-09-01' },
        { id: 'c2', name: 'B', courseName: '2º Primaria', createdOn: '2026-09-01' },
      ],
      mealTypes: [],
    }),
    getDayMealTypesByClass: vi
      .fn<DiningReportRepository['getDayMealTypesByClass']>()
      .mockResolvedValue([
        { classId: 'c1', mealTypeId: 'g', attendees: 9 },
        { classId: 'c1', mealTypeId: 'm', attendees: 4 },
      ]),
  };
  const mealTypeRepository = {
    // Sin ordenar a propósito: el orden de las columnas es cosa del caso de uso.
    listBySchool: vi
      .fn()
      .mockResolvedValue(
        options.mealTypes ?? [mealType('m', 'Menú musulmán'), mealType('g', 'Menú general')],
      ),
  };
  const connections = new InMemoryConnections(
    options.record === undefined ? connection() : options.record,
  );
  const gateway = new FakeGoogleDriveGateway('http://localhost:5173');
  const logger = { info: vi.fn(), warn: vi.fn() };
  const schoolName = options.schoolName === undefined ? 'CEIP Les Arts' : options.schoolName;

  const useCase = new ExportDiningDayToGoogleDrive({
    diningCalendarRepository: calendars,
    diningReportRepository: reportRepository,
    mealTypeRepository,
    schoolNameReader: { nameOf: () => Promise.resolve(schoolName) },
    connectionRepository: connections,
    tokenCipher: { decrypt: options.decrypt ?? (() => 'refresh-1') },
    gateway: options.configured === false ? undefined : gateway,
    clock: { today: () => '2026-12-26', now: () => NOW },
    logger,
    ...(options.deadlineMs === undefined ? {} : { deadlineMs: options.deadlineMs }),
  });
  const run = (date: unknown = DAY, calendarId: string = calendar.id) =>
    useCase.execute({ schoolId: SCHOOL, actorId: ACTOR, calendarId, date });

  return { run, calendar, calendars, connections, gateway, logger, reportRepository };
}

/** Los eventos de log de un nivel, con su nombre. */
function eventsOf(mock: ReturnType<typeof vi.fn>, event: string): Record<string, unknown>[] {
  return mock.mock.calls
    .map(([context]) => context as Record<string, unknown>)
    .filter((context) => context.event === event);
}

describe('ExportDiningDayToGoogleDrive', () => {
  describe('the first export', () => {
    it('creates the sheet in the folder, remembers it and writes the day', async () => {
      const { run, gateway, connections } = await setup();

      const result = await run();

      expect(result).toEqual({
        date: DAY,
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/fake-sheet-1/edit',
        rowCount: 2,
        createdSpreadsheet: true,
      });
      expect(connections.record?.spreadsheetId).toBe('fake-sheet-1');
      expect(gateway.spreadsheets.get('fake-sheet-1')).toEqual({
        id: 'fake-sheet-1',
        title: 'Comedor · CEIP Les Arts',
        folderId: 'fake-folder',
        trashed: false,
        rows: [
          [text('24/12/2026'), empty, empty, empty, empty, empty],
          [
            empty,
            text('Menú general'),
            text('Observaciones'),
            text('Menú musulmán'),
            text('Observaciones'),
            text('TOTAL'),
          ],
          [text('1º Primaria A'), number(9), empty, number(4), empty, number(13)],
          [text('2º Primaria B'), empty, empty, empty, empty, number(0)],
          [text('TOTAL'), number(9), empty, number(4), empty, number(13)],
        ],
      });
    });

    it('orders the columns by name in Spanish and, on a tie, by id', async () => {
      const { run, gateway, reportRepository } = await setup({
        mealTypes: [
          mealType('z', 'Sin gluten'),
          mealType('b', 'Ñoño'),
          mealType('a2', 'Menú'),
          mealType('a1', 'Menú'),
          mealType('n', 'Normal'),
        ],
      });
      reportRepository.getDayMealTypesByClass.mockResolvedValue([]);

      await run();

      const header = gateway.spreadsheets.get('fake-sheet-1')?.rows[1] ?? [];
      expect(
        header.filter((cell) => cell.kind === 'text' && cell.value !== 'Observaciones'),
      ).toEqual([
        text('Menú'),
        text('Menú'),
        text('Normal'),
        text('Ñoño'),
        text('Sin gluten'),
        text('TOTAL'),
      ]);
    });

    it('asks the report for the day and the counts for that school, calendar and day only', async () => {
      const { run, reportRepository, calendar } = await setup();

      await run();

      expect(reportRepository.getData).toHaveBeenCalledWith(SCHOOL, calendar.id, DAY, DAY);
      expect(reportRepository.getDayMealTypesByClass).toHaveBeenCalledWith(
        SCHOOL,
        calendar.id,
        DAY,
      );
    });

    it('logs the export with the number of rows and nothing from Google or the school', async () => {
      const { run, logger, calendar } = await setup();

      await run();

      expect(eventsOf(logger.info, 'DINING_REPORT_DRIVE_EXPORTED')).toEqual([
        {
          event: 'DINING_REPORT_DRIVE_EXPORTED',
          school_id: SCHOOL,
          actor_id: ACTOR,
          calendar_id: calendar.id,
          date: DAY,
          row_count: 2,
          created_spreadsheet: true,
        },
      ]);
      const everything = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls]);
      for (const secret of [
        'CEIP Les Arts',
        'Menú',
        'Primaria',
        'secreto@example.com',
        'Carpeta secreta',
        'fake-sheet-1',
        'fake-folder',
        'refresh-1',
        'fake-access-token',
      ]) {
        expect(everything, secret).not.toContain(secret);
      }
    });
  });

  describe('the next exports', () => {
    it('write in the same sheet, without creating another one', async () => {
      const { run, gateway } = await setup();
      await run('2026-12-23');

      const second = await run(DAY);

      expect(second).toMatchObject({ createdSpreadsheet: false, date: DAY });
      expect(second.spreadsheetUrl).toBe(
        'https://docs.google.com/spreadsheets/d/fake-sheet-1/edit',
      );
      expect(gateway.spreadsheets.size).toBe(1);
      expect(gateway.spreadsheets.get('fake-sheet-1')?.rows[0]?.[0]).toEqual(text('24/12/2026'));
    });

    it('replace everything when the same day is exported again', async () => {
      const { run, gateway } = await setup();
      await run();
      const before = gateway.spreadsheets.get('fake-sheet-1')?.rows;

      await run();

      expect(gateway.spreadsheets.get('fake-sheet-1')?.rows).toEqual(before);
    });

    it('create another sheet when the remembered one is in the trash and remember the new one', async () => {
      const { run, gateway, connections } = await setup();
      await run();
      gateway.trash('fake-sheet-1');

      const result = await run();

      expect(result).toMatchObject({
        createdSpreadsheet: true,
        spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/fake-sheet-2/edit',
      });
      expect(connections.record?.spreadsheetId).toBe('fake-sheet-2');
    });

    it('create another sheet when the remembered one was deleted', async () => {
      const { run, gateway, connections } = await setup();
      await run();
      await gateway.deleteFile('t', 'fake-sheet-1');

      await expect(run()).resolves.toMatchObject({ createdSpreadsheet: true });
      expect(connections.record?.spreadsheetId).toBe('fake-sheet-2');
    });
  });

  describe('two exports at once without a sheet', () => {
    it('remembers one sheet, writes in it and deletes the extra one', async () => {
      const { run, gateway, connections } = await setup();
      // La otra exportación gana: crea su hoja y la recuerda justo antes que esta.
      const winner = await gateway.createSpreadsheet('t', { title: 'x', folderId: 'fake-folder' });
      connections.beforeReplace = () => {
        connections.beforeReplace = undefined;
        connections.record = connection({ spreadsheetId: winner });
      };

      const result = await run();

      expect(result).toMatchObject({
        createdSpreadsheet: false,
        spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${winner}/edit`,
      });
      expect([...gateway.spreadsheets.keys()]).toEqual([winner]);
      expect(gateway.spreadsheets.get(winner)?.rows.length).toBe(5);
      expect(connections.record?.spreadsheetId).toBe(winner);
    });

    it('still exports when the extra sheet cannot be deleted, and only warns without its id', async () => {
      const { run, gateway, connections, logger } = await setup();
      const winner = await gateway.createSpreadsheet('t', { title: 'x', folderId: 'fake-folder' });
      connections.beforeReplace = () => {
        connections.beforeReplace = undefined;
        connections.record = connection({ spreadsheetId: winner });
      };
      vi.spyOn(gateway, 'deleteFile').mockRejectedValue(new GoogleUnavailable());

      await expect(run()).resolves.toMatchObject({ createdSpreadsheet: false });

      expect(logger.warn).toHaveBeenCalledWith(
        { event: 'orphan_spreadsheet_not_deleted', school_id: SCHOOL },
        expect.any(String),
      );
      expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('fake-sheet');
    });

    it('is not connected when the connection disappears while exporting, and deletes its sheet', async () => {
      const { run, connections, gateway } = await setup();
      connections.beforeReplace = () => {
        connections.beforeReplace = undefined;
        connections.record = null;
      };

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveNotConnected);

      expect(gateway.spreadsheets.size).toBe(0);
    });
  });

  describe('validation before touching Google', () => {
    it.each([
      ['a missing date', null, 'REQUIRED'],
      ['a date that is not real', '2026-02-30', 'INVALID_FORMAT'],
      ['a date with another format', '24/12/2026', 'INVALID_FORMAT'],
    ])('rejects %s with a 400 before looking at the connection', async (_name, date, code) => {
      const { run, gateway, connections } = await setup({ record: null });
      const createSpreadsheet = vi.spyOn(gateway, 'createSpreadsheet');

      const error = await run(date).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).details).toEqual([{ field: 'date', code }]);
      expect(createSpreadsheet).not.toHaveBeenCalled();
      expect(connections.record).toBeNull();
    });

    it('rejects a calendar that is not of the school', async () => {
      const { run } = await setup();

      await expect(run(DAY, 'other-calendar')).rejects.toBeInstanceOf(DiningCalendarNotFound);
    });

    it.each([
      ['a day before the period', '2026-08-31', 'OUT_OF_RANGE'],
      ['a day after the period', '2027-07-01', 'OUT_OF_RANGE'],
      ['a Saturday', '2026-12-26', 'NOT_ALLOWED'],
      ['a Sunday', '2026-12-27', 'NOT_ALLOWED'],
      ['a closed day', '2026-12-25', 'NOT_ALLOWED'],
    ])('rejects %s', async (_name, date, code) => {
      const { run, gateway } = await setup();
      const fileState = vi.spyOn(gateway, 'fileState');

      const error = await run(date).catch((e: unknown) => e);

      expect((error as ValidationError).details).toEqual([{ field: 'date', code }]);
      expect(fileState).not.toHaveBeenCalled();
    });

    it('leaves no event when the request is invalid', async () => {
      const { run, logger } = await setup();

      await run('2026-12-26').catch(() => undefined);

      expect(logger.warn).not.toHaveBeenCalled();
      expect(logger.info).not.toHaveBeenCalled();
    });

    it('accepts today and future days of dining', async () => {
      const { run } = await setup();

      await expect(run('2026-12-28')).resolves.toMatchObject({ date: '2026-12-28' });
    });
  });

  describe('the five rejections', () => {
    it('without Google configured for the deployment', async () => {
      const { run, logger } = await setup({ configured: false });

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveNotConfigured);
      expect(eventsOf(logger.warn, 'DINING_REPORT_DRIVE_EXPORT_REJECTED')).toEqual([
        {
          event: 'DINING_REPORT_DRIVE_EXPORT_REJECTED',
          school_id: SCHOOL,
          actor_id: ACTOR,
          calendar_id: 'cal-1',
          date: DAY,
          reason: 'not_configured',
        },
      ]);
    });

    it.each([
      ['no connection', null],
      ['a connection without a folder', connection({ folder: null })],
    ])('with %s', async (_name, record) => {
      const { run, logger } = await setup({ record });

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveNotConnected);
      expect(eventsOf(logger.warn, 'DINING_REPORT_DRIVE_EXPORT_REJECTED')).toMatchObject([
        { reason: 'not_connected' },
      ]);
    });

    it('with a connection already marked as invalid, without calling Google', async () => {
      const { run, logger, gateway } = await setup({ record: connection({ invalidAt: NOW }) });
      const accessToken = vi.spyOn(gateway, 'accessToken');

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveConnectionInvalid);

      expect(accessToken).not.toHaveBeenCalled();
      expect(eventsOf(logger.warn, 'DINING_REPORT_DRIVE_EXPORT_REJECTED')).toMatchObject([
        { reason: 'connection_invalid' },
      ]);
    });

    it('with a stored token that cannot be decrypted, marking the connection as invalid', async () => {
      const { run, connections, logger } = await setup({
        decrypt: () => {
          throw new TokenCipherError();
        },
      });

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveConnectionInvalid);

      expect(connections.record?.invalidAt).toEqual(NOW);
      expect(eventsOf(logger.warn, 'DINING_REPORT_DRIVE_EXPORT_REJECTED')).toMatchObject([
        { reason: 'connection_invalid' },
      ]);
    });

    it('with a permission revoked in Google, marking the connection as invalid', async () => {
      const { run, connections, gateway } = await setup();
      vi.spyOn(gateway, 'accessToken').mockRejectedValue(new GoogleGrantInvalid());

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveConnectionInvalid);

      expect(connections.record?.invalidAt).toEqual(NOW);
    });

    it('with a folder that no longer exists or is in the trash, without creating anything', async () => {
      const { run, gateway, logger } = await setup({
        record: connection({ folder: { id: 'fake-folder-missing', name: 'x' } }),
      });

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveFolderUnavailable);

      expect(gateway.spreadsheets.size).toBe(0);
      expect(eventsOf(logger.warn, 'DINING_REPORT_DRIVE_EXPORT_REJECTED')).toMatchObject([
        { reason: 'folder_unavailable' },
      ]);
    });

    it('with a folder that disappears while the sheet is being created', async () => {
      const { run, gateway, logger } = await setup();
      vi.spyOn(gateway, 'createSpreadsheet').mockRejectedValue(new GoogleFileNotFound());

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveFolderUnavailable);

      expect(eventsOf(logger.warn, 'DINING_REPORT_DRIVE_EXPORT_REJECTED')).toMatchObject([
        { reason: 'folder_unavailable' },
      ]);
    });

    it('with Google failing', async () => {
      const { run, logger } = await setup({
        record: connection({ folder: { id: 'fake-folder-unavailable', name: 'x' } }),
      });

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveUnavailable);

      expect(eventsOf(logger.warn, 'DINING_REPORT_DRIVE_EXPORT_REJECTED')).toMatchObject([
        { reason: 'google_unavailable' },
      ]);
    });

    it('with Google failing to renew the access token', async () => {
      const { run, gateway } = await setup();
      vi.spyOn(gateway, 'accessToken').mockRejectedValue(new GoogleUnavailable());

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveUnavailable);
    });

    it('with the sheet disappearing before it can be written', async () => {
      const { run, gateway, logger } = await setup();
      vi.spyOn(gateway, 'writeFirstSheet').mockRejectedValue(new GoogleFileNotFound());

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveUnavailable);

      expect(eventsOf(logger.warn, 'DINING_REPORT_DRIVE_EXPORT_REJECTED')).toMatchObject([
        { reason: 'google_unavailable' },
      ]);
    });
  });

  describe('the deadline of the export', () => {
    it('gives up with GoogleDriveUnavailable when Google takes longer than the deadline', async () => {
      const { run, gateway, logger } = await setup({ deadlineMs: 20 });
      vi.spyOn(gateway, 'fileState').mockImplementation(
        (_token, _id, signal) =>
          new Promise((_resolve, reject) => {
            signal?.addEventListener('abort', () => reject(new GoogleUnavailable()));
          }),
      );

      await expect(run()).rejects.toBeInstanceOf(GoogleDriveUnavailable);

      expect(eventsOf(logger.warn, 'DINING_REPORT_DRIVE_EXPORT_REJECTED')).toMatchObject([
        { reason: 'google_unavailable' },
      ]);
    });

    it('shares one signal among all the calls to Google', async () => {
      const { run, gateway } = await setup();
      const signals = new Set<AbortSignal | undefined>();
      for (const method of [
        'accessToken',
        'fileState',
        'createSpreadsheet',
        'writeFirstSheet',
      ] as const) {
        const original = gateway[method].bind(gateway) as (...args: unknown[]) => Promise<unknown>;
        vi.spyOn(gateway, method).mockImplementation(((...args: unknown[]) => {
          signals.add(args.at(-1) as AbortSignal | undefined);
          return original(...args);
        }) as never);
      }

      await run();

      expect(signals.size).toBe(1);
      expect([...signals][0]).toBeInstanceOf(AbortSignal);
    });

    it('reads the data of the report before calling Google', async () => {
      const { run, gateway, reportRepository } = await setup();
      const order: string[] = [];
      reportRepository.getData.mockImplementation(() => {
        order.push('data');
        return Promise.resolve({ lists: [], classes: [], mealTypes: [] });
      });
      vi.spyOn(gateway, 'accessToken').mockImplementation(() => {
        order.push('google');
        return Promise.resolve('t');
      });

      await run();

      expect(order[0]).toBe('data');
    });
  });
});
