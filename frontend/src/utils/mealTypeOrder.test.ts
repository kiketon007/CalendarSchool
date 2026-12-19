import { describe, expect, it } from 'vitest';
import { orderedNames } from '../testSupport/mealTypeFixtures';
import { sortMealTypes } from './mealTypeOrder';

describe('sortMealTypes', () => {
  it.each(orderedNames.map((names) => [names.join(' | '), names]))(
    'sorts by the rules of Spanish: %s (shared table)',
    (_label, names) => {
      const shuffled = [...names]
        .reverse()
        .map((name, index) => ({ id: `id-${String(index)}`, name }));

      expect(sortMealTypes(shuffled).map(({ name }) => name)).toEqual(names);
    },
  );

  it('breaks a tie between names that only differ in case by identifier', () => {
    expect(
      sortMealTypes([
        { id: 'b', name: 'halal' },
        { id: 'a', name: 'Halal' },
      ]).map(({ id }) => id),
    ).toEqual(['a', 'b']);
  });

  it('does not modify the list it receives', () => {
    const original = [
      { id: '2', name: 'Vegetariana' },
      { id: '1', name: 'Halal' },
    ];

    sortMealTypes(original);

    expect(original.map(({ id }) => id)).toEqual(['2', '1']);
  });
});
