import { describe, expect, it } from 'vitest';
import { createMadridClock } from './madridClock.js';

const todayAt = (instant: string): string => createMadridClock(() => new Date(instant)).today();

describe('madridClock', () => {
  it('uses the Madrid date after UTC midnight in winter (UTC+1)', () => {
    expect(todayAt('2026-11-10T23:30:00Z')).toBe('2026-11-11');
  });

  it('uses the Madrid date after UTC midnight in summer (UTC+2)', () => {
    expect(todayAt('2026-07-14T22:30:00Z')).toBe('2026-07-15');
    expect(todayAt('2026-07-14T21:59:59Z')).toBe('2026-07-14');
  });

  it('follows the spring clock change (last Sunday of March 2027)', () => {
    expect(todayAt('2027-03-27T22:59:59Z')).toBe('2027-03-27');
    expect(todayAt('2027-03-27T23:00:00Z')).toBe('2027-03-28');
    expect(todayAt('2027-03-28T21:59:59Z')).toBe('2027-03-28');
    expect(todayAt('2027-03-28T22:00:00Z')).toBe('2027-03-29');
  });

  it('follows the autumn clock change (last Sunday of October 2026)', () => {
    expect(todayAt('2026-10-24T21:59:59Z')).toBe('2026-10-24');
    expect(todayAt('2026-10-24T22:00:00Z')).toBe('2026-10-25');
    expect(todayAt('2026-10-25T22:59:59Z')).toBe('2026-10-25');
    expect(todayAt('2026-10-25T23:00:00Z')).toBe('2026-10-26');
  });

  it('gives the instant it was built with', () => {
    const instant = new Date('2026-11-10T23:30:00Z');
    expect(createMadridClock(() => instant).now()).toBe(instant);
  });

  it('reads the system clock by default', () => {
    expect(createMadridClock().today()).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
  });
});
