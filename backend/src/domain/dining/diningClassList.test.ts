import { describe, expect, it } from 'vitest';
import { sortClassListStudents, type ClassListAttendee } from './diningClassList.js';

function attendee(
  studentId: string,
  lastName: string | null,
  firstName: string | null,
  added = false,
): ClassListAttendee {
  return {
    studentId,
    added,
    record:
      lastName === null || firstName === null
        ? null
        : { lastName, firstName, mealType: null, observations: null },
  };
}

describe('sortClassListStudents', () => {
  it('sorts by last name and then first name with the Spanish collation', () => {
    const sorted = sortClassListStudents([
      attendee('1', 'Pérez', 'Zoe'),
      attendee('2', 'Álvarez', 'Luis'),
      attendee('3', 'Pérez', 'Ana'),
      attendee('4', 'Núñez', 'Eva'),
      attendee('5', 'Nuñoz', 'Eva'),
    ]);

    expect(sorted.map((student) => student.studentId)).toEqual(['2', '4', '5', '3', '1']);
  });

  it('puts the deleted students last, ordered by identifier', () => {
    const sorted = sortClassListStudents([
      attendee('9', null, null),
      attendee('3', 'Zapata', 'Ana'),
      attendee('2', null, null),
      attendee('1', 'Abad', 'Eva'),
    ]);

    expect(sorted.map((student) => student.studentId)).toEqual(['1', '3', '2', '9']);
    expect(sorted.map((student) => student.deleted)).toEqual([false, false, true, true]);
  });

  it('shows a deleted student without any personal data and keeps the day mark', () => {
    const [student] = sortClassListStudents([attendee('7', null, null, true)]);

    expect(student).toEqual({
      studentId: '7',
      deleted: true,
      lastName: null,
      firstName: null,
      mealType: null,
      observations: null,
      added: true,
    });
  });

  it('copies the current data of the record of an existing student', () => {
    const [student] = sortClassListStudents([
      {
        studentId: '5',
        added: false,
        record: {
          lastName: 'García López',
          firstName: 'Ana',
          mealType: { id: 'mt-1', name: 'Sin gluten', color: 'orange' },
          observations: 'Alergia a las nueces',
        },
      },
    ]);

    expect(student).toEqual({
      studentId: '5',
      deleted: false,
      lastName: 'García López',
      firstName: 'Ana',
      mealType: { id: 'mt-1', name: 'Sin gluten', color: 'orange' },
      observations: 'Alergia a las nueces',
      added: false,
    });
    expect(student).not.toHaveProperty('scholarship');
    expect(student).not.toHaveProperty('foodType');
  });

  it('keeps a student without a meal type as null and a deleted one without any type', () => {
    const [withoutType, deleted] = sortClassListStudents([
      attendee('1', 'Abad', 'Eva'),
      attendee('2', null, null),
    ]);

    expect(withoutType?.mealType).toBeNull();
    expect(deleted?.mealType).toBeNull();
  });

  it('returns an empty list for an empty list and does not change its input', () => {
    const input = [attendee('2', 'B', 'b'), attendee('1', 'A', 'a')];

    expect(sortClassListStudents([])).toEqual([]);
    sortClassListStudents(input);
    expect(input.map((student) => student.studentId)).toEqual(['2', '1']);
  });
});
