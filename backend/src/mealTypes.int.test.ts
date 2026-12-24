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

const changeColor = (app: App, accessToken: string, id: string, body: unknown) =>
  request(app)
    .patch(`/api/meal-types/${id}`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send(body as object);

interface MealTypeBody {
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  createdAt: string;
}

const mealTypeOf = (response: request.Response) =>
  (response.body as { data: { mealType: MealTypeBody } }).data.mealType;
const namesOf = (response: request.Response) =>
  (response.body as { data: { mealTypes: MealTypeBody[] } }).data.mealTypes.map(({ name }) => name);
const colorsOf = (response: request.Response) =>
  (response.body as { data: { mealTypes: MealTypeBody[] } }).data.mealTypes
    .map(({ name, color }) => [name, color] as const)
    .sort(([first], [second]) => (first < second ? -1 : 1));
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
      color: 'blue',
      isDefault: false,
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

  it('lets a MEMBER read the meal types of their school but not create one', async () => {
    const realApps = realApp();
    const { app } = realApps;
    const { accessToken, schoolId } = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    await createMealType(app, accessToken, { name: 'Halal' });
    const memberToken = await memberOf(realApps, schoolId);

    const read = await listMealTypes(app, memberToken);
    const write = await createMealType(app, memberToken, { name: 'Vegetariana' });

    expect(read.status).toBe(200);
    expect(namesOf(read)).toEqual(['Halal']);
    expect(write.status).toBe(403);
    expect(errorOf(write).code).toBe('FORBIDDEN');
    expect(namesOf(await listMealTypes(app, accessToken))).toEqual(['Halal']);
  });

  it('does not show a MEMBER the meal types of another school', async () => {
    const realApps = realApp();
    const { app } = realApps;
    const first = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    const second = await adminOf(app, 'CEIP Dos', 'dos@example.com');
    await createMealType(app, second.accessToken, { name: 'Halal' });
    const memberToken = await memberOf(realApps, first.schoolId);

    const read = await listMealTypes(app, memberToken);

    expect(read.status).toBe(200);
    expect(namesOf(read)).toEqual([]);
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

/** Da de alta `count` tipos («Tipo 01»…) y devuelve sus respuestas, de uno en uno para que el color sea el del orden. */
async function createMany(app: App, accessToken: string, count: number) {
  const created: MealTypeBody[] = [];
  for (let index = 1; index <= count; index += 1) {
    const response = await createMealType(app, accessToken, {
      name: `Tipo ${String(index).padStart(2, '0')}`,
    });
    expect(response.status).toBe(201);
    created.push(mealTypeOf(response));
  }
  return created;
}

describe('colors of the meal types against the test database', () => {
  it('assigns the first free color of the palette to each new type, in order', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');

    const created = await createMany(app, accessToken, 3);

    expect(created.map(({ color }) => color)).toEqual(['blue', 'indigo', 'purple']);
    expect(colorsOf(await listMealTypes(app, accessToken))).toEqual([
      ['Tipo 01', 'blue'],
      ['Tipo 02', 'indigo'],
      ['Tipo 03', 'purple'],
    ]);
  });

  it('reuses the gap that a color change leaves', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    const [first] = await createMany(app, accessToken, 3);
    await changeColor(app, accessToken, (first as MealTypeBody).id, { color: 'orange' });

    const response = await createMealType(app, accessToken, { name: 'Nuevo' });

    expect(mealTypeOf(response).color).toBe('blue');
  });

  it('ignores a color sent in the creation body', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');

    const response = await createMealType(app, accessToken, { name: 'Halal', color: 'red' });

    expect(mealTypeOf(response).color).toBe('blue');
  });

  it('starts the palette again in every school', async () => {
    const { app } = realApp();
    const first = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    const second = await adminOf(app, 'CEIP Dos', 'dos@example.com');
    await createMealType(app, first.accessToken, { name: 'Halal' });

    const response = await createMealType(app, second.accessToken, { name: 'Vegetariana' });

    expect(mealTypeOf(response).color).toBe('blue');
  });

  it('answers 409 MEAL_TYPE_LIMIT_REACHED to the thirteenth type and creates nothing', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    const created = await createMany(app, accessToken, 12);
    expect(new Set(created.map(({ color }) => color)).size).toBe(12);

    const response = await createMealType(app, accessToken, { name: 'Kosher' });

    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('MEAL_TYPE_LIMIT_REACHED');
    expect(await testPrisma.mealType.count()).toBe(12);
  });

  it('answers MEAL_TYPE_ALREADY_EXISTS, not the limit, to a repeated name when the school is full', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    await createMany(app, accessToken, 12);

    const response = await createMealType(app, accessToken, { name: 'tipo 03' });

    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('MEAL_TYPE_ALREADY_EXISTS');
  });

  it('gives two different colors to two creations at the same time when two are free', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    await createMany(app, accessToken, 10);

    const responses = await Promise.all([
      createMealType(app, accessToken, { name: 'Kosher' }),
      createMealType(app, accessToken, { name: 'Halal' }),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([201, 201]);
    expect(responses.map((response) => mealTypeOf(response).color).sort()).toEqual([
      'brown',
      'gray',
    ]);
  });

  it('answers 201 and 409 MEAL_TYPE_LIMIT_REACHED to two creations at the same time when one color is left', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');
    await createMany(app, accessToken, 11);

    const responses = await Promise.all([
      createMealType(app, accessToken, { name: 'Kosher' }),
      createMealType(app, accessToken, { name: 'Halal' }),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    const rejected = responses.find(({ status }) => status === 409);
    expect(errorOf(rejected as request.Response).code).toBe('MEAL_TYPE_LIMIT_REACHED');
    expect(await testPrisma.mealType.count()).toBe(12);
  });
});

