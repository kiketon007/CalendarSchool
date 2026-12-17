import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { TEST_APP_ORIGIN } from '../test/support/appDoubles.js';
import { realApp } from '../test/support/realApp.js';
import { testPrisma } from '../test/support/testPrisma.js';
import { BcryptPasswordHasher } from './infrastructure/bcryptPasswordHasher.js';

const PASSWORD = 'Secreta123!';

type App = ReturnType<typeof realApp>['app'];

let passwordHash: string;

beforeAll(async () => {
  passwordHash = await new BcryptPasswordHasher().hash(PASSWORD);
});

function cookieOf(response: request.Response): string {
  const [setCookie] = response.headers['set-cookie'] as unknown as string[];
  return (setCookie ?? '').split(';')[0] ?? '';
}

async function register(app: App, schoolName: string, email: string) {
  const response = await request(app)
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
  expect(response.status).toBe(201);
  const data = (response.body as { data: { user: { id: string }; school: { id: string } } }).data;
  return { cookie: cookieOf(response), userId: data.user.id, schoolId: data.school.id };
}

async function createMember(schoolId: string, email: string) {
  const id = crypto.randomUUID();
  await testPrisma.user.create({
    data: {
      id,
      schoolId,
      email,
      passwordHash,
      firstName: 'Marta',
      lastName: 'Del colegio',
      role: 'MEMBER',
      status: 'ACTIVE',
    },
  });
  return id;
}

/** Crea un curso con las clases dadas y devuelve el id de cada una. */
async function createCourse(schoolId: string, name: string, classNames: string[]) {
  const classIds = classNames.map(() => crypto.randomUUID());
  const courseId = crypto.randomUUID();
  await testPrisma.course.create({
    data: {
      id: courseId,
      schoolId,
      name,
      normalizedName: name.toLowerCase(),
      classes: {
        create: classNames.map((className, index) => ({
          id: classIds[index] ?? crypto.randomUUID(),
          name: className,
          normalizedName: className.toLowerCase(),
        })),
      },
    },
  });
  return { courseId, classIds };
}

async function refreshOf(app: App, cookie: string) {
  const response = await request(app)
    .post('/api/auth/refresh')
    .set('Origin', TEST_APP_ORIGIN)
    .set('Cookie', cookie);
  expect(response.status).toBe(200);
  return response.body as {
    data: { session: { accessToken: string }; user: { defaultClassId: string | null } };
  };
}

async function startSession(app: App, email: string) {
  const login = await request(app)
    .post('/api/auth/login')
    .set('Origin', TEST_APP_ORIGIN)
    .send({ email, password: PASSWORD, captcha: { version: 'v3', token: 'e2e' } });
  expect(login.status).toBe(204);
  const cookie = cookieOf(login);
  return { cookie, accessToken: (await refreshOf(app, cookie)).data.session.accessToken };
}

const bearer = (accessToken: string) => ({ Authorization: `Bearer ${accessToken}` });

function setDefaultClass(app: App, accessToken: string, userId: string, classId: unknown) {
  return request(app)
    .put(`/api/users/${userId}/default-class`)
    .set(bearer(accessToken))
    .send({ classId });
}

async function listedDefaultClass(app: App, accessToken: string, userId: string) {
  const response = await request(app).get('/api/users').set(bearer(accessToken));
  const users = (response.body as { data: { id: string; defaultClass: unknown }[] }).data;
  return users.find((user) => user.id === userId)?.defaultClass;
}

const code = (response: request.Response) =>
  (response.body as { error: { code: string } }).error.code;

