import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryDiningRepository } from '../../../test/support/inMemoryDiningRepository.js';
import {
  DiningCalendarAlreadyActive,
  DiningCalendarAlreadyExists,
  DiningCalendarArchived,
  DiningCalendarNotFound,
} from '../../domain/dining/diningErrors.js';
import type { Clock } from '../../domain/time/clock.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { ValidationError } from '../validationError.js';
import { ArchiveDiningCalendar } from './archiveDiningCalendar.js';
import { ChangeDiningPrice } from './changeDiningPrice.js';
import { CreateDiningCalendar } from './createDiningCalendar.js';
import { GetDiningCalendar } from './getDiningCalendar.js';
import { ListDiningCalendars } from './listDiningCalendars.js';
import { ReplaceDiningClosedDays } from './replaceDiningClosedDays.js';
import { UpdateDiningCalendar } from './updateDiningCalendar.js';

const identity = { schoolId: 'school-1' as string, actorId: 'actor-1' };
const body = { name: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30', priceCents: 650 };

let ids = 0;
let repository: InMemoryDiningRepository;
let info: ReturnType<typeof vi.fn<ApplicationLogger['info']>>;
let warn: ReturnType<typeof vi.fn<ApplicationLogger['warn']>>;
let today = '2026-11-10';
const clock: Clock = {
  today: () => today,
  now: () => new Date('2026-11-10T09:00:00Z'),
};

function logger(): ApplicationLogger {
  return { info, warn };
}

function create(overrides: Record<string, unknown> = {}, school = identity.schoolId) {
  return new CreateDiningCalendar({
    diningCalendarRepository: repository,
    idGenerator: { generate: () => `id-${String(++ids)}` },
    logger: logger(),
  }).execute({ schoolId: school, actorId: identity.actorId, body: { ...body, ...overrides } });
}

beforeEach(() => {
  ids = 0;
  today = '2026-11-10';
  repository = new InMemoryDiningRepository();
  info = vi.fn<ApplicationLogger['info']>();
  warn = vi.fn<ApplicationLogger['warn']>();
});

describe('CreateDiningCalendar', () => {
  it('creates the active calendar with its first price from the start and logs no name or price', async () => {
    const calendar = await create({ name: '  2026-2027 ' });

    expect(calendar).toMatchObject({
      id: 'id-1',
      name: '2026-2027',
      archivedAt: null,
      closedDays: [],
      prices: [{ effectiveFrom: '2026-09-01', priceCents: 650 }],
    });
    expect(info).toHaveBeenCalledWith(
      {
        event: 'DINING_CALENDAR_CREATED',
        school_id: 'school-1',
        actor_id: 'actor-1',
        calendar_id: 'id-1',
      },
      expect.any(String),
    );
    expect(JSON.stringify(info.mock.calls)).not.toMatch(/2026-2027|650/u);
  });

  it('accepts a period that started before today', async () => {
    today = '2026-12-14';
    await expect(create()).resolves.toMatchObject({ startDate: '2026-09-01' });
  });

  it('rejects an invalid body without touching the repository', async () => {
    await expect(create({ name: '' })).rejects.toEqual(
      new ValidationError([{ field: 'name', code: 'REQUIRED' }]),
    );
    expect(repository.writes).toBe(0);
  });

  it('rejects a second active calendar and keeps the first one', async () => {
    await create();
    await expect(create({ name: '2027-2028' })).rejects.toBeInstanceOf(DiningCalendarAlreadyActive);
    expect([...repository.stored.values()]).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'DINING_CALENDAR_CREATION_REJECTED',
        reason: 'already_active',
      }),
      expect.any(String),
    );
  });

  it('rejects the name of an archived calendar ignoring case and spaces', async () => {
    const first = await create({ name: 'Curso A' });
    await new ArchiveDiningCalendar({
      diningCalendarRepository: repository,
      clock,
      logger: logger(),
    }).execute({ ...identity, calendarId: first.id });

    await expect(create({ name: ' curso  a ' })).rejects.toBeInstanceOf(
      DiningCalendarAlreadyExists,
    );
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'duplicate' }),
      expect.any(String),
    );
  });

  it('lets another school use the same name', async () => {
    await create();
    await expect(create({}, 'school-2')).resolves.toMatchObject({ name: '2026-2027' });
  });
});

