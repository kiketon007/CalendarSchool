import { describe, expect, it } from 'vitest';
import { addDays, isRealDate, isWeekend, isoWeekday, priceChangeDate } from './isoDates';

describe('isoDates', () => {
  it('adds days across months and leap years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('gives the ISO weekday and tells weekends', () => {
    expect(isoWeekday('2026-12-14')).toBe(1);
    expect(isoWeekday('2026-12-20')).toBe(7);
    expect(isWeekend('2026-12-19')).toBe(true);
    expect(isWeekend('2026-12-21')).toBe(false);
  });

  it.each([
    ['2026-09-08', true],
    ['2028-02-29', true],
    ['2027-02-29', false],
    ['2026-13-01', false],
    ['2026-9-8', false],
  ])('detects whether %s is a real date', (text, expected) => {
    expect(isRealDate(text)).toBe(expected);
  });

  describe('priceChangeDate', () => {
    it('is tomorrow once the period has started', () => {
      expect(priceChangeDate('2026-11-10', '2026-09-01', '2027-06-30')).toBe('2026-11-11');
    });
    it('is the start of a period that has not started', () => {
      expect(priceChangeDate('2026-07-20', '2026-09-01', '2027-06-30')).toBe('2026-09-01');
    });
    it('is null when no day is left', () => {
      expect(priceChangeDate('2027-06-30', '2026-09-01', '2027-06-30')).toBeNull();
    });
  });
});

describe('formatIsoDate', () => {
  it('writes the date in the language without moving the day', async () => {
    const { formatIsoDate } = await import('./isoDates');
    expect(formatIsoDate('2026-09-08', 'es')).toMatch(/8/u);
    expect(formatIsoDate('2026-09-08', 'en')).toMatch(/Sep.* 8, 2026/u);
    expect(formatIsoDate('2026-12-31', 'en')).toMatch(/Dec.* 31, 2026/u);
  });
});

describe('formatNumericDate', () => {
  it('writes day, month and year with leading zeros, the same in every language', async () => {
    const { formatNumericDate } = await import('./isoDates');
    expect(formatNumericDate('2026-12-24')).toBe('24/12/2026');
    expect(formatNumericDate('2026-01-05')).toBe('05/01/2026');
  });
});
