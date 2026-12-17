import i18n from 'i18next';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import '../i18n/i18n';
import { calendarReportOf } from '../testSupport/dining';
import { groupDaysByMonth, monthNotes } from './diningReportMonths';

const t = i18n.t.bind(i18n);

describe('groupDaysByMonth', () => {
  const report = calendarReportOf();
  const months = groupDaysByMonth(report.days, report.today);

  it('gives one month per AAAA-MM with days, in order, with its days', () => {
    expect(months.map((month) => month.key)).toEqual(['2026-10', '2026-11', '2027-01']);
    expect(months.map((month) => month.days.length)).toEqual([2, 5, 2]);
    expect(months[1]?.days[0]).toBe(report.days[2]);
  });

  it('adds up the attendees and the cost of the days of each month', () => {
    expect(months.map(({ attendees, costCents }) => [attendees, costCents])).toEqual([
      [22, 14300],
      [27, 18000],
      [0, 0],
    ]);
  });

  it('counts the days without a list, incomplete and pending of each month', () => {
    expect(months[1]).toMatchObject({ daysWithoutList: 1, incompleteDays: 1, pendingDays: 2 });
    expect(months[0]).toMatchObject({ daysWithoutList: 0, incompleteDays: 0, pendingDays: 0 });
  });

  it('marks the month that holds today and the months with every day pending', () => {
    expect(months.map(({ current, allPending }) => [current, allPending])).toEqual([
      [false, false],
      [true, false],
      [false, true],
    ]);
  });

  it('adds up to the totals of the calendar', () => {
    const sum = (pick: (month: (typeof months)[number]) => number) =>
      months.reduce((total, month) => total + pick(month), 0);

    expect(sum((month) => month.attendees)).toBe(report.totals.attendees);
    expect(sum((month) => month.costCents)).toBe(report.totals.costCents);
    expect(sum((month) => month.daysWithoutList)).toBe(report.totals.daysWithoutList);
    expect(sum((month) => month.incompleteDays)).toBe(report.totals.incompleteDays);
    expect(sum((month) => month.pendingDays)).toBe(report.totals.pendingDays);
  });

  it('gives no month without days', () => {
    expect(groupDaysByMonth([], '2026-11-12')).toEqual([]);
  });
});

describe('monthNotes', () => {
  const report = calendarReportOf();
  const [october, november, january] = groupDaysByMonth(report.days, report.today);

  beforeAll(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(async () => {
    await i18n.changeLanguage('es');
  });

  it('says «Completo» for a month without notes', () => {
    expect(monthNotes(october!, t)).toBe('Completo');
  });

  it('joins the counts that are not zero and adds «hasta hoy» to the current month', () => {
    expect(monthNotes(november!, t)).toBe('1 sin lista · 1 incompleto · 2 pendientes · hasta hoy');
  });

  it('says «Pendiente» for a month with every day pending, without «hasta hoy»', () => {
    expect(monthNotes(january!, t)).toBe('Pendiente');
    expect(monthNotes({ ...january!, current: true }, t)).toBe('Pendiente');
  });

  it('says «hasta hoy» alone for a current month without other notes', () => {
    expect(monthNotes({ ...october!, current: true }, t)).toBe('hasta hoy');
  });

  it('is written in English', async () => {
    await i18n.changeLanguage('en');

    expect(monthNotes(november!, t)).toBe(
      '1 without list · 1 incomplete · 2 pending · up to today',
    );
    expect(monthNotes(october!, t)).toBe('Complete');
  });
});