describe('ListDiningCalendars and GetDiningCalendar', () => {
  it('lists the active calendar first and the archived ones from the newest to the oldest', async () => {
    let instant = new Date();
    const archiver = new ArchiveDiningCalendar({
      diningCalendarRepository: repository,
      clock: { today: () => today, now: () => instant },
      logger: logger(),
    });
    const dates = ['2025-07-01T00:00:00Z', '2026-07-01T00:00:00Z'];
    for (const [index, name] of ['2024-2025', '2025-2026'].entries()) {
      const calendar = await create({ name });
      instant = new Date(dates[index] as string);
      await archiver.execute({ ...identity, calendarId: calendar.id });
    }
    await create({ name: '2026-2027' });
    await create({ name: 'otro colegio' }, 'school-2');

    const list = await new ListDiningCalendars({ diningCalendarRepository: repository }).execute({
      schoolId: identity.schoolId,
    });

    expect(list.map(({ name }) => name)).toEqual(['2026-2027', '2025-2026', '2024-2025']);
    expect(list[0]).not.toHaveProperty('closedDays');
  });

  it('gets a calendar of the school and hides the others as not found', async () => {
    const calendar = await create();
    const get = new GetDiningCalendar({ diningCalendarRepository: repository });

    await expect(get.execute({ schoolId: 'school-1', calendarId: calendar.id })).resolves.toEqual(
      repository.stored.get(calendar.id)?.calendar,
    );
    await expect(
      get.execute({ schoolId: 'school-2', calendarId: calendar.id }),
    ).rejects.toBeInstanceOf(DiningCalendarNotFound);
    await expect(get.execute({ schoolId: 'school-1', calendarId: 'other' })).rejects.toBeInstanceOf(
      DiningCalendarNotFound,
    );
  });
});

describe('UpdateDiningCalendar', () => {
  const update = (calendarId: string, patch: unknown, school = identity.schoolId) =>
    new UpdateDiningCalendar({ diningCalendarRepository: repository, logger: logger() }).execute({
      schoolId: school,
      actorId: identity.actorId,
      calendarId,
      body: patch,
    });

  it('renames and logs only the name of the changed field', async () => {
    const { id } = await create();

    await expect(update(id, { name: ' Nuevo ' })).resolves.toMatchObject({ name: 'Nuevo' });
    expect(info).toHaveBeenLastCalledWith(
      expect.objectContaining({ event: 'DINING_CALENDAR_UPDATED', changed: ['name'] }),
      expect.any(String),
    );
    expect(JSON.stringify(info.mock.calls)).not.toContain('Nuevo');
  });

  it('moves the first price to the new start when the start is brought forward', async () => {
    const { id } = await create();
    await new ChangeDiningPrice({
      diningCalendarRepository: repository,
      clock,
      logger: logger(),
    }).execute({ ...identity, calendarId: id, body: { priceCents: 700 } });

    const updated = await update(id, { startDate: '2026-08-25' });

    expect(updated.prices).toEqual([
      { effectiveFrom: '2026-08-25', priceCents: 650 },
      { effectiveFrom: '2026-11-11', priceCents: 700 },
    ]);
  });

  it('drops the closed days that fall outside the new period', async () => {
    const { id } = await create();
    await new ReplaceDiningClosedDays({
      diningCalendarRepository: repository,
      logger: logger(),
    }).execute({ ...identity, calendarId: id, body: { closedDays: ['2026-10-12', '2027-06-29'] } });

    const updated = await update(id, { endDate: '2027-03-31' });

    expect(updated.closedDays).toEqual(['2026-10-12']);
    expect(info).toHaveBeenLastCalledWith(
      expect.objectContaining({ changed: ['period', 'closedDays'] }),
      expect.any(String),
    );
  });

  it('checks the resulting period against the stored one', async () => {
    const { id } = await create();

    await expect(update(id, { endDate: '2028-01-01' })).rejects.toEqual(
      new ValidationError([{ field: 'endDate', code: 'TOO_LONG' }]),
    );
    await expect(update(id, { startDate: '2027-07-01' })).rejects.toEqual(
      new ValidationError([{ field: 'endDate', code: 'INVALID_RANGE' }]),
    );
    expect(repository.writes).toBe(1);
  });

  it('requires at least one field', async () => {
    const { id } = await create();
    await expect(update(id, {})).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects a repeated name and logs the reason', async () => {
    const first = await create({ name: 'A' });
    await new ArchiveDiningCalendar({
      diningCalendarRepository: repository,
      clock,
      logger: logger(),
    }).execute({ ...identity, calendarId: first.id });
    const { id } = await create({ name: 'B' });

    await expect(update(id, { name: 'a' })).rejects.toBeInstanceOf(DiningCalendarAlreadyExists);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'DINING_CALENDAR_UPDATE_REJECTED', reason: 'duplicate' }),
      expect.any(String),
    );
  });

  it('answers not found for another school and conflict for an archived calendar', async () => {
    const { id } = await create();
    await expect(update(id, { name: 'x' }, 'school-2')).rejects.toBeInstanceOf(
      DiningCalendarNotFound,
    );

    await new ArchiveDiningCalendar({
      diningCalendarRepository: repository,
      clock,
      logger: logger(),
    }).execute({ ...identity, calendarId: id });
    const writes = repository.writes;
    await expect(update(id, { name: 'x' })).rejects.toBeInstanceOf(DiningCalendarArchived);
    expect(repository.writes).toBe(writes);
  });
});

