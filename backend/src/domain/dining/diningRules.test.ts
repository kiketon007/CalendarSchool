import { describe, expect, it } from 'vitest';
import {
  daysWithoutList,
  normalizeClosedDays,
  periodErrors,
  priceChangeDate,
  priceOn,
} from './diningRules.js';

describe('periodErrors', () => {
  it('accepts a period of one day and a period of exactly 12 months', () => {
    expect(periodErrors('2026-09-01', '2026-09-01')).toEqual([]);
    expect(periodErrors('2026-09-01', '2027-08-31')).toEqual([]);
  });

  it('rejects an end before the start', () => {
    expect(periodErrors('2027-06-30', '2026-09-01')).toEqual([
      { field: 'endDate', code: 'INVALID_RANGE' },
    ]);
  });

  it('rejects more than 12 months', () => {
    expect(periodErrors('2026-09-01', '2027-09-01')).toEqual([
      { field: 'endDate', code: 'TOO_LONG' },
    ]);
  });

  it('ends on 28 February of the next year at most when starting on 29 February', () => {
    expect(periodErrors('2028-02-29', '2029-02-28')).toEqual([]);
    expect(periodErrors('2028-02-29', '2029-03-01')).toEqual([
      { field: 'endDate', code: 'TOO_LONG' },
    ]);
  });
});

describe('normalizeClosedDays', () => {
  const start = '2026-09-01';
  const end = '2027-06-30';

  it('sorts, drops repeated days and weekends', () => {
    expect(
      normalizeClosedDays(
        ['2026-12-24', '2026-10-12', '2026-12-24', '2026-12-26', '2026-12-27'],
        start,
        end,
      ),
    ).toEqual({ days: ['2026-10-12', '2026-12-24'], outOfRange: [] });
  });

  it('reports the positions of the working days outside the period', () => {
    expect(normalizeClosedDays(['2026-10-12', '2027-07-15', '2026-08-31'], start, end)).toEqual({
      days: ['2026-10-12'],
      outOfRange: [1, 2],
    });
  });

  it('ignores a weekend outside the period', () => {
    expect(normalizeClosedDays(['2027-07-17'], start, end)).toEqual({ days: [], outOfRange: [] });
  });

  it('accepts the first and last day of the period', () => {
    expect(normalizeClosedDays(['2026-09-01', '2027-06-30'], start, end).days).toEqual([
      '2026-09-01',
      '2027-06-30',
    ]);
  });
});

describe('priceChangeDate', () => {
  it('is tomorrow once the period has started', () => {
    expect(priceChangeDate('2026-11-10', '2026-09-01', '2027-06-30')).toBe('2026-11-11');
  });

  it('is the start of a period that has not started', () => {
    expect(priceChangeDate('2026-07-20', '2026-09-01', '2027-06-30')).toBe('2026-09-01');
  });

  it('is tomorrow when the period ends tomorrow', () => {
    expect(priceChangeDate('2027-06-29', '2026-09-01', '2027-06-30')).toBe('2027-06-30');
  });

  it('is null when no day is left', () => {
    expect(priceChangeDate('2027-06-30', '2026-09-01', '2027-06-30')).toBeNull();
    expect(priceChangeDate('2027-08-01', '2026-09-01', '2027-06-30')).toBeNull();
  });

  it('is the day after the first day of the period', () => {
    expect(priceChangeDate('2026-09-01', '2026-09-01', '2027-06-30')).toBe('2026-09-02');
  });
});

describe('priceOn', () => {
  const prices = [
    { effectiveFrom: '2026-09-01', priceCents: 650 },
    { effectiveFrom: '2026-11-11', priceCents: 700 },
  ];

  it('uses the latest tier that has started', () => {
    expect(priceOn(prices, '2026-11-10')).toBe(650);
    expect(priceOn(prices, '2026-11-11')).toBe(700);
    expect(priceOn(prices, '2027-06-30')).toBe(700);
  });

  it('is null before the first tier', () => {
    expect(priceOn(prices, '2026-08-31')).toBeNull();
  });
});

describe('daysWithoutList', () => {
  const period = { startDate: '2026-11-02', endDate: '2026-12-31' };

  it('lists the school days before today that no class has a list for, without today', () => {
    // hoy es jueves 5 de noviembre; solo el 3 tiene lista
    expect(daysWithoutList({ ...period, closedDays: [] }, ['2026-11-03'], '2026-11-05')).toEqual([
      '2026-11-02',
      '2026-11-04',
    ]);
  });

  it('skips weekends and closed days', () => {
    expect(daysWithoutList({ ...period, closedDays: ['2026-11-04'] }, [], '2026-11-10')).toEqual([
      '2026-11-02',
      '2026-11-03',
      '2026-11-05',
      '2026-11-06',
      '2026-11-09',
    ]);
  });

  it('stops at the end of the period', () => {
    expect(
      daysWithoutList(
        { startDate: '2026-11-02', endDate: '2026-11-03', closedDays: [] },
        [],
        '2026-12-01',
      ),
    ).toEqual(['2026-11-02', '2026-11-03']);
  });

  it('is empty when the period has not started or today is its first day', () => {
    expect(daysWithoutList({ ...period, closedDays: [] }, [], '2026-11-02')).toEqual([]);
    expect(daysWithoutList({ ...period, closedDays: [] }, [], '2026-10-01')).toEqual([]);
  });
});
