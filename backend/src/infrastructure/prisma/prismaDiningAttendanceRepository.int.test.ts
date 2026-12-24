import { beforeEach, describe, expect, it } from 'vitest';
import {
  DiningAttendanceRejected,
  DiningCalendarDaysWithoutList,
  DiningClassNotFound,
  DiningClosedDaysHaveLists,
  DiningDayNotOpen,
  DiningPeriodExcludesLists,
} from '../../domain/dining/diningErrors.js';
import { testPrisma } from '../../../test/support/testPrisma.js';
import { PrismaDiningAttendanceRepository } from './prismaDiningAttendanceRepository.js';
import { PrismaDiningCalendarRepository } from './prismaDiningCalendarRepository.js';

const TODAY = '2026-11-10'; // martes
const clock = { today: () => TODAY, now: () => new Date('2026-11-10T09:00:00Z') };

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(9000 + ++sequence).padStart(12, '0')}`;
const attendance = new PrismaDiningAttendanceRepository(testPrisma, nextId);
const calendars = new PrismaDiningCalendarRepository(testPrisma, clock);

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const ADMIN_ID = '0192f5a0-0000-7000-8000-000000000a01';
const MEMBER_ID = '0192f5a0-0000-7000-8000-000000000a02';
const CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d01';

const date = (text: string) => new Date(`${text}T00:00:00.000Z`);

interface World {
  classA: string;
  classB: string;
  courseId: string;
  ana: string; // A, comedor y beca, «Vegetariana»
  luis: string; // A, comedor sin beca, sin tipo de comida
  pablo: string; // A, sin comedor, «Sin gluten»
  zoe: string; // B, comedor, «Vegetariana»
  vegetarian: string; // id del tipo «Vegetariana» (azul)
  glutenFree: string; // id del tipo «Sin gluten» (naranja)
}

async function seedWorld(): Promise<World> {
  for (const [id, name] of [
    [SCHOOL_ID, 'ceipuno'],
    [OTHER_SCHOOL_ID, 'ceipdos'],
  ] as const) {
    await testPrisma.school.create({
      data: { id, name, normalizedName: name, municipalityCode: '46250' },
    });
  }
  for (const [id, email, role] of [
    [ADMIN_ID, 'admin@example.com', 'ADMIN'],
    [MEMBER_ID, 'miembro@example.com', 'MEMBER'],
  ] as const) {
    await testPrisma.user.create({
      data: {
        id,
        schoolId: SCHOOL_ID,
        email,
        passwordHash: 'x'.repeat(60),
        firstName: 'Ana',
        lastName: 'García',
        role,
      },
    });
  }
  await testPrisma.diningCalendar.create({
    data: {
      id: CALENDAR_ID,
      schoolId: SCHOOL_ID,
      name: '2026-2027',
      normalizedName: '2026-2027',
      startDate: date('2026-09-01'),
      endDate: date('2027-06-30'),
      closedDays: { create: [{ date: date('2026-10-12') }] },
      prices: { create: { effectiveFrom: date('2026-09-01'), priceCents: 650 } },
    },
  });
  const courseId = nextId();
  const classA = nextId();
  const classB = nextId();
  await testPrisma.course.create({
    data: {
      id: courseId,
      schoolId: SCHOOL_ID,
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
  const vegetarian = nextId();
  const glutenFree = nextId();
  await testPrisma.mealType.create({
    data: {
      id: vegetarian,
      schoolId: SCHOOL_ID,
      name: 'Vegetariana',
      normalizedName: 'vegetariana',
      color: 'blue',
    },
  });
  await testPrisma.mealType.create({
    data: {
      id: glutenFree,
      schoolId: SCHOOL_ID,
      name: 'Sin gluten',
      normalizedName: 'sin gluten',
      color: 'orange',
    },
  });
  const student = async (
    firstName: string,
    lastName: string,
    classId: string,
    cafeteria: boolean,
    scholarship: boolean | null,
    mealTypeId: string | null,
  ) => {
    const id = nextId();
    await testPrisma.student.create({
      data: {
        id,
        schoolId: SCHOOL_ID,
        courseId,
        classId,
        firstName,
        lastName,
        cafeteria,
        scholarship,
        mealTypeId,
        observations: 'Diabetes',
      },
    });
    return id;
  };
  return {
    classA,
    classB,
    courseId,
    vegetarian,
    glutenFree,
    ana: await student('Ana', 'Zapata', classA, true, true, vegetarian),
    luis: await student('Luis', 'Abad', classA, true, false, null),
    pablo: await student('Pablo', 'Mora', classA, false, null, glutenFree),
    zoe: await student('Zoe', 'López', classB, true, false, vegetarian),
  };
}

let world: World;

beforeEach(async () => {
  sequence = 0;
  world = await seedWorld();
});

const save = (
  input: Partial<Parameters<PrismaDiningAttendanceRepository['save']>[0]> & {
    changes?: { studentId: string; attended: boolean; mealTypeId?: string }[];
    removals?: string[];
  } = {},
) =>
  attendance.save({
    schoolId: SCHOOL_ID,
    classId: world.classA,
    date: TODAY,
    today: TODAY,
    actorId: MEMBER_ID,
    save: { changes: input.changes ?? [], removals: input.removals ?? [] },
    ...input,
  });

describe('PrismaDiningAttendanceRepository', () => {
  describe('getPanel', () => {
    it('lists the students of the class with dining by surname, with their meal type and without marks', async () => {
      const panel = await attendance.getPanel(SCHOOL_ID, world.classA, TODAY, TODAY);

      expect(panel).toMatchObject({
        date: TODAY,
        status: 'OPEN',
        class: { id: world.classA, name: 'A' },
        course: { id: world.courseId, name: '1º Primaria' },
        listSaved: false,
        savedAt: null,
      });
      expect(panel.students).toEqual([
        {
          id: world.luis,
          firstName: 'Luis',
          lastName: 'Abad',
          mealType: null,
          attended: false,
          added: false,
        },
        {
          id: world.ana,
          firstName: 'Ana',
          lastName: 'Zapata',
          mealType: { id: world.vegetarian, name: 'Vegetariana', color: 'blue' },
          attended: false,
          added: false,
        },
      ]);
      expect(panel.addableStudents).toEqual([
        {
          id: world.pablo,
          firstName: 'Pablo',
          lastName: 'Mora',
          mealType: { id: world.glutenFree, name: 'Sin gluten', color: 'orange' },
        },
      ]);
    });

    it('never carries the scholarship, the food type or the observations', async () => {
      const panel = await attendance.getPanel(SCHOOL_ID, world.classA, TODAY, TODAY);

      expect(JSON.stringify(panel)).not.toMatch(/scholarship|foodType|observations|Diabetes/);
    });

    it('carries the current name and color of the meal type', async () => {
      await testPrisma.mealType.update({
        where: { id: world.vegetarian },
        data: { color: 'teal' },
      });

      const panel = await attendance.getPanel(SCHOOL_ID, world.classA, TODAY, TODAY);

      expect(panel.students.find(({ id }) => id === world.ana)?.mealType).toEqual({
        id: world.vegetarian,
        name: 'Vegetariana',
        color: 'teal',
      });
    });

    it('keeps the meal type of a student added without dining, before and after saving', async () => {
      const { panel } = await save({ changes: [{ studentId: world.pablo, attended: true }] });

      expect(panel.addableStudents).toEqual([]);
      expect(panel.students.find(({ id }) => id === world.pablo)).toMatchObject({
        added: true,
        attended: true,
        mealType: { id: world.glutenFree, name: 'Sin gluten', color: 'orange' },
      });
    });

    it('shows the meal type of a student who has a row in the list but is now in another class', async () => {
      await save({ changes: [{ studentId: world.ana, attended: true }] });
      await testPrisma.student.update({
        where: { id: world.ana },
        data: { classId: world.classB },
      });

      const panel = await attendance.getPanel(SCHOOL_ID, world.classA, TODAY, TODAY);

      expect(panel.students.find(({ id }) => id === world.ana)?.mealType).toMatchObject({
        name: 'Vegetariana',
      });
    });

    it.each([
      ['a Saturday', '2026-11-07', 'WEEKEND'],
      ['a day without dining', '2026-10-12', 'CLOSED'],
      ['tomorrow', '2026-11-11', 'FUTURE'],
      ['a day before the period', '2026-08-31', 'OUTSIDE_PERIOD'],
    ])('answers the status of %s with no students', async (_name, day, status) => {
      const panel = await attendance.getPanel(SCHOOL_ID, world.classA, day, TODAY);

      expect(panel).toMatchObject({ status, students: [], addableStudents: [], listSaved: false });
    });

    it('answers NO_ACTIVE_CALENDAR once the calendar is archived', async () => {
      await calendars.archive(SCHOOL_ID, CALENDAR_ID, new Date(), true);

      const panel = await attendance.getPanel(SCHOOL_ID, world.classA, TODAY, TODAY);

      expect(panel.status).toBe('NO_ACTIVE_CALENDAR');
    });

    it('does not know the classes of another school or unknown ones', async () => {
      await expect(
        attendance.getPanel(OTHER_SCHOOL_ID, world.classA, TODAY, TODAY),
      ).rejects.toBeInstanceOf(DiningClassNotFound);
      await expect(
        attendance.getPanel(SCHOOL_ID, '0192f5a0-0000-7000-8000-00000000ffff', TODAY, TODAY),
      ).rejects.toBeInstanceOf(DiningClassNotFound);
    });
  });

  describe('save', () => {
    it('creates an empty list with no attendees, which is not the same as having no list', async () => {
      const { panel, listCreated } = await save();

      expect(listCreated).toBe(true);
      expect(panel).toMatchObject({ listSaved: true });
      expect(panel.savedAt).toBeInstanceOf(Date);
      expect(panel.students.every((student) => !student.attended)).toBe(true);
      expect(await testPrisma.diningAttendanceList.count()).toBe(1);
      expect(await testPrisma.diningAttendance.count()).toBe(0);
    });

    it('writes only the students that come and leaves the others alone', async () => {
      await save({ changes: [{ studentId: world.ana, attended: true }] });
      const second = await save({
        actorId: ADMIN_ID,
        changes: [{ studentId: world.luis, attended: true }],
      });

      expect(second.listCreated).toBe(false);
      expect(second.panel.students.map(({ id, attended }) => [id, attended])).toEqual([
        [world.luis, true],
        [world.ana, true],
      ]);
      expect(await testPrisma.diningAttendanceList.count()).toBe(1);
    });

    it('updates the same row when a student is saved again', async () => {
      await save({ changes: [{ studentId: world.ana, attended: true }] });

      const { panel } = await save({ changes: [{ studentId: world.ana, attended: false }] });

      expect(panel.students.find((s) => s.id === world.ana)?.attended).toBe(false);
      expect(await testPrisma.diningAttendance.count()).toBe(1);
    });

    it('records who created and who last saved the list and each row, and when', async () => {
      await save({ actorId: MEMBER_ID, changes: [{ studentId: world.ana, attended: true }] });
      await save({ actorId: ADMIN_ID, changes: [{ studentId: world.luis, attended: true }] });

      const list = await testPrisma.diningAttendanceList.findFirstOrThrow({
        include: { attendances: true },
      });
      expect(list).toMatchObject({ createdBy: MEMBER_ID, updatedBy: ADMIN_ID });
      expect(list.updatedAt.getTime()).toBeGreaterThanOrEqual(list.createdAt.getTime());
      const byStudent = new Map(list.attendances.map((row) => [row.studentId, row.updatedBy]));
      expect(byStudent.get(world.ana)).toBe(MEMBER_ID);
      expect(byStudent.get(world.luis)).toBe(ADMIN_ID);
    });

    it('adds a student without dining as added, counts them and leaves their record untouched', async () => {
      const { panel } = await save({ changes: [{ studentId: world.pablo, attended: true }] });

      expect(panel.students.find((s) => s.id === world.pablo)).toMatchObject({
        attended: true,
        added: true,
      });
      expect(panel.addableStudents).toEqual([]);
      const stored = await testPrisma.student.findUniqueOrThrow({ where: { id: world.pablo } });
      expect(stored).toMatchObject({ cafeteria: false, scholarship: null });
    });

    it('keeps the added mark of an existing row and removes an added student on request', async () => {
      await save({ changes: [{ studentId: world.pablo, attended: true }] });
      const again = await save({ changes: [{ studentId: world.pablo, attended: false }] });
      expect(again.panel.students.find((s) => s.id === world.pablo)).toMatchObject({
        attended: false,
        added: true,
      });

      const { panel } = await save({ removals: [world.pablo] });

      expect(panel.students.some((s) => s.id === world.pablo)).toBe(false);
      expect(panel.addableStudents.map((s) => s.id)).toEqual([world.pablo]);
    });

    it('rejects a student of another class and creates nothing, not even the list', async () => {
      const attempt = save({
        changes: [
          { studentId: world.ana, attended: true },
          { studentId: world.zoe, attended: true },
        ],
      });

      await expect(attempt).rejects.toBeInstanceOf(DiningAttendanceRejected);
      await expect(attempt).rejects.toMatchObject({
        issues: [{ field: 'changes[1].studentId', code: 'NOT_FOUND' }],
      });
      expect(await testPrisma.diningAttendanceList.count()).toBe(0);
      expect(await testPrisma.diningAttendance.count()).toBe(0);
    });

    describe('the meal type of an added student (US-COMEDOR-19)', () => {
      const mealTypeOf = async (studentId: string) =>
        (await testPrisma.student.findUniqueOrThrow({ where: { id: studentId } })).mealTypeId;

      it('saves it in the record of the added student in the same save, and the panel already shows it', async () => {
        const { panel } = await save({
          changes: [{ studentId: world.pablo, attended: true, mealTypeId: world.vegetarian }],
        });

        expect(await mealTypeOf(world.pablo)).toBe(world.vegetarian);
        expect(panel.students.find((s) => s.id === world.pablo)).toMatchObject({
          added: true,
          mealType: { id: world.vegetarian, name: 'Vegetariana' },
        });
        const stored = await testPrisma.student.findUniqueOrThrow({ where: { id: world.pablo } });
        expect(stored).toMatchObject({ cafeteria: false, scholarship: null });
      });

      it('changes the meal type of an added student who already was in the list', async () => {
        await save({ changes: [{ studentId: world.pablo, attended: true }] });

        await save({
          changes: [{ studentId: world.pablo, attended: true, mealTypeId: world.vegetarian }],
        });

        expect(await mealTypeOf(world.pablo)).toBe(world.vegetarian);
      });

      it('leaves the record alone when the change carries no meal type', async () => {
        await save({ changes: [{ studentId: world.pablo, attended: true }] });

        expect(await mealTypeOf(world.pablo)).toBe(world.glutenFree);
      });

      it('rejects a meal type for a student with dining and saves nothing', async () => {
        const attempt = save({
          changes: [{ studentId: world.luis, attended: true, mealTypeId: world.vegetarian }],
        });

        await expect(attempt).rejects.toMatchObject({
          issues: [{ field: 'changes[0].mealTypeId', code: 'NOT_ALLOWED' }],
        });
        expect(await mealTypeOf(world.luis)).toBeNull();
        expect(await testPrisma.diningAttendanceList.count()).toBe(0);
      });

      it.each([
        ['a meal type of another school', 'foreign'],
        ['an unknown meal type', 'unknown'],
      ])(
        'rejects %s with NOT_FOUND, saves nothing and does not create the list',
        async (_n, kind) => {
          const mealTypeId = kind === 'foreign' ? nextId() : '0192f5a0-0000-7000-8000-0000000000ff';
          if (kind === 'foreign') {
            await testPrisma.mealType.create({
              data: {
                id: mealTypeId,
                schoolId: OTHER_SCHOOL_ID,
                name: 'Halal',
                normalizedName: 'halal',
                color: 'blue',
              },
            });
          }

          const attempt = save({
            changes: [
              { studentId: world.ana, attended: true },
              { studentId: world.pablo, attended: true, mealTypeId },
            ],
          });

          await expect(attempt).rejects.toMatchObject({
            issues: [{ field: 'changes[1].mealTypeId', code: 'NOT_FOUND' }],
          });
          expect(await mealTypeOf(world.pablo)).toBe(world.glutenFree);
          expect(await testPrisma.diningAttendanceList.count()).toBe(0);
          expect(await testPrisma.diningAttendance.count()).toBe(0);
        },
      );

      it('does not save the meal type when the day is not open', async () => {
        await expect(
          save({
            date: '2026-11-11',
            changes: [{ studentId: world.pablo, attended: true, mealTypeId: world.vegetarian }],
          }),
        ).rejects.toBeInstanceOf(DiningDayNotOpen);

        expect(await mealTypeOf(world.pablo)).toBe(world.glutenFree);
      });
    });

    it('rejects removing a student with dining', async () => {
      await save({ changes: [{ studentId: world.ana, attended: true }] });

      await expect(save({ removals: [world.ana] })).rejects.toMatchObject({
        issues: [{ field: 'removals[0]', code: 'NOT_ALLOWED' }],
      });
      expect(await testPrisma.diningAttendance.count()).toBe(1);
    });

    it.each([
      ['a Saturday', '2026-11-07'],
      ['a day without dining', '2026-10-12'],
      ['tomorrow', '2026-11-11'],
      ['a day after the period', '2027-07-15'],
    ])('throws DiningDayNotOpen for %s and creates no list', async (_name, day) => {
      await expect(save({ date: day })).rejects.toBeInstanceOf(DiningDayNotOpen);
      expect(await testPrisma.diningAttendanceList.count()).toBe(0);
    });

    it('throws DiningDayNotOpen without an active calendar or with an archived one', async () => {
      await calendars.archive(SCHOOL_ID, CALENDAR_ID, new Date(), true);

      await expect(save()).rejects.toBeInstanceOf(DiningDayNotOpen);
    });

    it('lets an administrator create or correct the list of a past day', async () => {
      const { panel } = await save({
        actorId: ADMIN_ID,
        date: '2026-11-03',
        changes: [{ studentId: world.ana, attended: true }],
      });

      expect(panel).toMatchObject({ date: '2026-11-03', status: 'OPEN', listSaved: true });
    });

    it('does not know the class of another school', async () => {
      await expect(save({ schoolId: OTHER_SCHOOL_ID })).rejects.toBeInstanceOf(DiningClassNotFound);
    });
  });

  describe('the names saved in the list', () => {
    it('saves the name of the class and of the course when the list is created, and keeps them after a rename', async () => {
      await save({ changes: [{ studentId: world.ana, attended: true }] });
      await testPrisma.schoolClass.update({ where: { id: world.classA }, data: { name: 'A1' } });
      await testPrisma.course.update({
        where: { id: world.courseId },
        data: { name: '1º Educación Primaria' },
      });

      await save({ actorId: ADMIN_ID, changes: [{ studentId: world.luis, attended: true }] });

      const stored = await testPrisma.diningAttendanceList.findFirstOrThrow();
      expect(stored).toMatchObject({ className: 'A', courseName: '1º Primaria' });
    });
  });

  describe('attendees of a day', () => {
    it('adds the attendees of every list of the school on that day, 0 without lists, and nothing from other days or schools', async () => {
      expect(await attendance.countAttendees(SCHOOL_ID, TODAY)).toBe(0);
      await save({
        changes: [
          { studentId: world.ana, attended: true },
          { studentId: world.luis, attended: false },
          { studentId: world.pablo, attended: true },
        ],
      });
      await save({ classId: world.classB, changes: [{ studentId: world.zoe, attended: true }] });
      await save({
        actorId: ADMIN_ID,
        date: '2026-11-09',
        changes: [{ studentId: world.ana, attended: true }],
      });

      expect(await attendance.countAttendees(SCHOOL_ID, TODAY)).toBe(3);
      expect(await attendance.countAttendees(SCHOOL_ID, '2026-11-09')).toBe(1);
      expect(await attendance.countAttendees(OTHER_SCHOOL_ID, TODAY)).toBe(0);
    });
  });

  describe('the history survives the changes of the students', () => {
    it('keeps showing a student who moved to another class in the list they were in', async () => {
      await save({ changes: [{ studentId: world.ana, attended: true }] });
      await testPrisma.student.update({
        where: { id: world.ana },
        data: { classId: world.classB },
      });

      const before = await attendance.getPanel(SCHOOL_ID, world.classA, TODAY, TODAY);
      const other = await attendance.getPanel(SCHOOL_ID, world.classB, TODAY, TODAY);

      expect(before.students.find((s) => s.id === world.ana)?.attended).toBe(true);
      // En su clase nueva aparece como cualquier alumno de comedor, sin la asistencia de la anterior.
      expect(other.students.find((s) => s.id === world.ana)?.attended).toBe(false);
    });

    it('keeps the attendance of a student who leaves the dining service and does not list them by default', async () => {
      await save({ changes: [{ studentId: world.luis, attended: true }] });
      await testPrisma.student.update({ where: { id: world.luis }, data: { cafeteria: false } });

      const today = await attendance.getPanel(SCHOOL_ID, world.classA, TODAY, TODAY);
      const tomorrow = await attendance.getPanel(SCHOOL_ID, world.classA, '2026-11-09', TODAY);

      expect(today.students.find((s) => s.id === world.luis)).toMatchObject({ attended: true });
      expect(tomorrow.students.some((s) => s.id === world.luis)).toBe(false);
      expect(tomorrow.addableStudents.some((s) => s.id === world.luis)).toBe(true);
    });

    it('keeps the rows of a deleted student, without showing them', async () => {
      await save({ changes: [{ studentId: world.ana, attended: true }] });
      await testPrisma.student.delete({ where: { id: world.ana } });

      const panel = await attendance.getPanel(SCHOOL_ID, world.classA, TODAY, TODAY);

      expect(panel.students.some((s) => s.id === world.ana)).toBe(false);
      const rows = await testPrisma.diningAttendance.findMany();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ studentId: world.ana, attended: true });
    });

    it('keeps the lists of a class whose course is deleted', async () => {
      await save({ changes: [{ studentId: world.ana, attended: true }] });
      await testPrisma.course.delete({ where: { id: world.courseId } });

      expect(
        await testPrisma.diningAttendanceList.count({ where: { classId: world.classA } }),
      ).toBe(1);
    });
  });

  describe('the calendar rules that depend on the lists', () => {
    beforeEach(async () => {
      // La lista de «A» del 14 de octubre y la del 15, creadas por un administrador.
      await save({
        actorId: ADMIN_ID,
        date: '2026-10-14',
        changes: [{ studentId: world.ana, attended: true }],
      });
      await save({ actorId: ADMIN_ID, date: '2026-10-15' });
    });

    it('rejects marking days with a list as without dining, listing them, and saves nothing', async () => {
      const attempt = calendars.replaceClosedDays(SCHOOL_ID, CALENDAR_ID, [
        '2026-10-13',
        '2026-10-14',
        '2026-10-15',
      ]);

      await expect(attempt).rejects.toBeInstanceOf(DiningClosedDaysHaveLists);
      await expect(attempt).rejects.toMatchObject({ dates: ['2026-10-14', '2026-10-15'] });
      const calendar = await calendars.findById(SCHOOL_ID, CALENDAR_ID);
      expect(calendar?.closedDays).toEqual(['2026-10-12']);
    });

    it('accepts the days without a list', async () => {
      const calendar = await calendars.replaceClosedDays(SCHOOL_ID, CALENDAR_ID, ['2026-10-13']);

      expect(calendar.closedDays).toEqual(['2026-10-13']);
    });

    it('rejects an end before the last list and a start after the first one, and accepts the limits', async () => {
      await expect(
        calendars.update(SCHOOL_ID, CALENDAR_ID, { endDate: '2026-10-14' }),
      ).rejects.toMatchObject({
        fields: ['endDate'],
      });
      await expect(
        calendars.update(SCHOOL_ID, CALENDAR_ID, { startDate: '2026-10-15' }),
      ).rejects.toBeInstanceOf(DiningPeriodExcludesLists);
      const limits = await calendars.update(SCHOOL_ID, CALENDAR_ID, {
        startDate: '2026-10-14',
        endDate: '2026-10-15',
      });

      expect(limits).toMatchObject({ startDate: '2026-10-14', endDate: '2026-10-15' });
    });

    it('counts as without list the past dining days that no class has a list for', async () => {
      const calendar = await calendars.findById(SCHOOL_ID, CALENDAR_ID);

      expect(calendar?.daysWithoutList).toContain('2026-09-01');
      expect(calendar?.daysWithoutList).toContain('2026-11-09');
      expect(calendar?.daysWithoutList).not.toContain('2026-10-14'); // con lista
      expect(calendar?.daysWithoutList).not.toContain('2026-10-12'); // sin comedor
      expect(calendar?.daysWithoutList).not.toContain('2026-10-10'); // sábado
      expect(calendar?.daysWithoutList).not.toContain(TODAY); // hoy aún se pasa lista
    });

    it('asks for confirmation to archive with days without a list, and archives with it', async () => {
      const attempt = calendars.archive(SCHOOL_ID, CALENDAR_ID, new Date(), false);

      await expect(attempt).rejects.toBeInstanceOf(DiningCalendarDaysWithoutList);
      expect((await calendars.findById(SCHOOL_ID, CALENDAR_ID))?.archivedAt).toBeNull();
      const archived = await calendars.archive(SCHOOL_ID, CALENDAR_ID, new Date(), true);
      expect(archived.archivedAt).not.toBeNull();
    });

    it('archives without confirming when every past dining day has a list', async () => {
      // Sin días pasados de comedor sin lista: el periodo empieza hoy.
      await testPrisma.diningAttendance.deleteMany();
      await testPrisma.diningAttendanceList.deleteMany();
      await calendars.update(SCHOOL_ID, CALENDAR_ID, { startDate: TODAY });

      const archived = await calendars.archive(SCHOOL_ID, CALENDAR_ID, new Date(), false);

      expect(archived.archivedAt).not.toBeNull();
    });
  });

  describe('at the same time', () => {
    it('adds up two saves of different students into the same list', async () => {
      const results = await Promise.all([
        save({ actorId: MEMBER_ID, changes: [{ studentId: world.ana, attended: true }] }),
        save({ actorId: ADMIN_ID, changes: [{ studentId: world.luis, attended: true }] }),
      ]);

      expect(results.filter((result) => result.listCreated)).toHaveLength(1);
      expect(await testPrisma.diningAttendanceList.count()).toBe(1);
      const rows = await testPrisma.diningAttendance.findMany({ where: { attended: true } });
      expect(rows.map((row) => row.studentId).sort()).toEqual([world.ana, world.luis].sort());
    });

    it.each([0, 1, 2, 3, 4])(
      'either saves the list and rejects the closed day, or closes the day and rejects the list (round %i)',
      async () => {
        const day = '2026-11-09';
        const [saved, closed] = await Promise.allSettled([
          save({ date: day, changes: [{ studentId: world.ana, attended: true }] }),
          calendars.replaceClosedDays(SCHOOL_ID, CALENDAR_ID, ['2026-10-12', day]),
        ]);

        const lists = await testPrisma.diningAttendanceList.count({ where: { date: date(day) } });
        const closedDays = (await calendars.findById(SCHOOL_ID, CALENDAR_ID))?.closedDays ?? [];
        if (saved.status === 'fulfilled') {
          expect(closed.status).toBe('rejected');
          expect(lists).toBe(1);
          expect(closedDays).not.toContain(day);
        } else {
          expect(saved.reason).toBeInstanceOf(DiningDayNotOpen);
          expect(lists).toBe(0);
          expect(closedDays).toContain(day);
        }
        // Nunca un día cerrado con lista.
        expect(lists > 0 && closedDays.includes(day)).toBe(false);
        // Se limpia para la ronda siguiente de la misma prueba.
        await testPrisma.diningAttendance.deleteMany();
        await testPrisma.diningAttendanceList.deleteMany();
      },
    );
  });
});
