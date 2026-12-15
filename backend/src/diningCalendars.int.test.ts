import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TEST_APP_ORIGIN } from '../test/support/appDoubles.js';
import { realApp } from '../test/support/realApp.js';
import { testPrisma } from '../test/support/testPrisma.js';

const PASSWORD = 'Secreta123!';
const BASE = '/api/dining/calendars';
/** Hoy en Madrid para estos tests: el 10 de noviembre de 2026. */
const NOW = new Date('2026-11-10T09:00:00Z');

type Harness = ReturnType<typeof realApp>;

function cookieOf(response: request.Response): string {
  const [setCookie] = response.headers['set-cookie'] as unknown as string[];
  return (setCookie ?? '').split(';')[0] ?? '';
}

/** Registra un colegio con su administrador y devuelve su access token y el colegio. */
async function adminOf(harness: Harness, schoolName: string, email: string) {
  const registered = await request(harness.app)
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
  const refreshed = await request(harness.app)
    .post('/api/auth/refresh')
    .set('Origin', TEST_APP_ORIGIN)
    .set('Cookie', cookieOf(registered));
  expect(refreshed.status).toBe(200);
  const accessToken = (refreshed.body as { data: { session: { accessToken: string } } }).data
    .session.accessToken;
  return { accessToken, schoolId: data.school.id };
}

/** Crea un usuario `MEMBER` del colegio y devuelve su access token. */
async function memberOf(harness: Harness, schoolId: string) {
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
  return harness.tokenIssuer.issueAccessToken({
    userId: member.id,
    schoolId,
    role: 'MEMBER',
    sessionId: refresh.id,
  });
}

interface CalendarBody {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  archivedAt: string | null;
  closedDays: string[];
  prices: { effectiveFrom: string; priceCents: number }[];
}

const calendarOf = (response: request.Response) =>
  (response.body as { data: { calendar: CalendarBody } }).data.calendar;
const errorOf = (response: request.Response) =>
  (response.body as { error: { code: string; details?: { field: string; code: string }[] } }).error;

const CREATE = {
  name: '2026-2027',
  startDate: '2026-09-01',
  endDate: '2027-06-30',
  priceCents: 650,
};

function api(harness: Harness, token: string) {
  const auth = { Authorization: `Bearer ${token}` };
  return {
    list: () => request(harness.app).get(BASE).set(auth),
    create: (body: object = CREATE) => request(harness.app).post(BASE).set(auth).send(body),
    get: (id: string) => request(harness.app).get(`${BASE}/${id}`).set(auth),
    update: (id: string, body: object) =>
      request(harness.app).patch(`${BASE}/${id}`).set(auth).send(body),
    days: (id: string, closedDays: string[]) =>
      request(harness.app).put(`${BASE}/${id}/days`).set(auth).send({ closedDays }),
    price: (id: string, priceCents: number) =>
      request(harness.app).put(`${BASE}/${id}/price`).set(auth).send({ priceCents }),
    // Estos tests recorren el ciclo del calendario: confirman los días sin lista, que son todos los del curso
    // ya pasado (la regla de los días sin lista se prueba en `diningAttendance.int.test.ts`).
    archive: (id: string, body: object = { confirmDaysWithoutList: true }) =>
      request(harness.app).post(`${BASE}/${id}/archive`).set(auth).send(body),
  };
}

async function setup() {
  const harness = realApp({ now: () => NOW });
  const admin = await adminOf(
    harness,
    'CEIP Lluís Vives',
    `admin.${crypto.randomUUID()}@example.com`,
  );
  return { harness, admin, http: api(harness, admin.accessToken) };
}