describe('ReplaceDiningClosedDays', () => {
  const replace = (calendarId: string, closedDays: unknown) =>
    new ReplaceDiningClosedDays({
      diningCalendarRepository: repository,
      logger: logger(),
    }).execute({ ...identity, calendarId, body: { closedDays } });

  it('ignores weekends, keeps repeated days once and sorts', async () => {
    const { id } = await create();

    const updated = await replace(id, ['2026-12-24', '2026-10-12', '2026-12-24', '2026-12-26']);

    expect(updated.closedDays).toEqual(['2026-10-12', '2026-12-24']);
    expect(info).toHaveBeenLastCalledWith(
      expect.objectContaining({ changed: ['closedDays'] }),
      expect.any(String),
    );
  });

  it('removes a day by sending the set without it', async () => {
    const { id } = await create();
    await replace(id, ['2026-10-09', '2026-10-12']);

    await expect(replace(id, ['2026-10-12'])).resolves.toMatchObject({
      closedDays: ['2026-10-12'],
    });
  });

  it('writes and logs nothing when the set did not change', async () => {
    const { id } = await create();
    await replace(id, ['2026-10-12']);
    const writes = repository.writes;
    info.mockClear();

    await replace(id, ['2026-10-12', '2026-10-17']);

    expect(repository.writes).toBe(writes);
    expect(info).not.toHaveBeenCalled();
  });

  it('rejects working days outside the period by position and saves nothing', async () => {
    const { id } = await create();
    const writes = repository.writes;

    await expect(replace(id, ['2026-10-12', '2027-07-15', '2026-08-31'])).rejects.toEqual(
      new ValidationError([
        { field: 'closedDays[1]', code: 'OUT_OF_RANGE' },
        { field: 'closedDays[2]', code: 'OUT_OF_RANGE' },
      ]),
    );
    expect(repository.writes).toBe(writes);
  });

  it('rejects an invalid body, an unknown calendar and an archived one', async () => {
    const { id } = await create();
    await expect(replace(id, 'x')).rejects.toBeInstanceOf(ValidationError);
    await expect(replace('other', [])).rejects.toBeInstanceOf(DiningCalendarNotFound);
    await new ArchiveDiningCalendar({
      diningCalendarRepository: repository,
      clock,
      logger: logger(),
    }).execute({ ...identity, calendarId: id });
    await expect(replace(id, [])).rejects.toBeInstanceOf(DiningCalendarArchived);
  });
});

