import { describe, expect, it } from 'vitest';
import { SUBJECT_COLORS } from '../subject/subject.js';
import { MEAL_TYPE_LIMIT, firstFreeMealTypeColor } from './mealTypeColor.js';

describe('firstFreeMealTypeColor', () => {
  it('proposes the first color of the palette when none is in use', () => {
    expect(firstFreeMealTypeColor([])).toBe('blue');
  });

  it('proposes the next color in palette order', () => {
    expect(firstFreeMealTypeColor(['blue', 'indigo'])).toBe('purple');
  });

  it('proposes the first gap instead of the next after the last used', () => {
    expect(firstFreeMealTypeColor(['blue', 'purple'])).toBe('indigo');
  });

  it('does not depend on the order of the used colors', () => {
    expect(firstFreeMealTypeColor(['purple', 'blue', 'indigo'])).toBe('pink');
  });

  it('returns the last color when it is the only one left', () => {
    expect(firstFreeMealTypeColor(SUBJECT_COLORS.slice(0, -1))).toBe('gray');
  });

  it('returns null when all the colors are in use', () => {
    expect(firstFreeMealTypeColor(SUBJECT_COLORS)).toBeNull();
  });

  it('limits a school to as many meal types as colors in the palette', () => {
    expect(MEAL_TYPE_LIMIT).toBe(12);
    expect(MEAL_TYPE_LIMIT).toBe(SUBJECT_COLORS.length);
  });
});
