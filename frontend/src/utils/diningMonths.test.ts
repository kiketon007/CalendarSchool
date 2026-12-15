import { describe, expect, it } from 'vitest';
import { diningMonths } from './diningMonths';

describe('diningMonths', () => {
  it('lists the months of a period that crosses a year, in order', () => {
    expect(diningMonths('2026-09-01', '2027-06-30').map(({ key }) => key)).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
      '2027-03',
      '2027-04',
      '2027-05',
      '2027-06',
    ]);
  });

  it('is one month for a period inside a month', () => {
    expect(diningMonths('2026-09-10', '2026-09-20')).toHaveLength(1);
  });

  it('builds weeks from Monday to Sunday with seven cells and nulls outside the month', () => {
    const [september] = diningMonths('2026-09-01', '2026-09-30');

    expect(september?.weeks[0]).toEqual([
      null,
      '2026-09-01',
      '2026-09-02',
      '2026-09-03',
      '2026-09-04',
      '2026-09-05',
      '2026-09-06',
    ]);
    expect(september?.weeks.at(-1)).toEqual([
      '2026-09-28',
      '2026-09-29',
      '2026-09-30',
      null,
      null,
      null,
      null,
    ]);
    expect(september?.weeks.every((week) => week.length === 7)).toBe(true);
  });

  it('has every day of the month exactly once, including the ones outside the period', () => {
    const [month] = diningMonths('2026-12-15', '2026-12-20');
    const days = month?.weeks.flat().filter((day) => day !== null);

    expect(days).toHaveLength(31);
    expect(new Set(days).size).toBe(31);
  });

  it('handles a month that starts on Monday', () => {
    const [june] = diningMonths('2026-06-01', '2026-06-30');
    expect(june?.weeks[0]?.[0]).toBe('2026-06-01');
  });

  it('handles a leap February', () => {
    const [february] = diningMonths('2028-02-01', '2028-02-29');
    expect(february?.weeks.flat().filter((day) => day !== null)).toHaveLength(29);
  });
});
