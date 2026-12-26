import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TEST_APP_ORIGIN } from '../test/support/appDoubles.js';
import { realApp } from '../test/support/realApp.js';
import { testPrisma } from '../test/support/testPrisma.js';
import type { SheetCell } from './domain/dining/diningDaySheet.js';
import { FakeGoogleDriveGateway } from './infrastructure/fakeGoogleDriveGateway.js';

const PASSWORD = 'Secreta123!';
const DINING = '/api/dining';
/** Hoy en Madrid para estos tests: el jueves 12 de noviembre de 2026. */
const NOW = new Date('2026-11-12T09:00:00Z');

type Harness = ReturnType<typeof realApp>;

function cookieOf(response: request.Response): string {
  const [setCookie] = response.headers['set-cookie'] as unknown as string[];
  return (setCookie ?? '').split(';')[0] ?? '';
}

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

/**
 * «1º Primaria» con A (dos «Menú general», uno «Menú musulmán» y uno sin tipo) y B (uno «Menú musulmán»), y
 * un tipo «Sin gluten» que nadie usa. Las clases existen desde agosto.
 */
async function seedSchool(schoolId: string) {
  const courseId = crypto.randomUUID();
  const classA = crypto.randomUUID();
  const classB = crypto.randomUUID();
  await testPrisma.course.create({
    data: {
      id: courseId,
      schoolId,
      name: '1º Primaria',
      normalizedName: '1º primaria',
      classes: {
        create: [
          {
            id: classA,
            name: 'A',
            normalizedName: 'a',
            createdAt: new Date('2026-08-01T00:00:00Z'),
          },
          {
            id: classB,
            name: 'B',
            normalizedName: 'b',
            createdAt: new Date('2026-08-01T00:00:00Z'),
          },
        ],
      },
    },
  });
  const mealType = async (name: string, color: 'blue' | 'green' | 'red') => {
    const id = crypto.randomUUID();
    await testPrisma.mealType.create({
      data: { id, schoolId, name, normalizedName: name.toLowerCase(), color },
    });
    return id;
  };
  const general = await mealType('Menú general', 'blue');
  const muslim = await mealType('Menú musulmán', 'green');
  await mealType('Sin gluten', 'red');
  const student = async (classId: string, name: string, mealTypeId: string | null) => {
    const id = crypto.randomUUID();
    await testPrisma.student.create({
      data: {
        id,
        schoolId,
        courseId,
        classId,
        firstName: name,
        lastName: 'Prueba',
        cafeteria: true,
        scholarship: false,
        mealTypeId,
      },
    });
    return id;
  };
  return {
    classA,
    classB,
    a1: await student(classA, 'Ana', general),
    a2: await student(classA, 'Luis', general),
    a3: await student(classA, 'Pablo', muslim),
    a4: await student(classA, 'Marta', null),
    b1: await student(classB, 'Zoe', muslim),
  };
}

/** Una fila de la hoja: texto, número o vacía (`null`). */
const row = (...values: (string | number | null)[]): SheetCell[] =>
  values.map((value) =>
    value === null
      ? { kind: 'empty' as const }
      : typeof value === 'number'
        ? { kind: 'number' as const, value }
        : { kind: 'text' as const, value },
  );

/** La hoja del lunes 9 de noviembre: cuatro columnas de tipo, la de «sin tipo» (hay uno) y «TOTAL». */
const SHEET_OF_THE_9TH = [
  row('09/11/2026', null, null, null, null, null, null, null, null, null),
  row(
    null,
    'Menú general',
    'Observaciones',
    'Menú musulmán',
    'Observaciones',
    'Sin gluten',
    'Observaciones',
    'Sin tipo de comida',
    'Observaciones',
    'TOTAL',
  ),
  row('1º Primaria A', 2, null, 1, null, null, null, 1, null, 4),
  row('1º Primaria B', null, null, 1, null, null, null, null, null, 1),
  row('TOTAL', 2, null, 2, null, null, null, 1, null, 5),
];

interface ExportBody {
  date: string;
  spreadsheetUrl: string;
  rowCount: number;
  createdSpreadsheet: boolean;
}

const exportOf = (response: request.Response) =>
  (response.body as { data: { export: ExportBody } }).data.export;

const errorCodeOf = (response: request.Response) =>
  (response.body as { error: { code: string } }).error.code;

