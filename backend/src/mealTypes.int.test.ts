import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TEST_APP_ORIGIN } from '../test/support/appDoubles.js';
import { realApp } from '../test/support/realApp.js';
import { testPrisma } from '../test/support/testPrisma.js';

const PASSWORD = 'Secreta123!';

type RealApp = ReturnType<typeof realApp>;
type App = RealApp['app'];

function cookieOf(response: request.Response): string {
  const [setCookie] = response.headers['set-cookie'] as unknown as string[];
  return (setCookie ?? '').split(';')[0] ?? '';
}

/** Registra un colegio con su administrador y devuelve su access token y el colegio. */
async function adminOf(app: App, schoolName: string, email: string) {
  const registered = await request(app)
    .post('/api/auth/register')
    .send({
      schoolName,
      municipalityCode: '46250',
      firstName: 'José María',
      lastName: 'García-López',
      email,
      password: PASSWORD,
      privacyPolicyAccepted: true,
      captcha: { version: 'v3', token: 'token-provisional' },
    });
  expect(registered.status).toBe(201);
  const data = (registered.body as { data: { school: { id: string } } }).data;
  const refreshed = await request(app)
    .post('/api/auth/refresh')
    .set('Origin', TEST_APP_ORIGIN)
    .set('Cookie', cookieOf(registered));
  expect(refreshed.status).toBe(200);
  const accessToken = (refreshed.body as { data: { session: { accessToken: string } } }).data
    .session.accessToken;
  return { accessToken, schoolId: data.school.id };
}

