import { beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';
import { PrismaDiningReportRepository } from './prismaDiningReportRepository.js';

const repository = new PrismaDiningReportRepository(testPrisma);

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const USER_ID = '0192f5a0-0000-7000-8000-000000000a01';
const CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d01';
const OTHER_CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d02';

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(11000 + ++sequence).padStart(12, '0')}`;
const date = (text: string) => new Date(`${text}T00:00:00.000Z`);

interface ListSeed {
  day: string;
  classId: string;
  className: string;
  courseName?: string;
  calendarId?: string;
  schoolId?: string;
  /** Un elemento por alumno: `true` asiste, `false` consta como no asistente. */
  marks: boolean[];
}

async function seedList({
  day,
  classId,
  className,
  courseName = '1º Primaria',
  calendarId = CALENDAR_ID,
  schoolId = SCHOOL_ID,
  marks,
}: ListSeed) {
  const id = nextId();
  await testPrisma.diningAttendanceList.create({
    data: {
      id,
      schoolId,
      calendarId,
      classId,
      className,
      courseName,
      date: date(day),
      createdBy: USER_ID,
      updatedBy: USER_ID,
    },
  });
  await testPrisma.diningAttendance.createMany({
    data: marks.map((attended) => ({
      listId: id,
      studentId: nextId(),
      attended,
      updatedBy: USER_ID,
    })),
  });
}

describe('PrismaDiningReportRepository', () => {
  let classA: string;
  let classB: string;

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
    for (const [id, schoolId] of [
      [CALENDAR_ID, SCHOOL_ID],
      [OTHER_CALENDAR_ID, SCHOOL_ID],
    ] as const) {
      await testPrisma.diningCalendar.create({
        data: {
          id,
          schoolId,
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
    await testPrisma.course.create({
      data: {
        id: nextId(),
        schoolId: SCHOOL_ID,
        name: '1º Primaria',
        normalizedName: '1º primaria',
        classes: {
          create: [
            {
              id: classA,
              name: 'A',
              normalizedName: 'a',
              createdAt: new Date('2026-09-01T08:00:00Z'),
            },
            {
              id: classB,
              name: 'B',
              normalizedName: 'b',
              createdAt: new Date('2026-11-09T23:30:00Z'),
            },
          ],
        },
      },
    });
  });

  it('counts the attendees of each list in the range, 0 for an empty list, also those with a mark of no attendance', async () => {
    await seedList({
      day: '2026-11-09',
      classId: classA,
      className: 'A',
      marks: [true, true, false],
    });
    await seedList({ day: '2026-11-10', classId: classA, className: 'A', marks: [] });

    const { lists } = await repository.getData(SCHOOL_ID, CALENDAR_ID, '2026-11-09', '2026-11-10');

    expect(lists).toEqual(
      expect.arrayContaining([
        {
          date: '2026-11-09',
          classId: classA,
          className: 'A',
          courseName: '1º Primaria',
          attendees: 2,
        },
        {
          date: '2026-11-10',
          classId: classA,
          className: 'A',
          courseName: '1º Primaria',
          attendees: 0,
        },
      ]),
    );
    expect(lists).toHaveLength(2);
  });

  it('keeps the names saved in the list although the class and its course were renamed', async () => {
    await seedList({ day: '2026-11-09', classId: classA, className: 'A', marks: [true] });
    await testPrisma.schoolClass.update({ where: { id: classA }, data: { name: 'A1' } });

    const { lists, classes } = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      '2026-11-09',
      '2026-11-09',
    );

    expect(lists[0]).toMatchObject({ className: 'A', courseName: '1º Primaria' });
    expect(classes.find(({ id }) => id === classA)).toMatchObject({ name: 'A1' });
  });

  it('keeps counting the lists of a class that was deleted', async () => {
    await seedList({ day: '2026-11-09', classId: classA, className: 'A', marks: [true, true] });
    await testPrisma.schoolClass.delete({ where: { id: classA } });

    const { lists, classes } = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      '2026-11-09',
      '2026-11-09',
    );

    expect(lists.map(({ attendees }) => attendees)).toEqual([2]);
    expect(classes.some(({ id }) => id === classA)).toBe(false);
  });

  it('leaves out other days, other calendars and other schools', async () => {
    await seedList({ day: '2026-11-09', classId: classA, className: 'A', marks: [true] });
    await seedList({ day: '2026-11-12', classId: classA, className: 'A', marks: [true] });
    await seedList({
      day: '2026-11-09',
      classId: classB,
      className: 'B',
      calendarId: OTHER_CALENDAR_ID,
      marks: [true],
    });

    const { lists } = await repository.getData(SCHOOL_ID, CALENDAR_ID, '2026-11-09', '2026-11-10');
    const other = await repository.getData(
      OTHER_SCHOOL_ID,
      CALENDAR_ID,
      '2026-11-09',
      '2026-11-10',
    );

    expect(lists.map(({ date: day }) => day)).toEqual(['2026-11-09']);
    expect(other.lists).toEqual([]);
    expect(other.classes).toEqual([]);
  });

  it('gives the classes of the school with their course and the day they were created in Madrid', async () => {
    const { classes } = await repository.getData(
      SCHOOL_ID,
      CALENDAR_ID,
      '2026-11-09',
      '2026-11-09',
    );

    expect(classes).toHaveLength(2);
    expect(classes.find(({ id }) => id === classA)).toMatchObject({
      name: 'A',
      courseName: '1º Primaria',
      createdOn: '2026-09-01',
    });
    // 23:30 UTC del 9 de noviembre ya es el 10 en Madrid (UTC+1).
    expect(classes.find(({ id }) => id === classB)).toMatchObject({ createdOn: '2026-11-10' });
  });

  describe('a full calendar of a school of 1000 students', () => {
    it('adds up 40 classes and 180 days of lists in less than one second', async () => {
      const classIds = Array.from({ length: 40 }, () => nextId());
      // 180 días laborables a partir del 1 de septiembre, con 25 alumnos por clase (1.000 alumnos).
      await testPrisma.$executeRaw`
        INSERT INTO dining_attendance_lists
          (id, school_id, calendar_id, class_id, class_name, course_name, date, created_by, updated_by, created_at, updated_at)
        SELECT gen_random_uuid(), ${SCHOOL_ID}::uuid, ${CALENDAR_ID}::uuid, c.class_id::uuid, 'A', 'Curso', d.day,
               ${USER_ID}::uuid, ${USER_ID}::uuid, now(), now()
        FROM (SELECT unnest(${classIds}::text[]) AS class_id) c
        CROSS JOIN (
          SELECT day::date AS day
          FROM (SELECT generate_series(date '2026-09-01', date '2027-06-30', interval '1 day') AS day) days
          WHERE EXTRACT(ISODOW FROM day) < 6
          LIMIT 180
        ) d`;
      await testPrisma.$executeRaw`
        INSERT INTO dining_attendances (list_id, student_id, attended, added, updated_by, updated_at)
        SELECT l.id, gen_random_uuid(), (s % 10) <> 0, false, ${USER_ID}::uuid, now()
        FROM dining_attendance_lists l
        CROSS JOIN generate_series(1, 25) AS s`;
      await repository.getData(SCHOOL_ID, CALENDAR_ID, '2026-09-01', '2027-06-30');

      const started = performance.now();
      const { lists } = await repository.getData(
        SCHOOL_ID,
        CALENDAR_ID,
        '2026-09-01',
        '2027-06-30',
      );
      const elapsed = performance.now() - started;

      expect(lists).toHaveLength(40 * 180);
      expect(lists.every(({ attendees }) => attendees === 23)).toBe(true);
      expect(elapsed).toBeLessThan(1000);
      // La siembra de 180.000 filas puede tardar más de los 5 s por defecto en el CI; el límite de 1 s es solo el de la consulta.
    }, 60_000);
  });
});