function client(harness: Harness, token: string) {
  const auth = { Authorization: `Bearer ${token}` };
  return {
    auth,
    save: (classId: string, day: string, studentIds: string[]) =>
      request(harness.app)
        .put(`${DINING}/attendance/classes/${classId}/days/${day}`)
        .set(auth)
        .send({ changes: studentIds.map((studentId) => ({ studentId, attended: true })) }),
    report: (calendarId: string, day: string) =>
      request(harness.app)
        .get(`${DINING}/calendars/${calendarId}/report?from=${day}&to=${day}`)
        .set(auth),
    export: (calendarId: string, day: string) =>
      request(harness.app)
        .post(`${DINING}/calendars/${calendarId}/report/days/${day}/google-drive-export`)
        .set(auth),
    connection: () => request(harness.app).get('/api/google-drive').set(auth),
    /** Conecta la cuenta con la pasarela falsa; `changes` cambia el código o la carpeta del retorno. */
    connect: async (changes: Record<string, string> = {}) => {
      const authorization = await request(harness.app)
        .post('/api/google-drive/authorization')
        .set(auth);
      expect(authorization.status).toBe(200);
      const url = new URL(
        (authorization.body as { data: { authorizationUrl: string } }).data.authorizationUrl,
      );
      for (const [name, value] of Object.entries(changes)) {
        url.searchParams.set(name, value);
      }
      const callback = await request(harness.app).get(url.pathname + url.search);
      expect(callback.status).toBe(303);
      return new URL(callback.headers.location ?? '').searchParams.get('googleDrive');
    },
  };
}

function fakeGatewayOf(harness: Harness): FakeGoogleDriveGateway {
  const gateway = harness.googleDriveGateway;
  if (!(gateway instanceof FakeGoogleDriveGateway)) {
    throw new Error('Los tests de integración usan la pasarela falsa');
  }
  return gateway;
}

