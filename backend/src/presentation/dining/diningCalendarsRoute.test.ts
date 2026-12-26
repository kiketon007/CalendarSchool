import request from 'supertest';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { AuthenticatedUser } from '../../application/authentication/authenticateRequest.js';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import { ValidationError } from '../../application/validationError.js';
import type { DiningCalendar } from '../../domain/dining/diningCalendar.js';
import {
  DiningCalendarAlreadyActive,
  DiningCalendarAlreadyExists,
  DiningAttendanceListNotFound,
  DiningCalendarArchived,
  DiningCalendarDaysWithoutList,
  DiningCalendarNotFound,
  DiningClassNotFound,
} from '../../domain/dining/diningErrors.js';
import {
  GoogleDriveConnectionInvalid,
  GoogleDriveFolderUnavailable,
  GoogleDriveNotConfigured,
  GoogleDriveNotConnected,
  GoogleDriveUnavailable,
} from '../../domain/googleDrive/googleErrors.js';
import { InvalidSession } from '../../domain/session/sessionErrors.js';
import type { UserRole } from '../../domain/user/user.js';
import { createApp, type AppDependencies } from '../../app.js';
import { createLogger } from '../../infrastructure/logger.js';
import { defaultDependencies } from '../../../test/support/appDoubles.js';

const ACCESS_TOKEN = 'header.payload.signature';
const SCHOOL_ID = 'school-1';
const CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d01';
const CLASS_ID = '0192f5a0-0000-7000-8000-0000000000e1';
const MEAL_TYPE_ID = '0192f5a0-0000-7000-8000-0000000000f1';

const CALENDAR: DiningCalendar = {
  id: CALENDAR_ID,
  name: '2026-2027',
  startDate: '2026-09-08',
  endDate: '2027-06-22',
  archivedAt: null,
  closedDays: ['2026-10-12'],
  prices: [{ effectiveFrom: '2026-09-08', priceCents: 650 }],
  daysWithoutList: [],
};
const CALENDAR_JSON = { ...CALENDAR };
const ARCHIVED = { ...CALENDAR, archivedAt: new Date('2027-07-01T08:00:00Z') };

function identityWith(role: UserRole): AuthenticatedUser {
  return { userId: 'user-1', schoolId: SCHOOL_ID, role, sessionId: 'session-1' };
}

type Operation =
  | 'createDiningCalendar'
  | 'listDiningCalendars'
  | 'getDiningCalendar'
  | 'getDiningReport'
  | 'getDiningClassList'
  | 'getDiningClassMonth'
  | 'exportDiningDayToGoogleDrive'
  | 'updateDiningCalendar'
  | 'replaceDiningClosedDays'
  | 'changeDiningPrice'
  | 'archiveDiningCalendar';

