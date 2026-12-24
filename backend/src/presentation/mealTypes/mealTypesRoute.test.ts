import request from 'supertest';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { AuthenticatedUser } from '../../application/authentication/authenticateRequest.js';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import { ValidationError } from '../../application/validationError.js';
import type { MealType } from '../../domain/mealType/mealType.js';
import {
  MealTypeAlreadyExists,
  MealTypeColorInUse,
  MealTypeLimitReached,
  MealTypeNotFound,
} from '../../domain/mealType/mealTypeErrors.js';
import { InvalidSession } from '../../domain/session/sessionErrors.js';
import type { UserRole } from '../../domain/user/user.js';
import { createApp, type AppDependencies } from '../../app.js';
import { createLogger } from '../../infrastructure/logger.js';
import { defaultDependencies } from '../../../test/support/appDoubles.js';

const ACCESS_TOKEN = 'header.payload.signature';
const SCHOOL_ID = 'school-1';

const MEAL_TYPE: MealType = {
  id: '0192f5a0-0000-7000-8000-0000000000f1',
  name: 'Sin gluten',
  color: 'blue',
  isDefault: false,
  createdAt: new Date('2026-12-19T09:30:00Z'),
};

/** El tipo de comida tal como lo serializa la API: la fecha en ISO 8601. */
const MEAL_TYPE_JSON = { ...MEAL_TYPE, createdAt: '2026-12-19T09:30:00.000Z' };

function identityWith(role: UserRole): AuthenticatedUser {
  return { userId: 'user-1', schoolId: SCHOOL_ID, role, sessionId: 'session-1' };
}

