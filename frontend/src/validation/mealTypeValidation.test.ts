import { describe, expect, it } from 'vitest';
import { cleanedNames, mealTypeNameCases } from '../testSupport/mealTypeFixtures';
import {
  cleanMealTypeName,
  mealTypeNameErrorFromServer,
  validateMealTypeName,
} from './mealTypeValidation';

const label = (value: unknown) => (JSON.stringify(value) ?? 'undefined').slice(0, 40);

/** Solo los ejemplos de texto: el formulario nunca produce otro tipo de valor. */
const isTextCase = (value: unknown): value is string | undefined =>
  value === undefined || typeof value === 'string';

describe('validateMealTypeName (shared table of examples with the backend)', () => {
  const cases = mealTypeNameCases();

  it.each(cases.valid.filter(isTextCase).map((value) => [label(value), value ?? '']))(
    'accepts the valid example %s',
    (_label, value) => {
      expect(validateMealTypeName(value)).toBeUndefined();
    },
  );

  it.each(
    cases.invalid
      .filter(({ value }) => isTextCase(value))
      .map(({ value, code }) => [label(value), (value as string | undefined) ?? '', code]),
  )('rejects the invalid example %s with %s', (_label, value, code) => {
    expect(validateMealTypeName(value)).toBe(code);
  });
});

describe('cleanMealTypeName (shared table of examples with the backend)', () => {
  it.each(cleanedNames.map(({ input, clean }) => [label(input), input, clean]))(
    'cleans %s',
    (_label, input, clean) => {
      expect(cleanMealTypeName(input)).toBe(clean);
    },
  );
});

describe('mealTypeNameErrorFromServer', () => {
  it('reads the reason of the name', () => {
    expect(mealTypeNameErrorFromServer([{ field: 'name', code: 'INVALID_LENGTH' }])).toBe(
      'INVALID_LENGTH',
    );
  });

  it('ignores errors of other fields', () => {
    expect(mealTypeNameErrorFromServer([{ field: 'other', code: 'REQUIRED' }])).toBeUndefined();
  });
});