describe('dining calendars routes', () => {
  let authenticate: Mock<AppDependencies['authenticateRequest']['execute']>;
  let useCases: { [K in Operation]: Mock<AppDependencies[K]['execute']> };
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    authenticate = vi
      .fn<AppDependencies['authenticateRequest']['execute']>()
      .mockResolvedValue(identityWith('ADMIN'));
    useCases = {
      createDiningCalendar: vi
        .fn<AppDependencies['createDiningCalendar']['execute']>()
        .mockResolvedValue(CALENDAR),
      listDiningCalendars: vi
        .fn<AppDependencies['listDiningCalendars']['execute']>()
        .mockResolvedValue([
          { ...CALENDAR, archivedAt: null },
          { ...ARCHIVED, id: 'archived-1' },
        ]),
      getDiningCalendar: vi
        .fn<AppDependencies['getDiningCalendar']['execute']>()
        .mockResolvedValue(CALENDAR),
      getDiningReport: vi.fn<AppDependencies['getDiningReport']['execute']>().mockResolvedValue({
        calendar: {
          id: CALENDAR_ID,
          name: '2026-2027',
          startDate: '2026-09-08',
          endDate: '2027-06-22',
          archivedAt: null,
        },
        from: '2026-09-08',
        to: '2027-06-22',
        today: '2026-11-10',
        upToToday: true,
        days: [],
        classes: [],
        totals: {
          attendees: 0,
          costCents: 0,
          daysWithoutList: 0,
          incompleteDays: 0,
          pendingDays: 0,
        },
      }),
      getDiningClassList: vi
        .fn<AppDependencies['getDiningClassList']['execute']>()
        .mockResolvedValue({
          calendarId: CALENDAR_ID,
          date: '2026-11-09',
          classId: CLASS_ID,
          className: 'A',
          courseName: '1º Primaria',
          attendees: 0,
          students: [],
        }),
      getDiningClassMonth: vi
        .fn<AppDependencies['getDiningClassMonth']['execute']>()
        .mockResolvedValue({
          calendarId: CALENDAR_ID,
          month: '2026-12',
          from: '2026-12-01',
          to: '2026-12-31',
          classId: CLASS_ID,
          className: 'A',
          courseName: '1º Primaria',
          attendees: 0,
          days: [],
          students: [],
        }),
      exportDiningDayToGoogleDrive: vi
        .fn<AppDependencies['exportDiningDayToGoogleDrive']['execute']>()
        .mockResolvedValue({
          date: '2026-12-24',
          spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-1/edit',
          rowCount: 12,
          createdSpreadsheet: true,
        }),
      updateDiningCalendar: vi
        .fn<AppDependencies['updateDiningCalendar']['execute']>()
        .mockResolvedValue(CALENDAR),
      replaceDiningClosedDays: vi
        .fn<AppDependencies['replaceDiningClosedDays']['execute']>()
        .mockResolvedValue(CALENDAR),
      changeDiningPrice: vi
        .fn<AppDependencies['changeDiningPrice']['execute']>()
        .mockResolvedValue(CALENDAR),
      archiveDiningCalendar: vi
        .fn<AppDependencies['archiveDiningCalendar']['execute']>()
        .mockResolvedValue(ARCHIVED),
    };
    app = createApp({
      ...defaultDependencies,
      authenticateRequest: { execute: authenticate },
      createDiningCalendar: { execute: useCases.createDiningCalendar },
      listDiningCalendars: { execute: useCases.listDiningCalendars },
      getDiningCalendar: { execute: useCases.getDiningCalendar },
      getDiningReport: { execute: useCases.getDiningReport },
      getDiningClassList: { execute: useCases.getDiningClassList },
      getDiningClassMonth: { execute: useCases.getDiningClassMonth },
      exportDiningDayToGoogleDrive: { execute: useCases.exportDiningDayToGoogleDrive },
      updateDiningCalendar: { execute: useCases.updateDiningCalendar },
      replaceDiningClosedDays: { execute: useCases.replaceDiningClosedDays },
      changeDiningPrice: { execute: useCases.changeDiningPrice },
      archiveDiningCalendar: { execute: useCases.archiveDiningCalendar },
      databasePing: { ping: () => Promise.resolve(true) },
      logger: createLogger('silent'),
    });
  });

  /** Las siete operaciones: cómo se llaman, qué caso de uso llega y qué recibe. */
  const OPERATIONS: {
    name: string;
    operation: Operation;
    method: 'get' | 'post' | 'patch' | 'put';
    path: (id: string) => string;
    body?: object;
    status: number;
  }[] = [
    { name: 'list', operation: 'listDiningCalendars', method: 'get', path: () => '', status: 200 },
    {
      name: 'create',
      operation: 'createDiningCalendar',
      method: 'post',
      path: () => '',
      body: { name: '2026-2027' },
      status: 201,
    },
    {
      name: 'get',
      operation: 'getDiningCalendar',
      method: 'get',
      path: (id) => `/${id}`,
      status: 200,
    },
    {
      name: 'report',
      operation: 'getDiningReport',
      method: 'get',
      path: (id) => `/${id}/report`,
      status: 200,
    },
    {
      name: 'class list',
      operation: 'getDiningClassList',
      method: 'get',
      path: (id) => `/${id}/report/classes/${CLASS_ID}/days/2026-11-09/students`,
      status: 200,
    },
    {
      name: 'class month',
      operation: 'getDiningClassMonth',
      method: 'get',
      path: (id) => `/${id}/report/classes/${CLASS_ID}/months/2026-12`,
      status: 200,
    },
    {
      name: 'google drive export',
      operation: 'exportDiningDayToGoogleDrive',
      method: 'post',
      path: (id) => `/${id}/report/days/2026-12-24/google-drive-export`,
      status: 200,
    },
    {
      name: 'update',
      operation: 'updateDiningCalendar',
      method: 'patch',
      path: (id) => `/${id}`,
      body: { name: 'x' },
      status: 200,
    },
    {
      name: 'days',
      operation: 'replaceDiningClosedDays',
      method: 'put',
      path: (id) => `/${id}/days`,
      body: { closedDays: [] },
      status: 200,
    },
    {
      name: 'price',
      operation: 'changeDiningPrice',
      method: 'put',
      path: (id) => `/${id}/price`,
      body: { priceCents: 700 },
      status: 200,
    },
    {
      name: 'archive',
      operation: 'archiveDiningCalendar',
      method: 'post',
      path: (id) => `/${id}/archive`,
      status: 200,
    },
  ];

  const send = (
    entry: (typeof OPERATIONS)[number],
    { id = CALENDAR_ID, token = true }: { id?: string; token?: boolean } = {},
  ) => {
    const call = request(app)[entry.method](`/api/dining/calendars${entry.path(id)}`);
    if (token) {
      void call.set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    }
    return entry.body === undefined ? call : call.send(entry.body);
  };

  describe.each(OPERATIONS)('$name', (entry) => {
    it('responds with its success status and the calendar, never cached', async () => {
      const response = await send(entry);

      expect(response.status).toBe(entry.status);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body.success).toBe(true);
    });

    it('responds 403 FORBIDDEN to a MEMBER without reaching the use case', async () => {
      authenticate.mockResolvedValue(identityWith('MEMBER'));

      const response = await send(entry);

      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ success: false, error: { code: 'FORBIDDEN' } });
      expect(useCases[entry.operation]).not.toHaveBeenCalled();
    });

    it('responds 401 with WWW-Authenticate: Bearer and does nothing without a token', async () => {
      const response = await send(entry, { token: false });

      expect(response.status).toBe(401);
      expect(response.headers['www-authenticate']).toBe('Bearer');
      expect(useCases[entry.operation]).not.toHaveBeenCalled();
    });

    it('responds 401 when the session is not valid', async () => {
      authenticate.mockRejectedValue(new InvalidSession('REVOKED'));

      expect((await send(entry)).status).toBe(401);
      expect(useCases[entry.operation]).not.toHaveBeenCalled();
    });

    it('responds 503 DATABASE_UNAVAILABLE when the database does not respond', async () => {
      (useCases[entry.operation] as Mock).mockRejectedValue(
        new DatabaseUnavailable(new Error('connection refused')),
      );

      const response = await send(entry);

      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({ error: { code: 'DATABASE_UNAVAILABLE' } });
    });
  });

  describe.each(OPERATIONS.filter(({ path }) => path('x') !== ''))('$name by id', (entry) => {
    it('responds 404 NOT_FOUND to an id that is not a UUID without reaching the use case', async () => {
      const response = await send(entry, { id: 'not-a-uuid' });

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
      expect(useCases[entry.operation]).not.toHaveBeenCalled();
    });

    it('responds 404 NOT_FOUND when the calendar is not in the school', async () => {
      (useCases[entry.operation] as Mock).mockRejectedValue(new DiningCalendarNotFound());

      const response = await send(entry);

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
    });
  });

  describe('report', () => {
    it('gives the use case the school, the calendar and the query as it comes', async () => {
      await request(app)
        .get(`/api/dining/calendars/${CALENDAR_ID}/report?from=2026-11-09&to=2026-11-10`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(useCases.getDiningReport).toHaveBeenCalledWith({
        schoolId: SCHOOL_ID,
        calendarId: CALENDAR_ID,
        query: { from: '2026-11-09', to: '2026-11-10' },
      });
    });

    it('serializes the attendees by meal type of a day, with the nulls as they are', async () => {
      useCases.getDiningReport.mockResolvedValue({
        calendar: {
          id: CALENDAR_ID,
          name: 'x',
          startDate: '2026-09-08',
          endDate: '2027-06-22',
          archivedAt: null,
        },
        from: '2026-11-09',
        to: '2026-11-09',
        today: '2026-11-12',
        upToToday: false,
        days: [
          {
            date: '2026-11-09',
            status: 'COMPLETE',
            attendees: 3,
            priceCents: 650,
            costCents: 1950,
            classes: [],
            mealTypes: [
              { mealType: { id: MEAL_TYPE_ID, name: 'Vegetariana', color: 'green' }, attendees: 2 },
              { mealType: null, attendees: 1 },
            ],
          },
        ],
        classes: [],
        totals: {
          attendees: 3,
          costCents: 1950,
          daysWithoutList: 0,
          incompleteDays: 0,
          pendingDays: 0,
        },
      });

      const response = await request(app)
        .get(`/api/dining/calendars/${CALENDAR_ID}/report?from=2026-11-09&to=2026-11-09`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(200);
      expect(response.body.data.report.days[0].mealTypes).toEqual([
        { mealType: { id: MEAL_TYPE_ID, name: 'Vegetariana', color: 'green' }, attendees: 2 },
        { mealType: null, attendees: 1 },
      ]);
    });

    it('serializes the dates as text and the archive date as an instant', async () => {
      useCases.getDiningReport.mockResolvedValue({
        calendar: {
          id: CALENDAR_ID,
          name: 'x',
          startDate: '2026-09-08',
          endDate: '2027-06-22',
          archivedAt: new Date('2027-07-01T08:00:00Z'),
        },
        from: '2026-09-08',
        to: '2027-06-22',
        today: '2027-07-02',
        upToToday: false,
        days: [],
        classes: [],
        totals: {
          attendees: 0,
          costCents: 0,
          daysWithoutList: 0,
          incompleteDays: 0,
          pendingDays: 0,
        },
      });

      const response = await request(app)
        .get(`/api/dining/calendars/${CALENDAR_ID}/report`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.body.data.report.calendar.archivedAt).toBe('2027-07-01T08:00:00.000Z');
    });

    it('responds 400 with the details of the range', async () => {
      useCases.getDiningReport.mockRejectedValue(
        new ValidationError([{ field: 'to', code: 'INVALID_RANGE' }]),
      );

      const response = await request(app)
        .get(`/api/dining/calendars/${CALENDAR_ID}/report?from=2026-11-10&to=2026-11-09`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: { code: 'VALIDATION_ERROR', details: [{ field: 'to', code: 'INVALID_RANGE' }] },
      });
    });
  });

  describe('google drive export', () => {
    const url = `/api/dining/calendars/${CALENDAR_ID}/report/days/2026-12-24/google-drive-export`;
    const post = (path = url) =>
      request(app).post(path).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

    it('gives the use case the school, the actor, the calendar and the date as they come', async () => {
      await post(`/api/dining/calendars/${CALENDAR_ID}/report/days/2026-02-30/google-drive-export`);

      expect(useCases.exportDiningDayToGoogleDrive).toHaveBeenCalledExactlyOnceWith({
        schoolId: SCHOOL_ID,
        actorId: 'user-1',
        calendarId: CALENDAR_ID,
        date: '2026-02-30',
      });
    });

    it('answers with the export under data.export', async () => {
      const response = await post();

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        data: {
          export: {
            date: '2026-12-24',
            spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-1/edit',
            rowCount: 12,
            createdSpreadsheet: true,
          },
        },
      });
    });

    it('responds 403 FORBIDDEN to a MEMBER even with a date that is not valid', async () => {
      authenticate.mockResolvedValue(identityWith('MEMBER'));

      const response = await post(
        `/api/dining/calendars/not-a-uuid/report/days/nonsense/google-drive-export`,
      );

      expect(response.status).toBe(403);
      expect(useCases.exportDiningDayToGoogleDrive).not.toHaveBeenCalled();
    });

    it('responds 400 with the details of the date', async () => {
      useCases.exportDiningDayToGoogleDrive.mockRejectedValue(
        new ValidationError([{ field: 'date', code: 'NOT_ALLOWED' }]),
      );

      const response = await post();

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: { code: 'VALIDATION_ERROR', details: [{ field: 'date', code: 'NOT_ALLOWED' }] },
      });
    });

    it.each([
      ['GOOGLE_DRIVE_NOT_CONFIGURED', new GoogleDriveNotConfigured(), 409],
      ['GOOGLE_DRIVE_NOT_CONNECTED', new GoogleDriveNotConnected(), 409],
      ['GOOGLE_DRIVE_CONNECTION_INVALID', new GoogleDriveConnectionInvalid(), 409],
      ['GOOGLE_DRIVE_FOLDER_UNAVAILABLE', new GoogleDriveFolderUnavailable(), 409],
      ['GOOGLE_DRIVE_UNAVAILABLE', new GoogleDriveUnavailable(), 503],
    ])('responds %s with its status', async (code, error, status) => {
      useCases.exportDiningDayToGoogleDrive.mockRejectedValue(error);

      const response = await post();

      expect(response.status).toBe(status);
      expect(response.body).toMatchObject({ success: false, error: { code } });
    });
  });

  describe('class list', () => {
    const url = (classId = CLASS_ID, date = '2026-11-09') =>
      `/api/dining/calendars/${CALENDAR_ID}/report/classes/${classId}/days/${date}/students`;

    it('gives the use case the school, the calendar, the class and the date as they come', async () => {
      await request(app).get(url()).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(useCases.getDiningClassList).toHaveBeenCalledWith({
        schoolId: SCHOOL_ID,
        calendarId: CALENDAR_ID,
        classId: CLASS_ID,
        date: '2026-11-09',
      });
    });

    it('answers with the class list under data.classList', async () => {
      useCases.getDiningClassList.mockResolvedValue({
        calendarId: CALENDAR_ID,
        date: '2026-11-09',
        classId: CLASS_ID,
        className: 'A',
        courseName: '1º Primaria',
        attendees: 1,
        students: [
          {
            studentId: 's1',
            deleted: false,
            lastName: 'García',
            firstName: 'Ana',
            mealType: { id: 'mt-1', name: 'Sin gluten', color: 'orange' },
            observations: null,
            added: false,
          },
        ],
      });

      const response = await request(app).get(url()).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(200);
      expect(response.body.data.classList).toMatchObject({ attendees: 1, className: 'A' });
      expect(response.body.data.classList.students[0]).toMatchObject({
        lastName: 'García',
        mealType: { id: 'mt-1', name: 'Sin gluten', color: 'orange' },
      });
      expect(response.body.data.classList.students[0]).not.toHaveProperty('scholarship');
      expect(response.body.data.classList.students[0]).not.toHaveProperty('foodType');
    });

    it('responds 404 NOT_FOUND to a class that is not a UUID without reaching the use case', async () => {
      const response = await request(app)
        .get(url('not-a-uuid'))
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
      expect(useCases.getDiningClassList).not.toHaveBeenCalled();
    });

    it('responds 404 NOT_FOUND when that class has no list that day', async () => {
      useCases.getDiningClassList.mockRejectedValue(new DiningAttendanceListNotFound());

      const response = await request(app).get(url()).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
    });

    it('responds 400 with INVALID_FORMAT in date for a date that does not exist', async () => {
      useCases.getDiningClassList.mockRejectedValue(
        new ValidationError([{ field: 'date', code: 'INVALID_FORMAT' }]),
      );

      const response = await request(app)
        .get(url(CLASS_ID, '2026-02-30'))
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: { code: 'VALIDATION_ERROR', details: [{ field: 'date', code: 'INVALID_FORMAT' }] },
      });
    });

    it('does not write names, food type or observations to the log', async () => {
      const lines: string[] = [];
      const logger = createLogger('debug', {
        write: (chunk: string) => {
          lines.push(chunk);
        },
      });
      useCases.getDiningClassList.mockResolvedValue({
        calendarId: CALENDAR_ID,
        date: '2026-11-09',
        classId: CLASS_ID,
        className: 'A',
        courseName: '1º Primaria',
        attendees: 1,
        students: [
          {
            studentId: 's1',
            deleted: false,
            lastName: 'Apellidosecreto',
            firstName: 'Nombresecreto',
            mealType: { id: 'mt-9', name: 'Dietasecreta', color: 'teal' },
            observations: 'Observacionsecreta',
            added: false,
          },
        ],
      });
      const logged = createApp({
        ...defaultDependencies,
        authenticateRequest: { execute: authenticate },
        getDiningClassList: { execute: useCases.getDiningClassList },
        databasePing: { ping: () => Promise.resolve(true) },
        logger,
      });

      await request(logged).get(url()).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      const log = lines.join('');
      for (const secret of ['secret', 'Apellido', 'Nombre', 'Dieta', 'Observacion']) {
        expect(log).not.toContain(secret);
      }
    });
  });

  describe('class month', () => {
    const url = (classId = CLASS_ID, month = '2026-12') =>
      `/api/dining/calendars/${CALENDAR_ID}/report/classes/${classId}/months/${month}`;

    it('gives the use case the school, the calendar, the class and the month as they come', async () => {
      await request(app).get(url()).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(useCases.getDiningClassMonth).toHaveBeenCalledWith({
        schoolId: SCHOOL_ID,
        calendarId: CALENDAR_ID,
        classId: CLASS_ID,
        month: '2026-12',
      });
    });

    it('answers with the month under data.classMonth and no-store', async () => {
      useCases.getDiningClassMonth.mockResolvedValue({
        calendarId: CALENDAR_ID,
        month: '2026-12',
        from: '2026-12-01',
        to: '2026-12-31',
        classId: CLASS_ID,
        className: 'A',
        courseName: '1º Primaria',
        attendees: 1,
        days: [{ date: '2026-12-03', status: 'LISTED', attendees: 1 }],
        students: [
          {
            studentId: 's1',
            deleted: false,
            lastName: 'García',
            firstName: 'Ana',
            mealType: { id: 'mt-1', name: 'Sin gluten', color: 'orange' },
            attendedDates: ['2026-12-03'],
          },
        ],
      });

      const response = await request(app).get(url()).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body.data.classMonth).toMatchObject({ attendees: 1, className: 'A' });
      expect(response.body.data.classMonth.students[0]).toMatchObject({
        lastName: 'García',
        attendedDates: ['2026-12-03'],
      });
    });

    it('responds 404 NOT_FOUND to a class that is not a UUID without reaching the use case', async () => {
      const response = await request(app)
        .get(url('not-a-uuid'))
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
      expect(useCases.getDiningClassMonth).not.toHaveBeenCalled();
    });

    it('responds 404 NOT_FOUND when the class is not found', async () => {
      useCases.getDiningClassMonth.mockRejectedValue(new DiningClassNotFound());

      const response = await request(app).get(url()).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
    });

    it('responds 400 with INVALID_FORMAT in month for a month that is not valid', async () => {
      useCases.getDiningClassMonth.mockRejectedValue(
        new ValidationError([{ field: 'month', code: 'INVALID_FORMAT' }]),
      );

      const response = await request(app)
        .get(url(CLASS_ID, '2026-13'))
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: { code: 'VALIDATION_ERROR', details: [{ field: 'month', code: 'INVALID_FORMAT' }] },
      });
    });

    it('does not write names or food types to the log', async () => {
      const lines: string[] = [];
      const logger = createLogger('debug', {
        write: (chunk: string) => {
          lines.push(chunk);
        },
      });
      useCases.getDiningClassMonth.mockResolvedValue({
        calendarId: CALENDAR_ID,
        month: '2026-12',
        from: '2026-12-01',
        to: '2026-12-31',
        classId: CLASS_ID,
        className: 'A',
        courseName: '1º Primaria',
        attendees: 1,
        days: [],
        students: [
          {
            studentId: 's1',
            deleted: false,
            lastName: 'Apellidosecreto',
            firstName: 'Nombresecreto',
            mealType: { id: 'mt-9', name: 'Dietasecreta', color: 'teal' },
            attendedDates: ['2026-12-03'],
          },
        ],
      });
      const logged = createApp({
        ...defaultDependencies,
        authenticateRequest: { execute: authenticate },
        getDiningClassMonth: { execute: useCases.getDiningClassMonth },
        databasePing: { ping: () => Promise.resolve(true) },
        logger,
      });

      await request(logged).get(url()).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      const log = lines.join('');
      for (const secret of ['secret', 'Apellido', 'Nombre', 'Dieta']) {
        expect(log).not.toContain(secret);
      }
    });
  });

  describe('archive with days without a list', () => {
    it('forwards the body to the use case', async () => {
      await request(app)
        .post(`/api/dining/calendars/${CALENDAR_ID}/archive`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send({ confirmDaysWithoutList: true });

      expect(useCases.archiveDiningCalendar).toHaveBeenCalledWith({
        schoolId: SCHOOL_ID,
        actorId: 'user-1',
        calendarId: CALENDAR_ID,
        body: { confirmDaysWithoutList: true },
      });
    });

    it('responds 409 DINING_CALENDAR_DAYS_WITHOUT_LIST when the days are not confirmed', async () => {
      useCases.archiveDiningCalendar.mockRejectedValue(
        new DiningCalendarDaysWithoutList(['2026-11-03']),
      );

      const response = await request(app)
        .post(`/api/dining/calendars/${CALENDAR_ID}/archive`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        success: false,
        error: { code: 'DINING_CALENDAR_DAYS_WITHOUT_LIST' },
      });
    });
  });

  describe.each(
    OPERATIONS.filter(({ operation }) =>
      [
        'updateDiningCalendar',
        'replaceDiningClosedDays',
        'changeDiningPrice',
        'archiveDiningCalendar',
      ].includes(operation),
    ),
  )('$name on an archived calendar', (entry) => {
    it('responds 409 DINING_CALENDAR_ARCHIVED', async () => {
      (useCases[entry.operation] as Mock).mockRejectedValue(new DiningCalendarArchived());

      const response = await send(entry);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        success: false,
        error: { code: 'DINING_CALENDAR_ARCHIVED' },
      });
    });
  });

  describe.each(
    OPERATIONS.filter(({ operation }) =>
      [
        'createDiningCalendar',
        'updateDiningCalendar',
        'replaceDiningClosedDays',
        'changeDiningPrice',
      ].includes(operation),
    ),
  )('$name with an invalid body', (entry) => {
    it('responds 400 VALIDATION_ERROR with the invalid fields', async () => {
      (useCases[entry.operation] as Mock).mockRejectedValue(
        new ValidationError([{ field: 'priceCents', code: 'NOT_ALLOWED' }]),
      );

      const response = await send(entry);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: {
          code: 'VALIDATION_ERROR',
          details: [{ field: 'priceCents', code: 'NOT_ALLOWED' }],
        },
      });
    });
  });

  it('serializes the calendar with plain dates and the archive instant in ISO 8601', async () => {
    const created = await request(app)
      .post('/api/dining/calendars')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send({});
    const archived = await request(app)
      .post(`/api/dining/calendars/${CALENDAR_ID}/archive`)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

    expect(created.body).toEqual({ success: true, data: { calendar: CALENDAR_JSON } });
    expect(archived.body.data.calendar.archivedAt).toBe('2027-07-01T08:00:00.000Z');
  });

  it('lists the calendars the use case returns, under the school of the identity', async () => {
    const response = await request(app)
      .get('/api/dining/calendars?schoolId=query-school')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

    expect(response.body.data.calendars).toHaveLength(2);
    expect(useCases.listDiningCalendars).toHaveBeenCalledExactlyOnceWith({ schoolId: SCHOOL_ID });
  });

  it('passes the school, the author, the id and the body of the request to each use case', async () => {
    const auth = { Authorization: `Bearer ${ACCESS_TOKEN}` };
    const base = `/api/dining/calendars`;

    await request(app).post(base).set(auth).send({ name: 'n', schoolId: 'body-school' });
    await request(app).get(`${base}/${CALENDAR_ID}`).set(auth);
    await request(app).patch(`${base}/${CALENDAR_ID}`).set(auth).send({ name: 'x' });
    await request(app)
      .put(`${base}/${CALENDAR_ID}/days`)
      .set(auth)
      .send({ closedDays: ['d'] });
    await request(app).put(`${base}/${CALENDAR_ID}/price`).set(auth).send({ priceCents: 1 });
    await request(app).post(`${base}/${CALENDAR_ID}/archive`).set(auth);

    const identity = { schoolId: SCHOOL_ID, actorId: 'user-1' };
    expect(useCases.createDiningCalendar).toHaveBeenCalledWith({
      ...identity,
      body: { name: 'n', schoolId: 'body-school' },
    });
    expect(useCases.getDiningCalendar).toHaveBeenCalledWith({
      schoolId: SCHOOL_ID,
      calendarId: CALENDAR_ID,
    });
    expect(useCases.updateDiningCalendar).toHaveBeenCalledWith({
      ...identity,
      calendarId: CALENDAR_ID,
      body: { name: 'x' },
    });
    expect(useCases.replaceDiningClosedDays).toHaveBeenCalledWith({
      ...identity,
      calendarId: CALENDAR_ID,
      body: { closedDays: ['d'] },
    });
    expect(useCases.changeDiningPrice).toHaveBeenCalledWith({
      ...identity,
      calendarId: CALENDAR_ID,
      body: { priceCents: 1 },
    });
    expect(useCases.archiveDiningCalendar).toHaveBeenCalledWith({
      ...identity,
      calendarId: CALENDAR_ID,
    });
  });

  it('responds 409 DINING_CALENDAR_ALREADY_ACTIVE and DINING_CALENDAR_ALREADY_EXISTS on create', async () => {
    useCases.createDiningCalendar.mockRejectedValueOnce(new DiningCalendarAlreadyActive());
    const active = await request(app)
      .post('/api/dining/calendars')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send({});
    useCases.createDiningCalendar.mockRejectedValueOnce(new DiningCalendarAlreadyExists());
    const exists = await request(app)
      .post('/api/dining/calendars')
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send({});

    expect(active.status).toBe(409);
    expect(active.body).toMatchObject({ error: { code: 'DINING_CALENDAR_ALREADY_ACTIVE' } });
    expect(exists.status).toBe(409);
    expect(exists.body).toMatchObject({ error: { code: 'DINING_CALENDAR_ALREADY_EXISTS' } });
  });

  it('responds 409 DINING_CALENDAR_ALREADY_EXISTS when a rename collides', async () => {
    useCases.updateDiningCalendar.mockRejectedValue(new DiningCalendarAlreadyExists());

    const response = await request(app)
      .patch(`/api/dining/calendars/${CALENDAR_ID}`)
      .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
      .send({ name: 'x' });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ error: { code: 'DINING_CALENDAR_ALREADY_EXISTS' } });
  });
});
