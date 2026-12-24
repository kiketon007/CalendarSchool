import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryDiningRepository } from '../../../test/support/inMemoryDiningRepository.js';
import type { DiningAttendancePanel } from '../../domain/dining/diningAttendance.js';
import type { DiningAttendanceRepository } from '../../domain/dining/diningAttendanceRepository.js';
import {
  DiningAttendanceRejected,
  DiningCalendarDaysWithoutList,
  DiningClassNotFound,
  DiningDayNotOpen,
} from '../../domain/dining/diningErrors.js';
import type { Clock } from '../../domain/time/clock.js';
import { Forbidden } from '../authentication/forbidden.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { ValidationError } from '../validationError.js';
import { ArchiveDiningCalendar } from './archiveDiningCalendar.js';
import { GetDiningAttendance } from './getDiningAttendance.js';
import { GetDiningToday } from './getDiningToday.js';
import { ReplaceDiningClosedDays } from './replaceDiningClosedDays.js';
import { SaveDiningAttendance } from './saveDiningAttendance.js';
import { UpdateDiningCalendar } from './updateDiningCalendar.js';

const TODAY = '2026-11-10'; // martes
const ANA = '0192f5a0-0000-7000-8000-0000000000a1';
const CLASS_ID = '0192f5a0-0000-7000-8000-0000000000e1';
const clock: Clock = { today: () => TODAY, now: () => new Date('2026-11-10T09:00:00Z') };

const PANEL: DiningAttendancePanel = {
  date: TODAY,
  status: 'OPEN',
  class: { id: CLASS_ID, name: 'A' },
  course: { id: 'course-1', name: '1º Primaria' },
  listSaved: true,
  savedAt: new Date('2026-11-10T09:00:00Z'),
  students: [],
  addableStudents: [],
};

let info: ReturnType<typeof vi.fn<ApplicationLogger['info']>>;
let warn: ReturnType<typeof vi.fn<ApplicationLogger['warn']>>;
beforeEach(() => {
  info = vi.fn<ApplicationLogger['info']>();
  warn = vi.fn<ApplicationLogger['warn']>();
});

describe('GetDiningToday', () => {
  const countAttendees = vi.fn<DiningAttendanceRepository['countAttendees']>();

  beforeEach(() => {
    countAttendees.mockReset();
    countAttendees.mockResolvedValue(0);
  });

  async function today(calendars: InMemoryDiningRepository) {
    return new GetDiningToday({
      diningCalendarRepository: calendars,
      diningAttendanceRepository: { countAttendees },
      clock,
    }).execute({ schoolId: 'school-1' });
  }

  async function activeCalendar(repository: InMemoryDiningRepository, closedDays: string[] = []) {
    const calendar = await repository.create('school-1', {
      id: 'cal-1',
      name: '2026-2027',
      normalizedName: '2026-2027',
      startDate: '2026-09-01',
      endDate: '2027-06-30',
      priceCents: 650,
    });
    if (closedDays.length > 0) {
      await repository.replaceClosedDays('school-1', calendar.id, closedDays);
    }
  }

  it('says OPEN on a school day of the active calendar with the attendees of today and nothing else of it', async () => {
    const repository = new InMemoryDiningRepository();
    await activeCalendar(repository);
    countAttendees.mockResolvedValue(18);

    const result = await today(repository);

    expect(result).toEqual({ date: TODAY, status: 'OPEN', attendees: 18 });
    expect(countAttendees).toHaveBeenCalledWith('school-1', TODAY);
  });

  it('says CLOSED when today is marked without dining', async () => {
    const repository = new InMemoryDiningRepository();
    await activeCalendar(repository, [TODAY]);

    expect((await today(repository)).status).toBe('CLOSED');
  });

  it('says NO_ACTIVE_CALENDAR with 0 attendees for a school without an active calendar', async () => {
    expect(await today(new InMemoryDiningRepository())).toEqual({
      date: TODAY,
      status: 'NO_ACTIVE_CALENDAR',
      attendees: 0,
    });
  });
});

