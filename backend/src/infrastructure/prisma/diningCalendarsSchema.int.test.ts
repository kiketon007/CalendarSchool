import { beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d01';

let sequence = 0;
function id() {
  sequence += 1;
  return `0192f5a0-0000-7000-8000-${String(6000 + sequence).padStart(12, '0')}`;
}

const date = (text: string) => new Date(`${text}T00:00:00.000Z`);

function calendar(overrides: Record<string, unknown> = {}) {
  return {
    id: id(),
    schoolId: SCHOOL_ID,
    name: '2026-2027',
    normalizedName: '2026-2027',
    startDate: date('2026-09-01'),
    endDate: date('2027-06-30'),
    ...overrides,
  };
}

describe('dining calendars schema', () => {
  beforeEach(async () => {
    sequence = 0;
    for (const [schoolId, name] of [
      [SCHOOL_ID, 'ceipuno'],
      [OTHER_SCHOOL_ID, 'ceipdos'],
    ] as const) {
      await testPrisma.school.create({
        data: { id: schoolId, name, normalizedName: name, municipalityCode: '46250' },
      });
    }
  });

  describe('the active calendar of a school', () => {
    it('rejects a second calendar without archive date, by the partial unique index', async () => {
      await testPrisma.diningCalendar.create({ data: calendar() });

      await expect(
        testPrisma.diningCalendar.create({
          data: calendar({ name: '2027-2028', normalizedName: '2027-2028' }),
        }),
      ).rejects.toThrow(/dining_calendars_active_school_key/);
    });

    it('allows another school to have its own active calendar', async () => {
      await testPrisma.diningCalendar.create({ data: calendar() });

      await expect(
        testPrisma.diningCalendar.create({ data: calendar({ schoolId: OTHER_SCHOOL_ID }) }),
      ).resolves.toMatchObject({ schoolId: OTHER_SCHOOL_ID });
    });

    it('allows two archived calendars of the same school and one active', async () => {
      const archivedAt = new Date('2026-07-01T08:00:00Z');
      await testPrisma.diningCalendar.create({
        data: calendar({ name: 'A', normalizedName: 'a', archivedAt }),
      });
      await testPrisma.diningCalendar.create({
        data: calendar({ name: 'B', normalizedName: 'b', archivedAt }),
      });

      await expect(
        testPrisma.diningCalendar.create({ data: calendar({ name: 'C', normalizedName: 'c' }) }),
      ).resolves.toMatchObject({ archivedAt: null });
      await expect(testPrisma.diningCalendar.count()).resolves.toBe(3);
    });

    it('lets the next calendar be active once the previous one is archived', async () => {
      const first = await testPrisma.diningCalendar.create({ data: calendar() });
      await testPrisma.diningCalendar.update({
        where: { id: first.id },
        data: { archivedAt: new Date() },
      });

      await expect(
        testPrisma.diningCalendar.create({
          data: calendar({ name: '2027-2028', normalizedName: '2027-2028' }),
        }),
      ).resolves.toMatchObject({ archivedAt: null });
    });
  });

  it('keeps the normalized name unique in a school even against an archived calendar, and free in another', async () => {
    await testPrisma.diningCalendar.create({
      data: calendar({ archivedAt: new Date('2026-07-01T08:00:00Z') }),
    });

    await expect(testPrisma.diningCalendar.create({ data: calendar() })).rejects.toThrow(
      /dining_calendars_school_id_normalized_name_key/,
    );
    await expect(
      testPrisma.diningCalendar.create({ data: calendar({ schoolId: OTHER_SCHOOL_ID }) }),
    ).resolves.toMatchObject({ schoolId: OTHER_SCHOOL_ID });
  });

  describe('the CHECK of the period', () => {
    it('accepts a period of a single day', async () => {
      await expect(
        testPrisma.diningCalendar.create({
          data: calendar({ startDate: date('2026-09-01'), endDate: date('2026-09-01') }),
        }),
      ).resolves.toBeDefined();
    });

    it('rejects an end before the start, by dining_calendars_period_check', async () => {
      await expect(
        testPrisma.diningCalendar.create({
          data: calendar({ startDate: date('2026-09-02'), endDate: date('2026-09-01') }),
        }),
      ).rejects.toThrow(/dining_calendars_period_check/);
      await expect(testPrisma.diningCalendar.count()).resolves.toBe(0);
    });
  });

  describe('the closed days', () => {
    beforeEach(async () => {
      await testPrisma.diningCalendar.create({ data: calendar({ id: CALENDAR_ID }) });
    });

    it('stores a working day and keeps the date as it was written', async () => {
      await testPrisma.diningClosedDay.create({
        data: { calendarId: CALENDAR_ID, date: date('2026-10-12') },
      });

      const stored = await testPrisma.diningClosedDay.findFirstOrThrow();
      expect(stored.date.toISOString().slice(0, 10)).toBe('2026-10-12');
    });

    it.each([
      ['a Saturday', '2026-10-10'],
      ['a Sunday', '2026-10-11'],
    ])('rejects %s, by dining_closed_days_weekday_check', async (_name, day) => {
      await expect(
        testPrisma.diningClosedDay.create({ data: { calendarId: CALENDAR_ID, date: date(day) } }),
      ).rejects.toThrow(/dining_closed_days_weekday_check/);
      await expect(testPrisma.diningClosedDay.count()).resolves.toBe(0);
    });

    it('rejects the same day twice in a calendar', async () => {
      const data = { calendarId: CALENDAR_ID, date: date('2026-10-12') };
      await testPrisma.diningClosedDay.create({ data });

      await expect(testPrisma.diningClosedDay.create({ data })).rejects.toThrow(
        /dining_closed_days_pkey/,
      );
    });
  });

  describe('the prices', () => {
    beforeEach(async () => {
      await testPrisma.diningCalendar.create({ data: calendar({ id: CALENDAR_ID }) });
    });

    it.each([0, 650, 9999])('accepts %i cents', async (priceCents) => {
      await expect(
        testPrisma.diningPrice.create({
          data: { calendarId: CALENDAR_ID, effectiveFrom: date('2026-09-01'), priceCents },
        }),
      ).resolves.toMatchObject({ priceCents });
    });

    it.each([-1, 10_000])(
      'rejects %i cents, by dining_prices_price_cents_check',
      async (priceCents) => {
        await expect(
          testPrisma.diningPrice.create({
            data: { calendarId: CALENDAR_ID, effectiveFrom: date('2026-09-01'), priceCents },
          }),
        ).rejects.toThrow(/dining_prices_price_cents_check/);
        await expect(testPrisma.diningPrice.count()).resolves.toBe(0);
      },
    );

    it('rejects two tiers from the same day in a calendar', async () => {
      const data = { calendarId: CALENDAR_ID, effectiveFrom: date('2026-09-01'), priceCents: 650 };
      await testPrisma.diningPrice.create({ data });

      await expect(testPrisma.diningPrice.create({ data })).rejects.toThrow(/dining_prices_pkey/);
    });
  });

  it('deletes the closed days and the prices with their calendar, and nothing else', async () => {
    await testPrisma.diningCalendar.create({ data: calendar({ id: CALENDAR_ID }) });
    const other = await testPrisma.diningCalendar.create({
      data: calendar({ schoolId: OTHER_SCHOOL_ID }),
    });
    for (const calendarId of [CALENDAR_ID, other.id]) {
      await testPrisma.diningClosedDay.create({ data: { calendarId, date: date('2026-10-12') } });
      await testPrisma.diningPrice.create({
        data: { calendarId, effectiveFrom: date('2026-09-01'), priceCents: 650 },
      });
    }

    await testPrisma.diningCalendar.delete({ where: { id: CALENDAR_ID } });

    await expect(testPrisma.diningClosedDay.findMany()).resolves.toMatchObject([
      { calendarId: other.id },
    ]);
    await expect(testPrisma.diningPrice.findMany()).resolves.toMatchObject([
      { calendarId: other.id },
    ]);
  });

  it('is emptied by resetDatabase together with the other tables (the first test sees them empty)', async () => {
    await expect(testPrisma.diningCalendar.count()).resolves.toBe(0);
    await expect(testPrisma.diningClosedDay.count()).resolves.toBe(0);
    await expect(testPrisma.diningPrice.count()).resolves.toBe(0);
  });
});