describe('dining calendars API', () => {
  it('goes through the whole year: create, mark days, change the price, bring the start forward, archive and create the next one', async () => {
    const { http } = await setup();

    const created = await http.create();
    expect(created.status).toBe(201);
    expect(created.headers['cache-control']).toBe('no-store');
    const id = calendarOf(created).id;
    expect(calendarOf(created)).toMatchObject({
      name: '2026-2027',
      archivedAt: null,
      closedDays: [],
      prices: [{ effectiveFrom: '2026-09-01', priceCents: 650 }],
    });

    const days = await http.days(id, [
      '2026-12-24',
      '2026-12-26',
      '2026-10-12',
      '2026-12-24',
      '2026-12-27',
    ]);
    expect(days.status).toBe(200);
    expect(calendarOf(days).closedDays).toEqual(['2026-10-12', '2026-12-24']);

    const price = await http.price(id, 700);
    expect(price.status).toBe(200);
    expect(calendarOf(price).prices).toEqual([
      { effectiveFrom: '2026-09-01', priceCents: 650 },
      { effectiveFrom: '2026-11-11', priceCents: 700 },
    ]);

    const advanced = await http.update(id, { startDate: '2026-08-25' });
    expect(advanced.status).toBe(200);
    expect(calendarOf(advanced).prices).toEqual([
      { effectiveFrom: '2026-08-25', priceCents: 650 },
      { effectiveFrom: '2026-11-11', priceCents: 700 },
    ]);

    const archived = await http.archive(id);
    expect(archived.status).toBe(200);
    expect(calendarOf(archived).archivedAt).toEqual(expect.any(String));

    const next = await http.create({
      ...CREATE,
      name: '2027-2028',
      startDate: '2027-09-01',
      endDate: '2028-06-30',
    });
    expect(next.status).toBe(201);

    const list = await http.list();
    expect(list.status).toBe(200);
    expect(
      (list.body as { data: { calendars: { name: string }[] } }).data.calendars.map(
        ({ name }) => name,
      ),
    ).toEqual(['2027-2028', '2026-2027']);
  });

  it('keeps the price of a day when the price changes twice in the same day: the last one wins', async () => {
    const { http } = await setup();
    const id = calendarOf(await http.create()).id;

    await http.price(id, 700);
    const second = await http.price(id, 720);

    expect(
      calendarOf(second).prices.filter(({ effectiveFrom }) => effectiveFrom === '2026-11-11'),
    ).toEqual([{ effectiveFrom: '2026-11-11', priceCents: 720 }]);
  });

  it('answers 409 for a second active calendar and for a repeated name, writing nothing', async () => {
    const { http } = await setup();
    const id = calendarOf(await http.create()).id;

    const second = await http.create({ ...CREATE, name: 'Otro' });
    expect(second.status).toBe(409);
    expect(errorOf(second).code).toBe('DINING_CALENDAR_ALREADY_ACTIVE');

    await http.archive(id);
    const repeated = await http.create({ ...CREATE, name: ' 2026-2027 ' });
    expect(repeated.status).toBe(409);
    expect(errorOf(repeated).code).toBe('DINING_CALENDAR_ALREADY_EXISTS');
    await expect(testPrisma.diningCalendar.count()).resolves.toBe(1);
  });

  it('answers 409 DINING_CALENDAR_ARCHIVED to every write on an archived calendar, changing nothing', async () => {
    const { http } = await setup();
    const id = calendarOf(await http.create()).id;
    await http.archive(id);
    const before = await http.get(id);

    for (const response of [
      await http.update(id, { name: 'x' }),
      await http.days(id, ['2026-10-12']),
      await http.price(id, 700),
      await http.archive(id),
    ]) {
      expect(response.status).toBe(409);
      expect(errorOf(response).code).toBe('DINING_CALENDAR_ARCHIVED');
    }
    expect((await http.get(id)).body).toEqual(before.body);
  });

  it('answers 400 with the fields, writing nothing', async () => {
    const { http } = await setup();
    const id = calendarOf(await http.create()).id;

    const bad = await http.create({
      name: '',
      startDate: '2027-06-30',
      endDate: '2026-09-01',
      priceCents: 10_000,
    });
    expect(bad.status).toBe(400);
    expect(errorOf(bad).details).toEqual([
      { field: 'name', code: 'REQUIRED' },
      { field: 'endDate', code: 'INVALID_RANGE' },
      { field: 'priceCents', code: 'OUT_OF_RANGE' },
    ]);

    const outside = await http.days(id, ['2026-10-12', '2027-07-15']);
    expect(outside.status).toBe(400);
    expect(errorOf(outside).details).toEqual([{ field: 'closedDays[1]', code: 'OUT_OF_RANGE' }]);
    await expect(testPrisma.diningClosedDay.count()).resolves.toBe(0);

    const empty = await http.update(id, {});
    expect(empty.status).toBe(400);
  });

  it('answers 400 NOT_ALLOWED when the period has already ended and records nothing', async () => {
    const { http } = await setup();
    const id = calendarOf(
      await http.create({
        ...CREATE,
        name: 'Pasado',
        startDate: '2025-09-01',
        endDate: '2026-06-30',
      }),
    ).id;

    const response = await http.price(id, 700);

    expect(response.status).toBe(400);
    expect(errorOf(response).details).toEqual([{ field: 'priceCents', code: 'NOT_ALLOWED' }]);
    await expect(testPrisma.diningPrice.count()).resolves.toBe(1);
  });

  it('answers 403 to a member in every operation and changes nothing', async () => {
    const { harness, admin, http } = await setup();
    const id = calendarOf(await http.create()).id;
    const before = await testPrisma.diningCalendar.findMany();
    const member = api(harness, await memberOf(harness, admin.schoolId));

    for (const response of [
      await member.list(),
      await member.create({}),
      await member.get(id),
      await member.update(id, { name: 'x' }),
      await member.days(id, []),
      await member.price(id, 1),
      await member.archive(id),
    ]) {
      expect(response.status).toBe(403);
      expect(errorOf(response).code).toBe('FORBIDDEN');
    }
    expect(await testPrisma.diningCalendar.findMany()).toEqual(before);
  });

  it('answers 401 without a token', async () => {
    const { harness } = await setup();

    expect((await request(harness.app).get(BASE)).status).toBe(401);
    expect((await request(harness.app).post(BASE).send(CREATE)).status).toBe(401);
  });

  it('isolates the schools: another school gets 404 and cannot change anything', async () => {
    const { http } = await setup();
    const id = calendarOf(await http.create()).id;
    const otherHarness = realApp({ now: () => NOW });
    const otherAdmin = await adminOf(
      otherHarness,
      'CEIP Dos',
      `otro.${crypto.randomUUID()}@example.com`,
    );
    const other = api(otherHarness, otherAdmin.accessToken);
    const before = await testPrisma.diningCalendar.findMany();

    for (const response of [
      await other.get(id),
      await other.update(id, { name: 'x' }),
      await other.days(id, []),
      await other.price(id, 1),
      await other.archive(id),
    ]) {
      expect(response.status).toBe(404);
      expect(errorOf(response).code).toBe('NOT_FOUND');
    }
    expect((await other.list()).body).toMatchObject({ data: { calendars: [] } });
    expect(await testPrisma.diningCalendar.findMany()).toEqual(before);
  });

  it('answers 404 to an id that is not a UUID', async () => {
    const { http } = await setup();

    for (const response of [
      await http.get('no-es-uuid'),
      await http.update('no-es-uuid', { name: 'x' }),
      await http.archive('no-es-uuid'),
    ]) {
      expect(response.status).toBe(404);
    }
  });

  it('logs the events with identifiers only: no names and no prices', async () => {
    const { harness, http } = await setup();
    const id = calendarOf(
      await http.create({ ...CREATE, name: 'Nombre Secreto', priceCents: 777 }),
    ).id;
    await http.price(id, 888);
    await http.days(id, ['2026-10-12']);
    await http.archive(id);

    const log = harness.logOutput();

    for (const event of [
      'DINING_CALENDAR_CREATED',
      'DINING_CALENDAR_UPDATED',
      'DINING_CALENDAR_ARCHIVED',
    ]) {
      expect(log).toContain(event);
    }
    expect(log).not.toContain('Nombre Secreto');
    expect(log).not.toMatch(/priceCents|price_cents|"(777|888)"|:(777|888)[,}]/u);
  });
});