describe('ChangeDiningPrice', () => {
  const change = (calendarId: string, priceCents: unknown) =>
    new ChangeDiningPrice({
      diningCalendarRepository: repository,
      clock,
      logger: logger(),
    }).execute({ ...identity, calendarId, body: { priceCents } });

  it('applies from tomorrow and never touches the past tiers', async () => {
    const { id } = await create();

    const updated = await change(id, 700);

    expect(updated.prices).toEqual([
      { effectiveFrom: '2026-09-01', priceCents: 650 },
      { effectiveFrom: '2026-11-11', priceCents: 700 },
    ]);
    expect(info).toHaveBeenLastCalledWith(
      expect.objectContaining({ changed: ['price'] }),
      expect.any(String),
    );
    expect(JSON.stringify(info.mock.calls)).not.toContain('700');
  });

  it('keeps only the last of two changes in the same day', async () => {
    const { id } = await create();
    await change(id, 700);

    const updated = await change(id, 720);

    expect(updated.prices.filter(({ effectiveFrom }) => effectiveFrom === '2026-11-11')).toEqual([
      { effectiveFrom: '2026-11-11', priceCents: 720 },
    ]);
  });

  it('applies from the start of a period that has not begun', async () => {
    today = '2026-07-20';
    const { id } = await create();

    const updated = await change(id, 680);

    expect(updated.prices).toEqual([{ effectiveFrom: '2026-09-01', priceCents: 680 }]);
  });

  it('rejects a change when the period ends today and records nothing', async () => {
    const { id } = await create({ endDate: '2026-11-10' });
    const writes = repository.writes;

    await expect(change(id, 700)).rejects.toEqual(
      new ValidationError([{ field: 'priceCents', code: 'NOT_ALLOWED' }]),
    );
    expect(repository.writes).toBe(writes);
  });

  it('rejects an invalid price, an unknown calendar and an archived one', async () => {
    const { id } = await create();
    await expect(change(id, 10_000)).rejects.toEqual(
      new ValidationError([{ field: 'priceCents', code: 'OUT_OF_RANGE' }]),
    );
    await expect(change('other', 700)).rejects.toBeInstanceOf(DiningCalendarNotFound);
    await new ArchiveDiningCalendar({
      diningCalendarRepository: repository,
      clock,
      logger: logger(),
    }).execute({ ...identity, calendarId: id });
    await expect(change(id, 700)).rejects.toBeInstanceOf(DiningCalendarArchived);
  });
});

describe('ArchiveDiningCalendar', () => {
  const archive = (calendarId: string, school = identity.schoolId) =>
    new ArchiveDiningCalendar({
      diningCalendarRepository: repository,
      clock,
      logger: logger(),
    }).execute({ schoolId: school, actorId: identity.actorId, calendarId });

  it('archives with the clock instant, logs the event and lets the school create the next one', async () => {
    const { id } = await create();

    const archived = await archive(id);

    expect(archived.archivedAt).toEqual(new Date('2026-11-10T09:00:00Z'));
    expect(info).toHaveBeenLastCalledWith(
      {
        event: 'DINING_CALENDAR_ARCHIVED',
        school_id: 'school-1',
        actor_id: 'actor-1',
        calendar_id: id,
      },
      expect.any(String),
    );
    await expect(create({ name: '2027-2028' })).resolves.toMatchObject({ archivedAt: null });
  });

  it('rejects archiving twice, another school and an unknown id', async () => {
    const { id } = await create();
    await archive(id);

    await expect(archive(id)).rejects.toBeInstanceOf(DiningCalendarArchived);
    await expect(archive(id, 'school-2')).rejects.toBeInstanceOf(DiningCalendarNotFound);
    await expect(archive('other')).rejects.toBeInstanceOf(DiningCalendarNotFound);
  });
});
