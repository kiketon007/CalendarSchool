import request from 'supertest';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { createApp, type AppDependencies } from '../../app.js';
import { Forbidden } from '../../application/authentication/forbidden.js';
import { InvalidSession } from '../../domain/session/sessionErrors.js';
import type { AuthenticatedUser } from '../../application/authentication/authenticateRequest.js';
import { ValidationError } from '../../application/validationError.js';
import type { DiningAttendancePanel } from '../../domain/dining/diningAttendance.js';
import { DiningClassNotFound, DiningDayNotOpen } from '../../domain/dining/diningErrors.js';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import type { UserRole } from '../../domain/user/user.js';
import { createLogger } from '../../infrastructure/logger.js';
import { defaultDependencies } from '../../../test/support/appDoubles.js';

const ACCESS_TOKEN = 'header.payload.signature';
const SCHOOL_ID = 'school-1';
const CLASS_ID = '0192f5a0-0000-7000-8000-0000000000e1';
const DAY = '2026-11-10';

const PANEL: DiningAttendancePanel = {
  date: DAY,
  status: 'OPEN',
  class: { id: CLASS_ID, name: 'A' },
  course: { id: 'course-1', name: '1º Primaria' },
  listSaved: true,
  savedAt: new Date('2026-11-10T09:12:00Z'),
  students: [
    {
      id: 'student-1',
      firstName: 'Ana',
      lastName: 'García',
      mealType: { id: 'meal-type-1', name: 'Sin gluten', color: 'orange' },
      attended: true,
      added: false,
    },
  ],
  addableStudents: [{ id: 'student-2', firstName: 'Luis', lastName: 'Pérez', mealType: null }],
};

function identityWith(role: UserRole): AuthenticatedUser {
  return { userId: 'user-1', schoolId: SCHOOL_ID, role, sessionId: 'session-1' };
}

type Operation = 'getDiningToday' | 'getDiningAttendance' | 'saveDiningAttendance';

