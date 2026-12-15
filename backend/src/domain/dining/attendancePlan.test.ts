import { describe, expect, it } from 'vitest';
import { planAttendanceSave } from './attendancePlan.js';

const ANA = 'ana';
const LUIS = 'luis';
const PABLO = 'pablo';

/** La clase tiene a Ana y Luis con comedor y a Pablo sin él. */
const classStudents = new Map([
  [ANA, { cafeteria: true }],
  [LUIS, { cafeteria: true }],
  [PABLO, { cafeteria: false }],
]);

describe('planAttendanceSave', () => {
  it('writes each change and marks as added the rows of students without dining', () => {
    const plan = planAttendanceSave({
      changes: [
        { studentId: ANA, attended: true },
        { studentId: PABLO, attended: true },
      ],
      removals: [],
      classStudents,
      rows: new Map(),
    });

    expect(plan).toEqual({
      success: true,
      upserts: [
        { studentId: ANA, attended: true, added: false },
        { studentId: PABLO, attended: true, added: true },
      ],
      removals: [],
    });
  });

  it('keeps the added flag of an existing row', () => {
    const plan = planAttendanceSave({
      changes: [{ studentId: ANA, attended: false }],
      removals: [],
      classStudents,
      rows: new Map([[ANA, { added: true }]]),
    });

    expect(plan).toMatchObject({ success: true, upserts: [{ studentId: ANA, added: true }] });
  });

  it('accepts a student who already has a row although they left the class', () => {
    const plan = planAttendanceSave({
      changes: [{ studentId: 'moved', attended: false }],
      removals: [],
      classStudents,
      rows: new Map([['moved', { added: false }]]),
    });

    expect(plan.success).toBe(true);
  });

  it('rejects a student of another class without a row with NOT_FOUND', () => {
    const plan = planAttendanceSave({
      changes: [
        { studentId: ANA, attended: true },
        { studentId: 'other', attended: true },
      ],
      removals: [],
      classStudents,
      rows: new Map(),
    });

    expect(plan).toEqual({
      success: false,
      issues: [{ field: 'changes[1].studentId', code: 'NOT_FOUND' }],
    });
  });

  it('removes only added rows', () => {
    const plan = planAttendanceSave({
      changes: [],
      removals: [PABLO],
      classStudents,
      rows: new Map([[PABLO, { added: true }]]),
    });

    expect(plan).toEqual({ success: true, upserts: [], removals: [PABLO] });
  });

  it('rejects removing a student who is not an added row with NOT_ALLOWED', () => {
    const plan = planAttendanceSave({
      changes: [],
      removals: [ANA, LUIS],
      classStudents,
      rows: new Map([[ANA, { added: false }]]),
    });

    expect(plan).toEqual({
      success: false,
      issues: [
        { field: 'removals[0]', code: 'NOT_ALLOWED' },
        { field: 'removals[1]', code: 'NOT_ALLOWED' },
      ],
    });
  });

  it('rejects a student who is changed and removed in the same save with DUPLICATE', () => {
    const plan = planAttendanceSave({
      changes: [{ studentId: PABLO, attended: true }],
      removals: [PABLO],
      classStudents,
      rows: new Map([[PABLO, { added: true }]]),
    });

    expect(plan).toEqual({
      success: false,
      issues: [{ field: 'removals[0]', code: 'DUPLICATE' }],
    });
  });

  it('accepts an empty save, which creates an empty list', () => {
    expect(
      planAttendanceSave({ changes: [], removals: [], classStudents, rows: new Map() }),
    ).toEqual({ success: true, upserts: [], removals: [] });
  });
});
