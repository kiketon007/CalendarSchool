import { beforeEach, describe, expect, it } from 'vitest';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import { MealTypeAlreadyExists, MealTypeColorInUse } from '../../domain/mealType/mealTypeErrors.js';
import type { NewMealType } from '../../domain/mealType/mealTypeRepository.js';
import { SUBJECT_COLORS, type SubjectColor } from '../../domain/subject/subject.js';
import { normalizeName } from '../../domain/text/names.js';
import { differentNames, sameNames } from '../../../test/support/mealTypeFixtures.js';
import { testDatabaseUrl, testPrisma } from '../../../test/support/testPrisma.js';
import { createPrismaClient } from './createPrismaClient.js';
import { PrismaMealTypeRepository } from './prismaMealTypeRepository.js';

const repository = new PrismaMealTypeRepository(testPrisma);

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const UNKNOWN_ID = '0192f5a0-0000-7000-8000-00000000dead';

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(7000 + ++sequence).padStart(12, '0')}`;

/** Un tipo nuevo; si no se da color, el siguiente de la paleta, para no repetirlo dentro de un colegio. */
function newMealType(name: string, color?: SubjectColor): NewMealType {
  const id = nextId();
  return {
    id,
    name,
    normalizedName: normalizeName(name),
    color: color ?? SUBJECT_COLORS[sequence % SUBJECT_COLORS.length] ?? 'blue',
  };
}

const rowsOf = (schoolId: string) => testPrisma.mealType.count({ where: { schoolId } });

describe('PrismaMealTypeRepository', () => {
  beforeEach(async () => {
    sequence = 0;
    for (const [id, name] of [
      [SCHOOL_ID, 'ceipuno'],
      [OTHER_SCHOOL_ID, 'ceipdos'],
    ] as const) {
      await testPrisma.school.create({
        data: { id, name, normalizedName: name, municipalityCode: '46250' },
      });
    }
  });

  describe('create', () => {
    it('stores the meal type and returns only its public fields', async () => {
      const input = newMealType('Sin gluten', 'green');

      const stored = await repository.create(SCHOOL_ID, input);

      expect(stored).toEqual({
        id: input.id,
        name: 'Sin gluten',
        color: 'green',
        isDefault: false,
        createdAt: expect.any(Date),
      });
      expect(Object.keys(stored).sort()).toEqual(['color', 'createdAt', 'id', 'isDefault', 'name']);
      expect(
        await testPrisma.mealType.findUniqueOrThrow({ where: { id: input.id } }),
      ).toMatchObject({
        schoolId: SCHOOL_ID,
        normalizedName: 'sin gluten',
        color: 'green',
      });
    });

    it.each(sameNames.map(([first, second]) => [first, second]))(
      'rejects %j when %j already exists in the school',
      async (first, second) => {
        await repository.create(SCHOOL_ID, newMealType(first));

        await expect(repository.create(SCHOOL_ID, newMealType(second))).rejects.toBeInstanceOf(
          MealTypeAlreadyExists,
        );
        expect(await rowsOf(SCHOOL_ID)).toBe(1);
      },
    );

    it.each(differentNames.map(([first, second]) => [first, second]))(
      'accepts %j next to %j because they are different names',
      async (first, second) => {
        await repository.create(SCHOOL_ID, newMealType(first));

        await repository.create(SCHOOL_ID, newMealType(second));

        expect(await rowsOf(SCHOOL_ID)).toBe(2);
      },
    );

    it('accepts the same name in another school', async () => {
      await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));

      await repository.create(OTHER_SCHOOL_ID, newMealType('Halal', 'indigo'));

      expect(await rowsOf(SCHOOL_ID)).toBe(1);
      expect(await rowsOf(OTHER_SCHOOL_ID)).toBe(1);
    });

    it('leaves a single row when two equal names arrive at the same time', async () => {
      const results = await Promise.allSettled([
        repository.create(SCHOOL_ID, newMealType('Halal', 'blue')),
        repository.create(SCHOOL_ID, newMealType('halal', 'indigo')),
      ]);

      expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      const rejected = results.find(({ status }) => status === 'rejected');
      expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(MealTypeAlreadyExists);
      expect(await rowsOf(SCHOOL_ID)).toBe(1);
    });

    it('rejects a color that another type of the school already uses', async () => {
      await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));

      await expect(
        repository.create(SCHOOL_ID, newMealType('Vegetariana', 'blue')),
      ).rejects.toBeInstanceOf(MealTypeColorInUse);
      expect(await rowsOf(SCHOOL_ID)).toBe(1);
    });

    it('accepts the same color in another school', async () => {
      await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));

      await repository.create(OTHER_SCHOOL_ID, newMealType('Vegetariana', 'blue'));

      expect(await rowsOf(OTHER_SCHOOL_ID)).toBe(1);
    });

    it('reports the duplicate name, not the color, when both are repeated', async () => {
      await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));

      await expect(
        repository.create(SCHOOL_ID, newMealType('halal', 'blue')),
      ).rejects.toBeInstanceOf(MealTypeAlreadyExists);
    });

    it('leaves a single row when two types with the same color arrive at the same time', async () => {
      const results = await Promise.allSettled([
        repository.create(SCHOOL_ID, newMealType('Halal', 'blue')),
        repository.create(SCHOOL_ID, newMealType('Vegetariana', 'blue')),
      ]);

      expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      const rejected = results.find(({ status }) => status === 'rejected');
      expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(MealTypeColorInUse);
      expect(await rowsOf(SCHOOL_ID)).toBe(1);
    });
  });

  describe('listBySchool', () => {
    it('lists only the meal types of the school, with their color', async () => {
      await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
      await repository.create(SCHOOL_ID, newMealType('Vegetariana', 'indigo'));
      await repository.create(OTHER_SCHOOL_ID, newMealType('Sin gluten', 'blue'));

      const mealTypes = await repository.listBySchool(SCHOOL_ID);

      expect(
        mealTypes
          .map(({ name, color }) => [name, color])
          .sort(([a], [b]) => ((a ?? '') < (b ?? '') ? -1 : 1)),
      ).toEqual([
        ['Halal', 'blue'],
        ['Vegetariana', 'indigo'],
      ]);
    });

    it('returns an empty list for a school without meal types', async () => {
      expect(await repository.listBySchool(SCHOOL_ID)).toEqual([]);
    });

    it('returns only the public fields of each meal type', async () => {
      await repository.create(SCHOOL_ID, newMealType('Halal'));

      const [mealType] = await repository.listBySchool(SCHOOL_ID);

      expect(Object.keys(mealType ?? {}).sort()).toEqual([
        'color',
        'createdAt',
        'id',
        'isDefault',
        'name',
      ]);
    });
  });

  describe('update', () => {
    it('changes the color and returns the type with the previous color', async () => {
      const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));

      const change = await repository.update(SCHOOL_ID, halal.id, { color: 'orange' });

      expect(change).toEqual({
        mealType: {
          id: halal.id,
          name: 'Halal',
          color: 'orange',
          isDefault: false,
          createdAt: halal.createdAt,
        },
        previousColor: 'blue',
        previousIsDefault: false,
        previousDefaultId: null,
      });
      expect((await testPrisma.mealType.findUniqueOrThrow({ where: { id: halal.id } })).color).toBe(
        'orange',
      );
    });

    it('does not touch the name nor the other types', async () => {
      const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
      const vegetarian = await repository.create(SCHOOL_ID, newMealType('Vegetariana', 'indigo'));

      await repository.update(SCHOOL_ID, halal.id, { color: 'orange' });

      expect(
        await testPrisma.mealType.findUniqueOrThrow({ where: { id: vegetarian.id } }),
      ).toMatchObject({ name: 'Vegetariana', color: 'indigo' });
      expect(
        await testPrisma.mealType.findUniqueOrThrow({ where: { id: halal.id } }),
      ).toMatchObject({ name: 'Halal', normalizedName: 'halal' });
    });

    it('accepts the color the type already has', async () => {
      const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));

      const change = await repository.update(SCHOOL_ID, halal.id, { color: 'blue' });

      expect(change?.previousColor).toBe('blue');
      expect(change?.mealType.color).toBe('blue');
    });

    it('rejects a color that another type of the school uses and changes nothing', async () => {
      const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
      await repository.create(SCHOOL_ID, newMealType('Vegetariana', 'orange'));

      await expect(
        repository.update(SCHOOL_ID, halal.id, { color: 'orange' }),
      ).rejects.toBeInstanceOf(MealTypeColorInUse);

      expect((await testPrisma.mealType.findUniqueOrThrow({ where: { id: halal.id } })).color).toBe(
        'blue',
      );
    });

    it('accepts a color that another school uses', async () => {
      const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
      await repository.create(OTHER_SCHOOL_ID, newMealType('Vegetariana', 'orange'));

      const change = await repository.update(SCHOOL_ID, halal.id, { color: 'orange' });

      expect(change?.mealType.color).toBe('orange');
    });

    it('returns null for a type that does not exist', async () => {
      expect(await repository.update(SCHOOL_ID, UNKNOWN_ID, { color: 'orange' })).toBeNull();
    });

    it('returns null for a type of another school and changes nothing', async () => {
      const foreign = await repository.create(OTHER_SCHOOL_ID, newMealType('Halal', 'blue'));

      expect(await repository.update(SCHOOL_ID, foreign.id, { color: 'orange' })).toBeNull();

      expect(
        (await testPrisma.mealType.findUniqueOrThrow({ where: { id: foreign.id } })).color,
      ).toBe('blue');
    });

    it('leaves a single type with the color when two changes to it arrive at the same time', async () => {
      const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
      const vegetarian = await repository.create(SCHOOL_ID, newMealType('Vegetariana', 'indigo'));

      const results = await Promise.allSettled([
        repository.update(SCHOOL_ID, halal.id, { color: 'orange' }),
        repository.update(SCHOOL_ID, vegetarian.id, { color: 'orange' }),
      ]);

      expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      const rejected = results.find(({ status }) => status === 'rejected');
      expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(MealTypeColorInUse);
      expect(
        await testPrisma.mealType.count({ where: { schoolId: SCHOOL_ID, color: 'orange' } }),
      ).toBe(1);
    });

    describe('the default type (US-CONFIG-MEALS_e)', () => {
      const defaultIds = async (schoolId: string) =>
        (await testPrisma.mealType.findMany({ where: { schoolId, isDefault: true } })).map(
          ({ id }) => id,
        );

      it('creates every type without the default mark', async () => {
        const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));

        expect(halal.isDefault).toBe(false);
        expect((await repository.listBySchool(SCHOOL_ID))[0]?.isDefault).toBe(false);
      });

      it('marks a type as the default', async () => {
        const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));

        const change = await repository.update(SCHOOL_ID, halal.id, { isDefault: true });

        expect(change).toMatchObject({
          mealType: { id: halal.id, isDefault: true, color: 'blue' },
          previousIsDefault: false,
          previousDefaultId: null,
        });
        await expect(defaultIds(SCHOOL_ID)).resolves.toEqual([halal.id]);
      });

      it('moves the mark from the previous default and reports which one it was', async () => {
        const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
        const vegetarian = await repository.create(SCHOOL_ID, newMealType('Vegetariana', 'indigo'));
        await repository.update(SCHOOL_ID, halal.id, { isDefault: true });

        const change = await repository.update(SCHOOL_ID, vegetarian.id, { isDefault: true });

        expect(change?.previousDefaultId).toBe(halal.id);
        expect(change?.previousIsDefault).toBe(false);
        await expect(defaultIds(SCHOOL_ID)).resolves.toEqual([vegetarian.id]);
      });

      it('removes the mark and leaves the school without a default', async () => {
        const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
        await repository.update(SCHOOL_ID, halal.id, { isDefault: true });

        const change = await repository.update(SCHOOL_ID, halal.id, { isDefault: false });

        expect(change).toMatchObject({
          mealType: { isDefault: false },
          previousIsDefault: true,
          previousDefaultId: null,
        });
        await expect(defaultIds(SCHOOL_ID)).resolves.toEqual([]);
      });

      it('is idempotent when the type already is the default', async () => {
        const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
        await repository.update(SCHOOL_ID, halal.id, { isDefault: true });

        const change = await repository.update(SCHOOL_ID, halal.id, { isDefault: true });

        expect(change).toMatchObject({ previousIsDefault: true, previousDefaultId: null });
        await expect(defaultIds(SCHOOL_ID)).resolves.toEqual([halal.id]);
      });

      it('changes the color and the default together, or neither when the color is in use', async () => {
        const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
        await repository.create(SCHOOL_ID, newMealType('Vegetariana', 'orange'));

        await expect(
          repository.update(SCHOOL_ID, halal.id, { color: 'orange', isDefault: true }),
        ).rejects.toBeInstanceOf(MealTypeColorInUse);
        await expect(defaultIds(SCHOOL_ID)).resolves.toEqual([]);

        const change = await repository.update(SCHOOL_ID, halal.id, {
          color: 'red',
          isDefault: true,
        });
        expect(change?.mealType).toMatchObject({ color: 'red', isDefault: true });
      });

      it('keeps the previous default when the new one fails because of its color', async () => {
        const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
        const vegetarian = await repository.create(SCHOOL_ID, newMealType('Vegetariana', 'indigo'));
        await repository.update(SCHOOL_ID, halal.id, { isDefault: true });

        await expect(
          repository.update(SCHOOL_ID, vegetarian.id, { color: 'blue', isDefault: true }),
        ).rejects.toBeInstanceOf(MealTypeColorInUse);

        await expect(defaultIds(SCHOOL_ID)).resolves.toEqual([halal.id]);
      });

      it('does not change the default of another school', async () => {
        const mine = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
        const foreign = await repository.create(OTHER_SCHOOL_ID, newMealType('Halal', 'blue'));
        await repository.update(OTHER_SCHOOL_ID, foreign.id, { isDefault: true });

        await repository.update(SCHOOL_ID, mine.id, { isDefault: true });

        await expect(defaultIds(OTHER_SCHOOL_ID)).resolves.toEqual([foreign.id]);
        await expect(
          repository.update(SCHOOL_ID, foreign.id, { isDefault: false }),
        ).resolves.toBeNull();
        await expect(defaultIds(OTHER_SCHOOL_ID)).resolves.toEqual([foreign.id]);
      });

      it('leaves a single default when two types are marked at the same time', async () => {
        const halal = await repository.create(SCHOOL_ID, newMealType('Halal', 'blue'));
        const vegetarian = await repository.create(SCHOOL_ID, newMealType('Vegetariana', 'indigo'));

        const results = await Promise.all([
          repository.update(SCHOOL_ID, halal.id, { isDefault: true }),
          repository.update(SCHOOL_ID, vegetarian.id, { isDefault: true }),
        ]);

        expect(results.every((result) => result !== null)).toBe(true);
        await expect(defaultIds(SCHOOL_ID)).resolves.toHaveLength(1);
      });
    });
  });

  describe('when the database is unreachable', () => {
    function unreachable() {
      const wrongCredentials = new URL(testDatabaseUrl);
      wrongCredentials.password = 'wrong-password';
      const prisma = createPrismaClient({ connectionString: wrongCredentials.toString() });
      return { prisma, repository: new PrismaMealTypeRepository(prisma) };
    }

    it.each([
      [
        'create',
        (unreachableRepository: PrismaMealTypeRepository) =>
          unreachableRepository.create(SCHOOL_ID, newMealType('Halal')),
      ],
      [
        'listBySchool',
        (unreachableRepository: PrismaMealTypeRepository) =>
          unreachableRepository.listBySchool(SCHOOL_ID),
      ],
      [
        'update',
        (unreachableRepository: PrismaMealTypeRepository) =>
          unreachableRepository.update(SCHOOL_ID, UNKNOWN_ID, { color: 'orange' }),
      ],
    ])('%s throws DatabaseUnavailable', async (_name, operation) => {
      const { prisma, repository: unreachableRepository } = unreachable();

      await expect(operation(unreachableRepository)).rejects.toBeInstanceOf(DatabaseUnavailable);

      await prisma.$disconnect();
    });
  });
});
