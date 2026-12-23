import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryDiningRepository } from '../../../test/support/inMemoryDiningRepository.js';
import type { ClassMonthData } from '../../domain/dining/diningClassMonth.js';
import type { DiningClassMonthRepository } from '../../domain/dining/diningClassMonthRepository.js';
import { DiningCalendarNotFound, DiningClassNotFound } from '../../domain/dining/diningErrors.js';
import { ValidationError } from '../validationError.js';
import { GetDiningClassMonth } from './getDiningClassMonth.js';

const CURRENT_CLASS = { name: 'A', courseName: '1º Primaria', createdOn: '2026-09-01' };

describe('GetDiningClassMonth', () => {
  const getData = vi.fn<DiningClassMonthRepository['getData']>();
  let repository: InMemoryDiningRepository;
  let calendarId: string;

  const run = (month: unknown = '2026-12', schoolId = 'school-1', id = calendarId) =>
    new GetDiningClassMonth({
      diningCalendarRepository: repository,
      diningClassMonthRepository: { getData },
      clock: { today: () => '2026-12-10', now: () => new Date('2026-12-10T10:00:00Z') },
    }).execute({ schoolId, calendarId: id, classId: 'class-a', month });

  const data = (overrides: Partial<ClassMonthData> = {}): ClassMonthData => ({
    currentClass: CURRENT_CLASS,
    lists: [{ date: '2026-12-03', className: 'A', courseName: '1º Primaria', studentIds: ['s1'] }],
    students: [{ studentId: 's1', lastName: 'Abad', firstName: 'Eva', mealType: null }],
    ...overrides,
  });

  beforeEach(async () => {
    getData.mockReset();
    getData.mockResolvedValue(data());
    repository = new InMemoryDiningRepository('2026-12-10');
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

  it('asks for the whole month and returns the grid with the ids of the request', async () => {
    const classMonth = await run();

    expect(getData).toHaveBeenCalledWith(
      'school-1',
      calendarId,
      'class-a',
      '2026-12-01',
      '2026-12-31',
    );
    expect(classMonth).toMatchObject({
      calendarId,
      month: '2026-12',
      from: '2026-12-01',
      to: '2026-12-31',
      classId: 'class-a',
      className: 'A',
      courseName: '1º Primaria',
      attendees: 1,
    });
    expect(classMonth.days).toHaveLength(23);
    expect(classMonth.students.map((student) => student.studentId)).toEqual(['s1']);
  });

  it('clips the month to the period of the calendar', async () => {
    await run('2026-09');
    expect(getData).toHaveBeenCalledWith(
      'school-1',
      calendarId,
      'class-a',
      '2026-09-01',
      '2026-09-30',
    );

    await run('2027-06');
    expect(getData).toHaveBeenLastCalledWith(
      'school-1',
      calendarId,
      'class-a',
      '2027-06-01',
      '2027-06-30',
    );
  });

  it.each([null, '', '2026-13', '2026-00', '2026-1', '26-12', '2026-12-01', 202612, {}])(
    'rejects %j as a month without reading anything',
    async (month) => {
      await expect(run(month)).rejects.toMatchObject({
        details: [
          {
            field: 'month',
            code: month === null ? 'REQUIRED' : 'INVALID_FORMAT',
          },
        ],
      });
      await expect(run(month)).rejects.toBeInstanceOf(ValidationError);
      expect(getData).not.toHaveBeenCalled();
    },
  );

  it('rejects a month with no day inside the period as out of range', async () => {
    await expect(run('2026-08')).rejects.toMatchObject({
      details: [{ field: 'month', code: 'OUT_OF_RANGE' }],
    });
    await expect(run('2027-07')).rejects.toMatchObject({
      details: [{ field: 'month', code: 'OUT_OF_RANGE' }],
    });
    expect(getData).not.toHaveBeenCalled();
  });

  it('throws not found for a calendar of another school or missing', async () => {
    await expect(run('2026-12', 'school-2')).rejects.toBeInstanceOf(DiningCalendarNotFound);
    await expect(run('2026-12', 'school-1', 'missing')).rejects.toBeInstanceOf(
      DiningCalendarNotFound,
    );
    expect(getData).not.toHaveBeenCalled();
  });

  it('throws class not found when the class is not of the school and has no list in the range', async () => {
    getData.mockResolvedValue(data({ currentClass: null, lists: [], students: [] }));

    await expect(run()).rejects.toBeInstanceOf(DiningClassNotFound);
  });

  it('answers for a deleted class that has lists in the month', async () => {
    getData.mockResolvedValue(data({ currentClass: null }));

    const classMonth = await run();

    expect(classMonth.attendees).toBe(1);
    expect(classMonth.days.find((day) => day.date === '2026-12-04')?.status).toBe('NOT_EXPECTED');
  });

  it('answers for an existing class without lists', async () => {
    getData.mockResolvedValue(data({ lists: [], students: [] }));

    const classMonth = await run();

    expect(classMonth).toMatchObject({ attendees: 0, className: 'A', students: [] });
  });
});