describe('GetDiningAttendance', () => {
  const getPanel = vi.fn<DiningAttendanceRepository['getPanel']>();
  const useCase = () =>
    new GetDiningAttendance({ diningAttendanceRepository: { getPanel }, clock });

  beforeEach(() => {
    getPanel.mockReset();
    getPanel.mockResolvedValue(PANEL);
  });

  it('gives a member the panel of today and asks the repository with the clock today', async () => {
    const panel = await useCase().execute({
      schoolId: 'school-1',
      role: 'MEMBER',
      classId: CLASS_ID,
      date: TODAY,
    });

    expect(panel).toBe(PANEL);
    expect(getPanel).toHaveBeenCalledWith('school-1', CLASS_ID, TODAY, TODAY);
  });

  it('forbids a member from reading any other day, before reaching the repository', async () => {
    await expect(
      useCase().execute({
        schoolId: 'school-1',
        role: 'MEMBER',
        classId: CLASS_ID,
        date: '2026-11-09',
      }),
    ).rejects.toBeInstanceOf(Forbidden);
    expect(getPanel).not.toHaveBeenCalled();
  });

  it('lets an administrator read a past day', async () => {
    await useCase().execute({
      schoolId: 'school-1',
      role: 'ADMIN',
      classId: CLASS_ID,
      date: '2026-11-03',
    });

    expect(getPanel).toHaveBeenCalledWith('school-1', CLASS_ID, '2026-11-03', TODAY);
  });

  it.each(['2026-02-30', 'hoy', '', undefined])('rejects the date %s', async (date) => {
    await expect(
      useCase().execute({ schoolId: 'school-1', role: 'ADMIN', classId: CLASS_ID, date }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('lets the class not found go up', async () => {
    getPanel.mockRejectedValue(new DiningClassNotFound());

    await expect(
      useCase().execute({ schoolId: 'school-1', role: 'ADMIN', classId: CLASS_ID, date: TODAY }),
    ).rejects.toBeInstanceOf(DiningClassNotFound);
  });
});

describe('SaveDiningAttendance', () => {
  const save = vi.fn<DiningAttendanceRepository['save']>();
  const useCase = () =>
    new SaveDiningAttendance({
      diningAttendanceRepository: { save },
      clock,
      logger: { info, warn },
    });
  const input = {
    schoolId: 'school-1',
    actorId: 'actor-1',
    role: 'MEMBER' as const,
    classId: CLASS_ID,
    date: TODAY,
    body: { changes: [{ studentId: ANA, attended: true }], removals: [] },
  };

  beforeEach(() => {
    save.mockReset();
    save.mockResolvedValue({ panel: PANEL, listCreated: true });
  });

  it('saves only the body, with the clock today, and logs counts without any name', async () => {
    const panel = await useCase().execute(input);

    expect(panel).toBe(PANEL);
    expect(save).toHaveBeenCalledWith({
      schoolId: 'school-1',
      classId: CLASS_ID,
      date: TODAY,
      today: TODAY,
      actorId: 'actor-1',
      save: { changes: [{ studentId: ANA, attended: true }], removals: [] },
    });
    expect(info).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'DINING_ATTENDANCE_SAVED',
        school_id: 'school-1',
        actor_id: 'actor-1',
        class_id: CLASS_ID,
        date: TODAY,
        list_created: true,
        changed: 1,
        removed: 0,
        meal_types_changed: 0,
      },
      expect.any(String),
    );
  });

  it('counts the meal types it saves, without any id or name of them', async () => {
    const MEAL_TYPE = '0192f5a0-0000-7000-8000-0000000000f1';

    await useCase().execute({
      ...input,
      body: {
        changes: [
          { studentId: ANA, attended: true, mealTypeId: MEAL_TYPE },
          { studentId: '0192f5a0-0000-7000-8000-0000000000a2', attended: true },
        ],
      },
    });

    expect(info).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ changed: 2, meal_types_changed: 1 }),
      expect.any(String),
    );
    expect(JSON.stringify(info.mock.calls)).not.toContain(MEAL_TYPE);
  });

  it('saves an empty list when the body has nothing', async () => {
    await useCase().execute({ ...input, body: {} });

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ save: { changes: [], removals: [] } }),
    );
  });

  it('forbids a member from saving another day before validating the body', async () => {
    await expect(
      useCase().execute({ ...input, date: '2026-11-09', body: { changes: 'no' } }),
    ).rejects.toBeInstanceOf(Forbidden);
    expect(save).not.toHaveBeenCalled();
  });

  it('lets an administrator correct a past day', async () => {
    await useCase().execute({ ...input, role: 'ADMIN', date: '2026-11-03' });

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ date: '2026-11-03', today: TODAY }),
    );
  });

  it('rejects an invalid body without saving or logging', async () => {
    await expect(useCase().execute({ ...input, body: { changes: [{}] } })).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(save).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it('turns the students that do not fit into field errors and logs nothing', async () => {
    save.mockRejectedValue(
      new DiningAttendanceRejected([{ field: 'changes[0].studentId', code: 'NOT_FOUND' }]),
    );

    const attempt = useCase().execute(input);

    await expect(attempt).rejects.toBeInstanceOf(ValidationError);
    await expect(attempt).rejects.toMatchObject({
      details: [{ field: 'changes[0].studentId', code: 'NOT_FOUND' }],
    });
    expect(info).not.toHaveBeenCalled();
  });

  it('lets the closed day and the class not found go up', async () => {
    save.mockRejectedValueOnce(new DiningDayNotOpen());
    await expect(useCase().execute(input)).rejects.toBeInstanceOf(DiningDayNotOpen);

    save.mockRejectedValueOnce(new DiningClassNotFound());
    await expect(useCase().execute(input)).rejects.toBeInstanceOf(DiningClassNotFound);
  });
});

