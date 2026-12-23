import { describe, expect, it } from 'vitest';
import {
  buildDiningClassMonth,
  type BuildDiningClassMonthInput,
  type ClassMonthList,
} from './diningClassMonth.js';

// 2026-12-01 es martes. Hoy es el jueves 10; el día 8 (lunes) es festivo del colegio.
const BASE: BuildDiningClassMonthInput = {
  calendar: { startDate: '2026-09-01', endDate: '2027-06-30', closedDays: ['2026-12-08'] },
  from: '2026-12-01',
  to: '2026-12-11',
  today: '2026-12-10',
  currentClass: { name: 'A', courseName: '1º Primaria', createdOn: '2026-09-01' },
  lists: [],
  students: [],
};

const list = (
  date: string,
  studentIds: string[],
  className = 'A',
  courseName = '1º Primaria',
): ClassMonthList => ({ date, className, courseName, studentIds });

const record = (studentId: string, lastName: string, firstName: string) => ({
  studentId,
  lastName,
  firstName,
  mealType: null,
});

describe('buildDiningClassMonth', () => {
  describe('days', () => {
    it('lists one day per dining day of the range, without weekends or days without dining', () => {
      const { days } = buildDiningClassMonth({ ...BASE, from: '2026-12-04', to: '2026-12-10' });

      expect(days.map((day) => day.date)).toEqual([
        '2026-12-04',
        '2026-12-07',
        '2026-12-09',
        '2026-12-10',
      ]);
    });

    it('clips the range to the period of the calendar', () => {
      const { days } = buildDiningClassMonth({
        ...BASE,
        calendar: { ...BASE.calendar, startDate: '2026-12-03' },
        today: '2026-12-01',
      });

      expect(days[0]?.date).toBe('2026-12-03');
    });

    it('marks a day with a list as listed, also with no attendees and also today', () => {
      const { days } = buildDiningClassMonth({
        ...BASE,
        from: '2026-12-09',
        to: '2026-12-10',
        lists: [list('2026-12-09', []), list('2026-12-10', ['a'])],
        students: [record('a', 'Abad', 'Eva')],
      });

      expect(days).toEqual([
        { date: '2026-12-09', status: 'LISTED', attendees: 0 },
        { date: '2026-12-10', status: 'LISTED', attendees: 1 },
      ]);
    });

    it('marks a past day without a list as no list and today and later as pending', () => {
      const { days } = buildDiningClassMonth({ ...BASE, from: '2026-12-09', to: '2026-12-11' });

      expect(days.map((day) => day.status)).toEqual(['NO_LIST', 'PENDING', 'PENDING']);
      expect(days.every((day) => day.attendees === 0)).toBe(true);
    });

    it('marks the days before the class was created as not expected', () => {
      const { days } = buildDiningClassMonth({
        ...BASE,
        from: '2026-12-02',
        to: '2026-12-10',
        currentClass: { name: 'D', courseName: '1º Primaria', createdOn: '2026-12-04' },
      });

      expect(days.map((day) => [day.date, day.status])).toEqual([
        ['2026-12-02', 'NOT_EXPECTED'],
        ['2026-12-03', 'NOT_EXPECTED'],
        ['2026-12-04', 'NO_LIST'],
        ['2026-12-07', 'NO_LIST'],
        ['2026-12-09', 'NO_LIST'],
        ['2026-12-10', 'PENDING'],
      ]);
    });

    it('marks the days without a list of a class that no longer exists as not expected', () => {
      const { days } = buildDiningClassMonth({
        ...BASE,
        from: '2026-12-03',
        to: '2026-12-04',
        currentClass: null,
        lists: [list('2026-12-03', ['a'])],
        students: [record('a', 'Abad', 'Eva')],
      });

      expect(days.map((day) => day.status)).toEqual(['LISTED', 'NOT_EXPECTED']);
    });

    it('lists a list even if the class was created after its day', () => {
      const { days } = buildDiningClassMonth({
        ...BASE,
        from: '2026-12-03',
        to: '2026-12-03',
        currentClass: { name: 'A', courseName: '1º Primaria', createdOn: '2026-12-05' },
        lists: [list('2026-12-03', [])],
      });

      expect(days[0]?.status).toBe('LISTED');
    });
  });

  describe('names', () => {
    it('uses the names saved in the most recent list', () => {
      const result = buildDiningClassMonth({
        ...BASE,
        lists: [
          list('2026-12-09', [], 'A1', 'Primero'),
          list('2026-12-03', [], 'A', '1º Primaria'),
        ],
      });

      expect(result).toMatchObject({ className: 'A1', courseName: 'Primero' });
    });

    it('uses the current names without lists', () => {
      const result = buildDiningClassMonth({
        ...BASE,
        currentClass: { name: 'B', courseName: '2º Primaria', createdOn: '2026-09-01' },
      });

      expect(result).toMatchObject({ className: 'B', courseName: '2º Primaria' });
    });
  });

  describe('students', () => {
    it('gives each student the sorted dates of their attendances and totals the attendees', () => {
      const result = buildDiningClassMonth({
        ...BASE,
        lists: [list('2026-12-04', ['m']), list('2026-12-03', ['m', 'e'])],
        students: [record('m', 'Marcos', 'Luis'), record('e', 'Abad', 'Eva')],
      });

      expect(result.students.map((student) => [student.studentId, student.attendedDates])).toEqual([
        ['e', ['2026-12-03']],
        ['m', ['2026-12-03', '2026-12-04']],
      ]);
      expect(result.days.filter((day) => day.attendees > 0)).toEqual([
        { date: '2026-12-03', status: 'LISTED', attendees: 2 },
        { date: '2026-12-04', status: 'LISTED', attendees: 1 },
      ]);
      expect(result.attendees).toBe(3);
      expect(result.students.reduce((sum, student) => sum + student.attendedDates.length, 0)).toBe(
        result.attendees,
      );
    });

    it('gives the current record and meal type of each student', () => {
      const mealType = { id: 'mt-1', name: 'Sin gluten', color: 'orange' } as const;
      const result = buildDiningClassMonth({
        ...BASE,
        lists: [list('2026-12-03', ['a'])],
        students: [{ ...record('a', 'García', 'Ana'), mealType }],
      });

      expect(result.students).toEqual([
        {
          studentId: 'a',
          deleted: false,
          lastName: 'García',
          firstName: 'Ana',
          mealType,
          attendedDates: ['2026-12-03'],
        },
      ]);
    });

    it('marks a student without record as deleted, with no data, and counts the attendance', () => {
      const result = buildDiningClassMonth({
        ...BASE,
        lists: [list('2026-12-03', ['gone'])],
      });

      expect(result.students).toEqual([
        {
          studentId: 'gone',
          deleted: true,
          lastName: null,
          firstName: null,
          mealType: null,
          attendedDates: ['2026-12-03'],
        },
      ]);
      expect(result.attendees).toBe(1);
    });

    it('sorts by last name and first name with the Spanish collation and the deleted last', () => {
      const result = buildDiningClassMonth({
        ...BASE,
        lists: [list('2026-12-03', ['z', 'gone', 'a', 'n'])],
        students: [
          record('z', 'Pérez', 'Zoe'),
          record('a', 'Álvarez', 'Luis'),
          record('n', 'Pérez', 'Ana'),
        ],
      });

      expect(result.students.map((student) => student.studentId)).toEqual(['a', 'n', 'z', 'gone']);
    });

    it('has no students and no attendees when nobody ate', () => {
      const result = buildDiningClassMonth({ ...BASE, lists: [list('2026-12-03', [])] });

      expect(result.students).toEqual([]);
      expect(result.attendees).toBe(0);
    });
  });
});