describe('changing the color of a meal type against the test database', () => {
  async function schoolWith(count: number) {
    const realApps = realApp();
    const admin = await adminOf(realApps.app, 'CEIP Uno', 'uno@example.com');
    const created = await createMany(realApps.app, admin.accessToken, count);
    return { ...realApps, ...admin, created };
  }

  it('changes the color, answers the type and shows it in the list', async () => {
    const { app, accessToken, created } = await schoolWith(2);
    const [halal] = created as [MealTypeBody, MealTypeBody];

    const response = await changeColor(app, accessToken, halal.id, { color: 'orange' });

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(mealTypeOf(response)).toEqual({ ...halal, color: 'orange' });
    expect(colorsOf(await listMealTypes(app, accessToken))).toEqual([
      ['Tipo 01', 'orange'],
      ['Tipo 02', 'indigo'],
    ]);
  });

  it('accepts the color the type already has', async () => {
    const { app, accessToken, created } = await schoolWith(1);
    const [halal] = created as [MealTypeBody];

    const response = await changeColor(app, accessToken, halal.id, { color: 'blue' });

    expect(response.status).toBe(200);
    expect(mealTypeOf(response).color).toBe('blue');
  });

  it('answers 409 MEAL_TYPE_COLOR_IN_USE when another type of the school has the color', async () => {
    const { app, accessToken, created } = await schoolWith(2);
    const [halal] = created as [MealTypeBody, MealTypeBody];

    const response = await changeColor(app, accessToken, halal.id, { color: 'indigo' });

    expect(response.status).toBe(409);
    expect(errorOf(response).code).toBe('MEAL_TYPE_COLOR_IN_USE');
    expect(colorsOf(await listMealTypes(app, accessToken))).toEqual([
      ['Tipo 01', 'blue'],
      ['Tipo 02', 'indigo'],
    ]);
  });

  it('accepts a color that another school uses', async () => {
    const { app, accessToken, created } = await schoolWith(1);
    const other = await adminOf(app, 'CEIP Dos', 'dos@example.com');
    await createMealType(app, other.accessToken, { name: 'Vegetariana' });
    const [halal] = created as [MealTypeBody];

    const response = await changeColor(app, accessToken, halal.id, { color: 'blue' });

    expect(response.status).toBe(200);
  });

  it('lets only one of two changes to the same color at the same time win', async () => {
    const { app, accessToken, created } = await schoolWith(2);
    const [first, second] = created as [MealTypeBody, MealTypeBody];

    const responses = await Promise.all([
      changeColor(app, accessToken, first.id, { color: 'orange' }),
      changeColor(app, accessToken, second.id, { color: 'orange' }),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await testPrisma.mealType.count({ where: { color: 'orange' } })).toBe(1);
  });

  it.each([
    ['a color outside the palette', { color: 'magenta' }, 'INVALID_FORMAT'],
    ['a color that is not a text', { color: 3 }, 'INVALID_FORMAT'],
    ['a missing color', {}, 'REQUIRED'],
    ['a null color', { color: null }, 'REQUIRED'],
  ])('answers 400 with the field to %s and changes nothing', async (_label, body, code) => {
    const { app, accessToken, created } = await schoolWith(1);
    const [halal] = created as [MealTypeBody];

    const response = await changeColor(app, accessToken, halal.id, body);

    expect(response.status).toBe(400);
    expect(errorOf(response)).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ field: 'color', code }],
    });
    expect(colorsOf(await listMealTypes(app, accessToken))).toEqual([['Tipo 01', 'blue']]);
  });

  it('ignores the other properties of the body: the name does not change', async () => {
    const { app, accessToken, created } = await schoolWith(1);
    const [halal] = created as [MealTypeBody];

    const response = await changeColor(app, accessToken, halal.id, {
      color: 'orange',
      name: 'Otro nombre',
    });

    expect(response.status).toBe(200);
    expect(mealTypeOf(response)).toMatchObject({ name: 'Tipo 01', color: 'orange' });
  });

  it('answers the same 404 to an unknown id, an id of another school and an id that is not a UUID', async () => {
    const { app, accessToken, created } = await schoolWith(1);
    const other = await adminOf(app, 'CEIP Dos', 'dos@example.com');
    const foreign = mealTypeOf(await createMealType(app, other.accessToken, { name: 'Halal' }));
    const [halal] = created as [MealTypeBody];

    const responses = [
      await changeColor(app, accessToken, crypto.randomUUID(), { color: 'orange' }),
      await changeColor(app, accessToken, foreign.id, { color: 'orange' }),
      await changeColor(app, accessToken, 'not-a-uuid', { color: 'orange' }),
    ];

    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual(responses[0]?.body);
      expect(errorOf(response).code).toBe('NOT_FOUND');
    }
    expect(colorsOf(await listMealTypes(app, accessToken))).toEqual([[halal.name, 'blue']]);
    expect(colorsOf(await listMealTypes(app, other.accessToken))).toEqual([['Halal', 'blue']]);
  });

  it('answers 403 to a MEMBER before looking at the id or the body, and changes nothing', async () => {
    const school = await schoolWith(1);
    const { app, accessToken, created } = school;
    const memberToken = await memberOf(school, school.schoolId);
    const [halal] = created as [MealTypeBody];

    const known = await changeColor(app, memberToken, halal.id, { color: 'orange' });
    const malformed = await changeColor(app, memberToken, 'not-a-uuid', { color: 'magenta' });

    expect(known.status).toBe(403);
    expect(errorOf(known).code).toBe('FORBIDDEN');
    expect(malformed.status).toBe(403);
    expect(colorsOf(await listMealTypes(app, accessToken))).toEqual([['Tipo 01', 'blue']]);
  });

  it('answers 401 without a session', async () => {
    const { app, created } = await schoolWith(1);
    const [halal] = created as [MealTypeBody];

    const response = await request(app)
      .patch(`/api/meal-types/${halal.id}`)
      .send({ color: 'orange' });

    expect(response.status).toBe(401);
    expect(await testPrisma.mealType.count({ where: { color: 'orange' } })).toBe(0);
  });

  it('logs the change with the id and both colors, and the rejection, without student data', async () => {
    const { app, logOutput, accessToken, created } = await schoolWith(2);
    const [first] = created as [MealTypeBody, MealTypeBody];

    await changeColor(app, accessToken, first.id, { color: 'orange' });
    await changeColor(app, accessToken, first.id, { color: 'indigo' });

    const log = logOutput();
    expect(log).toContain('MEAL_TYPE_COLOR_CHANGED');
    expect(log).toContain('"previous_color":"blue"');
    expect(log).toContain('"color":"orange"');
    expect(log).toContain('MEAL_TYPE_COLOR_CHANGE_REJECTED');
    expect(log).toContain('color_in_use');
    expect(log).not.toContain('uno@example.com');
    expect(log).not.toContain(PASSWORD);
  });
});

