import { describe, expect, it } from 'vitest';
import { cleanedNames, mealTypeNameCases } from '../../../test/support/mealTypeFixtures.js';
import { parseCreateMealTypeRequest } from './createMealTypeRequest.js';

const cases = mealTypeNameCases();
const label = (value: unknown) => (JSON.stringify(value) ?? 'undefined').slice(0, 50);

describe('parseCreateMealTypeRequest', () => {
  it.each(cases.valid.map((value) => [label(value), value]))(
    'accepts the valid example %s (shared table)',
    (_label, value) => {
      expect(parseCreateMealTypeRequest({ name: value }).success).toBe(true);
    },
  );

  it.each(cases.invalid.map(({ value, code }) => [label(value), value, code]))(
    'rejects the invalid example %s with %s (shared table)',
    (_label, value, code) => {
      expect(parseCreateMealTypeRequest({ name: value })).toEqual({
        success: false,
        details: [{ field: 'name', code }],
      });
    },
  );

  it.each(cleanedNames.map(({ input, clean }) => [label(input), input, clean]))(
    'cleans %s before saving it (shared table)',
    (_label, input, clean) => {
      expect(parseCreateMealTypeRequest({ name: input })).toEqual({
        success: true,
        data: { name: clean },
      });
    },
  );

  it.each([
    ['no body', undefined],
    ['null', null],
    ['a list', ['Halal']],
    ['a text', 'Halal'],
  ])('treats %s as a missing name', (_label, body) => {
    expect(parseCreateMealTypeRequest(body)).toEqual({
      success: false,
      details: [{ field: 'name', code: 'REQUIRED' }],
    });
  });

  it('counts code points, not UTF-16 units, so 100 emoji are accepted and 101 are not', () => {
    expect(parseCreateMealTypeRequest({ name: '🥗'.repeat(100) }).success).toBe(true);
    expect(parseCreateMealTypeRequest({ name: '🥗'.repeat(101) })).toEqual({
      success: false,
      details: [{ field: 'name', code: 'INVALID_LENGTH' }],
    });
  });

  it('ignores unknown properties such as the school', () => {
    expect(
      parseCreateMealTypeRequest({ name: 'Halal', schoolId: 'x', normalizedName: 'y' }),
    ).toEqual({
      success: true,
      data: { name: 'Halal' },
    });
  });
});
