import { describe, expect, it } from 'vitest';
import { diningDayStatus } from './diningDayStatus.js';

const calendar = {
  startDate: '2026-09-01',
  endDate: '2027-06-30',
  archivedAt: null,
  closedDays: ['2026-10-12'],
};
const TODAY = '2026-11-10'; // martes

describe('diningDayStatus', () => {
  it('is OPEN on a school day of the active calendar up to today', () => {
    expect(diningDayStatus(calendar, '2026-11-10', TODAY)).toBe('OPEN');
    expect(diningDayStatus(calendar, '2026-11-09', TODAY)).toBe('OPEN');
  });

  it('is FUTURE after today', () => {
    expect(diningDayStatus(calendar, '2026-11-11', TODAY)).toBe('FUTURE');
  });

  it('is WEEKEND on a Saturday or a Sunday', () => {
    expect(diningDayStatus(calendar, '2026-11-07', TODAY)).toBe('WEEKEND');
    expect(diningDayStatus(calendar, '2026-11-08', TODAY)).toBe('WEEKEND');
  });

  it('is CLOSED on a day marked without dining service', () => {
    expect(diningDayStatus(calendar, '2026-10-12', TODAY)).toBe('CLOSED');
  });

  it('is OUTSIDE_PERIOD before the start and after the end', () => {
    expect(diningDayStatus(calendar, '2026-08-31', TODAY)).toBe('OUTSIDE_PERIOD');
    expect(diningDayStatus(calendar, '2027-07-15', TODAY)).toBe('OUTSIDE_PERIOD');
  });

  it('is NO_ACTIVE_CALENDAR without a calendar or with an archived one', () => {
    expect(diningDayStatus(null, '2026-11-10', TODAY)).toBe('NO_ACTIVE_CALENDAR');
    expect(diningDayStatus({ ...calendar, archivedAt: new Date() }, '2026-11-10', TODAY)).toBe(
      'NO_ACTIVE_CALENDAR',
    );
  });

  it('checks the period before the future, so a far future date is OUTSIDE_PERIOD', () => {
    expect(diningDayStatus(calendar, '2027-07-15', TODAY)).toBe('OUTSIDE_PERIOD');
  });

  it('checks the future before the weekend and the closed days', () => {
    expect(diningDayStatus(calendar, '2026-11-14', TODAY)).toBe('FUTURE');
    expect(diningDayStatus({ ...calendar, closedDays: ['2026-11-12'] }, '2026-11-12', TODAY)).toBe(
      'FUTURE',
    );
  });
});
