import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryDiningRepository } from '../../../test/support/inMemoryDiningRepository.js';
import { DiningCalendarNotFound } from '../../domain/dining/diningErrors.js';
import type { DiningReportRepository } from '../../domain/dining/diningReportRepository.js';
import type { Clock } from '../../domain/time/clock.js';
import { ValidationError } from '../validationError.js';
import { GetDiningReport } from './getDiningReport.js';
import { parseReportRange } from './reportRangeRequest.js';

const TODAY = '2026-11-12';
const clock: Clock = { today: () => TODAY, now: () => new Date('2026-11-12T09:00:00Z') };

describe('parseReportRange', () => {
  it('accepts no range as the whole period, and treats empty values as absent', () => {
    expect(parseReportRange({})).toEqual({ success: true, range: null });
    expect(parseReportRange({ from: '', to: '' })).toEqual({ success: true, range: null });
    expect(parseReportRange(undefined)).toEqual({ success: true, range: null });
  });

  it('accepts a range', () => {
    expect(parseReportRange({ from: '2026-11-09', to: '2026-11-09' })).toEqual({
      success: true,
      range: { from: '2026-11-09', to: '2026-11-09' },
    });
  });

  it('asks for the one that is missing', () => {
    expect(parseReportRange({ from: '2026-11-09' })).toEqual({
      success: false,
      details: [{ field: 'to', code: 'REQUIRED' }],
    });
    expect(parseReportRange({ to: '2026-11-09' })).toEqual({
      success: false,
      details: [{ field: 'from', code: 'REQUIRED' }],
    });
  });

  it('rejects dates that are not real dates, also repeated parameters', () => {
    expect(parseReportRange({ from: '2026-02-30', to: 'hoy' })).toEqual({
      success: false,
      details: [
        { field: 'from', code: 'INVALID_FORMAT' },
        { field: 'to', code: 'INVALID_FORMAT' },
      ],
    });
    expect(
      parseReportRange({ from: ['2026-11-09', '2026-11-10'], to: '2026-11-10' }),
    ).toMatchObject({
      success: false,
      details: [{ field: 'from', code: 'INVALID_FORMAT' }],
    });
  });

  it('rejects an end before the start', () => {
    expect(parseReportRange({ from: '2026-11-10', to: '2026-11-09' })).toEqual({
      success: false,
      details: [{ field: 'to', code: 'INVALID_RANGE' }],
    });
  });
});

describe('GetDiningReport', () => {
  const getData = vi.fn<DiningReportRepository['getData']>();
  let repository: InMemoryDiningRepository;
  let calendarId: string;

  const useCase = () =>
    new GetDiningReport({
      diningCalendarRepository: repository,
      diningReportRepository: { getData },
      clock,
    });
  const run = (query: unknown, schoolId = 'school-1', id = calendarId) =>
    useCase().execute({ schoolId, calendarId: id, query });

  beforeEach(async () => {
    getData.mockReset();
    getData.mockResolvedValue({
      lists: [],
      classes: [{ id: 'class-a', name: 'A', courseName: '1º Primaria', createdOn: '2026-09-01' }],
      mealTypes: null,
    });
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
  });

  it('covers the whole period when there is no range and asks the repository for it', async () => {
    const report = await run({});

    expect(getData).toHaveBeenCalledWith('school-1', calendarId, '2026-09-01', '2027-06-30');
    expect(report).toMatchObject({
      from: '2026-09-01',
      to: '2027-06-30',
      today: TODAY,
      calendar: { id: calendarId, name: '2026-2027', archivedAt: null },
    });
  });

  it('covers the range it is given and builds the days with the lists of the repository', async () => {
    getData.mockResolvedValue({
      lists: [
        {
          date: '2026-11-09',
          classId: 'class-a',
          className: 'A',
          courseName: '1º Primaria',
          attendees: 3,
        },
      ],
      classes: [{ id: 'class-a', name: 'A', courseName: '1º Primaria', createdOn: '2026-09-01' }],
      mealTypes: [],
    });

    const report = await run({ from: '2026-11-09', to: '2026-11-09' });

    expect(getData).toHaveBeenCalledWith('school-1', calendarId, '2026-11-09', '2026-11-09');
    expect(report.days).toHaveLength(1);
    expect(report.days[0]).toMatchObject({
      status: 'COMPLETE',
      attendees: 3,
      priceCents: 650,
      costCents: 1950,
    });
    expect(report.totals).toMatchObject({ attendees: 3, costCents: 1950 });
  });

  it('puts the attendees by meal type of the repository on the day of a single-day range', async () => {
    getData.mockResolvedValue({
      lists: [],
      classes: [],
      mealTypes: [
        { mealType: null, attendees: 2 },
        { mealType: { id: 'm1', name: 'Vegetariana', color: 'green' }, attendees: 1 },
      ],
    });

    const day = await run({ from: '2026-11-09', to: '2026-11-09' });
    const month = await run({ from: '2026-11-09', to: '2026-11-10' });

    expect(day.days[0]?.mealTypes).toEqual([
      { mealType: { id: 'm1', name: 'Vegetariana', color: 'green' }, attendees: 1 },
      { mealType: null, attendees: 2 },
    ]);
    expect(month.days.every(({ mealTypes }) => mealTypes === null)).toBe(true);
  });

  it('reports an archived calendar like an active one', async () => {
    await repository.archive('school-1', calendarId, new Date('2026-11-12T10:00:00Z'), true);

    const report = await run({});

    expect(report.calendar.archivedAt).toEqual(new Date('2026-11-12T10:00:00Z'));
  });

  it('rejects a range outside the period with OUT_OF_RANGE in each field, without reading anything', async () => {
    const attempt = run({ from: '2026-08-01', to: '2027-07-15' });

    await expect(attempt).rejects.toBeInstanceOf(ValidationError);
    await expect(attempt).rejects.toMatchObject({
      details: [
        { field: 'from', code: 'OUT_OF_RANGE' },
        { field: 'to', code: 'OUT_OF_RANGE' },
      ],
    });
    expect(getData).not.toHaveBeenCalled();
  });

  it('rejects a bad range before looking for the calendar', async () => {
    await expect(run({ from: '2026-11-09' }, 'school-1', 'other')).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('does not know the calendar of another school or an unknown one', async () => {
    await expect(run({}, 'school-2')).rejects.toBeInstanceOf(DiningCalendarNotFound);
    await expect(run({}, 'school-1', 'unknown')).rejects.toBeInstanceOf(DiningCalendarNotFound);
    expect(getData).not.toHaveBeenCalled();
  });
});
