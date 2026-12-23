import { beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';
import { PrismaDiningClassMonthRepository } from './prismaDiningClassMonthRepository.js';

const repository = new PrismaDiningClassMonthRepository(testPrisma);

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const USER_ID = '0192f5a0-0000-7000-8000-000000000a01';
const CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d01';
const OTHER_CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d02';
const MEAL_TYPE_ID = '0192f5a0-0000-7000-8000-000000000f01';

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(13000 + ++sequence).padStart(12, '0')}`;
const date = (text: string) => new Date(`${text}T00:00:00.000Z`);

interface Mark {
  studentId: string;
  attended: boolean;
  added?: boolean;
}

describe('PrismaDiningClassMonthRepository', () => {
  let classA: string;
  let classB: string;
  let courseId: string;
  let otherCourseId: string;

  async function seedStudent(
    lastName: string,
    firstName: string,
    options: { schoolId?: string; mealTypeId?: string | null } = {},
  ) {
    const id = nextId();
    const schoolId = options.schoolId ?? SCHOOL_ID;
    await testPrisma.student.create({
      data: {
        id,
        schoolId,
        courseId: schoolId === SCHOOL_ID ? courseId : otherCourseId,
        classId: null,
        firstName,
        lastName,
        cafeteria: true,
        scholarship: false,
        mealTypeId: options.mealTypeId ?? null,
      },
    });
    return id;
  }

  async function seedList(
    classId: string,
    day: string,
    marks: Mark[],
    options: { calendarId?: string; schoolId?: string; className?: string } = {},
  ) {
    const id = nextId();
    await testPrisma.diningAttendanceList.create({
      data: {
        id,
        schoolId: options.schoolId ?? SCHOOL_ID,
        calendarId: options.calendarId ?? CALENDAR_ID,
        classId,
        className: options.className ?? 'A',
        courseName: '1º Primaria',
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
    otherCourseId = nextId();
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
    await testPrisma.course.create({
      data: {
        id: otherCourseId,
        schoolId: OTHER_SCHOOL_ID,
        name: '1º Primaria',
        normalizedName: '1º primaria',
      },
    });
    await testPrisma.mealType.create({
      data: {
        id: MEAL_TYPE_ID,
        schoolId: SCHOOL_ID,
        name: 'Sin gluten',
        normalizedName: 'sin gluten',
        color: 'orange',
      },
    });
  });

  it('reads the current class with the day of its creation in Madrid time', async () => {
    // 23:30 UTC del 3 de diciembre ya es el 4 en Madrid (UTC+1).
    await testPrisma.schoolClass.update({
      where: { id: classA },
      data: { createdAt: new Date('2026-12-03T23:30:00Z') },
    });

    const data = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      classA,
      '2026-12-01',
      '2026-12-31',
    );

    expect(data.currentClass).toEqual({
      name: 'A',
      courseName: '1º Primaria',
      createdOn: '2026-12-04',
    });
  });

  it('has no current class for another school or a missing class', async () => {
    const other = await repository.getData(
      OTHER_SCHOOL_ID,
      CALENDAR_ID,
      classA,
      '2026-12-01',
      '2026-12-31',
    );
    const missing = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      nextId(),
      '2026-12-01',
      '2026-12-31',
    );

    expect(other).toEqual({ currentClass: null, lists: [], students: [] });
    expect(missing.currentClass).toBeNull();
  });

  it('reads only the lists of the class, the calendar, the school and the range', async () => {
    const ana = await seedStudent('García', 'Ana');
    await seedList(classA, '2026-12-03', [{ studentId: ana, attended: true }]);
    await seedList(classA, '2026-12-31', [{ studentId: ana, attended: true }]);
    await seedList(classA, '2026-11-30', [{ studentId: ana, attended: true }]);
    await seedList(classA, '2027-01-04', [{ studentId: ana, attended: true }]);
    await seedList(classB, '2026-12-03', [{ studentId: ana, attended: true }]);
    await seedList(classA, '2026-12-04', [{ studentId: ana, attended: true }], {
      calendarId: OTHER_CALENDAR_ID,
    });

    const data = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      classA,
      '2026-12-01',
      '2026-12-31',
    );

    expect(data.lists.map((list) => list.date).sort()).toEqual(['2026-12-03', '2026-12-31']);
  });

  it('returns the names saved in each list and only the students who attended, added ones included', async () => {
    const ana = await seedStudent('García', 'Ana');
    const luis = await seedStudent('Abad', 'Luis');
    const pablo = await seedStudent('Mora', 'Pablo');
    await seedList(
      classA,
      '2026-12-03',
      [
        { studentId: ana, attended: true },
        { studentId: luis, attended: true, added: true },
        { studentId: pablo, attended: false },
      ],
      { className: 'A1' },
    );
    await seedList(classA, '2026-12-04', []);

    const data = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      classA,
      '2026-12-01',
      '2026-12-31',
    );

    expect(data.lists).toHaveLength(2);
    const first = data.lists.find((list) => list.date === '2026-12-03');
    expect(first).toMatchObject({ className: 'A1', courseName: '1º Primaria' });
    expect([...(first?.studentIds ?? [])].sort()).toEqual([ana, luis].sort());
    expect(data.lists.find((list) => list.date === '2026-12-04')?.studentIds).toEqual([]);
    expect(data.students.map((student) => student.studentId).sort()).toEqual([ana, luis].sort());
  });

  it('reads the record and meal type of each student as they are today', async () => {
    const ana = await seedStudent('García', 'Ana', { mealTypeId: MEAL_TYPE_ID });
    const luis = await seedStudent('Abad', 'Luis');
    await seedList(classA, '2026-12-03', [
      { studentId: ana, attended: true },
      { studentId: luis, attended: true },
    ]);

    const data = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      classA,
      '2026-12-01',
      '2026-12-31',
    );

    expect(data.students).toEqual(
      expect.arrayContaining([
        {
          studentId: ana,
          lastName: 'García',
          firstName: 'Ana',
          mealType: { id: MEAL_TYPE_ID, name: 'Sin gluten', color: 'orange' },
        },
        { studentId: luis, lastName: 'Abad', firstName: 'Luis', mealType: null },
      ]),
    );
  });

  it('has no record for a deleted student or one of another school', async () => {
    const gone = await seedStudent('Borrado', 'Ana');
    const foreign = await seedStudent('Ajeno', 'Eva', { schoolId: OTHER_SCHOOL_ID });
    await seedList(classA, '2026-12-03', [
      { studentId: gone, attended: true },
      { studentId: foreign, attended: true },
    ]);
    await testPrisma.student.delete({ where: { id: gone } });

    const data = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      classA,
      '2026-12-01',
      '2026-12-31',
    );

    expect([...(data.lists[0]?.studentIds ?? [])].sort()).toEqual([gone, foreign].sort());
    expect(data.students).toEqual([]);
  });

  it('keeps the lists of a class that no longer exists', async () => {
    const ana = await seedStudent('García', 'Ana');
    await seedList(classA, '2026-12-03', [{ studentId: ana, attended: true }]);
    await testPrisma.schoolClass.delete({ where: { id: classA } });

    const data = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      classA,
      '2026-12-01',
      '2026-12-31',
    );

    expect(data.currentClass).toBeNull();
    expect(data.lists).toHaveLength(1);
  });

  it('answers in less than a second with 30 students and 23 days', async () => {
    const students: string[] = [];
    for (let index = 0; index < 30; index += 1) {
      students.push(await seedStudent(`Apellido${index}`, `Nombre${index}`));
    }
    // Diciembre de 2026 tiene 23 días laborables (un `CHECK` impide guardar listas en fin de semana).
    const days = Array.from(
      { length: 31 },
      (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`,
    ).filter((day) => ![0, 6].includes(date(day).getUTCDay()));
    for (const day of days) {
      await seedList(
        classA,
        day,
        students.map((studentId) => ({ studentId, attended: true })),
      );
    }

    const start = performance.now();
    const data = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      classA,
      '2026-12-01',
      '2026-12-31',
    );
    const elapsed = performance.now() - start;

    expect(data.lists).toHaveLength(23);
    expect(data.students).toHaveLength(30);
    expect(elapsed).toBeLessThan(1000);
  });
});