describe('meal types routes', () => {
  let authenticate: Mock<AppDependencies['authenticateRequest']['execute']>;
  let createMealType: Mock<AppDependencies['createMealType']['execute']>;
  let listMealTypes: Mock<AppDependencies['listMealTypes']['execute']>;
  let updateMealType: Mock<AppDependencies['updateMealType']['execute']>;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    authenticate = vi
      .fn<AppDependencies['authenticateRequest']['execute']>()
      .mockResolvedValue(identityWith('ADMIN'));
    createMealType = vi
      .fn<AppDependencies['createMealType']['execute']>()
      .mockResolvedValue(MEAL_TYPE);
    listMealTypes = vi
      .fn<AppDependencies['listMealTypes']['execute']>()
      .mockResolvedValue([MEAL_TYPE]);
    updateMealType = vi
      .fn<AppDependencies['updateMealType']['execute']>()
      .mockResolvedValue({ ...MEAL_TYPE, color: 'orange' });
    app = createApp({
      ...defaultDependencies,
      authenticateRequest: { execute: authenticate },
      createMealType: { execute: createMealType },
      listMealTypes: { execute: listMealTypes },
      updateMealType: { execute: updateMealType },
      databasePing: { ping: () => Promise.resolve(true) },
      logger: createLogger('silent'),
    });
  });

  const authorizedPost = (body: string | object = { name: 'Sin gluten' }) =>
    request(app).post('/api/meal-types').set('Authorization', `Bearer ${ACCESS_TOKEN}`).send(body);
  const authorizedGet = () =>
    request(app).get('/api/meal-types').set('Authorization', `Bearer ${ACCESS_TOKEN}`);

  describe('POST /api/meal-types', () => {
    it('responds 201 with the meal type, never cached', async () => {
      const response = await authorizedPost();

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ success: true, data: { mealType: MEAL_TYPE_JSON } });
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it('passes the body, the school and the author of the identity to the use case', async () => {
      await authorizedPost({ name: 'Sin gluten' });

      expect(createMealType).toHaveBeenCalledExactlyOnceWith({
        schoolId: SCHOOL_ID,
        actorId: 'user-1',
        body: { name: 'Sin gluten' },
      });
    });

    it('takes the school from the identity, not from the body or the query', async () => {
      await request(app)
        .post('/api/meal-types?schoolId=query-school')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send({ name: 'Halal', schoolId: 'body-school' });

      expect(createMealType).toHaveBeenCalledWith(expect.objectContaining({ schoolId: SCHOOL_ID }));
    });

    it('does not require the Origin header', async () => {
      expect((await authorizedPost()).status).toBe(201);
    });

    it('responds 403 FORBIDDEN to a MEMBER, without reaching the use case, even with a body that is not valid', async () => {
      authenticate.mockResolvedValue(identityWith('MEMBER'));

      const response = await authorizedPost({ name: '' });

      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ success: false, error: { code: 'FORBIDDEN' } });
      expect(createMealType).not.toHaveBeenCalled();
    });

    it('responds 400 VALIDATION_ERROR with the invalid field', async () => {
      createMealType.mockRejectedValue(
        new ValidationError([{ field: 'name', code: 'INVALID_LENGTH' }]),
      );

      const response = await authorizedPost({ name: 'a'.repeat(101) });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          details: [{ field: 'name', code: 'INVALID_LENGTH' }],
        },
      });
    });

    it('responds 409 MEAL_TYPE_ALREADY_EXISTS for a name already in the school', async () => {
      createMealType.mockRejectedValue(new MealTypeAlreadyExists());

      const response = await authorizedPost();

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'MEAL_TYPE_ALREADY_EXISTS',
          message: 'Ya existe un tipo de comida con ese nombre en el colegio',
        },
      });
    });

    it('responds 400 INVALID_JSON to a body that is not JSON, without reaching the use case', async () => {
      const response = await request(app)
        .post('/api/meal-types')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'application/json')
        .send('{"name":');

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'INVALID_JSON' } });
      expect(createMealType).not.toHaveBeenCalled();
    });

    it('responds 503 DATABASE_UNAVAILABLE when the database does not respond', async () => {
      createMealType.mockRejectedValue(new DatabaseUnavailable(new Error('connection refused')));

      const response = await authorizedPost();

      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({ error: { code: 'DATABASE_UNAVAILABLE' } });
    });

    it('responds 401 with WWW-Authenticate: Bearer and does nothing without a token', async () => {
      const response = await request(app).post('/api/meal-types').send({ name: 'Halal' });

      expect(response.status).toBe(401);
      expect(response.headers['www-authenticate']).toBe('Bearer');
      expect(createMealType).not.toHaveBeenCalled();
    });

    it('responds 401, not 403, when the session is not valid', async () => {
      authenticate.mockRejectedValue(new InvalidSession('SESSION_REVOKED'));

      expect((await authorizedPost()).status).toBe(401);
      expect(createMealType).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/meal-types with a full school', () => {
    it('responds 409 MEAL_TYPE_LIMIT_REACHED when the school has a type per color', async () => {
      createMealType.mockRejectedValue(new MealTypeLimitReached());

      const response = await authorizedPost();

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'MEAL_TYPE_LIMIT_REACHED',
          message: 'El colegio ya tiene el máximo de 12 tipos de comida, uno por color',
        },
      });
    });
  });

  describe('PATCH /api/meal-types/{id}', () => {
    const ID = MEAL_TYPE.id;
    const authorizedPatch = (id: string = ID, body: string | object = { color: 'orange' }) =>
      request(app)
        .patch(`/api/meal-types/${id}`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send(body);

    it('responds 200 with the meal type and its new color, never cached', async () => {
      const response = await authorizedPatch();

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        data: { mealType: { ...MEAL_TYPE_JSON, color: 'orange' } },
      });
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it('passes the school and the author of the identity, the id of the route and the body to the use case', async () => {
      await authorizedPatch(ID, { color: 'orange' });

      expect(updateMealType).toHaveBeenCalledExactlyOnceWith({
        schoolId: SCHOOL_ID,
        actorId: 'user-1',
        id: ID,
        body: { color: 'orange' },
      });
    });

    it('passes isDefault, alone or with the color, to the use case', async () => {
      await authorizedPatch(ID, { isDefault: true });
      await authorizedPatch(ID, { color: 'orange', isDefault: false });

      expect(updateMealType.mock.calls.map(([input]) => input.body)).toEqual([
        { isDefault: true },
        { color: 'orange', isDefault: false },
      ]);
    });

    it('takes the school from the identity, not from the body or the query', async () => {
      await request(app)
        .patch(`/api/meal-types/${ID}?schoolId=query-school`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .send({ color: 'orange', schoolId: 'body-school' });

      expect(updateMealType).toHaveBeenCalledWith(expect.objectContaining({ schoolId: SCHOOL_ID }));
    });

    it('does not require the Origin header', async () => {
      expect((await authorizedPatch()).status).toBe(200);
    });

    it('responds 403 FORBIDDEN to a MEMBER before looking at the id or the body', async () => {
      authenticate.mockResolvedValue(identityWith('MEMBER'));

      const response = await authorizedPatch('not-a-uuid', { color: 'magenta' });

      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ success: false, error: { code: 'FORBIDDEN' } });
      expect(updateMealType).not.toHaveBeenCalled();
    });

    it('responds 404 NOT_FOUND to an id that is not a UUID, without reaching the use case', async () => {
      const response = await authorizedPatch('not-a-uuid', { color: 'magenta' });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        success: false,
        error: { code: 'NOT_FOUND', message: 'El tipo de comida no existe' },
      });
      expect(updateMealType).not.toHaveBeenCalled();
    });

    it('responds 404 NOT_FOUND to a type that is not in the school', async () => {
      updateMealType.mockRejectedValue(new MealTypeNotFound());

      const response = await authorizedPatch();

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
    });

    it('responds 400 VALIDATION_ERROR with the invalid color', async () => {
      updateMealType.mockRejectedValue(
        new ValidationError([{ field: 'color', code: 'INVALID_FORMAT' }]),
      );

      const response = await authorizedPatch(ID, { color: 'magenta' });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          details: [{ field: 'color', code: 'INVALID_FORMAT' }],
        },
      });
    });

    it('responds 409 MEAL_TYPE_COLOR_IN_USE when another type of the school has the color', async () => {
      updateMealType.mockRejectedValue(new MealTypeColorInUse());

      const response = await authorizedPatch();

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'MEAL_TYPE_COLOR_IN_USE',
          message: 'Otro tipo de comida del colegio ya usa ese color',
        },
      });
    });

    it('responds 400 INVALID_JSON to a body that is not JSON, without reaching the use case', async () => {
      const response = await request(app)
        .patch(`/api/meal-types/${ID}`)
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`)
        .set('Content-Type', 'application/json')
        .send('{"color":');

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'INVALID_JSON' } });
      expect(updateMealType).not.toHaveBeenCalled();
    });

    it('responds 503 DATABASE_UNAVAILABLE when the database does not respond', async () => {
      updateMealType.mockRejectedValue(new DatabaseUnavailable(new Error('connection refused')));

      const response = await authorizedPatch();

      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({ error: { code: 'DATABASE_UNAVAILABLE' } });
    });

    it('responds 401 with WWW-Authenticate: Bearer and does nothing without a token', async () => {
      const response = await request(app).patch(`/api/meal-types/${ID}`).send({ color: 'orange' });

      expect(response.status).toBe(401);
      expect(response.headers['www-authenticate']).toBe('Bearer');
      expect(updateMealType).not.toHaveBeenCalled();
    });

    it('responds 401, not 403, when the session is not valid', async () => {
      authenticate.mockRejectedValue(new InvalidSession('SESSION_REVOKED'));

      expect((await authorizedPatch()).status).toBe(401);
      expect(updateMealType).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/meal-types', () => {
    it('responds 200 with the meal types of the school, never cached', async () => {
      const response = await authorizedGet();

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ success: true, data: { mealTypes: [MEAL_TYPE_JSON] } });
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it('reads the meal types of the school of the identity, not the one in the query', async () => {
      await request(app)
        .get('/api/meal-types?schoolId=query-school')
        .set('Authorization', `Bearer ${ACCESS_TOKEN}`);

      expect(listMealTypes).toHaveBeenCalledExactlyOnceWith({ schoolId: SCHOOL_ID });
    });

    it('responds 200 with an empty list when the school has none', async () => {
      listMealTypes.mockResolvedValue([]);

      const response = await authorizedGet();

      expect(response.body).toEqual({ success: true, data: { mealTypes: [] } });
    });

    it('responds 200 to a MEMBER too, with the meal types of their school', async () => {
      authenticate.mockResolvedValue(identityWith('MEMBER'));
      listMealTypes.mockResolvedValue([]);

      const response = await authorizedGet();

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ success: true, data: { mealTypes: [] } });
      expect(listMealTypes).toHaveBeenCalledExactlyOnceWith({ schoolId: SCHOOL_ID });
    });

    it('responds 503 DATABASE_UNAVAILABLE when the database does not respond', async () => {
      listMealTypes.mockRejectedValue(new DatabaseUnavailable(new Error('connection refused')));

      const response = await authorizedGet();

      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({ error: { code: 'DATABASE_UNAVAILABLE' } });
    });

    it('responds 401 without a token and does not read the meal types', async () => {
      const response = await request(app).get('/api/meal-types');

      expect(response.status).toBe(401);
      expect(listMealTypes).not.toHaveBeenCalled();
    });
  });
});
