import { describe, expect, it } from 'vitest';
import {
  addDays,
  addYears,
  compareIsoDates,
  daysBetween,
  isIsoDateFormat,
  isRealIsoDate,
  isoWeekday,
  isWeekend,
} from './isoDate.js';

describe('isoDate', () => {
  it.each([
    ['2026-09-08', true],
    ['2027-02-30', true],
    ['2026-9-8', false],
    ['2026-09-08T00:00', false],
    [' 2026-09-08', false],
    ['', false],
  ])('detects the format of %s', (text, expected) => {
    expect(isIsoDateFormat(text)).toBe(expected);
  });

  it.each([
    ['2026-09-08', true],
    ['2028-02-29', true],
    ['2027-02-29', false],
    ['2027-02-30', false],
    ['2026-13-01', false],
    ['2026-00-10', false],
    ['2026-04-31', false],
  ])('detects whether %s is a real date', (text, expected) => {
    expect(isRealIsoDate(text)).toBe(expected);
  });

  it('adds days across months and years, and negative ones', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-10-25', 0)).toBe('2026-10-25');
  });

  it('adds years and moves 29 February to 28 February in a non leap year', () => {
    expect(addYears('2026-09-01', 1)).toBe('2027-09-01');
    expect(addYears('2028-02-29', 1)).toBe('2029-02-28');
    expect(addYears('2028-02-29', 4)).toBe('2032-02-29');
  });

  it.each([
    ['2026-12-14', 1],
    ['2026-12-19', 6],
    ['2026-12-20', 7],
  ])('gives the ISO weekday of %s', (date, weekday) => {
    expect(isoWeekday(date)).toBe(weekday);
  });

  it('tells weekends apart', () => {
    expect(isWeekend('2026-12-19')).toBe(true);
    expect(isWeekend('2026-12-20')).toBe(true);
    expect(isWeekend('2026-12-21')).toBe(false);
  });

  it('compares dates and counts the days between them', () => {
    expect(compareIsoDates('2026-01-02', '2026-01-10')).toBeLessThan(0);
    expect(compareIsoDates('2026-01-10', '2026-01-10')).toBe(0);
    expect(compareIsoDates('2027-01-01', '2026-12-31')).toBeGreaterThan(0);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-10-26', '2026-10-24')).toBe(-2);
  });
});
