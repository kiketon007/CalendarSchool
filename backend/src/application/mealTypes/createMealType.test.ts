import { describe, expect, it, vi } from 'vitest';
import { cleanedNames } from '../../../test/support/mealTypeFixtures.js';
import type { MealType } from '../../domain/mealType/mealType.js';
import {
  MealTypeAlreadyExists,
  MealTypeColorInUse,
  MealTypeLimitReached,
} from '../../domain/mealType/mealTypeErrors.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import { SUBJECT_COLORS, type SubjectColor } from '../../domain/subject/subject.js';
import { DatabaseUnavailable } from '../databaseUnavailable.js';
import { ValidationError } from '../validationError.js';
import { CreateMealType } from './createMealType.js';

const ID = '0192f5a0-0000-7000-8000-0000000000f1';
const CREATED_AT = new Date('2026-12-19T09:30:00Z');

/** Un tipo ya guardado en el colegio, con el nombre y el color dados. */
function stored(name: string, color: SubjectColor): MealType {
  return { id: `id-${name}`, name, color, isDefault: false, createdAt: CREATED_AT };
}

/** Un colegio con un tipo por cada color de la paleta. */
function fullSchool(): MealType[] {
  return SUBJECT_COLORS.map((color, index) => stored(`Tipo ${String(index)}`, color));
}

function setup(
  create?: MealTypeRepository['create'],
  existing: MealType[] | (() => MealType[]) = [],
) {
  const createMock = vi
    .fn<MealTypeRepository['create']>()
    .mockImplementation(
      create ??
        ((_schoolId, { id, name, color }) =>
          Promise.resolve<MealType>({ id, name, color, isDefault: false, createdAt: CREATED_AT })),
    );
  const listMock = vi
    .fn<MealTypeRepository['listBySchool']>()
    .mockImplementation(() =>
      Promise.resolve(typeof existing === 'function' ? existing() : existing),
    );
  const logger = { info: vi.fn(), warn: vi.fn() };
  const useCase = new CreateMealType({
    mealTypeRepository: { create: createMock, listBySchool: listMock },
    idGenerator: { generate: () => ID },
    logger,
  });
  return { createMock, listMock, logger, useCase };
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
      color: 'blue',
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
    const { createMock, listMock, useCase } = setup();

    await useCase.execute({
      schoolId: 'school-1',
      actorId: 'user-1',
      body: { name: 'Halal', schoolId: 'school-2' },
    });

    expect(createMock.mock.calls[0]?.[0]).toBe('school-1');
    expect(listMock).toHaveBeenCalledWith('school-1');
  });

  it('assigns the first color of the palette that no other type of the school uses', async () => {
    const { createMock, useCase } = setup(undefined, [
      stored('Halal', 'blue'),
      stored('Sin gluten', 'indigo'),
    ]);

    const mealType = await useCase.execute({
      schoolId: 'school-1',
      actorId: 'user-1',
      body: { name: 'Vegetariana' },
    });

    expect(createMock.mock.calls[0]?.[1].color).toBe('purple');
    expect(mealType.color).toBe('purple');
  });

  it('reuses a gap in the palette', async () => {
    const { createMock, useCase } = setup(undefined, [
      stored('Halal', 'blue'),
      stored('Vegetariana', 'purple'),
    ]);

    await useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: 'Kosher' } });

    expect(createMock.mock.calls[0]?.[1].color).toBe('indigo');
  });

  it('ignores a color sent in the body', async () => {
    const { createMock, useCase } = setup();

    await useCase.execute({
      schoolId: 'school-1',
      actorId: 'user-1',
      body: { name: 'Halal', color: 'red' },
    });

    expect(createMock.mock.calls[0]?.[1].color).toBe('blue');
  });

  it('logs the creation with the ids, the name and the color', async () => {
    const { logger, useCase } = setup();

    await useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: 'Halal' } });

    expect(logger.info).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'MEAL_TYPE_CREATED',
        school_id: 'school-1',
        actor_id: 'user-1',
        meal_type_id: ID,
        name: 'Halal',
        color: 'blue',
      },
      'Tipo de comida creado',
    );
  });

  it('rejects the creation when the school already has a type per color', async () => {
    const { createMock, logger, useCase } = setup(undefined, fullSchool());

    await expect(
      useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: 'Kosher' } }),
    ).rejects.toBeInstanceOf(MealTypeLimitReached);

    expect(createMock).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'MEAL_TYPE_CREATION_REJECTED',
        school_id: 'school-1',
        actor_id: 'user-1',
        reason: 'limit_reached',
      },
      'Tipo de comida rechazado: el colegio ya tiene el máximo de tipos',
    );
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('reports a duplicate name before the limit when no color is left', async () => {
    const { createMock, logger, useCase } = setup(undefined, fullSchool());

    await expect(
      useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: ' tipo  3 ' } }),
    ).rejects.toBeInstanceOf(MealTypeAlreadyExists);

    expect(createMock).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: 'MEAL_TYPE_CREATION_REJECTED', reason: 'duplicate_name' }),
      expect.any(String),
    );
  });

  it('reads the school again and picks the next color when a simultaneous creation took it', async () => {
    let reads = 0;
    const { createMock, listMock, useCase } = setup(
      (_schoolId, { id, name, color }) =>
        color === 'blue'
          ? Promise.reject(new MealTypeColorInUse())
          : Promise.resolve<MealType>({ id, name, color, isDefault: false, createdAt: CREATED_AT }),
      () => {
        reads += 1;
        return reads === 1 ? [] : [stored('Otro', 'blue')];
      },
    );

    const mealType = await useCase.execute({
      schoolId: 'school-1',
      actorId: 'user-1',
      body: { name: 'Halal' },
    });

    expect(listMock).toHaveBeenCalledTimes(2);
    expect(createMock.mock.calls.map(([, created]) => created.color)).toEqual(['blue', 'indigo']);
    expect(mealType.color).toBe('indigo');
  });

  it('answers the limit when the retries leave no color free', async () => {
    let reads = 0;
    const { createMock, logger, useCase } = setup(
      () => Promise.reject(new MealTypeColorInUse()),
      () => fullSchool().slice(0, reads++),
    );

    await expect(
      useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: 'Halal' } }),
    ).rejects.toBeInstanceOf(MealTypeLimitReached);

    expect(createMock.mock.calls.length).toBeLessThanOrEqual(SUBJECT_COLORS.length);
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: 'MEAL_TYPE_CREATION_REJECTED', reason: 'limit_reached' }),
      expect.any(String),
    );
  });

  it('stops retrying after as many attempts as colors when the school keeps changing', async () => {
    const { createMock, useCase } = setup(
      () => Promise.reject(new MealTypeColorInUse()),
      () => [],
    );

    await expect(
      useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: 'Halal' } }),
    ).rejects.toBeInstanceOf(MealTypeLimitReached);

    expect(createMock).toHaveBeenCalledTimes(SUBJECT_COLORS.length);
  });

  it('rejects an invalid body without touching the repository', async () => {
    const { createMock, listMock, useCase } = setup();

    await expect(
      useCase.execute({ schoolId: 'school-1', actorId: 'user-1', body: { name: '   ' } }),
    ).rejects.toEqual(new ValidationError([{ field: 'name', code: 'REQUIRED' }]));
    expect(createMock).not.toHaveBeenCalled();
    expect(listMock).not.toHaveBeenCalled();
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
