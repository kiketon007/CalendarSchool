import { describe, expect, it, vi } from 'vitest';
import { cleanedNames } from '../../../test/support/mealTypeFixtures.js';
import type { MealType } from '../../domain/mealType/mealType.js';
import { MealTypeAlreadyExists } from '../../domain/mealType/mealTypeErrors.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import { DatabaseUnavailable } from '../databaseUnavailable.js';
import { ValidationError } from '../validationError.js';
import { CreateMealType } from './createMealType.js';

const ID = '0192f5a0-0000-7000-8000-0000000000f1';

function setup(create?: MealTypeRepository['create']) {
  const createMock = vi
    .fn<MealTypeRepository['create']>()
    .mockImplementation(
      create ??
        ((_schoolId, { id, name }) =>
          Promise.resolve<MealType>({ id, name, createdAt: new Date('2026-12-19T09:30:00Z') })),
    );
  const logger = { info: vi.fn(), warn: vi.fn() };
  const useCase = new CreateMealType({
    mealTypeRepository: { create: createMock },
    idGenerator: { generate: () => ID },
    logger,
  });
  return { createMock, logger, useCase };
}

describe('CreateMealType', () => {
  it('saves the clean name and the normalized one in the school of the identity', async () => {
    const { createMock, useCase } = setup();

    const mealType = await useCase.execute({
      schoolId: 'school-1',
      actorId: 'user-1',
      body: { name: '  Sin   GLUTEN ' },
    });

    expect(createMock).toHaveBeenCalledExactlyOnceWith('school-1', {
      id: ID,
      name: 'Sin GLUTEN',
      normalizedName: 'sin gluten',
    });
    expect(mealType).toMatchObject({ id: ID, name: 'Sin GLUTEN' });
  });

  it.each(cleanedNames.map(({ input, clean }) => [input, clean]))(
    'cleans %j into %j (shared table)',
    async (input, clean) => {
      const { useCase } = setup();

      const mealType = await useCase.execute({
        schoolId: 'school-1',
        actorId: 'user-1',
        body: { name: input },
      });

      expect(mealType.name).toBe(clean);
    },
  );

  it('never reads the school from the body', async () => {
    const { createMock, useCase } = setup();

    await useCase.execute({
      schoolId: 'school-1',
      actorId: 'user-1',
      body: { name: 'Halal', schoolId: 'school-2' },
    });

    expect(createMock.mock.calls[0]?.[0]).toBe('school-1');
  });

  it('logs the creation with the ids and the name', async () => {
    const { logger, useCase } = setup();

    await useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: 'Halal' } });

    expect(logger.info).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'MEAL_TYPE_CREATED',
        school_id: 'school-1',
        actor_id: 'user-1',
        meal_type_id: ID,
        name: 'Halal',
      },
      'Tipo de comida creado',
    );
  });

  it('rejects an invalid body without touching the repository', async () => {
    const { createMock, useCase } = setup();

    await expect(
      useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: '   ' } }),
    ).rejects.toEqual(new ValidationError([{ field: 'name', code: 'REQUIRED' }]));
    expect(createMock).not.toHaveBeenCalled();
  });

  it('propagates a duplicate name and logs the rejection as a warning', async () => {
    const { logger, useCase } = setup(() => Promise.reject(new MealTypeAlreadyExists()));

    await expect(
      useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: 'Halal' } }),
    ).rejects.toBeInstanceOf(MealTypeAlreadyExists);
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'MEAL_TYPE_CREATION_REJECTED',
        school_id: 'school-1',
        actor_id: 'user-1',
        reason: 'duplicate_name',
      },
      'Tipo de comida rechazado: el nombre ya existe en el colegio',
    );
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('propagates other failures without logging a rejection', async () => {
    const { logger, useCase } = setup(() =>
      Promise.reject(new DatabaseUnavailable(new Error('connection refused'))),
    );

    await expect(
      useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: 'Halal' } }),
    ).rejects.toBeInstanceOf(DatabaseUnavailable);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