describe('dining attendance routes', () => {
  let authenticate: Mock<AppDependencies['authenticateRequest']['execute']>;
  let useCases: { [K in Operation]: Mock<AppDependencies[K]['execute']> };
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    authenticate = vi
      .fn<AppDependencies['authenticateRequest']['execute']>()
      .mockResolvedValue(identityWith('MEMBER'));
    useCases = {
      getDiningToday: vi
        .fn<AppDependencies['getDiningToday']['execute']>()
        .mockResolvedValue({ date: DAY, status: 'OPEN', attendees: 18 }),
      getDiningAttendance: vi
        .fn<AppDependencies['getDiningAttendance']['execute']>()
        .mockResolvedValue(PANEL),
      saveDiningAttendance: vi
        .fn<AppDependencies['saveDiningAttendance']['execute']>()
        .mockResolvedValue(PANEL),
    };
    app = createApp({
      ...defaultDependencies,
      authenticateRequest: { execute: authenticate },
      getDiningToday: { execute: useCases.getDiningToday },
      getDiningAttendance: { execute: useCases.getDiningAttendance },
      saveDiningAttendance: { execute: useCases.saveDiningAttendance },
      databasePing: { ping: () => Promise.resolve(true) },
      logger: createLogger('silent'),
    });
  });

  const OPERATIONS: {
    name: string;
    operation: Operation;
    method: 'get' | 'put';
    path: (classId: string) => string;
    body?: object;
  }[] = [
    { name: 'today', operation: 'getDiningToday', method: 'get', path: () => '/today' },
    {
      name: 'panel',
      operation: 'getDiningAttendance',
      method: 'get',
      path: (classId) => `/attendance/classes/${classId}/days/${DAY}`,
    },
    {
      name: 'save',
      operation: 'saveDiningAttendance',
      method: 'put',
      path: (classId) => `/attendance/classes/${classId}/days/${DAY}`,
      body: { changes: [{ studentId: 'student-1', attended: true }] },
    },
  ];

  const send = (
    entry: (typeof OPERATIONS)[number],
    { classId = CLASS_ID, token = true }: { classId?: string; token?: boolean } = {},
  ) => {
    const call = request(app)[entry.method](`/api/dining${entry.path(classId)}`);
    if (token) {
      void call.set('Authorization', `Bearer ${ACCESS_TOKEN}`);
    }
    return entry.body === undefined ? call : call.send(entry.body);
  };

  describe.each(OPERATIONS)('$name', (entry) => {
    it.each(['ADMIN', 'MEMBER'] as const)('responds 200 never cached to a %s', async (role) => {
      authenticate.mockResolvedValue(identityWith(role));

      const response = await send(entry);

      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body.success).toBe(true);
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

  it('answers the status of today as the use case gives it, with the school of the identity', async () => {
    const response = await send(OPERATIONS[0] as (typeof OPERATIONS)[number]);

    expect(response.body).toEqual({
      success: true,
      data: { today: { date: DAY, status: 'OPEN', attendees: 18 } },
    });
    expect(useCases.getDiningToday).toHaveBeenCalledWith({ schoolId: SCHOOL_ID });
  });

  describe.each(OPERATIONS.filter(({ path }) => path('x') !== '/today'))(
    '$name by class',
    (entry) => {
      it('responds 404 NOT_FOUND to a class id that is not a UUID without reaching the use case', async () => {
        const response = await send(entry, { classId: 'not-a-uuid' });

        expect(response.status).toBe(404);
        expect(response.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
        expect(useCases[entry.operation]).not.toHaveBeenCalled();
      });

      it('responds 404 NOT_FOUND when the class is not in the school', async () => {
        (useCases[entry.operation] as Mock).mockRejectedValue(new DiningClassNotFound());

        const response = await send(entry);

        expect(response.status).toBe(404);
        expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
      });

      it('responds 403 FORBIDDEN when the use case denies the day to a member', async () => {
        (useCases[entry.operation] as Mock).mockRejectedValue(new Forbidden('MEMBER', 'ADMIN'));

        const response = await send(entry);

        expect(response.status).toBe(403);
        expect(response.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
      });

      it('responds 400 VALIDATION_ERROR with the field details', async () => {
        (useCases[entry.operation] as Mock).mockRejectedValue(
          new ValidationError([{ field: 'date', code: 'INVALID_FORMAT' }]),
        );

        const response = await send(entry);

        expect(response.status).toBe(400);
        expect(response.body).toMatchObject({
          error: { code: 'VALIDATION_ERROR', details: [{ field: 'date', code: 'INVALID_FORMAT' }] },
        });
      });
    },
  );

  describe('panel', () => {
    it('gives the use case the school and role of the identity and the params as they come', async () => {
      authenticate.mockResolvedValue(identityWith('ADMIN'));

      await request(app)
        .get(`/api/dining/attendance/classes/${CLASS_ID}/days/2026-02-30`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(useCases.getDiningAttendance).toHaveBeenCalledWith({
        schoolId: SCHOOL_ID,
        role: 'ADMIN',
        classId: CLASS_ID,
        date: '2026-02-30',
      });
    });

    it('serializes the panel with dates as text and without the scholarship, the food type or the observations', async () => {
      const response = await send(OPERATIONS[1] as (typeof OPERATIONS)[number]);

      expect(response.body.data.attendance).toEqual({
        ...PANEL,
        savedAt: '2026-11-10T09:12:00.000Z',
      });
      expect(JSON.stringify(response.body)).not.toMatch(/scholarship|foodType|observations/);
    });
  });

  describe('save', () => {
    it('forwards the body, the actor, the school and the role, ignoring any school in the body', async () => {
      authenticate.mockResolvedValue(identityWith('ADMIN'));

      await request(app)
        .put(`/api/dining/attendance/classes/${CLASS_ID}/days/${DAY}`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send({ changes: [], schoolId: 'other-school' });

      expect(useCases.saveDiningAttendance).toHaveBeenCalledWith({
        schoolId: SCHOOL_ID,
        actorId: 'user-1',
        role: 'ADMIN',
        classId: CLASS_ID,
        date: DAY,
        body: { changes: [], schoolId: 'other-school' },
      });
    });

    it('responds 409 DINING_DAY_NOT_OPEN when the day does not admit a list', async () => {
      useCases.saveDiningAttendance.mockRejectedValue(new DiningDayNotOpen());

      const response = await send(OPERATIONS[2] as (typeof OPERATIONS)[number]);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        success: false,
        error: { code: 'DINING_DAY_NOT_OPEN' },
      });
    });
  });
});
