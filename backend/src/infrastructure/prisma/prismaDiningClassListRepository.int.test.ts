import { beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';
import { PrismaDiningClassListRepository } from './prismaDiningClassListRepository.js';

const repository = new PrismaDiningClassListRepository(testPrisma);

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const USER_ID = '0192f5a0-0000-7000-8000-000000000a01';
const CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d01';
const OTHER_CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d02';
const MEAL_TYPE_ID = '0192f5a0-0000-7000-8000-000000000f01';

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(12000 + ++sequence).padStart(12, '0')}`;
const date = (text: string) => new Date(`${text}T00:00:00.000Z`);

interface Mark {
  studentId: string;
  attended: boolean;
  added?: boolean;
}

describe('PrismaDiningClassListRepository', () => {
  let classA: string;
  let classB: string;
  let courseId: string;

  async function seedStudent(
    lastName: string,
    firstName: string,
    classId: string | null,
    extra: {
      mealTypeId?: string | null;
      observations?: string | null;
      scholarship?: boolean;
      cafeteria?: boolean;
    } = {},
  ) {
    const id = nextId();
    await testPrisma.student.create({
      data: {
        id,
        schoolId: SCHOOL_ID,
        courseId,
        classId,
        firstName,
        lastName,
        cafeteria: extra.cafeteria ?? true,
        scholarship: extra.scholarship ?? false,
        mealTypeId: extra.mealTypeId ?? null,
        observations: extra.observations ?? null,
      },
    });
    return id;
  }

  async function seedList(
    classId: string,
    day: string,
    marks: Mark[],
    options: { calendarId?: string; className?: string; courseName?: string } = {},
  ) {
    const id = nextId();
    await testPrisma.diningAttendanceList.create({
      data: {
        id,
        schoolId: SCHOOL_ID,
        calendarId: options.calendarId ?? CALENDAR_ID,
        classId,
        className: options.className ?? 'A',
        courseName: options.courseName ?? '1º Primaria',
        date: date(day),
        createdBy: USER_ID,
        updatedBy: USER_ID,
      },
    });
    await testPrisma.diningAttendance.createMany({
      data: marks.map((mark) => ({
        listId: id,
        studentId: mark.studentId,
        attended: mark.attended,
        added: mark.added ?? false,
        updatedBy: USER_ID,
      })),
    });
  }

  beforeEach(async () => {
    sequence = 0;
    for (const [id, name] of [
      [SCHOOL_ID, 'ceipuno'],
      [OTHER_SCHOOL_ID, 'ceipdos'],
    ] as const) {
      await testPrisma.school.create({
        data: { id, name, normalizedName: name, municipalityCode: '46250' },
      });
    }
    await testPrisma.user.create({
      data: {
        id: USER_ID,
        schoolId: SCHOOL_ID,
        email: 'admin@example.com',
        passwordHash: 'x'.repeat(60),
        firstName: 'Ana',
        lastName: 'García',
        role: 'ADMIN',
      },
    });
    for (const id of [CALENDAR_ID, OTHER_CALENDAR_ID]) {
      await testPrisma.diningCalendar.create({
        data: {
          id,
          schoolId: SCHOOL_ID,
          name: id === CALENDAR_ID ? '2026-2027' : '2025-2026',
          normalizedName: id === CALENDAR_ID ? '2026-2027' : '2025-2026',
          startDate: date('2026-09-01'),
          endDate: date('2027-06-30'),
          archivedAt: id === CALENDAR_ID ? null : new Date('2026-08-01T00:00:00Z'),
        },
      });
    }
    classA = nextId();
    classB = nextId();
    courseId = nextId();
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
    await testPrisma.mealType.create({
      data: {
        id: MEAL_TYPE_ID,
        schoolId: SCHOOL_ID,
        name: 'Sin gluten',
        normalizedName: 'sin gluten',
        color: 'blue',
      },
    });
  });

  it('returns only the attendees, with the record as it is today and the mark of the day', async () => {
    const ana = await seedStudent('García', 'Ana', classA, {
      mealTypeId: MEAL_TYPE_ID,
      observations: 'Alergia a las nueces',
      scholarship: true,
    });
    const luis = await seedStudent('Abad', 'Luis', classA);
    const pablo = await seedStudent('Mora', 'Pablo', classA);
    await seedList(classA, '2026-11-09', [
      { studentId: ana, attended: true },
      { studentId: luis, attended: true, added: true },
      { studentId: pablo, attended: false },
    ]);

    const data = await repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-09');

    expect(data).toMatchObject({ className: 'A', courseName: '1º Primaria' });
    expect(data?.attendees).toHaveLength(2);
    expect(data?.attendees).toEqual(
      expect.arrayContaining([
        {
          studentId: ana,
          added: false,
          record: {
            lastName: 'García',
            firstName: 'Ana',
            mealType: { id: MEAL_TYPE_ID, name: 'Sin gluten', color: 'blue' },
            observations: 'Alergia a las nueces',
          },
        },
        {
          studentId: luis,
          added: true,
          record: {
            lastName: 'Abad',
            firstName: 'Luis',
            mealType: null,
            observations: null,
          },
        },
      ]),
    );
  });

  it('shows the current name and color of the meal type, and null without one', async () => {
    const ana = await seedStudent('García', 'Ana', classA, { mealTypeId: MEAL_TYPE_ID });
    await seedList(classA, '2026-11-09', [{ studentId: ana, attended: true }]);
    await testPrisma.mealType.update({
      where: { id: MEAL_TYPE_ID },
      data: { name: 'Celíaco', color: 'orange' },
    });

    const data = await repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-09');

    expect(data?.attendees[0]?.record?.mealType).toEqual({
      id: MEAL_TYPE_ID,
      name: 'Celíaco',
      color: 'orange',
    });
  });

  it('keeps the meal type of a student added by hand who has no cafeteria today', async () => {
    const pablo = await seedStudent('Mora', 'Pablo', classA, {
      mealTypeId: MEAL_TYPE_ID,
      cafeteria: false,
    });
    await seedList(classA, '2026-11-09', [{ studentId: pablo, attended: true, added: true }]);

    const data = await repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-09');

    expect(data?.attendees).toEqual([
      {
        studentId: pablo,
        added: true,
        record: {
          lastName: 'Mora',
          firstName: 'Pablo',
          mealType: { id: MEAL_TYPE_ID, name: 'Sin gluten', color: 'blue' },
          observations: null,
        },
      },
    ]);
  });

  it('does not read the scholarship of the students', async () => {
    const ana = await seedStudent('García', 'Ana', classA, { scholarship: true });
    await seedList(classA, '2026-11-09', [{ studentId: ana, attended: true }]);

    const data = await repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-09');

    expect(data?.attendees[0]?.record).not.toHaveProperty('scholarship');
  });

  it('shows a student whose record was deleted without a record', async () => {
    const ana = await seedStudent('García', 'Ana', classA);
    await seedList(classA, '2026-11-09', [{ studentId: ana, attended: true }]);
    await testPrisma.student.delete({ where: { id: ana } });

    const data = await repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-09');

    expect(data?.attendees).toEqual([{ studentId: ana, added: false, record: null }]);
  });

  it('keeps a student of the list of the day after moving to another class', async () => {
    const luis = await seedStudent('Abad', 'Luis', classA);
    await seedList(classA, '2026-11-10', [{ studentId: luis, attended: true }]);
    await testPrisma.student.update({ where: { id: luis }, data: { classId: classB } });

    const data = await repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-10');

    expect(data?.attendees.map((attendee) => attendee.studentId)).toEqual([luis]);
    await expect(
      repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classB, '2026-11-10'),
    ).resolves.toBeNull();
  });

  it('keeps the names of the class and the course saved in the list', async () => {
    const ana = await seedStudent('García', 'Ana', classA);
    await seedList(classA, '2026-11-09', [{ studentId: ana, attended: true }], {
      className: 'Z',
      courseName: 'Antiguo',
    });

    const data = await repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-09');

    expect(data).toMatchObject({ className: 'Z', courseName: 'Antiguo' });
  });

  it('returns the list with no attendees when it was saved empty', async () => {
    const pablo = await seedStudent('Mora', 'Pablo', classB);
    await seedList(classB, '2026-11-09', [{ studentId: pablo, attended: false }], {
      className: 'B',
    });

    await expect(
      repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classB, '2026-11-09'),
    ).resolves.toEqual({ className: 'B', courseName: '1º Primaria', attendees: [] });
  });

  it('returns null without a list for that class, day, calendar or school', async () => {
    const ana = await seedStudent('García', 'Ana', classA);
    await seedList(classA, '2026-11-09', [{ studentId: ana, attended: true }]);

    await expect(
      repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classB, '2026-11-09'),
    ).resolves.toBeNull();
    await expect(
      repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-10'),
    ).resolves.toBeNull();
    await expect(
      repository.findAttendees(SCHOOL_ID, OTHER_CALENDAR_ID, classA, '2026-11-09'),
    ).resolves.toBeNull();
    await expect(
      repository.findAttendees(OTHER_SCHOOL_ID, CALENDAR_ID, classA, '2026-11-09'),
    ).resolves.toBeNull();
  });

  it('does not show the record of a student of another school with the same identifier', async () => {
    const ana = nextId();
    await testPrisma.student.create({
      data: {
        id: ana,
        schoolId: OTHER_SCHOOL_ID,
        firstName: 'Intrusa',
        lastName: 'Ajena',
        cafeteria: true,
        scholarship: false,
      },
    });
    await seedList(classA, '2026-11-09', [{ studentId: ana, attended: true }]);

    const data = await repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-09');

    expect(data?.attendees).toEqual([{ studentId: ana, added: false, record: null }]);
  });

  it('reads a list of 30 attendees in under a second', async () => {
    const marks: Mark[] = [];
    for (let index = 0; index < 30; index += 1) {
      marks.push({
        studentId: await seedStudent(`Apellido${index}`, `Nombre${index}`, classA),
        attended: true,
      });
    }
    await seedList(classA, '2026-11-09', marks);

    const start = performance.now();
    const data = await repository.findAttendees(SCHOOL_ID, CALENDAR_ID, classA, '2026-11-09');

    expect(performance.now() - start).toBeLessThan(1000);
    expect(data?.attendees).toHaveLength(30);
  });
});