describe('the default meal type against the test database', () => {
  async function schoolWith(count: number) {
    const realApps = realApp();
    const admin = await adminOf(realApps.app, 'CEIP Uno', 'uno@example.com');
    const created = await createMany(realApps.app, admin.accessToken, count);
    return { ...realApps, ...admin, created };
  }

  const defaultsOf = (response: request.Response) =>
    (response.body as { data: { mealTypes: MealTypeBody[] } }).data.mealTypes
      .filter(({ isDefault }) => isDefault)
      .map(({ name }) => name);

  it('marks, moves and removes the default, and both roles read it', async () => {
    const school = await schoolWith(2);
    const { app, accessToken, created } = school;
    const [first, second] = created as [MealTypeBody, MealTypeBody];
    const memberToken = await memberOf(school, school.schoolId);

    const marked = await changeColor(app, accessToken, first.id, { isDefault: true });
    expect(marked.status).toBe(200);
    expect(mealTypeOf(marked)).toEqual({ ...first, isDefault: true });
    expect(defaultsOf(await listMealTypes(app, memberToken))).toEqual(['Tipo 01']);

    const moved = await changeColor(app, accessToken, second.id, { isDefault: true });
    expect(mealTypeOf(moved)).toEqual({ ...second, isDefault: true });
    expect(defaultsOf(await listMealTypes(app, accessToken))).toEqual(['Tipo 02']);

    const removed = await changeColor(app, accessToken, second.id, { isDefault: false });
    expect(mealTypeOf(removed)).toEqual({ ...second, isDefault: false });
    expect(defaultsOf(await listMealTypes(app, accessToken))).toEqual([]);
  });

  it('is idempotent and keeps the color and the name', async () => {
    const { app, accessToken, created } = await schoolWith(1);
    const [first] = created as [MealTypeBody];

    await changeColor(app, accessToken, first.id, { isDefault: true });
    const again = await changeColor(app, accessToken, first.id, { isDefault: true });

    expect(again.status).toBe(200);
    expect(mealTypeOf(again)).toEqual({ ...first, isDefault: true });
  });

  it('changes the color and the default together, or neither when the color is in use', async () => {
    const { app, accessToken, created } = await schoolWith(2);
    const [first, second] = created as [MealTypeBody, MealTypeBody];

    const together = await changeColor(app, accessToken, first.id, {
      color: 'orange',
      isDefault: true,
    });
    const inUse = await changeColor(app, accessToken, second.id, {
      color: 'orange',
      isDefault: true,
    });

    expect(mealTypeOf(together)).toMatchObject({ color: 'orange', isDefault: true });
    expect(inUse.status).toBe(409);
    expect(errorOf(inUse).code).toBe('MEAL_TYPE_COLOR_IN_USE');
    expect(defaultsOf(await listMealTypes(app, accessToken))).toEqual(['Tipo 01']);
  });

  it.each([['yes'], [1], [null]])(
    'answers 400 INVALID_FORMAT to isDefault %j',
    async (isDefault) => {
      const { app, accessToken, created } = await schoolWith(1);
      const [first] = created as [MealTypeBody];

      const response = await changeColor(app, accessToken, first.id, { isDefault });

      expect(response.status).toBe(400);
      expect(errorOf(response).details).toEqual([{ field: 'isDefault', code: 'INVALID_FORMAT' }]);
      expect(defaultsOf(await listMealTypes(app, accessToken))).toEqual([]);
    },
  );

  it('ignores isDefault in the creation and leaves a single default when two are marked at once', async () => {
    const { app, accessToken, created } = await schoolWith(2);
    const [first, second] = created as [MealTypeBody, MealTypeBody];

    const withFlag = await createMealType(app, accessToken, { name: 'Con marca', isDefault: true });
    const responses = await Promise.all([
      changeColor(app, accessToken, first.id, { isDefault: true }),
      changeColor(app, accessToken, second.id, { isDefault: true }),
    ]);

    expect(mealTypeOf(withFlag).isDefault).toBe(false);
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(defaultsOf(await listMealTypes(app, accessToken))).toHaveLength(1);
  });

  it('does not touch the default of another school and answers 404 for its id', async () => {
    const { app, accessToken, created } = await schoolWith(1);
    const other = await adminOf(app, 'CEIP Dos', 'dos@example.com');
    const [foreign] = await createMany(app, other.accessToken, 1);
    await changeColor(app, other.accessToken, (foreign as MealTypeBody).id, { isDefault: true });
    const [mine] = created as [MealTypeBody];

    await changeColor(app, accessToken, mine.id, { isDefault: true });
    const crossed = await changeColor(app, accessToken, (foreign as MealTypeBody).id, {
      isDefault: false,
    });

    expect(crossed.status).toBe(404);
    expect(defaultsOf(await listMealTypes(app, other.accessToken))).toEqual(['Tipo 01']);
  });

  it('answers 403 to a MEMBER and changes nothing', async () => {
    const school = await schoolWith(1);
    const { app, accessToken, created } = school;
    const memberToken = await memberOf(school, school.schoolId);
    const [first] = created as [MealTypeBody];

    const response = await changeColor(app, memberToken, first.id, { isDefault: true });

    expect(response.status).toBe(403);
    expect(defaultsOf(await listMealTypes(app, accessToken))).toEqual([]);
  });

  it('does not change the meal type of any student and logs only identifiers', async () => {
    const { app, logOutput, accessToken, schoolId, created } = await schoolWith(2);
    const [first, second] = created as [MealTypeBody, MealTypeBody];
    const course = await testPrisma.course.create({
      data: { id: crypto.randomUUID(), schoolId, name: '1º', normalizedName: '1º' },
    });
    const student = await testPrisma.student.create({
      data: {
        id: crypto.randomUUID(),
        schoolId,
        courseId: course.id,
        firstName: 'Ana',
        lastName: 'Gil',
        cafeteria: true,
        scholarship: false,
        mealTypeId: first.id,
      },
    });

    await changeColor(app, accessToken, first.id, { isDefault: true });
    await changeColor(app, accessToken, second.id, { isDefault: true });

    expect(
      (await testPrisma.student.findUniqueOrThrow({ where: { id: student.id } })).mealTypeId,
    ).toBe(first.id);
    const log = logOutput();
    expect(log).toContain('MEAL_TYPE_DEFAULT_CHANGED');
    expect(log).toContain(`"previous_default_id":"${first.id}"`);
    expect(log).not.toContain('Ana');
    expect(log).not.toContain(student.id);
  });
});
