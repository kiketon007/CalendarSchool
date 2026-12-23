import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TEST_APP_ORIGIN } from '../test/support/appDoubles.js';
import { realApp } from '../test/support/realApp.js';
import { testPrisma } from '../test/support/testPrisma.js';

const PASSWORD = 'Secreta123!';
const DINING = '/api/dining';
/** Hoy en Madrid para estos tests: el jueves 12 de noviembre de 2026. */
const NOW = new Date('2026-11-12T09:00:00Z');
const TODAY = '2026-11-12';
const date = (text: string) => new Date(`${text}T00:00:00.000Z`);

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

/** «1º Primaria» con A (Ana con beca, Luis y Pablo sin comedor) y B (Zoe), creadas antes de septiembre. */
async function seedClasses(schoolId: string) {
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
  const student = async (
    firstName: string,
    lastName: string,
    classId: string,
    cafeteria: boolean,
    scholarship: boolean | null,
  ) => {
    const id = crypto.randomUUID();
    await testPrisma.student.create({
      data: { id, schoolId, courseId, classId, firstName, lastName, cafeteria, scholarship },
    });
    return id;
  };
  return {
    courseId,
    classA,
    classB,
    ana: await student('Ana', 'Zapata', classA, true, true),
    luis: await student('Luis', 'Abad', classA, true, false),
    pablo: await student('Pablo', 'Mora', classA, false, null),
    zoe: await student('Zoe', 'López', classB, true, false),
  };
}

interface ReportBody {
  calendar: { id: string; name: string; archivedAt: string | null };
  from: string;
  to: string;
  upToToday: boolean;
  days: {
    date: string;
    status: string;
    attendees: number;
    priceCents: number;
    costCents: number;
    classes: { className: string; listed: boolean; attendees: number; costCents: number }[] | null;
    mealTypes: { mealType: { name: string; color: string } | null; attendees: number }[] | null;
  }[];
  classes: {
    classId: string;
    className: string;
    courseName: string;
    attendees: number;
    costCents: number;
  }[];
  totals: {
    attendees: number;
    costCents: number;
    daysWithoutList: number;
    incompleteDays: number;
    pendingDays: number;
  };
}

const reportOf = (response: request.Response) =>
  (response.body as { data: { report: ReportBody } }).data.report;

function client(harness: Harness, token: string) {
  const auth = { Authorization: `Bearer ${token}` };
  return {
    auth,
    today: () => request(harness.app).get(`${DINING}/today`).set(auth),
    save: (classId: string, day: string, studentIds: string[]) =>
      request(harness.app)
        .put(`${DINING}/attendance/classes/${classId}/days/${day}`)
        .set(auth)
        .send({ changes: studentIds.map((studentId) => ({ studentId, attended: true })) }),
    report: (calendarId: string, query = '') =>
      request(harness.app).get(`${DINING}/calendars/${calendarId}/report${query}`).set(auth),
    classList: (calendarId: string, classId: string, day: string) =>
      request(harness.app)
        .get(`${DINING}/calendars/${calendarId}/report/classes/${classId}/days/${day}/students`)
        .set(auth),
    classMonth: (calendarId: string, classId: string, month: string) =>
      request(harness.app)
        .get(`${DINING}/calendars/${calendarId}/report/classes/${classId}/months/${month}`)
        .set(auth),
    archive: (calendarId: string) =>
      request(harness.app)
        .post(`${DINING}/calendars/${calendarId}/archive`)
        .set(auth)
        .send({ confirmDaysWithoutList: true }),
  };
}

