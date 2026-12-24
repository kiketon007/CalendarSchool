import { describe, expect, it } from 'vitest';
import { parseArchiveRequest } from './archiveRequest.js';
import { MAX_ATTENDANCE_ITEMS, parseSaveAttendanceRequest } from './saveAttendanceRequest.js';

const ANA = '0192f5a0-0000-7000-8000-0000000000a1';
const LUIS = '0192f5a0-0000-7000-8000-0000000000a2';

describe('parseSaveAttendanceRequest', () => {
  it('accepts changes and removals, and an empty body as an empty save', () => {
    expect(
      parseSaveAttendanceRequest({
        changes: [{ studentId: ANA, attended: false }],
        removals: [LUIS],
      }),
    ).toEqual({
      success: true,
      data: { changes: [{ studentId: ANA, attended: false }], removals: [LUIS] },
    });
    expect(parseSaveAttendanceRequest({})).toEqual({
      success: true,
      data: { changes: [], removals: [] },
    });
    expect(parseSaveAttendanceRequest(undefined)).toEqual({
      success: true,
      data: { changes: [], removals: [] },
    });
  });

  it('reads the optional meal type of a change and leaves it out when it does not come', () => {
    const MEAL_TYPE = '0192f5a0-0000-7000-8000-0000000000f1';

    expect(
      parseSaveAttendanceRequest({
        changes: [
          { studentId: ANA, attended: true, mealTypeId: MEAL_TYPE },
          { studentId: LUIS, attended: true },
        ],
      }),
    ).toEqual({
      success: true,
      data: {
        changes: [
          { studentId: ANA, attended: true, mealTypeId: MEAL_TYPE },
          { studentId: LUIS, attended: true },
        ],
        removals: [],
      },
    });
  });

  it.each([[null], ['abc'], [''], [5]])(
    'rejects the meal type %j of a change as an invalid format',
    (mealTypeId) => {
      expect(
        parseSaveAttendanceRequest({ changes: [{ studentId: ANA, attended: true, mealTypeId }] }),
      ).toEqual({
        success: false,
        details: [{ field: 'changes[0].mealTypeId', code: 'INVALID_FORMAT' }],
      });
    },
  );

  it('reports every invalid field with its position', () => {
    const result = parseSaveAttendanceRequest({
      changes: [{ attended: true }, { studentId: 'no', attended: 'sí' }, { studentId: ANA }],
      removals: [7],
    });

    expect(result).toEqual({
      success: false,
      details: [
        { field: 'changes[0].studentId', code: 'REQUIRED' },
        { field: 'changes[1].studentId', code: 'INVALID_FORMAT' },
        { field: 'changes[1].attended', code: 'INVALID_FORMAT' },
        { field: 'changes[2].attended', code: 'REQUIRED' },
        { field: 'removals[0]', code: 'INVALID_FORMAT' },
      ],
    });
  });

  it('rejects a repeated student in each list', () => {
    expect(
      parseSaveAttendanceRequest({
        changes: [
          { studentId: ANA, attended: true },
          { studentId: ANA, attended: false },
        ],
        removals: [LUIS, LUIS],
      }),
    ).toEqual({
      success: false,
      details: [
        { field: 'changes[1].studentId', code: 'DUPLICATE' },
        { field: 'removals[1]', code: 'DUPLICATE' },
      ],
    });
  });

  it('rejects a list that is not a list or has more than 200 elements', () => {
    expect(parseSaveAttendanceRequest({ changes: 'no', removals: {} })).toEqual({
      success: false,
      details: [
        { field: 'changes', code: 'INVALID_FORMAT' },
        { field: 'removals', code: 'INVALID_FORMAT' },
      ],
    });
    const many = Array.from({ length: MAX_ATTENDANCE_ITEMS + 1 }, () => ANA);
    expect(parseSaveAttendanceRequest({ changes: many, removals: many })).toEqual({
      success: false,
      details: [
        { field: 'changes', code: 'INVALID_LENGTH' },
        { field: 'removals', code: 'INVALID_LENGTH' },
      ],
    });
  });
});

describe('parseArchiveRequest', () => {
  it('does not confirm without a body or with an empty one', () => {
    for (const body of [undefined, null, {}, 'texto']) {
      expect(parseArchiveRequest(body)).toEqual({
        success: true,
        data: { confirmDaysWithoutList: false },
      });
    }
  });

  it('reads a boolean confirmation and rejects any other type', () => {
    expect(parseArchiveRequest({ confirmDaysWithoutList: true })).toEqual({
      success: true,
      data: { confirmDaysWithoutList: true },
    });
    expect(parseArchiveRequest({ confirmDaysWithoutList: 1 })).toEqual({
      success: false,
      details: [{ field: 'confirmDaysWithoutList', code: 'INVALID_FORMAT' }],
    });
  });
});