describe('default class of a user against the test database', () => {
  it('assigns the class and shows it in the list and in the session of the user', async () => {
    const { app } = realApp();
    const { cookie, schoolId } = await register(app, 'CEIP Uno', 'uno@example.com');
    const memberId = await createMember(schoolId, 'marta@example.com');
    const {
      classIds: [classA = ''],
    } = await createCourse(schoolId, '1º Primaria', ['A', 'B']);
    const adminToken = (await refreshOf(app, cookie)).data.session.accessToken;

    const response = await setDefaultClass(app, adminToken, memberId, classA);

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const expected = { id: classA, name: 'A', courseName: '1º Primaria' };
    expect(response.body).toMatchObject({ data: { id: memberId, defaultClass: expected } });
    expect(await listedDefaultClass(app, adminToken, memberId)).toEqual(expected);
    const member = await startSession(app, 'marta@example.com');
    expect((await refreshOf(app, member.cookie)).data.user.defaultClassId).toBe(classA);
  });

  it('applies to the administrator herself and removes the class with null', async () => {
    const { app } = realApp();
    const { cookie, schoolId, userId } = await register(app, 'CEIP Uno', 'uno@example.com');
    const {
      classIds: [classA = ''],
    } = await createCourse(schoolId, '1º Primaria', ['A']);
    const adminToken = (await refreshOf(app, cookie)).data.session.accessToken;

    await setDefaultClass(app, adminToken, userId, classA);
    expect((await refreshOf(app, cookie)).data.user.defaultClassId).toBe(classA);

    const removed = await setDefaultClass(app, adminToken, userId, null);

    expect(removed.status).toBe(200);
    expect(removed.body).toMatchObject({ data: { defaultClass: null } });
    expect((await refreshOf(app, cookie)).data.user.defaultClassId).toBeNull();
  });

  it('leaves the member without a default class when its class or its course is deleted', async () => {
    const { app } = realApp();
    const { cookie, schoolId } = await register(app, 'CEIP Uno', 'uno@example.com');
    const memberId = await createMember(schoolId, 'marta@example.com');
    const { courseId, classIds } = await createCourse(schoolId, '1º Primaria', ['A', 'B']);
    const adminToken = (await refreshOf(app, cookie)).data.session.accessToken;
    const member = await startSession(app, 'marta@example.com');

    await setDefaultClass(app, adminToken, memberId, classIds[0]);
    await testPrisma.schoolClass.delete({ where: { id: classIds[0] ?? '' } });
    expect(await listedDefaultClass(app, adminToken, memberId)).toBeNull();
    expect((await refreshOf(app, member.cookie)).data.user.defaultClassId).toBeNull();

    await setDefaultClass(app, adminToken, memberId, classIds[1]);
    const deleted = await request(app).delete(`/api/courses/${courseId}`).set(bearer(adminToken));
    expect(deleted.status).toBe(200);
    expect(await listedDefaultClass(app, adminToken, memberId)).toBeNull();
  });

  it('answers 403 to a member, who cannot change their own class or the one of another user', async () => {
    const { app } = realApp();
    const { schoolId, userId: adminId } = await register(app, 'CEIP Uno', 'uno@example.com');
    const memberId = await createMember(schoolId, 'marta@example.com');
    const {
      classIds: [classA = ''],
    } = await createCourse(schoolId, '1º Primaria', ['A']);
    const member = await startSession(app, 'marta@example.com');

    const own = await setDefaultClass(app, member.accessToken, memberId, classA);
    const other = await setDefaultClass(app, member.accessToken, adminId, classA);

    expect([own.status, other.status]).toEqual([403, 403]);
    expect(code(own)).toBe('FORBIDDEN');
    expect(
      (await testPrisma.user.findUniqueOrThrow({ where: { id: memberId } })).defaultClassId,
    ).toBeNull();
  });

  it('answers 401 without a session', async () => {
    const { app } = realApp();

    const response = await request(app)
      .put(`/api/users/${crypto.randomUUID()}/default-class`)
      .send({ classId: null });

    expect(response.status).toBe(401);
    expect(code(response)).toBe('INVALID_SESSION');
  });

  it('answers 404 for a user of another school, even when the class does not exist, and 400 for a class of another school', async () => {
    const { app } = realApp();
    const first = await register(app, 'CEIP Uno', 'uno@example.com');
    const second = await register(app, 'CEIP Dos', 'dos@example.com');
    const firstMember = await createMember(first.schoolId, 'marta@example.com');
    const secondMember = await createMember(second.schoolId, 'pablo@example.com');
    const {
      classIds: [secondClass = ''],
    } = await createCourse(second.schoolId, '1º Primaria', ['A']);
    const adminToken = (await refreshOf(app, first.cookie)).data.session.accessToken;

    const foreignUser = await setDefaultClass(app, adminToken, secondMember, crypto.randomUUID());
    const foreignClass = await setDefaultClass(app, adminToken, firstMember, secondClass);
    const missingClass = await setDefaultClass(app, adminToken, firstMember, crypto.randomUUID());

    expect(foreignUser.status).toBe(404);
    expect(code(foreignUser)).toBe('NOT_FOUND');
    for (const response of [foreignClass, missingClass]) {
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: { code: 'VALIDATION_ERROR', details: [{ field: 'classId', code: 'NOT_FOUND' }] },
      });
    }
    const stored = await testPrisma.user.findMany({
      where: { id: { in: [firstMember, secondMember] } },
    });
    expect(stored.map((user) => user.defaultClassId)).toEqual([null, null]);
  });

  it('logs the change and the rejection with identifiers only, never names or emails', async () => {
    const { app, logOutput } = realApp();
    const {
      cookie,
      schoolId,
      userId: adminId,
    } = await register(app, 'CEIP Uno', 'uno@example.com');
    const memberId = await createMember(schoolId, 'marta@example.com');
    const {
      classIds: [classA = ''],
    } = await createCourse(schoolId, '1º Primaria', ['A']);
    const adminToken = (await refreshOf(app, cookie)).data.session.accessToken;

    await setDefaultClass(app, adminToken, memberId, classA);
    await setDefaultClass(app, adminToken, memberId, classA);
    await setDefaultClass(app, adminToken, memberId, crypto.randomUUID());

    const events = logOutput()
      .split('\n')
      .filter((line) => line.includes('USER_DEFAULT_CLASS'))
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(events.map((event) => event.event)).toEqual([
      'USER_DEFAULT_CLASS_CHANGED',
      'USER_DEFAULT_CLASS_CHANGE_REJECTED',
    ]);
    expect(events[0]).toMatchObject({
      school_id: schoolId,
      actor_id: adminId,
      user_id: memberId,
      previous_class_id: null,
      class_id: classA,
    });
    const serialized = JSON.stringify(events);
    expect(serialized).not.toMatch(/Marta|García|marta@example|uno@example|Primaria/);
  });
});
