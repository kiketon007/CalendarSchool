import { describe, expect, it } from 'vitest';
import type { SubjectColor } from '../subject/subject.js';
import { buildDiningReport, type BuildDiningReportInput } from './diningReport.js';

const CLASS_A = 'class-a';
const CLASS_B = 'class-b';
const CLASS_C = 'class-c';

// 2026-11-09 es lunes: la semana del 9 al 13 de noviembre, hoy es el jueves 12.
const BASE: BuildDiningReportInput = {
  calendar: {
    startDate: '2026-09-01',
    endDate: '2027-06-30',
    closedDays: ['2026-11-11'],
    prices: [
      { effectiveFrom: '2026-09-01', priceCents: 650 },
      { effectiveFrom: '2026-11-10', priceCents: 700 },
    ],
  },
  from: '2026-11-09',
  to: '2026-11-13',
  today: '2026-11-12',
  lists: [],
  mealTypes: null,
  classes: [
    { id: CLASS_A, name: 'A', courseName: '1º Primaria', createdOn: '2026-09-01' },
    { id: CLASS_B, name: 'B', courseName: '1º Primaria', createdOn: '2026-09-01' },
  ],
};

const list = (
  date: string,
  classId: string,
  attendees: number,
  className = 'A',
  courseName = '1º Primaria',
) => ({
  date,
  classId,
  className,
  courseName,
  attendees,
});

const mealType = (id: string, name: string, color: SubjectColor = 'blue') => ({ id, name, color });

