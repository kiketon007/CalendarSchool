import { beforeEach, describe, expect, it } from 'vitest';
import type { NewDiningCalendar } from '../../domain/dining/diningCalendarRepository.js';
import {
  DiningCalendarAlreadyActive,
  DiningCalendarAlreadyExists,
  DiningCalendarArchived,
  DiningCalendarNotFound,
} from '../../domain/dining/diningErrors.js';
import { testPrisma } from '../../../test/support/testPrisma.js';
import { PrismaDiningCalendarRepository } from './prismaDiningCalendarRepository.js';

// El «hoy» queda antes del periodo: ningún día cuenta como sin lista salvo que el test lo pida.
const clock = { today: () => '2026-08-01', now: () => new Date('2026-08-01T09:00:00Z') };
const repository = new PrismaDiningCalendarRepository(testPrisma, clock);

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const UNKNOWN_ID = '0192f5a0-0000-7000-8000-00000000ffff';

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(7000 + ++sequence).padStart(12, '0')}`;

function newCalendar(overrides: Partial<NewDiningCalendar> = {}): NewDiningCalendar {
  return {
    id: nextId(),
    name: '2026-2027',
    normalizedName: '2026-2027',
    startDate: '2026-09-01',
    endDate: '2027-06-30',
    priceCents: 650,
    ...overrides,
  };
}

const date = (text: string) => new Date(`${text}T00:00:00.000Z`);

async function snapshot() {
  return {
    calendars: await testPrisma.diningCalendar.findMany({ orderBy: { id: 'asc' } }),
    days: await testPrisma.diningClosedDay.findMany({ orderBy: { date: 'asc' } }),
    prices: await testPrisma.diningPrice.findMany({ orderBy: { effectiveFrom: 'asc' } }),
  };
}

describe('PrismaDiningCalendarRepository', () => {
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

  describe('create', () => {
    it('creates the active calendar with its first price from the start, with the dates as written', async () => {
      const input = newCalendar({ startDate: '2026-09-08', endDate: '2027-06-22' });

      const created = await repository.create(SCHOOL_ID, input);

      expect(created).toEqual({
        id: input.id,
        name: '2026-2027',
        startDate: '2026-09-08',
        endDate: '2027-06-22',
        archivedAt: null,
        closedDays: [],
        prices: [{ effectiveFrom: '2026-09-08', priceCents: 650 }],
        daysWithoutList: [],
      });
    });

    it('translates the partial index to DiningCalendarAlreadyActive, writing nothing', async () => {
      await repository.create(SCHOOL_ID, newCalendar());
      const before = await snapshot();

      await expect(
        repository.create(SCHOOL_ID, newCalendar({ name: 'B', normalizedName: 'b' })),
      ).rejects.toBeInstanceOf(DiningCalendarAlreadyActive);
      expect(await snapshot()).toEqual(before);
    });

    it('translates the name index to DiningCalendarAlreadyExists, also against an archived calendar', async () => {
      const first = await repository.create(SCHOOL_ID, newCalendar());
      await repository.archive(SCHOOL_ID, first.id, new Date(), true);

      await expect(repository.create(SCHOOL_ID, newCalendar())).rejects.toBeInstanceOf(
        DiningCalendarAlreadyExists,
      );
    });

    it('lets another school use the same name and have its own active calendar', async () => {
      await repository.create(SCHOOL_ID, newCalendar());

      await expect(repository.create(OTHER_SCHOOL_ID, newCalendar())).resolves.toMatchObject({
        name: '2026-2027',
      });
    });
  });

  describe('reads', () => {
    it('lists only the calendars of the school, without days or prices', async () => {
      const mine = await repository.create(SCHOOL_ID, newCalendar());
      await repository.create(OTHER_SCHOOL_ID, newCalendar());

      const list = await repository.listBySchool(SCHOOL_ID);

      expect(list).toEqual([
        {
          id: mine.id,
          name: '2026-2027',
          startDate: '2026-09-01',
          endDate: '2027-06-30',
          archivedAt: null,
        },
      ]);
    });

    it('reads the days and the tiers in order, and hides the calendar from another school', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());
      await repository.replaceClosedDays(SCHOOL_ID, id, ['2026-12-24', '2026-10-12']);
      await repository.changePrice(SCHOOL_ID, id, '2027-01-12', 700);
      await repository.changePrice(SCHOOL_ID, id, '2026-11-11', 680);

      const read = await repository.findById(SCHOOL_ID, id);

      expect(read?.closedDays).toEqual(['2026-10-12', '2026-12-24']);
      expect(read?.prices).toEqual([
        { effectiveFrom: '2026-09-01', priceCents: 650 },
        { effectiveFrom: '2026-11-11', priceCents: 680 },
        { effectiveFrom: '2027-01-12', priceCents: 700 },
      ]);
      await expect(repository.findById(OTHER_SCHOOL_ID, id)).resolves.toBeNull();
      await expect(repository.findById(SCHOOL_ID, UNKNOWN_ID)).resolves.toBeNull();
    });
  });

  describe('replaceClosedDays', () => {
    it('leaves exactly the given days, replacing the previous ones in one go', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());
      await repository.replaceClosedDays(SCHOOL_ID, id, ['2026-10-09', '2026-10-12']);

      const updated = await repository.replaceClosedDays(SCHOOL_ID, id, [
        '2026-10-12',
        '2026-12-24',
      ]);

      expect(updated.closedDays).toEqual(['2026-10-12', '2026-12-24']);
      await expect(testPrisma.diningClosedDay.count()).resolves.toBe(2);
    });

    it('accepts an empty list', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());
      await repository.replaceClosedDays(SCHOOL_ID, id, ['2026-10-12']);

      await expect(repository.replaceClosedDays(SCHOOL_ID, id, [])).resolves.toMatchObject({
        closedDays: [],
      });
    });
  });

  describe('changePrice', () => {
    it('upserts the tier of tomorrow without touching the previous ones', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());
      await repository.changePrice(SCHOOL_ID, id, '2026-11-11', 700);
      const before = await testPrisma.diningPrice.findMany({ orderBy: { effectiveFrom: 'asc' } });

      const updated = await repository.changePrice(SCHOOL_ID, id, '2026-11-11', 720);

      expect(updated.prices).toEqual([
        { effectiveFrom: '2026-09-01', priceCents: 650 },
        { effectiveFrom: '2026-11-11', priceCents: 720 },
      ]);
      const after = await testPrisma.diningPrice.findMany({ orderBy: { effectiveFrom: 'asc' } });
      expect(after[0]).toEqual(before[0]);
    });
  });

  describe('update', () => {
    it('moves the first tier to the new start when the start is brought forward', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());
      await repository.changePrice(SCHOOL_ID, id, '2026-11-11', 700);

      const updated = await repository.update(SCHOOL_ID, id, { startDate: '2026-08-25' });

      expect(updated.startDate).toBe('2026-08-25');
      expect(updated.prices).toEqual([
        { effectiveFrom: '2026-08-25', priceCents: 650 },
        { effectiveFrom: '2026-11-11', priceCents: 700 },
      ]);
    });

    it('keeps the tiers when the start is delayed or the end changes', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());

      const delayed = await repository.update(SCHOOL_ID, id, { startDate: '2026-09-10' });
      const extended = await repository.update(SCHOOL_ID, id, { endDate: '2027-07-15' });

      expect(delayed.prices).toEqual([{ effectiveFrom: '2026-09-01', priceCents: 650 }]);
      expect(extended.endDate).toBe('2027-07-15');
    });

    it('deletes the closed days outside the new period, in the same transaction', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());
      await repository.replaceClosedDays(SCHOOL_ID, id, ['2026-09-02', '2026-10-12', '2027-06-29']);

      const updated = await repository.update(SCHOOL_ID, id, {
        startDate: '2026-09-10',
        endDate: '2027-03-31',
      });

      expect(updated.closedDays).toEqual(['2026-10-12']);
    });

    it('renames, and translates a repeated name without writing anything', async () => {
      const first = await repository.create(
        SCHOOL_ID,
        newCalendar({ name: 'A', normalizedName: 'a' }),
      );
      await repository.archive(SCHOOL_ID, first.id, new Date(), true);
      const { id } = await repository.create(
        SCHOOL_ID,
        newCalendar({ name: 'B', normalizedName: 'b' }),
      );
      const before = await snapshot();

      await expect(
        repository.update(SCHOOL_ID, id, { name: 'a', normalizedName: 'a' }),
      ).rejects.toBeInstanceOf(DiningCalendarAlreadyExists);
      expect(await snapshot()).toEqual(before);

      await expect(
        repository.update(SCHOOL_ID, id, { name: 'C', normalizedName: 'c' }),
      ).resolves.toMatchObject({ name: 'C' });
    });
  });

  describe('archive', () => {
    it('archives with the given instant and frees the school for the next calendar', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());
      const instant = new Date('2027-07-01T08:00:00Z');

      const archived = await repository.archive(SCHOOL_ID, id, instant, true);

      expect(archived.archivedAt).toEqual(instant);
      await expect(
        repository.create(SCHOOL_ID, newCalendar({ name: 'N', normalizedName: 'n' })),
      ).resolves.toMatchObject({ archivedAt: null });
    });
  });

  describe('not found and archived', () => {
    const writes = [
      ['update', (id: string, school: string) => repository.update(school, id, { name: 'x' })],
      [
        'replaceClosedDays',
        (id: string, school: string) => repository.replaceClosedDays(school, id, []),
      ],
      [
        'changePrice',
        (id: string, school: string) => repository.changePrice(school, id, '2026-11-11', 1),
      ],
      ['archive', (id: string, school: string) => repository.archive(school, id, new Date(), true)],
    ] as const;

    it.each(writes)(
      '%s: a calendar of another school or unknown is not found, writing nothing',
      async (_name, write) => {
        const { id } = await repository.create(SCHOOL_ID, newCalendar());
        const before = await snapshot();

        await expect(write(id, OTHER_SCHOOL_ID)).rejects.toBeInstanceOf(DiningCalendarNotFound);
        await expect(write(UNKNOWN_ID, SCHOOL_ID)).rejects.toBeInstanceOf(DiningCalendarNotFound);
        expect(await snapshot()).toEqual(before);
      },
    );

    it.each(writes)(
      '%s: an archived calendar is read only, writing nothing',
      async (_name, write) => {
        const { id } = await repository.create(SCHOOL_ID, newCalendar());
        await repository.archive(SCHOOL_ID, id, new Date('2027-07-01T08:00:00Z'), true);
        const before = await snapshot();

        await expect(write(id, SCHOOL_ID)).rejects.toBeInstanceOf(DiningCalendarArchived);
        expect(await snapshot()).toEqual(before);
      },
    );
  });

  describe('concurrency', () => {
    it('lets only one of several simultaneous creations through, the others as already active', async () => {
      for (let round = 0; round < 3; round += 1) {
        await testPrisma.diningCalendar.deleteMany();
        const results = await Promise.allSettled(
          ['a', 'b', 'c'].map((name) =>
            repository.create(SCHOOL_ID, newCalendar({ name, normalizedName: name })),
          ),
        );

        expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
        for (const result of results) {
          if (result.status === 'rejected') {
            expect(result.reason).toBeInstanceOf(DiningCalendarAlreadyActive);
          }
        }
        await expect(testPrisma.diningCalendar.count()).resolves.toBe(1);
      }
    });

    it('keeps a single tier for tomorrow when two price changes arrive together', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());

      const results = await Promise.allSettled([
        repository.changePrice(SCHOOL_ID, id, '2026-11-11', 700),
        repository.changePrice(SCHOOL_ID, id, '2026-11-11', 720),
      ]);

      expect(results.every(({ status }) => status === 'fulfilled')).toBe(true);
      const tiers = await testPrisma.diningPrice.findMany({
        where: { calendarId: id, effectiveFrom: date('2026-11-11') },
      });
      expect(tiers).toHaveLength(1);
      expect([700, 720]).toContain(tiers[0]?.priceCents);
    });

    it('serializes a closed days replacement and an archive: either order leaves a consistent calendar', async () => {
      const { id } = await repository.create(SCHOOL_ID, newCalendar());

      const [replaced, archived] = await Promise.allSettled([
        repository.replaceClosedDays(SCHOOL_ID, id, ['2026-10-12']),
        repository.archive(SCHOOL_ID, id, new Date(), true),
      ]);

      expect(archived.status).toBe('fulfilled');
      if (replaced.status === 'rejected') {
        expect(replaced.reason).toBeInstanceOf(DiningCalendarArchived);
        await expect(testPrisma.diningClosedDay.count()).resolves.toBe(0);
      } else {
        await expect(testPrisma.diningClosedDay.count()).resolves.toBe(1);
      }
    });
  });
});
