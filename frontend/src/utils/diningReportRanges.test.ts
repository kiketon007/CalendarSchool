import { describe, expect, it } from 'vitest';
import {
  defaultReportDay,
  defaultReportMonth,
  monthLabel,
  monthRange,
  monthTitle,
  reportMonths,
  shiftReportDay,
} from './diningReportRanges';

const PERIOD = { startDate: '2026-09-08', endDate: '2027-06-22' };

describe('reportMonths', () => {
  it('lists the months of the period, the first and the last clipped to it, across the year change', () => {
    const months = reportMonths(PERIOD);

    expect(months).toHaveLength(10);
    expect(months[0]).toEqual({ key: '2026-09', from: '2026-09-08', to: '2026-09-30' });
    expect(months[4]).toEqual({ key: '2027-01', from: '2027-01-01', to: '2027-01-31' });
    expect(months[9]).toEqual({ key: '2027-06', from: '2027-06-01', to: '2027-06-22' });
  });

  it('knows leap years', () => {
    const months = reportMonths({ startDate: '2027-12-01', endDate: '2028-03-31' });

    expect(months.find(({ key }) => key === '2028-02')?.to).toBe('2028-02-29');
  });

  it('gives a single month for a period inside one month', () => {
    expect(reportMonths({ startDate: '2026-09-08', endDate: '2026-09-20' })).toEqual([
      { key: '2026-09', from: '2026-09-08', to: '2026-09-20' },
    ]);
  });
});

describe('monthRange', () => {
  it('gives the range of a month of the period and nothing for another', () => {
    expect(monthRange('2026-09', PERIOD)).toEqual({
      key: '2026-09',
      from: '2026-09-08',
      to: '2026-09-30',
    });
    expect(monthRange('2026-08', PERIOD)).toBeUndefined();
    expect(monthRange('2027-07', PERIOD)).toBeUndefined();
  });
});

describe('defaults', () => {
  it('opens on today when it is inside the period', () => {
    expect(defaultReportDay('2026-11-12', PERIOD)).toBe('2026-11-12');
    expect(defaultReportMonth('2026-11-12', PERIOD)).toBe('2026-11');
  });

  it('opens on the last day of a period that already ended and the first of one that has not started', () => {
    expect(defaultReportDay('2027-08-01', PERIOD)).toBe('2027-06-22');
    expect(defaultReportMonth('2027-08-01', PERIOD)).toBe('2027-06');
    expect(defaultReportDay('2026-07-01', PERIOD)).toBe('2026-09-08');
    expect(defaultReportMonth('2026-07-01', PERIOD)).toBe('2026-09');
  });
});

describe('shiftReportDay', () => {
  it('moves a day without leaving the period', () => {
    expect(shiftReportDay('2026-11-12', 1, PERIOD)).toBe('2026-11-13');
    expect(shiftReportDay('2026-09-08', -1, PERIOD)).toBe('2026-09-08');
    expect(shiftReportDay('2027-06-22', 1, PERIOD)).toBe('2027-06-22');
  });
});

describe('monthLabel', () => {
  it('names the month with the format of the language', () => {
    expect(monthLabel('2026-09', 'es')).toBe('septiembre de 2026');
    expect(monthLabel('2027-01', 'en')).toBe('January 2027');
  });

  it('starts with a capital letter in its title form', () => {
    expect(monthTitle('2026-09', 'es')).toBe('Septiembre de 2026');
    expect(monthTitle('2026-10', 'en')).toBe('October 2026');
  });
});