async function setup(schoolName = 'CEIP Uno') {
  const harness = realApp({ now: () => NOW });
  const admin = await adminOf(harness, schoolName, `uno.${crypto.randomUUID()}@example.com`);
  const world = await seedSchool(admin.schoolId);
  const adminHttp = client(harness, admin.accessToken);
  const memberHttp = client(harness, await memberOf(harness, admin.schoolId));
  const created = await request(harness.app)
    .post(`${DINING}/calendars`)
    .set(adminHttp.auth)
    .send({ name: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30', priceCents: 650 });
  expect(created.status).toBe(201);
  const calendarId = (created.body as { data: { calendar: { id: string } } }).data.calendar.id;
  // El lunes 9 pasan lista las dos clases; el martes 10, solo la A con uno.
  await adminHttp.save(world.classA, '2026-11-09', [world.a1, world.a2, world.a3, world.a4]);
  await adminHttp.save(world.classB, '2026-11-09', [world.b1]);
  await adminHttp.save(world.classA, '2026-11-10', [world.a1]);
  return {
    harness,
    admin,
    world,
    adminHttp,
    memberHttp,
    calendarId,
    gateway: fakeGatewayOf(harness),
  };
}

describe('export of the dining report to Google Drive, with the fake gateway', () => {
  it('exports a day: creates the sheet in the folder and writes the counts by class and meal type', async () => {
    const { adminHttp, calendarId, gateway, harness } = await setup();
    expect(await adminHttp.connect()).toBe('connected');

    const response = await adminHttp.export(calendarId, '2026-11-09');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(exportOf(response)).toEqual({
      date: '2026-11-09',
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/fake-sheet-1/edit',
      rowCount: 2,
      createdSpreadsheet: true,
    });
    expect(gateway.spreadsheets.get('fake-sheet-1')).toMatchObject({
      title: 'Comedor · CEIP Uno',
      folderId: 'fake-folder',
      rows: SHEET_OF_THE_9TH,
    });
    expect(harness.logOutput()).toContain('DINING_REPORT_DRIVE_EXPORTED');
  });

  it('writes a total that is the attendees of the day of the report', async () => {
    const { adminHttp, calendarId, gateway } = await setup();
    await adminHttp.connect();

    await adminHttp.export(calendarId, '2026-11-09');

    const report = (await adminHttp.report(calendarId, '2026-11-09')).body as {
      data: { report: { days: { attendees: number }[] } };
    };
    const totalRow = gateway.spreadsheets.get('fake-sheet-1')?.rows.at(-1);
    expect(totalRow?.at(-1)).toEqual({
      kind: 'number',
      value: report.data.report.days[0]?.attendees,
    });
  });

  it('exports another day in the same sheet, replacing everything and keeping the link', async () => {
    const { adminHttp, calendarId, gateway } = await setup();
    await adminHttp.connect();
    const first = exportOf(await adminHttp.export(calendarId, '2026-11-09'));

    const second = exportOf(await adminHttp.export(calendarId, '2026-11-10'));

    expect(second).toMatchObject({
      date: '2026-11-10',
      spreadsheetUrl: first.spreadsheetUrl,
      createdSpreadsheet: false,
    });
    expect(gateway.spreadsheets.size).toBe(1);
    expect(gateway.spreadsheets.get('fake-sheet-1')?.rows).toEqual([
      row('10/11/2026', null, null, null, null, null, null, null),
      row(
        null,
        'Menú general',
        'Observaciones',
        'Menú musulmán',
        'Observaciones',
        'Sin gluten',
        'Observaciones',
        'TOTAL',
      ),
      row('1º Primaria A', 1, null, null, null, null, null, 1),
      row('1º Primaria B', null, null, null, null, null, null, 0),
      row('TOTAL', 1, null, null, null, null, null, 1),
    ]);
  });

  it('creates another sheet when the remembered one goes to the trash, and remembers the new one', async () => {
    const { adminHttp, calendarId, gateway } = await setup();
    await adminHttp.connect();
    await adminHttp.export(calendarId, '2026-11-09');
    gateway.trash('fake-sheet-1');

    const result = exportOf(await adminHttp.export(calendarId, '2026-11-10'));
    const again = exportOf(await adminHttp.export(calendarId, '2026-11-09'));

    expect(result).toMatchObject({
      createdSpreadsheet: true,
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/fake-sheet-2/edit',
    });
    expect(again).toMatchObject({
      createdSpreadsheet: false,
      spreadsheetUrl: result.spreadsheetUrl,
    });
  });

  it('creates a new sheet when the account is connected again', async () => {
    const { adminHttp, calendarId, gateway } = await setup();
    await adminHttp.connect();
    await adminHttp.export(calendarId, '2026-11-09');

    await adminHttp.connect();
    const result = exportOf(await adminHttp.export(calendarId, '2026-11-09'));

    expect(result.createdSpreadsheet).toBe(true);
    expect(result.spreadsheetUrl).not.toContain('fake-sheet-1');
    expect(gateway.spreadsheets.size).toBe(2);
  });

  it('keeps one sheet when two exports arrive at once without a sheet', async () => {
    const { adminHttp, calendarId, gateway } = await setup();
    await adminHttp.connect();

    const [one, two] = await Promise.all([
      adminHttp.export(calendarId, '2026-11-09'),
      adminHttp.export(calendarId, '2026-11-10'),
    ]);

    expect(one.status).toBe(200);
    expect(two.status).toBe(200);
    expect(exportOf(one).spreadsheetUrl).toBe(exportOf(two).spreadsheetUrl);
    expect(gateway.spreadsheets.size).toBe(1);
    const created = [exportOf(one), exportOf(two)].filter((result) => result.createdSpreadsheet);
    expect(created).toHaveLength(1);
  });

  describe('rejections', () => {
    it('without a connection: 409 GOOGLE_DRIVE_NOT_CONNECTED, and the log says why', async () => {
      const { adminHttp, calendarId, gateway, harness } = await setup();

      const response = await adminHttp.export(calendarId, '2026-11-09');

      expect(response.status).toBe(409);
      expect(errorCodeOf(response)).toBe('GOOGLE_DRIVE_NOT_CONNECTED');
      expect(gateway.spreadsheets.size).toBe(0);
      expect(harness.logOutput()).toContain('DINING_REPORT_DRIVE_EXPORT_REJECTED');
      expect(harness.logOutput()).toContain('not_connected');
    });

    it('with a permission revoked in Google: 409 and the connection is INVALID from then on', async () => {
      const { adminHttp, calendarId } = await setup();
      expect(await adminHttp.connect({ code: 'fake-revoked' })).toBe('connected');

      const response = await adminHttp.export(calendarId, '2026-11-09');

      expect(response.status).toBe(409);
      expect(errorCodeOf(response)).toBe('GOOGLE_DRIVE_CONNECTION_INVALID');
      const connection = (await adminHttp.connection()).body as {
        data: { connection: { status: string } };
      };
      expect(connection.data.connection.status).toBe('INVALID');
      expect(errorCodeOf(await adminHttp.export(calendarId, '2026-11-09'))).toBe(
        'GOOGLE_DRIVE_CONNECTION_INVALID',
      );
    });

    it('with the folder gone: 409 GOOGLE_DRIVE_FOLDER_UNAVAILABLE and nothing is created', async () => {
      const { adminHttp, calendarId, gateway } = await setup();
      expect(await adminHttp.connect({ picked_file_ids: 'fake-folder-missing' })).toBe('connected');

      const response = await adminHttp.export(calendarId, '2026-11-09');

      expect(response.status).toBe(409);
      expect(errorCodeOf(response)).toBe('GOOGLE_DRIVE_FOLDER_UNAVAILABLE');
      expect(gateway.spreadsheets.size).toBe(0);
    });

    it('with Google failing: 503 GOOGLE_DRIVE_UNAVAILABLE', async () => {
      const { adminHttp, calendarId } = await setup();
      expect(await adminHttp.connect({ picked_file_ids: 'fake-folder-unavailable' })).toBe(
        'connected',
      );

      const response = await adminHttp.export(calendarId, '2026-11-09');

      expect(response.status).toBe(503);
      expect(errorCodeOf(response)).toBe('GOOGLE_DRIVE_UNAVAILABLE');
    });

    it('a MEMBER gets 403 even with a date that is not valid', async () => {
      const { memberHttp, calendarId } = await setup();

      const response = await memberHttp.export(calendarId, 'nonsense');

      expect(response.status).toBe(403);
    });

    it('answers 404 to a calendar that is not a UUID or belongs to another school', async () => {
      const { adminHttp, harness } = await setup();
      const other = await adminOf(harness, 'CEIP Dos', `dos.${crypto.randomUUID()}@example.com`);
      const otherCalendar = await request(harness.app)
        .post(`${DINING}/calendars`)
        .set({ Authorization: `Bearer ${other.accessToken}` })
        .send({ name: 'Otro', startDate: '2026-09-01', endDate: '2027-06-30', priceCents: 650 });
      const otherCalendarId = (otherCalendar.body as { data: { calendar: { id: string } } }).data
        .calendar.id;
      await adminHttp.connect();

      expect((await adminHttp.export('not-a-uuid', '2026-11-09')).status).toBe(404);
      expect((await adminHttp.export(otherCalendarId, '2026-11-09')).status).toBe(404);
    });

    it.each([
      ['a Saturday', '2026-11-14', 'NOT_ALLOWED'],
      ['a day before the period', '2026-08-31', 'OUT_OF_RANGE'],
      ['a date that does not exist', '2026-02-30', 'INVALID_FORMAT'],
    ])('answers 400 to %s before looking at the connection', async (_name, day, code) => {
      const { adminHttp, calendarId, gateway } = await setup();

      const response = await adminHttp.export(calendarId, day);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: { code: 'VALIDATION_ERROR', details: [{ field: 'date', code }] },
      });
      expect(gateway.spreadsheets.size).toBe(0);
    });
  });

  it('keeps the sheets of two schools apart', async () => {
    const one = await setup('CEIP Uno');
    const { harness } = one;
    const other = await adminOf(harness, 'CEIP Dos', `dos.${crypto.randomUUID()}@example.com`);
    const otherWorld = await seedSchool(other.schoolId);
    const otherHttp = client(harness, other.accessToken);
    const created = await request(harness.app)
      .post(`${DINING}/calendars`)
      .set(otherHttp.auth)
      .send({ name: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30', priceCents: 650 });
    const otherCalendarId = (created.body as { data: { calendar: { id: string } } }).data.calendar
      .id;
    await otherHttp.save(otherWorld.classA, '2026-11-09', [otherWorld.a1]);
    await one.adminHttp.connect();
    await otherHttp.connect();

    const first = exportOf(await one.adminHttp.export(one.calendarId, '2026-11-09'));
    const second = exportOf(await otherHttp.export(otherCalendarId, '2026-11-09'));

    expect(first.spreadsheetUrl).not.toBe(second.spreadsheetUrl);
    const titles = [...one.gateway.spreadsheets.values()].map(({ title }) => title).sort();
    expect(titles).toEqual(['Comedor · CEIP Dos', 'Comedor · CEIP Uno']);
    expect(one.gateway.spreadsheets.get('fake-sheet-2')?.rows[2]).toEqual(
      row('1º Primaria A', 1, null, null, null, null, null, 1),
    );
  });

  it('writes no names of classes, meal types, school, account or Google ids to the log', async () => {
    const { adminHttp, calendarId, harness } = await setup();
    await adminHttp.connect();
    await adminHttp.export(calendarId, '2026-11-09');

    const log = harness.logOutput();

    for (const secret of [
      'Primaria',
      'Menú',
      'Sin gluten',
      'CEIP Uno',
      'Comedor ·',
      'cuenta.falsa@example.com',
      'fake-sheet',
      'fake-folder',
      'fake-refresh-token',
      'fake-access-token',
      'docs.google.com',
    ]) {
      expect(log, secret).not.toContain(secret);
    }
  });
});
