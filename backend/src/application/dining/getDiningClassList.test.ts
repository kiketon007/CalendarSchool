import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryDiningRepository } from '../../../test/support/inMemoryDiningRepository.js';
import type { ClassListAttendee } from '../../domain/dining/diningClassList.js';
import type { DiningClassListRepository } from '../../domain/dining/diningClassListRepository.js';
import {
  DiningAttendanceListNotFound,
  DiningCalendarNotFound,
} from '../../domain/dining/diningErrors.js';
import { ValidationError } from '../validationError.js';
import { GetDiningClassList } from './getDiningClassList.js';

function attendee(studentId: string, lastName: string | null, firstName = 'X'): ClassListAttendee {
  return {
    studentId,
    added: false,
    record: lastName === null ? null : { lastName, firstName, mealType: null, observations: null },
  };
}

describe('GetDiningClassList', () => {
  const findAttendees = vi.fn<DiningClassListRepository['findAttendees']>();
  let repository: InMemoryDiningRepository;
  let calendarId: string;

  const run = (date: unknown = '2026-11-09', schoolId = 'school-1', id = calendarId) =>
    new GetDiningClassList({
      diningCalendarRepository: repository,
      diningClassListRepository: { findAttendees },
    }).execute({ schoolId, calendarId: id, classId: 'class-a', date });

  beforeEach(async () => {
    findAttendees.mockReset();
    findAttendees.mockResolvedValue({
      className: 'A',
      courseName: '1º Primaria',
      attendees: [attendee('s2', 'Zapata'), attendee('s9', null), attendee('s1', 'Abad')],
    });
    repository = new InMemoryDiningRepository('2026-11-12');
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

  it('returns the sorted students with the deleted ones last and counts them all', async () => {
    const classList = await run();

    expect(findAttendees).toHaveBeenCalledWith('school-1', calendarId, 'class-a', '2026-11-09');
    expect(classList).toMatchObject({
      calendarId,
      date: '2026-11-09',
      classId: 'class-a',
      className: 'A',
      courseName: '1º Primaria',
      attendees: 3,
    });
    expect(classList.students.map((student) => student.studentId)).toEqual(['s1', 's2', 's9']);
    expect(classList.students[2]).toMatchObject({ deleted: true, lastName: null });
  });

  it('passes the meal type of each student through and never returns the scholarship', async () => {
    findAttendees.mockResolvedValue({
      className: 'A',
      courseName: '1º Primaria',
      attendees: [
        {
          studentId: 's1',
          added: false,
          record: {
            lastName: 'Abad',
            firstName: 'Eva',
            mealType: { id: 'mt-1', name: 'Vegetariana', color: 'green' },
            observations: null,
          },
        },
      ],
    });

    const classList = await run();

    expect(classList.students[0]?.mealType).toEqual({
      id: 'mt-1',
      name: 'Vegetariana',
      color: 'green',
    });
    expect(classList.students[0]).not.toHaveProperty('scholarship');
  });

  it('returns an empty list for a list saved without attendees', async () => {
    findAttendees.mockResolvedValue({ className: 'C', courseName: '1º Primaria', attendees: [] });

    await expect(run()).resolves.toMatchObject({ attendees: 0, students: [] });
  });

  it('rejects a date that is not real before reading anything', async () => {
    const error = await run('2026-02-30').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({ details: [{ field: 'date', code: 'INVALID_FORMAT' }] });
    expect(findAttendees).not.toHaveBeenCalled();
  });

  it('fails when the calendar does not exist or belongs to another school', async () => {
    await expect(run('2026-11-09', 'school-2')).rejects.toBeInstanceOf(DiningCalendarNotFound);
    await expect(run('2026-11-09', 'school-1', 'otro')).rejects.toBeInstanceOf(
      DiningCalendarNotFound,
    );
    expect(findAttendees).not.toHaveBeenCalled();
  });

  it('fails when that class has no list that day', async () => {
    findAttendees.mockResolvedValue(null);

    await expect(run()).rejects.toBeInstanceOf(DiningAttendanceListNotFound);
  });

  it('reads an archived calendar too', async () => {
    await repository.archive('school-1', calendarId, new Date('2026-11-12T09:00:00Z'), true);

    await expect(run()).resolves.toMatchObject({ attendees: 3 });
  });
});
