import { describe, expect, it } from 'vitest';
import { ValidationError } from '../validationError.js';
import { parseSetDefaultClassRequest } from './setDefaultClassRequest.js';

const CLASS_ID = '0192f5a0-0000-7000-8000-000000000c01';

function detailsOf(body: unknown): unknown {
  try {
    parseSetDefaultClassRequest(body);
  } catch (error) {
    return (error as ValidationError).details;
  }
  return undefined;
}

describe('parseSetDefaultClassRequest', () => {
  it('accepts a class id', () => {
    expect(parseSetDefaultClassRequest({ classId: CLASS_ID })).toBe(CLASS_ID);
  });

  it('accepts null, which removes the default class', () => {
    expect(parseSetDefaultClassRequest({ classId: null })).toBeNull();
  });

  it('ignores unknown properties', () => {
    expect(
      parseSetDefaultClassRequest({ classId: CLASS_ID, schoolId: 'other', actorId: 'x' }),
    ).toBe(CLASS_ID);
  });

  it.each([undefined, null, [], 'x', {}, { classId: undefined }, { classId: '' }])(
    'reports a missing classId as REQUIRED for %j',
    (body) => {
      expect(detailsOf(body)).toEqual([{ field: 'classId', code: 'REQUIRED' }]);
    },
  );

  it.each(['no-es-un-uuid', 12, true, {}, [CLASS_ID], ' '])(
    'reports %j as INVALID_FORMAT',
    (classId) => {
      expect(detailsOf({ classId })).toEqual([{ field: 'classId', code: 'INVALID_FORMAT' }]);
    },
  );
});
