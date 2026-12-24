import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TEST_APP_ORIGIN } from '../test/support/appDoubles.js';
import { realApp } from '../test/support/realApp.js';
import { testPrisma } from '../test/support/testPrisma.js';

const PASSWORD = 'Secreta123!';
const DINING = '/api/dining';
/** Hoy en Madrid para estos tests: el martes 10 de noviembre de 2026. */
const NOW = new Date('2026-11-10T09:00:00Z');
const TODAY = '2026-11-10';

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

/** Un curso con dos clases y sus alumnos: Ana (comedor y beca), Luis (comedor), Pablo (sin comedor). */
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
          { id: classA, name: 'A', normalizedName: 'a' },
          { id: classB, name: 'B', normalizedName: 'b' },
        ],
      },
    },
  });
  const mealTypeId = crypto.randomUUID();
  await testPrisma.mealType.create({
    data: {
      id: mealTypeId,
      schoolId,
      name: 'Alérgico a frutos secos',
      normalizedName: 'alérgico a frutos secos',
      color: 'blue',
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
      data: {
        id,
        schoolId,
        courseId,
        classId,
        firstName,
        lastName,
        cafeteria,
        scholarship,
        mealTypeId,
        observations: 'Diabetes tipo 1',
      },
    });
    return id;
  };
  // Un segundo tipo y el predeterminado del colegio, que usa US-COMEDOR-19.
  const otherMealTypeId = crypto.randomUUID();
  await testPrisma.mealType.create({
    data: {
      id: otherMealTypeId,
      schoolId,
      name: 'Vegetariana',
      normalizedName: 'vegetariana',
      color: 'orange',
    },
  });
  return {
    courseId,
    classA,
    classB,
    mealTypeId,
    otherMealTypeId,
    ana: await student('Ana', 'Zapata', classA, true, true),
    luis: await student('Luis', 'Abad', classA, true, false),
    pablo: await student('Pablo', 'Mora', classA, false, null),
  };
}

interface PanelBody {
  date: string;
  status: string;
  listSaved: boolean;
  students: {
    id: string;
    attended: boolean;
    added: boolean;
    mealType: { id: string; name: string; color: string } | null;
  }[];
  addableStudents: { id: string; mealType: { id: string; name: string; color: string } | null }[];
}

const panelOf = (response: request.Response) =>
  (response.body as { data: { attendance: PanelBody } }).data.attendance;

function client(harness: Harness, token: string) {
  const auth = { Authorization: `Bearer ${token}` };
  const path = (classId: string, day: string) =>
    `${DINING}/attendance/classes/${classId}/days/${day}`;
  return {
    auth,
    today: () => request(harness.app).get(`${DINING}/today`).set(auth),
    panel: (classId: string, day = TODAY) => request(harness.app).get(path(classId, day)).set(auth),
    save: (classId: string, body: object, day = TODAY) =>
      request(harness.app).put(path(classId, day)).set(auth).send(body),
    createCalendar: (body: object = {}) =>
      request(harness.app)
        .post(`${DINING}/calendars`)
        .set(auth)
        .send({
          name: '2026-2027',
          startDate: '2026-09-01',
          endDate: '2027-06-30',
          priceCents: 650,
          ...body,
        }),
    days: (id: string, closedDays: string[]) =>
      request(harness.app).put(`${DINING}/calendars/${id}/days`).set(auth).send({ closedDays }),
    update: (id: string, body: object) =>
      request(harness.app).patch(`${DINING}/calendars/${id}`).set(auth).send(body),
    archive: (id: string, body?: object) =>
      request(harness.app)
        .post(`${DINING}/calendars/${id}/archive`)
        .set(auth)
        .send(body ?? {}),
  };
}

