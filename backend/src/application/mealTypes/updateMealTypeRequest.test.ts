import { describe, expect, it } from 'vitest';
import { SUBJECT_COLORS } from '../../domain/subject/subject.js';
import { ValidationError } from '../validationError.js';
import { parseUpdateMealTypeRequest } from './updateMealTypeRequest.js';

describe('parseUpdateMealTypeRequest', () => {
  it.each(SUBJECT_COLORS)('accepts the palette color %s', (color) => {
    expect(parseUpdateMealTypeRequest({ color })).toEqual({ color });
  });

  it.each([true, false])('accepts isDefault %s on its own', (isDefault) => {
    expect(parseUpdateMealTypeRequest({ isDefault })).toEqual({ isDefault });
  });

  it('accepts both fields together', () => {
    expect(parseUpdateMealTypeRequest({ color: 'orange', isDefault: true })).toEqual({
      color: 'orange',
      isDefault: true,
    });
  });

  it('ignores the other properties of the body', () => {
    expect(parseUpdateMealTypeRequest({ color: 'orange', name: 'Otra', schoolId: 'x' })).toEqual({
      color: 'orange',
    });
  });

  it.each([
    [{}],
    [{ color: undefined }],
    [{ color: null }],
    [null],
    [undefined],
    ['orange'],
    [[]],
    [{ name: 'x' }],
  ])('asks for the color when the body has neither field: %j', (body) => {
    expect(() => parseUpdateMealTypeRequest(body)).toThrow(
      new ValidationError([{ field: 'color', code: 'REQUIRED' }]),
    );
  });

  it.each([['magenta'], [''], ['Blue'], [3], [true], [{}], [['blue']]])(
    'rejects the color %j as an invalid format',
    (color) => {
      expect(() => parseUpdateMealTypeRequest({ color })).toThrow(
        new ValidationError([{ field: 'color', code: 'INVALID_FORMAT' }]),
      );
    },
  );

  it.each([['yes'], [1], [0], [''], [null], [{}], [[]]])(
    'rejects isDefault %j as an invalid format',
    (isDefault) => {
      expect(() => parseUpdateMealTypeRequest({ isDefault })).toThrow(
        new ValidationError([{ field: 'isDefault', code: 'INVALID_FORMAT' }]),
      );
    },
  );

  it('reports the color before isDefault when both are wrong, and applies neither', () => {
    expect(() => parseUpdateMealTypeRequest({ color: 'magenta', isDefault: 'yes' })).toThrow(
      new ValidationError([
        { field: 'color', code: 'INVALID_FORMAT' },
        { field: 'isDefault', code: 'INVALID_FORMAT' },
      ]),
    );
  });

  it('rejects a wrong isDefault even when the color is right', () => {
    expect(() => parseUpdateMealTypeRequest({ color: 'orange', isDefault: 'yes' })).toThrow(
      new ValidationError([{ field: 'isDefault', code: 'INVALID_FORMAT' }]),
    );
  });
});