describe('buildDiningReport', () => {
  describe('days', () => {
    it('lists one day per dining day of the range, without weekends or days without dining', () => {
      const report = buildDiningReport({ ...BASE, from: '2026-11-07', to: '2026-11-15' });

      expect(report.days.map(({ date }) => date)).toEqual([
        '2026-11-09',
        '2026-11-10',
        '2026-11-12',
        '2026-11-13',
      ]);
    });

    it('clips the range to the period of the calendar', () => {
      const report = buildDiningReport({
        ...BASE,
        calendar: { ...BASE.calendar, startDate: '2026-11-10' },
        from: '2026-11-02',
        to: '2026-11-10',
      });

      expect(report.days.map(({ date }) => date)).toEqual(['2026-11-10']);
    });

    it('marks past days as COMPLETE, INCOMPLETE and NO_LIST, and today and later as PENDING', () => {
      const report = buildDiningReport({
        ...BASE,
        lists: [
          list('2026-11-09', CLASS_A, 10),
          list('2026-11-09', CLASS_B, 8, 'B'),
          list('2026-11-10', CLASS_A, 5),
        ],
      });

      expect(report.days.map(({ date, status }) => [date, status])).toEqual([
        ['2026-11-09', 'COMPLETE'],
        ['2026-11-10', 'INCOMPLETE'],
        ['2026-11-12', 'PENDING'],
        ['2026-11-13', 'PENDING'],
      ]);
      expect(
        buildDiningReport({ ...BASE, today: '2026-11-13' }).days.find(
          ({ date }) => date === '2026-11-10',
        )?.status,
      ).toBe('NO_LIST');
    });

    it('counts a list with 0 attendees as a list', () => {
      const report = buildDiningReport({
        ...BASE,
        from: '2026-11-09',
        to: '2026-11-09',
        lists: [list('2026-11-09', CLASS_A, 0), list('2026-11-09', CLASS_B, 0, 'B')],
      });

      expect(report.days[0]).toMatchObject({ status: 'COMPLETE', attendees: 0, costCents: 0 });
    });

    it('sums what today already has without making it complete', () => {
      const report = buildDiningReport({
        ...BASE,
        lists: [list('2026-11-12', CLASS_A, 4)],
      });

      expect(report.days.find(({ date }) => date === '2026-11-12')).toMatchObject({
        status: 'PENDING',
        attendees: 4,
        costCents: 2800,
      });
      expect(report.upToToday).toBe(true);
    });

    it('is not up to today when the range ends before today', () => {
      expect(buildDiningReport({ ...BASE, to: '2026-11-10' }).upToToday).toBe(false);
    });
  });

  describe('cost', () => {
    it('prices each day with the tier in force on that day, adding in cents', () => {
      const report = buildDiningReport({
        ...BASE,
        lists: [list('2026-11-09', CLASS_A, 3), list('2026-11-10', CLASS_A, 2)],
      });

      const [monday, tuesday] = report.days;
      expect(monday).toMatchObject({ priceCents: 650, costCents: 1950 });
      expect(tuesday).toMatchObject({ priceCents: 700, costCents: 1400 });
      expect(report.totals).toMatchObject({ attendees: 5, costCents: 3350 });
    });

    it('does not make a difference for students with a scholarship: attendees are attendees', () => {
      const report = buildDiningReport({ ...BASE, lists: [list('2026-11-09', CLASS_A, 1)] });

      expect(report.totals.costCents).toBe(650);
    });

    it('registers a day without lists as costing nothing and counts it as without list', () => {
      const report = buildDiningReport({ ...BASE, today: '2026-11-13' });

      expect(report.totals).toMatchObject({
        attendees: 0,
        costCents: 0,
        daysWithoutList: 3,
        incompleteDays: 0,
        pendingDays: 1,
      });
    });
  });

  describe('classes expected on a day', () => {
    it('does not expect a class before it was created', () => {
      const report = buildDiningReport({
        ...BASE,
        from: '2026-11-09',
        to: '2026-11-10',
        classes: [
          ...BASE.classes,
          { id: CLASS_C, name: 'C', courseName: '1º Primaria', createdOn: '2026-11-10' },
        ],
        lists: [
          list('2026-11-09', CLASS_A, 1),
          list('2026-11-09', CLASS_B, 1, 'B'),
          list('2026-11-10', CLASS_A, 1),
          list('2026-11-10', CLASS_B, 1, 'B'),
        ],
        today: '2026-11-13',
      });

      expect(report.days.map(({ status }) => status)).toEqual(['COMPLETE', 'INCOMPLETE']);
    });

    it('keeps a class that was deleted but has a list, with the name saved in the list', () => {
      const report = buildDiningReport({
        ...BASE,
        from: '2026-11-09',
        to: '2026-11-09',
        classes: [BASE.classes[0] as (typeof BASE.classes)[number]],
        lists: [
          list('2026-11-09', CLASS_A, 3),
          list('2026-11-09', 'deleted', 2, 'Z', 'Curso borrado'),
        ],
      });

      expect(report.days[0]?.status).toBe('COMPLETE');
      expect(report.days[0]?.classes).toEqual([
        expect.objectContaining({ classId: CLASS_A, className: 'A', attendees: 3 }),
        expect.objectContaining({
          classId: 'deleted',
          className: 'Z',
          courseName: 'Curso borrado',
          attendees: 2,
        }),
      ]);
    });

    it('expects a class without students with dining until its list is saved', () => {
      const withC = {
        ...BASE,
        from: '2026-11-09',
        to: '2026-11-09',
        today: '2026-11-13',
        classes: [
          ...BASE.classes,
          { id: CLASS_C, name: 'C', courseName: '1º Primaria', createdOn: '2026-09-01' },
        ],
      };
      const lists = [list('2026-11-09', CLASS_A, 10), list('2026-11-09', CLASS_B, 8, 'B')];

      const before = buildDiningReport({ ...withC, lists });
      const after = buildDiningReport({
        ...withC,
        lists: [...lists, list('2026-11-09', CLASS_C, 0, 'C')],
      });

      expect(before.days[0]?.status).toBe('INCOMPLETE');
      expect(before.days[0]?.classes?.map(({ className, listed }) => [className, listed])).toEqual([
        ['A', true],
        ['B', true],
        ['C', false],
      ]);
      expect(after.days[0]?.status).toBe('COMPLETE');
    });

    it('gives the breakdown by class only for a range of a single day', () => {
      const one = buildDiningReport({ ...BASE, from: '2026-11-09', to: '2026-11-09' });
      const many = buildDiningReport(BASE);

      expect(one.days[0]?.classes).not.toBeNull();
      expect(many.days.every(({ classes }) => classes === null)).toBe(true);
    });

    it('prices the classes of a single day with that day', () => {
      const report = buildDiningReport({
        ...BASE,
        from: '2026-11-10',
        to: '2026-11-10',
        lists: [list('2026-11-10', CLASS_A, 10), list('2026-11-10', CLASS_B, 8, 'B')],
      });

      expect(report.days[0]).toMatchObject({ attendees: 18, costCents: 12600 });
      expect(report.days[0]?.classes?.map(({ costCents }) => costCents)).toEqual([7000, 5600]);
    });
  });

  describe('attendees by meal type of a single day', () => {
    const SINGLE = { ...BASE, from: '2026-11-10', to: '2026-11-10' } as const;

    it('puts the counts on the day, by name in Spanish, with those without a type last', () => {
      const report = buildDiningReport({
        ...SINGLE,
        mealTypes: [
          { mealType: null, attendees: 18 },
          { mealType: mealType('b', 'Vegetariana', 'green'), attendees: 3 },
          { mealType: mealType('a', 'Sin gluten', 'orange'), attendees: 4 },
        ],
      });

      expect(report.days[0]?.mealTypes).toEqual([
        { mealType: mealType('a', 'Sin gluten', 'orange'), attendees: 4 },
        { mealType: mealType('b', 'Vegetariana', 'green'), attendees: 3 },
        { mealType: null, attendees: 18 },
      ]);
    });

    it('orders names with the Spanish collation and breaks ties by id', () => {
      const report = buildDiningReport({
        ...SINGLE,
        mealTypes: [
          { mealType: mealType('2', 'Ñoño', 'red'), attendees: 1 },
          { mealType: mealType('9', 'Halal', 'green'), attendees: 1 },
          { mealType: mealType('1', 'Halal', 'blue'), attendees: 1 },
          { mealType: mealType('3', 'Normal', 'orange'), attendees: 1 },
        ],
      });

      expect(report.days[0]?.mealTypes?.map(({ mealType: m }) => m?.id)).toEqual([
        '1',
        '9',
        '3',
        '2',
      ]);
    });

    it('drops the rows without attendees', () => {
      const report = buildDiningReport({
        ...SINGLE,
        mealTypes: [
          { mealType: mealType('a', 'Halal'), attendees: 0 },
          { mealType: null, attendees: 0 },
          { mealType: mealType('b', 'Vegetariana'), attendees: 2 },
        ],
      });

      expect(report.days[0]?.mealTypes).toEqual([
        { mealType: mealType('b', 'Vegetariana'), attendees: 2 },
      ]);
    });

    it('is empty for a dining day without attendees', () => {
      const report = buildDiningReport({ ...SINGLE, mealTypes: [] });

      expect(report.days[0]?.mealTypes).toEqual([]);
    });

    it('is null for a range of more than one day, whatever it is given', () => {
      const report = buildDiningReport({
        ...BASE,
        mealTypes: [{ mealType: null, attendees: 5 }],
      });

      expect(report.days.every(({ mealTypes }) => mealTypes === null)).toBe(true);
    });

    it('has no day, so no counts, for a day without dining', () => {
      const report = buildDiningReport({
        ...SINGLE,
        from: '2026-11-11',
        to: '2026-11-11',
        mealTypes: [{ mealType: null, attendees: 5 }],
      });

      expect(report.days).toEqual([]);
    });
  });

  describe('classes of the range', () => {
    it('adds attendees and cost per class, ordered by course and class', () => {
      const report = buildDiningReport({
        ...BASE,
        classes: [
          { id: CLASS_B, name: 'B', courseName: '1º Primaria', createdOn: '2026-09-01' },
          { id: CLASS_C, name: 'A', courseName: '10º Primaria', createdOn: '2026-09-01' },
          { id: CLASS_A, name: 'A', courseName: '2º Primaria', createdOn: '2026-09-01' },
        ],
        lists: [
          list('2026-11-09', CLASS_A, 3, 'A', '2º Primaria'),
          list('2026-11-10', CLASS_A, 2, 'A', '2º Primaria'),
          list('2026-11-09', CLASS_B, 1, 'B'),
        ],
      });

      expect(
        report.classes.map(({ courseName, className }) => `${courseName} ${className}`),
      ).toEqual(['1º Primaria B', '2º Primaria A', '10º Primaria A']);
      expect(report.classes.find(({ classId }) => classId === CLASS_A)).toMatchObject({
        attendees: 5,
        costCents: 1950 + 1400,
      });
    });

    it('shows a renamed class with the name saved in its latest list of the range', () => {
      const report = buildDiningReport({
        ...BASE,
        lists: [
          list('2026-11-09', CLASS_A, 1, 'A', '1º Primaria'),
          list('2026-11-10', CLASS_A, 1, 'A1', '1º Primaria'),
        ],
      });

      expect(report.classes.find(({ classId }) => classId === CLASS_A)).toMatchObject({
        className: 'A1',
      });
    });

    it('does not list a class created after the range', () => {
      const report = buildDiningReport({
        ...BASE,
        classes: [
          ...BASE.classes,
          { id: CLASS_C, name: 'C', courseName: '1º Primaria', createdOn: '2026-12-01' },
        ],
      });

      expect(report.classes.map(({ classId }) => classId)).toEqual([CLASS_A, CLASS_B]);
    });
  });

  it('prices a day without tier as free', () => {
    const report = buildDiningReport({
      ...BASE,
      calendar: { ...BASE.calendar, prices: [] },
      lists: [list('2026-11-09', CLASS_A, 3)],
    });

    expect(report.days[0]).toMatchObject({ priceCents: 0, costCents: 0 });
  });
});
