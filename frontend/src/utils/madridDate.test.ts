import { describe, expect, it } from 'vitest';
import { madridToday, proposedPeriod } from './madridDate';

describe('madridToday', () => {
  it('uses the Madrid date after UTC midnight in winter and summer', () => {
    expect(madridToday(new Date('2026-11-10T23:30:00Z'))).toBe('2026-11-11');
    expect(madridToday(new Date('2026-07-14T21:59:59Z'))).toBe('2026-07-14');
    expect(madridToday(new Date('2026-07-14T22:00:00Z'))).toBe('2026-07-15');
  });

  it('reads the system clock by default', () => {
    expect(madridToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
  });
});

describe('proposedPeriod', () => {
  it.each([
    ['2026-07-01', '2026-2027', '2026-09-01', '2027-06-30'],
    ['2026-12-14', '2026-2027', '2026-09-01', '2027-06-30'],
    ['2027-01-01', '2026-2027', '2026-09-01', '2027-06-30'],
    ['2027-03-03', '2026-2027', '2026-09-01', '2027-06-30'],
    ['2027-06-30', '2026-2027', '2026-09-01', '2027-06-30'],
    ['2027-07-01', '2027-2028', '2027-09-01', '2028-06-30'],
  ])('proposes for %s the course %s', (today, name, startDate, endDate) => {
    expect(proposedPeriod(today)).toEqual({ name, startDate, endDate });
  });
});