async function setup() {
  const harness = realApp({ now: () => NOW });
  const admin = await adminOf(harness, 'CEIP Uno', 'uno@example.com');
  const world = await seedClasses(admin.schoolId);
  const adminHttp = client(harness, admin.accessToken);
  const memberHttp = client(harness, await memberOf(harness, admin.schoolId));
  const created = await request(harness.app)
    .post(`${DINING}/calendars`)
    .set(adminHttp.auth)
    .send({ name: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30', priceCents: 650 });
  expect(created.status).toBe(201);
  const calendarId = (created.body as { data: { calendar: { id: string } } }).data.calendar.id;
  // Un segundo tramo de precio desde el 10 de noviembre.
  await testPrisma.diningPrice.create({
    data: { calendarId, effectiveFrom: date('2026-11-10'), priceCents: 700 },
  });
  return { harness, admin, world, adminHttp, memberHttp, calendarId };
}

describe('dining report API', () => {
  it('reports a day with its classes, adding the students added by hand and pricing with the day price', async () => {
    const { adminHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-09', [world.ana, world.luis, world.pablo]);
    await adminHttp.save(world.classB, '2026-11-09', [world.zoe]);

    const response = await adminHttp.report(calendarId, '?from=2026-11-09&to=2026-11-09');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const report = reportOf(response);
    expect(report).toMatchObject({ from: '2026-11-09', to: '2026-11-09', upToToday: false });
    expect(report.days).toHaveLength(1);
    expect(report.days[0]).toMatchObject({
      status: 'COMPLETE',
      attendees: 4,
      priceCents: 650,
      costCents: 2600,
    });
    expect(
      report.days[0]?.classes?.map(({ className, attendees }) => [className, attendees]),
    ).toEqual([
      ['A', 3],
      ['B', 1],
    ]);
  });

  it('reports a month with complete, incomplete, without list and pending days, and the registered cost', async () => {
    const { adminHttp, memberHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-09', [world.ana]);
    await adminHttp.save(world.classB, '2026-11-09', [world.zoe]);
    await adminHttp.save(world.classA, '2026-11-10', [world.ana, world.luis]);
    await memberHttp.save(world.classA, TODAY, [world.ana]);

    const report = reportOf(await adminHttp.report(calendarId, '?from=2026-11-09&to=2026-11-13'));

    expect(report.days.map(({ date: day, status }) => [day, status])).toEqual([
      ['2026-11-09', 'COMPLETE'],
      ['2026-11-10', 'INCOMPLETE'],
      ['2026-11-11', 'NO_LIST'],
      ['2026-11-12', 'PENDING'],
      ['2026-11-13', 'PENDING'],
    ]);
    expect(report.upToToday).toBe(true);
    // 2 el lunes a 6,50; 2 el martes a 7,00; 1 hoy a 7,00.
    expect(report.totals).toEqual({
      attendees: 5,
      costCents: 2 * 650 + 2 * 700 + 700,
      daysWithoutList: 1,
      incompleteDays: 1,
      pendingDays: 2,
    });
    expect(report.days.every(({ classes }) => classes === null)).toBe(true);
  });

  it('reports the whole calendar when there is no range, with the sum by class', async () => {
    const { adminHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-09', [world.ana, world.luis]);
    await adminHttp.save(world.classA, '2026-11-10', [world.ana]);

    const report = reportOf(await adminHttp.report(calendarId));

    expect(report).toMatchObject({ from: '2026-09-01', to: '2027-06-30', upToToday: true });
    expect(report.classes.find(({ classId }) => classId === world.classA)).toMatchObject({
      className: 'A',
      courseName: '1º Primaria',
      attendees: 3,
      costCents: 2 * 650 + 700,
    });
    expect(report.totals.attendees).toBe(3);
  });

  it('shows the correction of a past day with the price of that day', async () => {
    const { adminHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-10', [world.ana]);
    expect(
      reportOf(await adminHttp.report(calendarId, '?from=2026-11-10&to=2026-11-10')).totals,
    ).toMatchObject({
      attendees: 1,
      costCents: 700,
    });

    await adminHttp.save(world.classA, '2026-11-10', [world.luis]);

    expect(
      reportOf(await adminHttp.report(calendarId, '?from=2026-11-10&to=2026-11-10')).totals,
    ).toMatchObject({
      attendees: 2,
      costCents: 1400,
    });
  });

  it('keeps the count and the class of an attendance when the student is deleted, changes class or the class is renamed', async () => {
    const { adminHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-09', [world.ana, world.luis]);
    await testPrisma.student.delete({ where: { id: world.ana } });
    await testPrisma.student.update({ where: { id: world.luis }, data: { classId: world.classB } });
    await testPrisma.schoolClass.update({ where: { id: world.classA }, data: { name: 'A1' } });
    await testPrisma.course.update({
      where: { id: world.courseId },
      data: { name: '1º Educación Primaria' },
    });

    const report = reportOf(await adminHttp.report(calendarId, '?from=2026-11-09&to=2026-11-09'));

    expect(report.totals.attendees).toBe(2);
    const classA = report.days[0]?.classes?.find(({ listed }) => listed);
    expect(classA).toMatchObject({ className: 'A', attendees: 2 });
    expect(report.classes.find(({ classId }) => classId === world.classA)).toMatchObject({
      className: 'A',
      courseName: '1º Primaria',
      attendees: 2,
    });
  });

  it('keeps the class of a deleted course with the saved names', async () => {
    const { adminHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-09', [world.ana]);
    await testPrisma.course.delete({ where: { id: world.courseId } });

    const report = reportOf(await adminHttp.report(calendarId, '?from=2026-11-09&to=2026-11-09'));

    expect(report.days[0]?.classes).toEqual([
      expect.objectContaining({
        className: 'A',
        courseName: '1º Primaria',
        attendees: 1,
        listed: true,
      }),
    ]);
  });

  it('gives an archived calendar the same figures, in read only', async () => {
    const { adminHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-10', [world.ana, world.luis]);
    const before = reportOf(await adminHttp.report(calendarId));

    const archived = await adminHttp.archive(calendarId);
    expect(archived.status).toBe(200);
    const after = reportOf(await adminHttp.report(calendarId));

    expect(after.calendar.archivedAt).toEqual(expect.any(String));
    expect(after.totals).toEqual(before.totals);
    expect(after.days).toEqual(before.days);
  });

  it('forbids a member from every report, also of an archived calendar, and tells them only the total of today', async () => {
    const { adminHttp, memberHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, TODAY, [world.ana, world.luis]);
    await adminHttp.save(world.classB, TODAY, [world.zoe]);

    expect((await memberHttp.report(calendarId)).status).toBe(403);
    await adminHttp.archive(calendarId);
    expect((await memberHttp.report(calendarId, '?from=2026-11-09&to=2026-11-09')).status).toBe(
      403,
    );
    const today = await memberHttp.today();
    expect(today.body).toEqual({
      success: true,
      data: { today: { date: TODAY, status: 'NO_ACTIVE_CALENDAR', attendees: 3 } },
    });
  });

  it('answers 400 for a bad range, 404 for another school or an id that is not a UUID, and 401 without a token', async () => {
    const { harness, adminHttp, calendarId } = await setup();
    const other = await adminOf(harness, 'CEIP Dos', 'dos@example.com');
    const otherHttp = client(harness, other.accessToken);

    const missing = await adminHttp.report(calendarId, '?from=2026-11-09');
    expect(missing.status).toBe(400);
    expect(missing.body).toMatchObject({ error: { details: [{ field: 'to', code: 'REQUIRED' }] } });
    const reversed = await adminHttp.report(calendarId, '?from=2026-11-10&to=2026-11-09');
    expect(reversed.body).toMatchObject({
      error: { details: [{ field: 'to', code: 'INVALID_RANGE' }] },
    });
    const outside = await adminHttp.report(calendarId, '?from=2026-08-01&to=2026-11-09');
    expect(outside.body).toMatchObject({
      error: { details: [{ field: 'from', code: 'OUT_OF_RANGE' }] },
    });
    expect((await otherHttp.report(calendarId)).status).toBe(404);
    expect((await adminHttp.report('no-es-uuid')).status).toBe(404);
    expect(
      (await request(harness.app).get(`${DINING}/calendars/${calendarId}/report`)).status,
    ).toBe(401);
  });

  it('reports the attendees of a day by meal type, adding those added by hand and those without a type, and null for a month', async () => {
    const { adminHttp, admin, world, calendarId } = await setup();
    const mealType = (name: string, color: 'blue' | 'green') =>
      testPrisma.mealType.create({
        data: {
          id: crypto.randomUUID(),
          schoolId: admin.schoolId,
          name,
          normalizedName: name.toLowerCase(),
          color,
        },
      });
    const vegetarian = await mealType('Vegetariana', 'green');
    const glutenFree = await mealType('Sin gluten', 'blue');
    await testPrisma.student.update({
      where: { id: world.ana },
      data: { mealTypeId: vegetarian.id },
    });
    await testPrisma.student.update({
      where: { id: world.luis },
      data: { mealTypeId: glutenFree.id },
    });
    // Pablo no tiene comedor: se añade a mano y su ficha conserva el tipo.
    await testPrisma.student.update({
      where: { id: world.pablo },
      data: { mealTypeId: vegetarian.id },
    });
    await adminHttp.save(world.classA, '2026-11-09', [world.ana, world.luis, world.pablo]);
    await adminHttp.save(world.classB, '2026-11-09', [world.zoe]);

    const day = reportOf(await adminHttp.report(calendarId, '?from=2026-11-09&to=2026-11-09'));
    const month = reportOf(await adminHttp.report(calendarId, '?from=2026-11-09&to=2026-11-13'));

    const rows = day.days[0]?.mealTypes ?? [];
    expect(
      rows.map(({ mealType: type, attendees }) => [
        type?.name ?? null,
        type?.color ?? null,
        attendees,
      ]),
    ).toEqual([
      ['Sin gluten', 'blue', 1],
      ['Vegetariana', 'green', 2],
      [null, null, 1],
    ]);
    expect(rows.reduce((sum, { attendees }) => sum + attendees, 0)).toBe(day.days[0]?.attendees);
    expect(month.days.every(({ mealTypes }) => mealTypes === null)).toBe(true);
  });

  it('logs nothing about students when reporting', async () => {
    const { harness, adminHttp, admin, world, calendarId } = await setup();
    const type = await testPrisma.mealType.create({
      data: {
        id: crypto.randomUUID(),
        schoolId: admin.schoolId,
        name: 'Celiaquía severa',
        normalizedName: 'celiaquía severa',
        color: 'blue',
      },
    });
    await testPrisma.student.update({ where: { id: world.ana }, data: { mealTypeId: type.id } });
    await adminHttp.save(world.classA, '2026-11-09', [world.ana]);

    await adminHttp.report(calendarId);
    await adminHttp.report(calendarId, '?from=2026-11-09&to=2026-11-09');

    expect(harness.logOutput()).not.toMatch(/Ana|Zapata|Luis|Abad|Celiaquía/u);
  });
});

interface ClassListBody {
  classId: string;
  className: string;
  courseName: string;
  attendees: number;
  students: {
    studentId: string;
    deleted: boolean;
    lastName: string | null;
    firstName: string | null;
    mealType: { id: string; name: string; color: string } | null;
    observations: string | null;
    added: boolean;
  }[];
}

const classListOf = (response: request.Response) =>
  (response.body as { data: { classList: ClassListBody } }).data.classList;

describe('dining class list API', () => {
  it('lists the attendees by last name with their data of today, the added mark and the deleted last', async () => {
    const { admin, adminHttp, world, calendarId } = await setup();
    const sinGluten = await testPrisma.mealType.create({
      data: {
        id: crypto.randomUUID(),
        schoolId: admin.schoolId,
        name: 'Sin gluten',
        normalizedName: 'sin gluten',
        color: 'orange',
      },
    });
    const vegetariana = await testPrisma.mealType.create({
      data: {
        id: crypto.randomUUID(),
        schoolId: admin.schoolId,
        name: 'Vegetariana',
        normalizedName: 'vegetariana',
        color: 'green',
      },
    });
    await testPrisma.student.update({
      where: { id: world.ana },
      data: { mealTypeId: sinGluten.id, observations: 'Alergia a las nueces' },
    });
    // Pablo no tiene comedor, pero conserva su tipo: consta como añadido a mano ese día.
    await testPrisma.student.update({
      where: { id: world.pablo },
      data: { mealTypeId: vegetariana.id },
    });
    await adminHttp.save(world.classA, '2026-11-09', [world.ana, world.luis, world.pablo]);
    await testPrisma.student.delete({ where: { id: world.luis } });

    const response = await adminHttp.classList(calendarId, world.classA, '2026-11-09');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const list = classListOf(response);
    expect(list).toMatchObject({ className: 'A', courseName: '1º Primaria', attendees: 3 });
    expect(list.students.map(({ lastName }) => lastName)).toEqual(['Mora', 'Zapata', null]);
    expect(list.students[0]).toMatchObject({
      firstName: 'Pablo',
      added: true,
      deleted: false,
      mealType: { id: vegetariana.id, name: 'Vegetariana', color: 'green' },
    });
    expect(list.students[1]).toMatchObject({
      firstName: 'Ana',
      mealType: { id: sinGluten.id, name: 'Sin gluten', color: 'orange' },
      observations: 'Alergia a las nueces',
      added: false,
    });
    expect(list.students[2]).toMatchObject({
      studentId: world.luis,
      deleted: true,
      firstName: null,
      mealType: null,
      observations: null,
    });
    // Ana tiene beca, pero la respuesta ya no la lleva ni conserva el texto antiguo del tipo.
    for (const student of list.students) {
      expect(student).not.toHaveProperty('scholarship');
      expect(student).not.toHaveProperty('foodType');
    }
  });

  it('answers 404 without a list that day, for another class of the school and for another school', async () => {
    const { harness, adminHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-09', [world.ana]);
    const other = await adminOf(harness, 'CEIP Dos', 'dos@example.com');
    const otherHttp = client(harness, other.accessToken);

    expect((await adminHttp.classList(calendarId, world.classB, '2026-11-09')).status).toBe(404);
    expect((await adminHttp.classList(calendarId, world.classA, '2026-11-10')).status).toBe(404);
    expect((await otherHttp.classList(calendarId, world.classA, '2026-11-09')).status).toBe(404);
    expect((await adminHttp.classList(calendarId, 'no-es-uuid', '2026-11-09')).status).toBe(404);
    expect((await adminHttp.classList('no-es-uuid', world.classA, '2026-11-09')).status).toBe(404);
  });

  it('answers 400 for a date that does not exist, 403 to a member and 401 without a token', async () => {
    const { harness, adminHttp, memberHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-09', [world.ana]);

    const bad = await adminHttp.classList(calendarId, world.classA, '2026-02-30');
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR', details: [{ field: 'date', code: 'INVALID_FORMAT' }] },
    });
    const forbidden = await memberHttp.classList(calendarId, world.classA, '2026-11-09');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
    expect(
      (
        await request(harness.app).get(
          `${DINING}/calendars/${calendarId}/report/classes/${world.classA}/days/2026-11-09/students`,
        )
      ).status,
    ).toBe(401);
  });

  it('reads an archived calendar and logs nothing about the students', async () => {
    const { harness, admin, adminHttp, world, calendarId } = await setup();
    const secreta = await testPrisma.mealType.create({
      data: {
        id: crypto.randomUUID(),
        schoolId: admin.schoolId,
        name: 'Dietasecreta',
        normalizedName: 'dietasecreta',
        color: 'blue',
      },
    });
    await testPrisma.student.update({
      where: { id: world.ana },
      data: { mealTypeId: secreta.id, observations: 'Observacionsecreta' },
    });
    await adminHttp.save(world.classA, '2026-11-09', [world.ana]);
    expect((await adminHttp.archive(calendarId)).status).toBe(200);

    const response = await adminHttp.classList(calendarId, world.classA, '2026-11-09');

    expect(response.status).toBe(200);
    expect(classListOf(response).students).toHaveLength(1);
    expect(harness.logOutput()).not.toMatch(/Ana|Zapata|Dietasecreta|Observacionsecreta/u);
  });
});

interface ClassMonthBody {
  className: string;
  courseName: string;
  from: string;
  to: string;
  attendees: number;
  days: { date: string; status: string; attendees: number }[];
  students: {
    studentId: string;
    deleted: boolean;
    lastName: string | null;
    firstName: string | null;
    mealType: { id: string; name: string; color: string } | null;
    attendedDates: string[];
  }[];
}

const classMonthOf = (response: request.Response) =>
  (response.body as { data: { classMonth: ClassMonthBody } }).data.classMonth;

describe('dining class month API', () => {
  it('gives the grid of a class with the statuses, the dates of each student and the total of the report', async () => {
    const { admin, adminHttp, world, calendarId } = await setup();
    const vegetariana = await testPrisma.mealType.create({
      data: {
        id: crypto.randomUUID(),
        schoolId: admin.schoolId,
        name: 'Vegetariana',
        normalizedName: 'vegetariana',
        color: 'green',
      },
    });
    await testPrisma.student.update({
      where: { id: world.ana },
      data: { mealTypeId: vegetariana.id },
    });
    // Pablo no tiene comedor: consta como añadido a mano. Luis se borra después.
    await adminHttp.save(world.classA, '2026-11-09', [world.ana, world.luis, world.pablo]);
    await adminHttp.save(world.classA, '2026-11-10', [world.ana, world.luis]);
    await adminHttp.save(world.classA, TODAY, [world.ana]);
    await testPrisma.student.delete({ where: { id: world.luis } });

    const response = await adminHttp.classMonth(calendarId, world.classA, '2026-11');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const month = classMonthOf(response);
    expect(month).toMatchObject({
      className: 'A',
      courseName: '1º Primaria',
      from: '2026-11-01',
      to: '2026-11-30',
      attendees: 6,
    });
    const status = (day: string) => month.days.find((entry) => entry.date === day)?.status;
    expect(status('2026-11-02')).toBe('NO_LIST');
    expect(status('2026-11-09')).toBe('LISTED');
    expect(status(TODAY)).toBe('LISTED');
    expect(status('2026-11-13')).toBe('PENDING');
    expect(month.days.some((day) => ['2026-11-01', '2026-11-07'].includes(day.date))).toBe(false);
    expect(month.students.map(({ lastName }) => lastName)).toEqual(['Mora', 'Zapata', null]);
    expect(month.students.map(({ attendedDates }) => attendedDates)).toEqual([
      ['2026-11-09'],
      ['2026-11-09', '2026-11-10', TODAY],
      ['2026-11-09', '2026-11-10'],
    ]);
    expect(month.students[1]).toMatchObject({
      firstName: 'Ana',
      mealType: { id: vegetariana.id, name: 'Vegetariana', color: 'green' },
    });
    expect(month.students[2]).toMatchObject({
      studentId: world.luis,
      deleted: true,
      firstName: null,
      mealType: null,
    });

    // Coincide con el informe del mismo mes: el total de la clase y los días sin lista.
    const report = reportOf(await adminHttp.report(calendarId, '?from=2026-11-01&to=2026-11-30'));
    expect(report.classes.find(({ classId }) => classId === world.classA)?.attendees).toBe(
      month.attendees,
    );
    expect(report.totals.daysWithoutList).toBe(
      month.days.filter(({ status: dayStatus }) => dayStatus === 'NO_LIST').length,
    );
    expect(month.days.reduce((sum, day) => sum + day.attendees, 0)).toBe(month.attendees);
  });

  it('marks as not expected the days before a class was created, and answers for a class without lists', async () => {
    const { adminHttp, world, calendarId } = await setup();
    await testPrisma.schoolClass.update({
      where: { id: world.classB },
      data: { createdAt: new Date('2026-11-09T10:00:00Z') },
    });

    const response = await adminHttp.classMonth(calendarId, world.classB, '2026-11');

    expect(response.status).toBe(200);
    const month = classMonthOf(response);
    expect(month).toMatchObject({ attendees: 0, students: [] });
    const status = (day: string) => month.days.find((entry) => entry.date === day)?.status;
    expect(status('2026-11-06')).toBe('NOT_EXPECTED');
    expect(status('2026-11-09')).toBe('NO_LIST');
    expect(status('2026-11-13')).toBe('PENDING');
  });

  it('keeps answering for a class that was deleted after passing the list, with the saved names', async () => {
    const { adminHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-09', [world.ana]);
    await testPrisma.schoolClass.delete({ where: { id: world.classA } });

    const response = await adminHttp.classMonth(calendarId, world.classA, '2026-11');

    expect(response.status).toBe(200);
    const month = classMonthOf(response);
    expect(month).toMatchObject({ className: 'A', courseName: '1º Primaria', attendees: 1 });
    expect(month.days.find((day) => day.date === '2026-11-02')?.status).toBe('NOT_EXPECTED');
  });

  it('answers 404 for another school, a class that does not exist or is not a UUID, and for another calendar', async () => {
    const { harness, adminHttp, world, calendarId } = await setup();
    await adminHttp.save(world.classA, '2026-11-09', [world.ana]);
    const other = await adminOf(harness, 'CEIP Dos', 'dos@example.com');
    const otherHttp = client(harness, other.accessToken);

    expect((await otherHttp.classMonth(calendarId, world.classA, '2026-11')).status).toBe(404);
    expect((await adminHttp.classMonth(calendarId, crypto.randomUUID(), '2026-11')).status).toBe(
      404,
    );
    expect((await adminHttp.classMonth(calendarId, 'no-es-uuid', '2026-11')).status).toBe(404);
    expect((await adminHttp.classMonth('no-es-uuid', world.classA, '2026-11')).status).toBe(404);
    expect((await adminHttp.classMonth(crypto.randomUUID(), world.classA, '2026-11')).status).toBe(
      404,
    );
  });

  it('answers 400 for a month that is not valid or outside the period, 403 to a member and 401 without a token', async () => {
    const { harness, adminHttp, memberHttp, world, calendarId } = await setup();

    const bad = await adminHttp.classMonth(calendarId, world.classA, '2026-13');
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR', details: [{ field: 'month', code: 'INVALID_FORMAT' }] },
    });
    const outside = await adminHttp.classMonth(calendarId, world.classA, '2025-01');
    expect(outside.status).toBe(400);
    expect(outside.body).toMatchObject({
      error: { details: [{ field: 'month', code: 'OUT_OF_RANGE' }] },
    });
    const forbidden = await memberHttp.classMonth(calendarId, world.classA, '2026-13');
    expect(forbidden.status).toBe(403);
    expect(
      (
        await request(harness.app).get(
          `${DINING}/calendars/${calendarId}/report/classes/${world.classA}/months/2026-11`,
        )
      ).status,
    ).toBe(401);
  });

  it('reads an archived calendar and logs nothing about the students', async () => {
    const { harness, admin, adminHttp, world, calendarId } = await setup();
    const secreta = await testPrisma.mealType.create({
      data: {
        id: crypto.randomUUID(),
        schoolId: admin.schoolId,
        name: 'Dietasecreta',
        normalizedName: 'dietasecreta',
        color: 'blue',
      },
    });
    await testPrisma.student.update({
      where: { id: world.ana },
      data: { mealTypeId: secreta.id },
    });
    await adminHttp.save(world.classA, '2026-11-09', [world.ana]);
    expect((await adminHttp.archive(calendarId)).status).toBe(200);

    const response = await adminHttp.classMonth(calendarId, world.classA, '2026-11');

    expect(response.status).toBe(200);
    expect(classMonthOf(response).students).toHaveLength(1);
    expect(harness.logOutput()).not.toMatch(/Ana|Zapata|Dietasecreta/u);
  });
});
