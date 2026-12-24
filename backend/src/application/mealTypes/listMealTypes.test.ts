import { describe, expect, it, vi } from 'vitest';
import { orderedNames } from '../../../test/support/mealTypeFixtures.js';
import type { MealType } from '../../domain/mealType/mealType.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import { DatabaseUnavailable } from '../databaseUnavailable.js';
import { ListMealTypes } from './listMealTypes.js';

function mealType(id: string, name: string): MealType {
  return {
    id,
    name,
    color: 'blue',
    isDefault: false,
    createdAt: new Date('2026-12-19T09:30:00Z'),
  };
}

function listWith(mealTypes: MealType[]) {
  const listBySchool = vi.fn<MealTypeRepository['listBySchool']>().mockResolvedValue(mealTypes);
  return { listBySchool, useCase: new ListMealTypes({ mealTypeRepository: { listBySchool } }) };
}

describe('ListMealTypes', () => {
  it('asks for the meal types of the school of the identity', async () => {
    const { listBySchool, useCase } = listWith([]);

    await useCase.execute({ schoolId: 'school-1' });

    expect(listBySchool).toHaveBeenCalledExactlyOnceWith('school-1');
  });

  it('returns an empty list when the school has none', async () => {
    const { useCase } = listWith([]);

    await expect(useCase.execute({ schoolId: 'school-1' })).resolves.toEqual([]);
  });

  it.each(orderedNames.map((names) => [names.join(' | '), names]))(
    'sorts by the rules of Spanish: %s (shared table)',
    async (_label, names) => {
      const shuffled = [...names]
        .reverse()
        .map((name, index) => mealType(`id-${String(index)}`, name));
      const { useCase } = listWith(shuffled);

      const result = await useCase.execute({ schoolId: 'school-1' });

      expect(result.map(({ name }) => name)).toEqual(names);
    },
  );

  it('breaks a tie between names that only differ in case by identifier', async () => {
    const { useCase } = listWith([mealType('b', 'halal'), mealType('a', 'Halal')]);

    const result = await useCase.execute({ schoolId: 'school-1' });

    expect(result.map(({ id }) => id)).toEqual(['a', 'b']);
  });

  it('does not modify the list the repository returned', async () => {
    const original = [mealType('2', 'Vegetariana'), mealType('1', 'Halal')];
    const { useCase } = listWith(original);

    await useCase.execute({ schoolId: 'school-1' });

    expect(original.map(({ id }) => id)).toEqual(['2', '1']);
  });

  it('propagates a database failure', async () => {
    const listBySchool = vi
      .fn<MealTypeRepository['listBySchool']>()
      .mockRejectedValue(new DatabaseUnavailable(new Error('connection refused')));
    const useCase = new ListMealTypes({ mealTypeRepository: { listBySchool } });

    await expect(useCase.execute({ schoolId: 'school-1' })).rejects.toBeInstanceOf(
      DatabaseUnavailable,
    );
  });
});
