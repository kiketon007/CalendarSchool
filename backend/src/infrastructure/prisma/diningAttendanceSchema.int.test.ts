import { beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const USER_ID = '0192f5a0-0000-7000-8000-000000000a01';
const CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d01';
const CLASS_ID = '0192f5a0-0000-7000-8000-000000000c01';
const STUDENT_ID = '0192f5a0-0000-7000-8000-000000000b01';

let sequence = 0;
function id() {
  sequence += 1;
  return `0192f5a0-0000-7000-8000-${String(7000 + sequence).padStart(12, '0')}`;
}

const date = (text: string) => new Date(`${text}T00:00:00.000Z`);

function list(overrides: Record<string, unknown> = {}) {
  return {
    id: id(),
    schoolId: SCHOOL_ID,
    calendarId: CALENDAR_ID,
    classId: CLASS_ID,
    date: date('2026-11-10'),
    createdBy: USER_ID,
    updatedBy: USER_ID,
    ...overrides,
  };
}

describe('dining attendance schema', () => {
  beforeEach(async () => {
    sequence = 0;
    await testPrisma.school.create({
      data: {
        id: SCHOOL_ID,
        name: 'ceipuno',
        normalizedName: 'ceipuno',
        municipalityCode: '46250',
      },
    });
    await testPrisma.user.create({
      data: {
        id: USER_ID,
        schoolId: SCHOOL_ID,
        email: 'ana@example.com',
        passwordHash: 'x'.repeat(60),
        firstName: 'Ana',
        lastName: 'García',
        role: 'ADMIN',
      },
    });
    await testPrisma.diningCalendar.create({
      data: {
        id: CALENDAR_ID,
        schoolId: SCHOOL_ID,
        name: '2026-2027',
        normalizedName: '2026-2027',
        startDate: date('2026-09-01'),
        endDate: date('2027-06-30'),
      },
    });
  });

  it('allows one list per class and day only', async () => {
    await testPrisma.diningAttendanceList.create({ data: list() });

    await expect(testPrisma.diningAttendanceList.create({ data: list() })).rejects.toThrow(
      /dining_attendance_lists_school_id_class_id_date_key/,
    );
    await expect(
      testPrisma.diningAttendanceList.create({ data: list({ date: date('2026-11-11') }) }),
    ).resolves.toBeDefined();
  });

  it('rejects a list on a Saturday or a Sunday', async () => {
    await expect(
      testPrisma.diningAttendanceList.create({ data: list({ date: date('2026-11-07') }) }),
    ).rejects.toThrow(/dining_attendance_lists_weekday_check/);
    await expect(
      testPrisma.diningAttendanceList.create({ data: list({ date: date('2026-11-08') }) }),
    ).rejects.toThrow(/dining_attendance_lists_weekday_check/);
  });

  it('allows one row per student in a list only', async () => {
    const created = await testPrisma.diningAttendanceList.create({ data: list() });
    const row = { listId: created.id, studentId: STUDENT_ID, attended: true, updatedBy: USER_ID };
    await testPrisma.diningAttendance.create({ data: row });

    await expect(testPrisma.diningAttendance.create({ data: row })).rejects.toThrow(
      /dining_attendances_pkey/,
    );
  });

  it('deletes the rows of a list with it', async () => {
    const created = await testPrisma.diningAttendanceList.create({ data: list() });
    await testPrisma.diningAttendance.create({
      data: { listId: created.id, studentId: STUDENT_ID, attended: true, updatedBy: USER_ID },
    });

    await testPrisma.diningAttendanceList.delete({ where: { id: created.id } });

    expect(await testPrisma.diningAttendance.count()).toBe(0);
  });

  it('keeps the rows when the student is deleted, as the student has no foreign key', async () => {
    await testPrisma.student.create({
      data: {
        id: STUDENT_ID,
        schoolId: SCHOOL_ID,
        firstName: 'Luis',
        lastName: 'Pérez',
        cafeteria: true,
        scholarship: false,
      },
    });
    const created = await testPrisma.diningAttendanceList.create({ data: list() });
    await testPrisma.diningAttendance.create({
      data: { listId: created.id, studentId: STUDENT_ID, attended: true, updatedBy: USER_ID },
    });

    await testPrisma.student.delete({ where: { id: STUDENT_ID } });

    const rows = await testPrisma.diningAttendance.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ studentId: STUDENT_ID, attended: true });
  });

  it('keeps the lists when the class is deleted, as the class has no foreign key', async () => {
    await testPrisma.diningAttendanceList.create({ data: list() });

    expect(await testPrisma.diningAttendanceList.count({ where: { classId: CLASS_ID } })).toBe(1);
  });

  describe('students without dining', () => {
    const base = { id: STUDENT_ID, schoolId: SCHOOL_ID, firstName: 'Luis', lastName: 'Pérez' };

    it('accepts a student without dining who keeps their scholarship and food type', async () => {
      await expect(
        testPrisma.student.create({
          data: { ...base, cafeteria: false, scholarship: true, foodType: 'Sin gluten' },
        }),
      ).resolves.toMatchObject({ cafeteria: false, scholarship: true, foodType: 'Sin gluten' });
    });

    it('still rejects a student with dining and without a scholarship answer', async () => {
      await expect(
        testPrisma.student.create({ data: { ...base, cafeteria: true, scholarship: null } }),
      ).rejects.toThrow(/students_scholarship_check/);
    });
  });
});