/** Crea un usuario `MEMBER` del colegio y devuelve su access token. */
async function memberOf(realApps: RealApp, schoolId: string) {
  const member = await testPrisma.user.create({
    data: {
      id: crypto.randomUUID(),
      schoolId,
      email: `miembro.${crypto.randomUUID()}@example.com`,
      passwordHash: '$2b$12$'.padEnd(60, 'x'),
      firstName: 'Miembro',
      lastName: 'Colegio',
      role: 'MEMBER',
      status: 'ACTIVE',
    },
  });
  const refresh = await testPrisma.refreshToken.create({
    data: {
      id: crypto.randomUUID(),
      userId: member.id,
      tokenHash: crypto.randomUUID().replaceAll('-', '').padEnd(64, '0'),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  return realApps.tokenIssuer.issueAccessToken({
    userId: member.id,
    schoolId,
    role: 'MEMBER',
    sessionId: refresh.id,
  });
}

const createMealType = (app: App, accessToken: string, body: unknown) =>
  request(app)
    .post('/api/meal-types')
    .set('Authorization', `Bearer ${accessToken}`)
    .send(body as object);

const listMealTypes = (app: App, accessToken: string) =>
  request(app).get('/api/meal-types').set('Authorization', `Bearer ${accessToken}`);

interface MealTypeBody {
  id: string;
  name: string;
  createdAt: string;
}

const mealTypeOf = (response: request.Response) =>
  (response.body as { data: { mealType: MealTypeBody } }).data.mealType;
const namesOf = (response: request.Response) =>
  (response.body as { data: { mealTypes: MealTypeBody[] } }).data.mealTypes.map(({ name }) => name);
const errorOf = (response: request.Response) =>
  (response.body as { error: { code: string; details?: { field: string; code: string }[] } }).error;

describe('meal types against the test database', () => {
  it('starts empty and lists what the administrator adds, in the order of Spanish', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');

    expect(namesOf(await listMealTypes(app, accessToken))).toEqual([]);

    for (const name of ['Vegetariana', 'Ñoquis', 'halal', 'Normal', 'Árabe', 'Sin gluten']) {
      expect((await createMealType(app, accessToken, { name })).status).toBe(201);
    }

    const listed = await listMealTypes(app, accessToken);
    expect(listed.status).toBe(200);
    expect(listed.headers['cache-control']).toBe('no-store');
    expect(namesOf(listed)).toEqual([
      'Árabe',
      'halal',
      'Normal',
      'Ñoquis',
      'Sin gluten',
      'Vegetariana',
    ]);
  });

  it('saves and returns the clean name, with a generated id and the creation date', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');

    const response = await createMealType(app, accessToken, { name: '  Sin \t  gluten ' });

    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(mealTypeOf(response)).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: 'Sin gluten',
      createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    const stored = await testPrisma.mealType.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ name: 'Sin gluten', normalizedName: 'sin gluten' });
  });

  it.each(['vegetariana ', 'VEGETARIANA', ' Vegetariana', 'vegetariana'])(
    'rejects %j as a duplicate of «Vegetariana» with 409 and creates nothing else',
    async (name) => {
      const { app } = realApp();
      const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');
      await createMealType(app, accessToken, { name: 'Vegetariana' });

      const response = await createMealType(app, accessToken, { name });

      expect(response.status).toBe(409);
      expect(errorOf(response).code).toBe('MEAL_TYPE_ALREADY_EXISTS');
      expect(namesOf(await listMealTypes(app, accessToken))).toEqual(['Vegetariana']);
    },
  );

  it('treats a name that differs only in an accent as a different one', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    await createMealType(app, accessToken, { name: 'Vegetariana' });

    const response = await createMealType(app, accessToken, { name: 'Vegetaríana' });

    expect(response.status).toBe(201);
    expect(namesOf(await listMealTypes(app, accessToken))).toHaveLength(2);
  });

  it('answers 409 to one of two equal names that arrive at the same time', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');

    const responses = await Promise.all([
      createMealType(app, accessToken, { name: 'Halal' }),
      createMealType(app, accessToken, { name: 'halal' }),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await testPrisma.mealType.count()).toBe(1);
  });

  it.each([
    ['empty', { name: '' }, 'REQUIRED'],
    ['only spaces', { name: '   ' }, 'REQUIRED'],
    ['missing', {}, 'REQUIRED'],
    ['101 characters', { name: 'a'.repeat(101) }, 'INVALID_LENGTH'],
    ['a control character', { name: 'Sin\u0007gluten' }, 'INVALID_CHARACTERS'],
    ['not a text', { name: 5 }, 'INVALID_FORMAT'],
  ])(
    'answers 400 with the field to a name that is %s and creates nothing',
    async (_label, body, code) => {
      const { app } = realApp();
      const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');

      const response = await createMealType(app, accessToken, body);

      expect(response.status).toBe(400);
      expect(errorOf(response)).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field: 'name', code }],
      });
      expect(await testPrisma.mealType.count()).toBe(0);
    },
  );

  it('accepts a name of exactly 100 characters and names with brackets and commas', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');

    for (const name of [
      'a'.repeat(100),
      'Menú sin frutos secos (alergia)',
      'Sin lactosa, sin huevo',
    ]) {
      expect((await createMealType(app, accessToken, { name })).status).toBe(201);
    }
  });

  it('isolates each school: it only sees its own and the same name can exist in both', async () => {
    const { app } = realApp();
    const first = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    const second = await adminOf(app, 'CEIP Dos', 'dos@example.com');
    await createMealType(app, first.accessToken, { name: 'Halal' });
    await createMealType(app, second.accessToken, { name: 'Vegetariana' });

    expect(namesOf(await listMealTypes(app, first.accessToken))).toEqual(['Halal']);
    expect(namesOf(await listMealTypes(app, second.accessToken))).toEqual(['Vegetariana']);
    expect((await createMealType(app, second.accessToken, { name: 'Halal' })).status).toBe(201);
  });

  it('takes the school from the session even when the body names another one', async () => {
    const { app } = realApp();
    const first = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    const second = await adminOf(app, 'CEIP Dos', 'dos@example.com');

    const response = await createMealType(app, first.accessToken, {
      name: 'Halal',
      schoolId: second.schoolId,
    });

    expect(response.status).toBe(201);
    expect(await testPrisma.mealType.count({ where: { schoolId: first.schoolId } })).toBe(1);
    expect(await testPrisma.mealType.count({ where: { schoolId: second.schoolId } })).toBe(0);
  });

  it('answers 403 to a MEMBER in both operations and changes nothing', async () => {
    const realApps = realApp();
    const { app } = realApps;
    const { accessToken, schoolId } = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    await createMealType(app, accessToken, { name: 'Halal' });
    const memberToken = await memberOf(realApps, schoolId);

    const read = await listMealTypes(app, memberToken);
    const write = await createMealType(app, memberToken, { name: 'Vegetariana' });

    expect(read.status).toBe(403);
    expect(errorOf(read).code).toBe('FORBIDDEN');
    expect(write.status).toBe(403);
    expect(errorOf(write).code).toBe('FORBIDDEN');
    expect(namesOf(await listMealTypes(app, accessToken))).toEqual(['Halal']);
  });

  it('answers 401 without a session in both operations', async () => {
    const { app } = realApp();

    expect((await request(app).get('/api/meal-types')).status).toBe(401);
    expect((await request(app).post('/api/meal-types').send({ name: 'Halal' })).status).toBe(401);
    expect(await testPrisma.mealType.count()).toBe(0);
  });

  it('logs the creation and the rejection with identifiers and nothing else personal', async () => {
    const { app, logOutput } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');

    await createMealType(app, accessToken, { name: 'Vegetariana' });
    await createMealType(app, accessToken, { name: 'vegetariana' });

    const log = logOutput();
    expect(log).toContain('MEAL_TYPE_CREATED');
    expect(log).toContain('MEAL_TYPE_CREATION_REJECTED');
    expect(log).toContain('duplicate_name');
    expect(log).not.toContain('uno@example.com');
    expect(log).not.toContain(PASSWORD);
    expect(log).not.toContain('García-López');
  });
});