async function setup() {
  const harness = realApp({ now: () => NOW });
  const admin = await adminOf(harness, 'CEIP Uno', 'uno@example.com');
  const world = await seedClasses(admin.schoolId);
  const adminHttp = client(harness, admin.accessToken);
  const memberHttp = client(harness, await memberOf(harness, admin.schoolId));
  const created = await adminHttp.createCalendar();
  expect(created.status).toBe(201);
  const calendarId = (created.body as { data: { calendar: { id: string } } }).data.calendar.id;
  return { harness, admin, world, adminHttp, memberHttp, calendarId };
}

describe('dining attendance API', () => {
  it('lets a member see today, open the panel, save the list and save again', async () => {
    const { memberHttp, world } = await setup();

    const today = await memberHttp.today();
    expect(today.status).toBe(200);
    expect(today.headers['cache-control']).toBe('no-store');
    expect(today.body).toEqual({
      success: true,
      data: { today: { date: TODAY, status: 'OPEN', attendees: 0 } },
    });

    const openedResponse = await memberHttp.panel(world.classA);
    const opened = panelOf(openedResponse);
    expect(opened).toMatchObject({ status: 'OPEN', listSaved: false });
    expect(opened.students.map(({ id }) => id)).toEqual([world.luis, world.ana]);
    // El tipo de comida de la ficha, con su color, también en quien se puede añadir; nunca la beca.
    const mealType = { name: 'Alérgico a frutos secos', color: 'blue' };
    expect(opened.students.find(({ id }) => id === world.ana)?.mealType).toMatchObject(mealType);
    expect(opened.addableStudents).toEqual([
      {
        id: world.pablo,
        firstName: 'Pablo',
        lastName: 'Mora',
        mealType: expect.objectContaining(mealType),
      },
    ]);
    expect(JSON.stringify(openedResponse.body)).not.toMatch(/scholarship|observations|Diabetes/u);

    const first = await memberHttp.save(world.classA, {
      changes: [{ studentId: world.ana, attended: true }],
    });
    expect(first.status).toBe(200);
    expect(panelOf(first)).toMatchObject({ listSaved: true });
    const second = await memberHttp.save(world.classA, {
      changes: [
        { studentId: world.ana, attended: false },
        { studentId: world.luis, attended: true },
      ],
    });
    expect(panelOf(second).students.map(({ id, attended }) => [id, attended])).toEqual([
      [world.luis, true],
      [world.ana, false],
    ]);
    expect(await testPrisma.diningAttendanceList.count()).toBe(1);
    // El total de hoy de la sección «Pasar lista»: solo Luis consta como asistente.
    expect((await memberHttp.today()).body).toMatchObject({ data: { today: { attendees: 1 } } });
  });

  it('saves an empty list when nothing is marked', async () => {
    const { memberHttp, world } = await setup();

    const saved = await memberHttp.save(world.classA, {});

    expect(panelOf(saved)).toMatchObject({ listSaved: true });
    expect(panelOf(saved).students.every(({ attended }) => !attended)).toBe(true);
  });

  it('never gives a member the calendar: the status of today is all they get', async () => {
    const { harness, memberHttp, calendarId } = await setup();

    const calendar = await request(harness.app)
      .get(`${DINING}/calendars/${calendarId}`)
      .set(memberHttp.auth);

    expect(calendar.status).toBe(403);
    expect(JSON.stringify((await memberHttp.today()).body)).not.toMatch(
      /closedDays|prices|priceCents/,
    );
  });

  it('forbids a member from reading or saving a day that is not today and lets an administrator correct it', async () => {
    const { memberHttp, adminHttp, world } = await setup();

    expect((await memberHttp.panel(world.classA, '2026-11-03')).status).toBe(403);
    expect((await memberHttp.save(world.classA, { changes: [] }, '2026-11-03')).status).toBe(403);
    expect(await testPrisma.diningAttendanceList.count()).toBe(0);

    const corrected = await adminHttp.save(
      world.classA,
      { changes: [{ studentId: world.ana, attended: true }] },
      '2026-11-03',
    );
    expect(corrected.status).toBe(200);
    expect(panelOf(corrected)).toMatchObject({ date: '2026-11-03', listSaved: true });
  });

  it('answers 409 DINING_DAY_NOT_OPEN for a weekend, a closed day and tomorrow, and creates nothing', async () => {
    const { adminHttp, calendarId, world } = await setup();
    await adminHttp.days(calendarId, ['2026-10-12']);

    for (const day of ['2026-11-07', '2026-10-12', '2026-11-11']) {
      const response = await adminHttp.save(world.classA, { changes: [] }, day);
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'DINING_DAY_NOT_OPEN' } });
    }
    expect(await testPrisma.diningAttendanceList.count()).toBe(0);
    expect(panelOf(await adminHttp.panel(world.classA, '2026-11-07'))).toMatchObject({
      status: 'WEEKEND',
      students: [],
    });
  });

  it('answers NO_ACTIVE_CALENDAR and 409 for a school without calendar', async () => {
    const harness = realApp({ now: () => NOW });
    const { accessToken, schoolId } = await adminOf(harness, 'CEIP Dos', 'dos@example.com');
    const { classA } = await seedClasses(schoolId);
    const http = client(harness, accessToken);

    expect((await http.today()).body).toMatchObject({
      data: { today: { status: 'NO_ACTIVE_CALENDAR' } },
    });
    expect((await http.save(classA, {})).status).toBe(409);
  });

  it('adds a student without dining, counts them without touching their record, and removes them', async () => {
    const { memberHttp, world } = await setup();

    const added = await memberHttp.save(world.classA, {
      changes: [{ studentId: world.pablo, attended: true }],
    });

    expect(panelOf(added).students.find(({ id }) => id === world.pablo)).toMatchObject({
      attended: true,
      added: true,
    });
    expect(
      await testPrisma.student.findUniqueOrThrow({ where: { id: world.pablo } }),
    ).toMatchObject({
      cafeteria: false,
    });
    const removed = await memberHttp.save(world.classA, { removals: [world.pablo] });
    expect(panelOf(removed).students.some(({ id }) => id === world.pablo)).toBe(false);
    expect(panelOf(removed).addableStudents.map(({ id }) => id)).toEqual([world.pablo]);
  });

  it('saves the meal type of an added student in their record with the list, and the panel shows it', async () => {
    const { memberHttp, world } = await setup();

    const saved = await memberHttp.save(world.classA, {
      changes: [{ studentId: world.pablo, attended: true, mealTypeId: world.otherMealTypeId }],
    });

    expect(saved.status).toBe(200);
    expect(panelOf(saved).students.find(({ id }) => id === world.pablo)).toMatchObject({
      added: true,
      mealType: { id: world.otherMealTypeId, name: 'Vegetariana' },
    });
    const student = await testPrisma.student.findUniqueOrThrow({ where: { id: world.pablo } });
    expect(student).toMatchObject({
      cafeteria: false,
      mealTypeId: world.otherMealTypeId,
    });
  });

  it('answers 400 NOT_ALLOWED to a meal type for a student with dining and NOT_FOUND to one of another school, saving nothing', async () => {
    const { harness, memberHttp, world } = await setup();
    const other = await adminOf(harness, 'CEIP Dos', 'dos@example.com');
    const foreign = crypto.randomUUID();
    await testPrisma.mealType.create({
      data: {
        id: foreign,
        schoolId: other.schoolId,
        name: 'Halal',
        normalizedName: 'halal',
        color: 'blue',
      },
    });

    const notAllowed = await memberHttp.save(world.classA, {
      changes: [{ studentId: world.ana, attended: true, mealTypeId: world.otherMealTypeId }],
    });
    const notFound = await memberHttp.save(world.classA, {
      changes: [{ studentId: world.pablo, attended: true, mealTypeId: foreign }],
    });
    const invalid = await memberHttp.save(world.classA, {
      changes: [{ studentId: world.pablo, attended: true, mealTypeId: 'abc' }],
    });

    expect(notAllowed.status).toBe(400);
    expect(notAllowed.body).toMatchObject({
      error: { details: [{ field: 'changes[0].mealTypeId', code: 'NOT_ALLOWED' }] },
    });
    expect(notFound.status).toBe(400);
    expect(notFound.body).toMatchObject({
      error: { details: [{ field: 'changes[0].mealTypeId', code: 'NOT_FOUND' }] },
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({
      error: { details: [{ field: 'changes[0].mealTypeId', code: 'INVALID_FORMAT' }] },
    });
    expect(await testPrisma.diningAttendanceList.count()).toBe(0);
    expect(
      (await testPrisma.student.findUniqueOrThrow({ where: { id: world.pablo } })).mealTypeId,
    ).toBe(world.mealTypeId);
  });

  it('lets an administrator assign it while correcting a past day', async () => {
    const { adminHttp, world } = await setup();

    const saved = await adminHttp.save(
      world.classA,
      { changes: [{ studentId: world.pablo, attended: true, mealTypeId: world.otherMealTypeId }] },
      '2026-11-09',
    );

    expect(saved.status).toBe(200);
    expect(
      (await testPrisma.student.findUniqueOrThrow({ where: { id: world.pablo } })).mealTypeId,
    ).toBe(world.otherMealTypeId);
  });

  it('answers 400 with the position of each invalid student', async () => {
    const { memberHttp, world } = await setup();

    const response = await memberHttp.save(world.classA, {
      changes: [
        { studentId: world.ana, attended: true },
        { studentId: crypto.randomUUID(), attended: true },
      ],
      removals: [world.ana],
    });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
        details: [
          { field: 'changes[1].studentId', code: 'NOT_FOUND' },
          { field: 'removals[0]', code: 'DUPLICATE' },
        ],
      },
    });
    expect(await testPrisma.diningAttendanceList.count()).toBe(0);
  });

  it('keeps the history when a student changes class, leaves the dining service or is deleted', async () => {
    const { memberHttp, adminHttp, admin, world, harness } = await setup();
    await memberHttp.save(world.classA, {
      changes: [
        { studentId: world.ana, attended: true },
        { studentId: world.luis, attended: true },
      ],
    });
    await testPrisma.student.update({ where: { id: world.ana }, data: { classId: world.classB } });

    // Luis se da de baja del comedor desde la API: se conservan su beca y su tipo de comida.
    const edited = await request(harness.app)
      .put(`/api/students/${world.luis}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        firstName: 'Luis',
        lastName: 'Abad',
        courseId: world.courseId,
        classId: world.classA,
        cafeteria: false,
      });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({
      data: {
        student: {
          cafeteria: false,
          scholarship: false,
          mealType: { name: 'Alérgico a frutos secos' },
        },
      },
    });
    const deleted = await request(harness.app)
      .delete(`/api/students/${world.pablo}`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(deleted.status).toBe(200);

    const panel = panelOf(await adminHttp.panel(world.classA));
    expect(panel.students.find(({ id }) => id === world.ana)?.attended).toBe(true);
    expect(panel.students.find(({ id }) => id === world.luis)?.attended).toBe(true);
    expect(await testPrisma.diningAttendance.count({ where: { attended: true } })).toBe(2);
    await testPrisma.student.delete({ where: { id: world.luis } });
    expect(await testPrisma.diningAttendance.count({ where: { attended: true } })).toBe(2);
  });

  it('rejects marking as without dining a day that has a list, and moving the period around it', async () => {
    const { adminHttp, calendarId, world } = await setup();
    await adminHttp.save(world.classA, { changes: [] }, '2026-10-14');
    await adminHttp.save(world.classA, { changes: [] }, '2026-10-15');

    const marked = await adminHttp.days(calendarId, ['2026-10-13', '2026-10-14', '2026-10-15']);
    expect(marked.status).toBe(400);
    expect(marked.body).toMatchObject({
      error: {
        details: [
          { field: 'closedDays[1]', code: 'NOT_ALLOWED' },
          { field: 'closedDays[2]', code: 'NOT_ALLOWED' },
        ],
      },
    });
    const calendar = await adminHttp.update(calendarId, { endDate: '2026-10-14' });
    expect(calendar.body).toMatchObject({
      error: { details: [{ field: 'endDate', code: 'NOT_ALLOWED' }] },
    });
    expect((await adminHttp.update(calendarId, { startDate: '2026-10-16' })).status).toBe(400);
    expect((await adminHttp.days(calendarId, ['2026-10-13'])).status).toBe(200);
    expect((await adminHttp.update(calendarId, { startDate: '2026-10-14' })).status).toBe(200);
  });

  it('asks to confirm the archive with days without a list and archives once confirmed', async () => {
    const { adminHttp, calendarId } = await setup();

    const asked = await adminHttp.archive(calendarId);
    expect(asked.status).toBe(409);
    expect(asked.body).toMatchObject({ error: { code: 'DINING_CALENDAR_DAYS_WITHOUT_LIST' } });
    const confirmed = await adminHttp.archive(calendarId, { confirmDaysWithoutList: true });
    expect(confirmed.status).toBe(200);
  });

  it('shows the days without a list in the calendar, without today', async () => {
    const { harness, admin, calendarId, world, adminHttp } = await setup();
    await adminHttp.save(world.classA, { changes: [] }, '2026-11-03');

    const response = await request(harness.app)
      .get(`${DINING}/calendars/${calendarId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`);

    const days = (response.body as { data: { calendar: { daysWithoutList: string[] } } }).data
      .calendar.daysWithoutList;
    expect(days).toContain('2026-11-02');
    expect(days).toContain('2026-11-09');
    expect(days).not.toContain('2026-11-03');
    expect(days).not.toContain(TODAY);
    expect(days).not.toContain('2026-11-07');
  });

  it('answers 404 for the class of another school and for an id that is not a UUID, and 401 without token', async () => {
    const { harness, adminHttp } = await setup();
    const other = await adminOf(harness, 'CEIP Tres', 'tres@example.com');
    const { classA } = await seedClasses(other.schoolId);

    expect((await adminHttp.panel(classA)).status).toBe(404);
    expect((await adminHttp.save(classA, { changes: [] })).status).toBe(404);
    expect((await adminHttp.panel('no-es-uuid')).status).toBe(404);
    expect(await testPrisma.diningAttendanceList.count()).toBe(0);
    const anonymous = await request(harness.app).get(`${DINING}/today`);
    expect(anonymous.status).toBe(401);
  });

  it('answers 400 for a date that does not exist', async () => {
    const { adminHttp, world } = await setup();

    const response = await adminHttp.panel(world.classA, '2026-02-30');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { details: [{ field: 'date', code: 'INVALID_FORMAT' }] },
    });
  });

  it('logs the event with identifiers and counts only: no names, food types or observations', async () => {
    const { memberHttp, world, harness } = await setup();

    await memberHttp.save(world.classA, {
      changes: [
        { studentId: world.ana, attended: true },
        { studentId: world.pablo, attended: true, mealTypeId: world.otherMealTypeId },
      ],
    });

    const output = harness.logOutput();
    const events = output
      .split('\n')
      .filter((line) => line.includes('DINING_ATTENDANCE_SAVED'))
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      list_created: true,
      changed: 2,
      removed: 0,
      meal_types_changed: 1,
      class_id: world.classA,
    });
    expect(output).not.toMatch(/Ana|Zapata|Luis|Abad|Alérgico|Diabetes|Vegetariana/u);
    expect(output).not.toContain(world.otherMealTypeId);
    expect(output).not.toContain(world.pablo);
  });
});
