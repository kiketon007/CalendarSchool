import request from 'supertest';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ValidationError } from '../../application/validationError.js';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import { InvalidSession } from '../../domain/session/sessionErrors.js';
import type { SchoolUser } from '../../domain/user/schoolUser.js';
import type { UserRole } from '../../domain/user/user.js';
import { UserNotFound } from '../../domain/user/userManagementErrors.js';
import { createApp, type AppDependencies } from '../../app.js';
import { createLogger } from '../../infrastructure/logger.js';
import { defaultDependencies } from '../../../test/support/appDoubles.js';

const ACCESS_TOKEN = 'header.payload.signature';
const SCHOOL_ID = 'school-1';
const TARGET_ID = '0192f5a0-0000-7000-8000-0000000000a1';
const ACTOR_ID = '0192f5a0-0000-7000-8000-0000000000b2';
const CLASS_ID = '0192f5a0-0000-7000-8000-000000000c01';

const UPDATED: SchoolUser = {
  id: TARGET_ID,
  firstName: 'José María',
  lastName: 'García-López',
  email: 'jose.garcia@example.com',
  role: 'MEMBER',
  status: 'ACTIVE',
  passwordResetPending: false,
  defaultClass: { id: CLASS_ID, name: 'A', courseName: '1º Primaria' },
  createdAt: new Date('2026-10-07T09:30:00Z'),
};
const UPDATED_BODY = { ...UPDATED, createdAt: '2026-10-07T09:30:00.000Z' };

function identityWith(role: UserRole) {
  return { userId: ACTOR_ID, schoolId: SCHOOL_ID, role, sessionId: 'session-1' };
}

describe('PUT /api/users/{id}/default-class', () => {
  let authenticate: Mock<AppDependencies['authenticateRequest']['execute']>;
  let setDefaultClass: Mock<AppDependencies['setUserDefaultClass']['execute']>;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    authenticate = vi
      .fn<AppDependencies['authenticateRequest']['execute']>()
      .mockResolvedValue(identityWith('ADMIN'));
    setDefaultClass = vi
      .fn<AppDependencies['setUserDefaultClass']['execute']>()
      .mockResolvedValue(UPDATED);
    app = createApp({
      ...defaultDependencies,
      authenticateRequest: { execute: authenticate },
      setUserDefaultClass: { execute: setDefaultClass },
      databasePing: { ping: () => Promise.resolve(true) },
      logger: createLogger('silent'),
    });
  });

  const bearer = { Authorization: `Bearer ${ACCESS_TOKEN}` };
  const send = (id: string, body: unknown = { classId: CLASS_ID }) =>
    request(app)
      .put(`/api/users/${id}/default-class`)
      .set(bearer)
      .send(body as object);

  it('responds 200 with the updated user, ISO dates and no cache', async () => {
    const response = await send(TARGET_ID);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: UPDATED_BODY });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('passes the school and the actor of the identity, the user of the path and the class of the body', async () => {
    await send(TARGET_ID, { classId: CLASS_ID, schoolId: 'other', actorId: 'x' });

    expect(setDefaultClass).toHaveBeenCalledExactlyOnceWith({
      schoolId: SCHOOL_ID,
      actorId: ACTOR_ID,
      userId: TARGET_ID,
      classId: CLASS_ID,
    });
  });

  it('removes the class with null', async () => {
    await send(TARGET_ID, { classId: null });

    expect(setDefaultClass).toHaveBeenCalledWith(expect.objectContaining({ classId: null }));
  });

  it('answers 401 without a valid session', async () => {
    authenticate.mockRejectedValue(new InvalidSession('MISSING'));

    const response = await request(app)
      .put(`/api/users/${TARGET_ID}/default-class`)
      .send({ classId: CLASS_ID });

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ error: { code: 'INVALID_SESSION' } });
    expect(setDefaultClass).not.toHaveBeenCalled();
  });

  it('answers 403 FORBIDDEN to a member, even with an invalid id and body, without calling the use case', async () => {
    authenticate.mockResolvedValue(identityWith('MEMBER'));

    const response = await send('no-es-un-uuid', {});

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
    expect(setDefaultClass).not.toHaveBeenCalled();
  });

  it('answers 404 NOT_FOUND to an id that is not a UUID, before reading the body', async () => {
    const response = await send('no-es-un-uuid', {});

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
    expect(setDefaultClass).not.toHaveBeenCalled();
  });

  it('answers 404 NOT_FOUND when the use case does not find the user', async () => {
    setDefaultClass.mockRejectedValue(new UserNotFound());

    const response = await send(TARGET_ID);

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it.each([
    [{}, 'REQUIRED'],
    [{ classId: 'no-es-un-uuid' }, 'INVALID_FORMAT'],
  ])('answers 400 VALIDATION_ERROR to the body %j with %s in classId', async (body, code) => {
    const response = await send(TARGET_ID, body);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR', details: [{ field: 'classId', code }] },
    });
    expect(setDefaultClass).not.toHaveBeenCalled();
  });

  it('answers 400 with NOT_FOUND in classId when the class does not exist', async () => {
    setDefaultClass.mockRejectedValue(
      new ValidationError([{ field: 'classId', code: 'NOT_FOUND' }]),
    );

    const response = await send(TARGET_ID);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR', details: [{ field: 'classId', code: 'NOT_FOUND' }] },
    });
  });

  it('answers 503 when the database is not available', async () => {
    setDefaultClass.mockRejectedValue(new DatabaseUnavailable(new Error('down')));

    const response = await send(TARGET_ID);

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ error: { code: 'DATABASE_UNAVAILABLE' } });
  });
});
