import { describe, expect, it } from 'vitest';
import { SUBJECT_COLORS } from '../../domain/subject/subject.js';
import { ValidationError } from '../validationError.js';
import { parseChangeMealTypeColorRequest } from './changeMealTypeColorRequest.js';

describe('parseChangeMealTypeColorRequest', () => {
  it.each(SUBJECT_COLORS)('accepts the palette color %s', (color) => {
    expect(parseChangeMealTypeColorRequest({ color })).toBe(color);
  });

  it('ignores the other properties of the body', () => {
    expect(parseChangeMealTypeColorRequest({ color: 'orange', name: 'Otra', schoolId: 'x' })).toBe(
      'orange',
    );
  });

  it.each([[{}], [{ color: null }], [{ color: undefined }], [null], [undefined], ['orange'], [[]]])(
    'asks for the color when the body is %j',
    (body) => {
      expect(() => parseChangeMealTypeColorRequest(body)).toThrow(
        new ValidationError([{ field: 'color', code: 'REQUIRED' }]),
      );
    },
  );

  it.each([['magenta'], [''], ['Blue'], [3], [true], [{}], [['blue']]])(
    'rejects the value %j as an invalid format',
    (color) => {
      expect(() => parseChangeMealTypeColorRequest({ color })).toThrow(
        new ValidationError([{ field: 'color', code: 'INVALID_FORMAT' }]),
      );
    },
  );
});
