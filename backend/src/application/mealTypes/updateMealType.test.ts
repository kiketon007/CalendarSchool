import { describe, expect, it, vi } from 'vitest';
import type { MealType } from '../../domain/mealType/mealType.js';
import { MealTypeColorInUse, MealTypeNotFound } from '../../domain/mealType/mealTypeErrors.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import { DatabaseUnavailable } from '../databaseUnavailable.js';
import { ValidationError } from '../validationError.js';
import { UpdateMealType } from './updateMealType.js';

const ID = '0192f5a0-0000-7000-8000-0000000000f1';
const PREVIOUS_DEFAULT_ID = '0192f5a0-0000-7000-8000-0000000000f2';
const MEAL_TYPE: MealType = {
  id: ID,
  name: 'Vegetariana',
  color: 'orange',
  isDefault: false,
  createdAt: new Date('2026-12-19T09:30:00Z'),
};

type Change = NonNullable<Awaited<ReturnType<MealTypeRepository['update']>>>;

const colorChange: Change = {
  mealType: MEAL_TYPE,
  previousColor: 'green',
  previousIsDefault: false,
  previousDefaultId: null,
};

function setup(update?: MealTypeRepository['update']) {
  const updateMock = vi
    .fn<MealTypeRepository['update']>()
    .mockImplementation(update ?? (() => Promise.resolve(colorChange)));
  const logger = { info: vi.fn(), warn: vi.fn() };
  const useCase = new UpdateMealType({ mealTypeRepository: { update: updateMock }, logger });
  return { updateMock, logger, useCase };
}

const input = { schoolId: 'school-1', actorId: 'user-1', id: ID, body: { color: 'orange' } };

describe('UpdateMealType', () => {
  it('changes the color in the school of the identity and returns the type', async () => {
    const { updateMock, useCase } = setup();

    const mealType = await useCase.execute(input);

    expect(updateMock).toHaveBeenCalledExactlyOnceWith('school-1', ID, { color: 'orange' });
    expect(mealType).toBe(MEAL_TYPE);
  });

  it('passes only the fields of the body, and never the school or the name', async () => {
    const { updateMock, useCase } = setup();

    await useCase.execute({
      ...input,
      body: { isDefault: true, schoolId: 'school-2', name: 'x' },
    });

    expect(updateMock).toHaveBeenCalledExactlyOnceWith('school-1', ID, { isDefault: true });
  });

  it('passes both fields together', async () => {
    const { updateMock, useCase } = setup();

    await useCase.execute({ ...input, body: { color: 'orange', isDefault: true } });

    expect(updateMock).toHaveBeenCalledExactlyOnceWith('school-1', ID, {
      color: 'orange',
      isDefault: true,
    });
  });

  it('logs the color change with the id and both colors, without student data', async () => {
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
      Promise.resolve({ ...colorChange, previousColor: 'orange' }),
    );

    await expect(useCase.execute(input)).resolves.toBe(MEAL_TYPE);
    expect(logger.info).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ previous_color: 'orange', color: 'orange' }),
      expect.any(String),
    );
  });

  it('logs the new default with the id of the type that stopped being it, without student data', async () => {
    const { logger, useCase } = setup(() =>
      Promise.resolve({
        mealType: { ...MEAL_TYPE, isDefault: true },
        previousColor: 'orange',
        previousIsDefault: false,
        previousDefaultId: PREVIOUS_DEFAULT_ID,
      }),
    );

    await useCase.execute({ ...input, body: { isDefault: true } });

    expect(logger.info).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'MEAL_TYPE_DEFAULT_CHANGED',
        school_id: 'school-1',
        actor_id: 'user-1',
        meal_type_id: ID,
        is_default: true,
        previous_default_id: PREVIOUS_DEFAULT_ID,
      },
      'Tipo de comida predeterminado cambiado',
    );
  });

  it('logs removing the default with no previous default', async () => {
    const { logger, useCase } = setup(() =>
      Promise.resolve({
        mealType: { ...MEAL_TYPE, isDefault: false },
        previousColor: 'orange',
        previousIsDefault: true,
        previousDefaultId: null,
      }),
    );

    await useCase.execute({ ...input, body: { isDefault: false } });

    expect(logger.info).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        event: 'MEAL_TYPE_DEFAULT_CHANGED',
        is_default: false,
        previous_default_id: null,
      }),
      expect.any(String),
    );
  });

  it('does not log the default when it does not change, and does not log the color when it is not sent', async () => {
    const { logger, useCase } = setup(() =>
      Promise.resolve({
        mealType: { ...MEAL_TYPE, isDefault: true },
        previousColor: 'orange',
        previousIsDefault: true,
        previousDefaultId: null,
      }),
    );

    await useCase.execute({ ...input, body: { isDefault: true } });

    expect(logger.info).not.toHaveBeenCalled();
  });

  it('logs both events when the color and the default change together', async () => {
    const { logger, useCase } = setup(() =>
      Promise.resolve({
        mealType: { ...MEAL_TYPE, isDefault: true },
        previousColor: 'green',
        previousIsDefault: false,
        previousDefaultId: null,
      }),
    );

    await useCase.execute({ ...input, body: { color: 'orange', isDefault: true } });

    expect(logger.info.mock.calls.map(([event]) => (event as { event: string }).event)).toEqual([
      'MEAL_TYPE_COLOR_CHANGED',
      'MEAL_TYPE_DEFAULT_CHANGED',
    ]);
  });

  it('rejects an invalid body without touching the repository', async () => {
    const { updateMock, logger, useCase } = setup();

    await expect(useCase.execute({ ...input, body: { color: 'magenta' } })).rejects.toEqual(
      new ValidationError([{ field: 'color', code: 'INVALID_FORMAT' }]),
    );
    await expect(useCase.execute({ ...input, body: {} })).rejects.toEqual(
      new ValidationError([{ field: 'color', code: 'REQUIRED' }]),
    );
    await expect(useCase.execute({ ...input, body: { isDefault: 'yes' } })).rejects.toEqual(
      new ValidationError([{ field: 'isDefault', code: 'INVALID_FORMAT' }]),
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
