import { describe, expect, it, vi } from 'vitest';
import type { MealType } from '../../domain/mealType/mealType.js';
import { MealTypeColorInUse, MealTypeNotFound } from '../../domain/mealType/mealTypeErrors.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import { DatabaseUnavailable } from '../databaseUnavailable.js';
import { ValidationError } from '../validationError.js';
import { ChangeMealTypeColor } from './changeMealTypeColor.js';

const ID = '0192f5a0-0000-7000-8000-0000000000f1';
const MEAL_TYPE: MealType = {
  id: ID,
  name: 'Vegetariana',
  color: 'orange',
  createdAt: new Date('2026-12-19T09:30:00Z'),
};

function setup(updateColor?: MealTypeRepository['updateColor']) {
  const updateMock = vi
    .fn<MealTypeRepository['updateColor']>()
    .mockImplementation(
      updateColor ?? (() => Promise.resolve({ mealType: MEAL_TYPE, previousColor: 'green' })),
    );
  const logger = { info: vi.fn(), warn: vi.fn() };
  const useCase = new ChangeMealTypeColor({
    mealTypeRepository: { updateColor: updateMock },
    logger,
  });
  return { updateMock, logger, useCase };
}

const input = { schoolId: 'school-1', actorId: 'user-1', id: ID, body: { color: 'orange' } };

describe('ChangeMealTypeColor', () => {
  it('changes the color in the school of the identity and returns the type', async () => {
    const { updateMock, useCase } = setup();

    const mealType = await useCase.execute(input);

    expect(updateMock).toHaveBeenCalledExactlyOnceWith('school-1', ID, 'orange');
    expect(mealType).toBe(MEAL_TYPE);
  });

  it('never reads the school or the name from the body', async () => {
    const { updateMock, useCase } = setup();

    await useCase.execute({ ...input, body: { color: 'orange', schoolId: 'school-2', name: 'x' } });

    expect(updateMock).toHaveBeenCalledExactlyOnceWith('school-1', ID, 'orange');
  });

  it('logs the change with the id and both colors, without student data', async () => {
    const { logger, useCase } = setup();

    await useCase.execute(input);

    expect(logger.info).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'MEAL_TYPE_COLOR_CHANGED',
        school_id: 'school-1',
        actor_id: 'user-1',
        meal_type_id: ID,
        previous_color: 'green',
        color: 'orange',
      },
      'Color del tipo de comida cambiado',
    );
  });

  it('accepts the color the type already has', async () => {
    const { logger, useCase } = setup(() =>
      Promise.resolve({ mealType: MEAL_TYPE, previousColor: 'orange' }),
    );

    await expect(useCase.execute(input)).resolves.toBe(MEAL_TYPE);
    expect(logger.info).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ previous_color: 'orange', color: 'orange' }),
      expect.any(String),
    );
  });

  it('rejects an invalid body without touching the repository', async () => {
    const { updateMock, logger, useCase } = setup();

    await expect(useCase.execute({ ...input, body: { color: 'magenta' } })).rejects.toEqual(
      new ValidationError([{ field: 'color', code: 'INVALID_FORMAT' }]),
    );
    await expect(useCase.execute({ ...input, body: {} })).rejects.toEqual(
      new ValidationError([{ field: 'color', code: 'REQUIRED' }]),
    );
    expect(updateMock).not.toHaveBeenCalled();
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('throws MealTypeNotFound when the type does not exist in the school', async () => {
    const { logger, useCase } = setup(() => Promise.resolve(null));

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(MealTypeNotFound);
    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('propagates a color in use and logs the rejection as a warning', async () => {
    const { logger, useCase } = setup(() => Promise.reject(new MealTypeColorInUse()));

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(MealTypeColorInUse);
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'MEAL_TYPE_COLOR_CHANGE_REJECTED',
        school_id: 'school-1',
        actor_id: 'user-1',
        meal_type_id: ID,
        reason: 'color_in_use',
      },
      'Cambio de color rechazado: otro tipo del colegio ya usa ese color',
    );
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('propagates other failures without logging a rejection', async () => {
    const { logger, useCase } = setup(() =>
      Promise.reject(new DatabaseUnavailable(new Error('connection refused'))),
    );

    await expect(useCase.execute(input)).rejects.toBeInstanceOf(DatabaseUnavailable);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