describe('the calendar rules that depend on the lists', () => {
  const identity = { schoolId: 'school-1', actorId: 'actor-1' };
  let repository: InMemoryDiningRepository;
  let calendarId: string;

  beforeEach(async () => {
    repository = new InMemoryDiningRepository(TODAY);
    const calendar = await repository.create('school-1', {
      id: 'cal-1',
      name: '2026-2027',
      normalizedName: '2026-2027',
      startDate: '2026-09-01',
      endDate: '2027-06-30',
      priceCents: 650,
    });
    calendarId = calendar.id;
    // Los días 14 y 15 de octubre tienen lista; el resto del periodo hasta hoy, no.
    repository.addList(calendarId, '2026-10-14');
    repository.addList(calendarId, '2026-10-15');
  });

  const replaceDays = (closedDays: string[]) =>
    new ReplaceDiningClosedDays({
      diningCalendarRepository: repository,
      logger: { info, warn },
    }).execute({ ...identity, calendarId, body: { closedDays } });

  const update = (body: unknown) =>
    new UpdateDiningCalendar({
      diningCalendarRepository: repository,
      logger: { info, warn },
    }).execute({ ...identity, calendarId, body });

  const archive = (body?: unknown) =>
    new ArchiveDiningCalendar({
      diningCalendarRepository: repository,
      clock,
      logger: { info, warn },
    }).execute({ ...identity, calendarId, body });

  describe('marking days without dining', () => {
    it('rejects the days that have a list with NOT_ALLOWED in their positions and saves nothing', async () => {
      const writes = repository.writes;
      const attempt = replaceDays(['2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16']);

      await expect(attempt).rejects.toBeInstanceOf(ValidationError);
      await expect(attempt).rejects.toMatchObject({
        details: [
          { field: 'closedDays[1]', code: 'NOT_ALLOWED' },
          { field: 'closedDays[2]', code: 'NOT_ALLOWED' },
        ],
      });
      expect(repository.writes).toBe(writes);
    });

    it('marks the days without a list', async () => {
      const saved = await replaceDays(['2026-10-13', '2026-10-16']);

      expect(saved.closedDays).toEqual(['2026-10-13', '2026-10-16']);
    });
  });

  describe('moving the period', () => {
    it('rejects an end before the last list and a start after the first one', async () => {
      const writes = repository.writes;

      await expect(update({ endDate: '2026-10-14' })).rejects.toMatchObject({
        details: [{ field: 'endDate', code: 'NOT_ALLOWED' }],
      });
      await expect(update({ startDate: '2026-10-16' })).rejects.toMatchObject({
        details: [{ field: 'startDate', code: 'NOT_ALLOWED' }],
      });
      expect(repository.writes).toBe(writes);
    });

    it('accepts the first and the last list day as the limits of the period', async () => {
      await expect(
        update({ startDate: '2026-10-14', endDate: '2026-10-15' }),
      ).resolves.toMatchObject({
        startDate: '2026-10-14',
        endDate: '2026-10-15',
      });
    });
  });

  describe('archiving', () => {
    it('asks for confirmation when there are past dining days without a list', async () => {
      const attempt = archive();

      await expect(attempt).rejects.toBeInstanceOf(DiningCalendarDaysWithoutList);
      await expect(attempt).rejects.toMatchObject({
        days: expect.arrayContaining(['2026-09-01', '2026-11-09']) as string[],
      });
      expect(repository.stored.get(calendarId)?.calendar.archivedAt).toBeNull();
    });

    it('does not count today or the days with a list', async () => {
      const attempt = archive();

      const error = (await attempt.catch((e: unknown) => e)) as DiningCalendarDaysWithoutList;

      expect(error.days).not.toContain(TODAY);
      expect(error.days).not.toContain('2026-10-14');
      expect(error.days).not.toContain('2026-10-17'); // sábado
    });

    it('archives when the body confirms', async () => {
      const archived = await archive({ confirmDaysWithoutList: true });

      expect(archived.archivedAt).toEqual(new Date('2026-11-10T09:00:00Z'));
    });

    it('archives without confirming when every past dining day has a list', async () => {
      const clean = new InMemoryDiningRepository(TODAY);
      await clean.create('school-1', {
        id: 'cal-2',
        name: '2026-2027',
        normalizedName: '2026-2027',
        startDate: '2026-11-09',
        endDate: '2027-06-30',
        priceCents: 650,
      });
      clean.addList('cal-2', '2026-11-09');

      const archived = await new ArchiveDiningCalendar({
        diningCalendarRepository: clean,
        clock,
        logger: { info, warn },
      }).execute({ ...identity, calendarId: 'cal-2' });

      expect(archived.archivedAt).not.toBeNull();
    });

    it('rejects a confirmation that is not a boolean', async () => {
      await expect(archive({ confirmDaysWithoutList: 'sí' })).rejects.toMatchObject({
        details: [{ field: 'confirmDaysWithoutList', code: 'INVALID_FORMAT' }],
      });
    });
  });
});
