import { describe, expect, it } from 'vitest';
import { attendanceDiff, hasAttendanceChanges } from './attendanceDiff';

const student = (id: string, attended: boolean, added = false) => ({
  id,
  firstName: id,
  lastName: 'X',
  mealType: null,
  attended,
  added,
});

const loaded = {
  students: [student('ana', false), student('luis', true), student('pablo', true, true)],
};

const none = { marks: {}, additions: [], removals: [] };

describe('attendanceDiff', () => {
  it('sends nothing when nothing changed', () => {
    expect(attendanceDiff(loaded, none)).toEqual({ changes: [], removals: [] });
    expect(
      attendanceDiff(loaded, { ...none, marks: { ana: false, luis: true, pablo: true } }),
    ).toEqual({ changes: [], removals: [] });
  });

  it('sends only the students whose mark differs from the loaded one, in both directions', () => {
    expect(attendanceDiff(loaded, { ...none, marks: { ana: true, luis: false } })).toEqual({
      changes: [
        { studentId: 'ana', attended: true },
        { studentId: 'luis', attended: false },
      ],
      removals: [],
    });
  });

  it('does not send a student marked and unmarked back to what was loaded', () => {
    expect(attendanceDiff(loaded, { ...none, marks: { ana: false } }).changes).toEqual([]);
  });

  it('sends the added students with their mark, marked by default', () => {
    expect(
      attendanceDiff(loaded, { ...none, additions: ['nuevo', 'otro'], marks: { otro: false } }),
    ).toEqual({
      changes: [
        { studentId: 'nuevo', attended: true },
        { studentId: 'otro', attended: false },
      ],
      removals: [],
    });
  });

  it('sends the meal type of an added student only when one is given', () => {
    expect(
      attendanceDiff(loaded, {
        ...none,
        additions: ['nuevo', 'otro'],
        mealTypes: { nuevo: 'tipo-1' },
      }),
    ).toEqual({
      changes: [
        { studentId: 'nuevo', attended: true, mealTypeId: 'tipo-1' },
        { studentId: 'otro', attended: true },
      ],
      removals: [],
    });
  });

  it('never sends the meal type of a student who is not added in this session', () => {
    expect(
      attendanceDiff(loaded, { ...none, marks: { ana: true }, mealTypes: { ana: 'tipo-1' } }),
    ).toEqual({ changes: [{ studentId: 'ana', attended: true }], removals: [] });
  });

  it('removes only the added students that were saved and ignores the change of a removed one', () => {
    expect(
      attendanceDiff(loaded, { ...none, marks: { pablo: false }, removals: ['pablo', 'ana'] }),
    ).toEqual({ changes: [], removals: ['pablo'] });
  });
});

describe('hasAttendanceChanges', () => {
  it('is true with a change, an addition or a removal and false otherwise', () => {
    expect(hasAttendanceChanges(loaded, none)).toBe(false);
    expect(hasAttendanceChanges(loaded, { ...none, marks: { ana: true } })).toBe(true);
    expect(hasAttendanceChanges(loaded, { ...none, additions: ['nuevo'] })).toBe(true);
    expect(hasAttendanceChanges(loaded, { ...none, removals: ['pablo'] })).toBe(true);
  });
});
