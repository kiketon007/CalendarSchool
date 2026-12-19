import { beforeEach, describe, expect, it } from 'vitest';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import { MealTypeAlreadyExists } from '../../domain/mealType/mealTypeErrors.js';
import type { NewMealType } from '../../domain/mealType/mealTypeRepository.js';
import { normalizeName } from '../../domain/text/names.js';
import { differentNames, sameNames } from '../../../test/support/mealTypeFixtures.js';
import { testDatabaseUrl, testPrisma } from '../../../test/support/testPrisma.js';
import { createPrismaClient } from './createPrismaClient.js';
import { PrismaMealTypeRepository } from './prismaMealTypeRepository.js';

const repository = new PrismaMealTypeRepository(testPrisma);

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(7000 + ++sequence).padStart(12, '0')}`;

function newMealType(name: string): NewMealType {
  return { id: nextId(), name, normalizedName: normalizeName(name) };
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
      const input = newMealType('Sin gluten');

      const stored = await repository.create(SCHOOL_ID, input);

      expect(stored).toEqual({ id: input.id, name: 'Sin gluten', createdAt: expect.any(Date) });
      expect(Object.keys(stored).sort()).toEqual(['createdAt', 'id', 'name']);
      expect(
        await testPrisma.mealType.findUniqueOrThrow({ where: { id: input.id } }),
      ).toMatchObject({
        schoolId: SCHOOL_ID,
        normalizedName: 'sin gluten',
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
      await repository.create(SCHOOL_ID, newMealType('Halal'));

      await repository.create(OTHER_SCHOOL_ID, newMealType('Halal'));

      expect(await rowsOf(SCHOOL_ID)).toBe(1);
      expect(await rowsOf(OTHER_SCHOOL_ID)).toBe(1);
    });

    it('leaves a single row when two equal names arrive at the same time', async () => {
      const results = await Promise.allSettled([
        repository.create(SCHOOL_ID, newMealType('Halal')),
        repository.create(SCHOOL_ID, newMealType('halal')),
      ]);

      expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      const rejected = results.find(({ status }) => status === 'rejected');
      expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(MealTypeAlreadyExists);
      expect(await rowsOf(SCHOOL_ID)).toBe(1);
    });
  });

  describe('listBySchool', () => {
    it('lists only the meal types of the school', async () => {
      await repository.create(SCHOOL_ID, newMealType('Halal'));
      await repository.create(SCHOOL_ID, newMealType('Vegetariana'));
      await repository.create(OTHER_SCHOOL_ID, newMealType('Sin gluten'));

      const mealTypes = await repository.listBySchool(SCHOOL_ID);

      expect(mealTypes.map(({ name }) => name).sort()).toEqual(['Halal', 'Vegetariana']);
    });

    it('returns an empty list for a school without meal types', async () => {
      expect(await repository.listBySchool(SCHOOL_ID)).toEqual([]);
    });

    it('returns only the public fields of each meal type', async () => {
      await repository.create(SCHOOL_ID, newMealType('Halal'));

      const [mealType] = await repository.listBySchool(SCHOOL_ID);

      expect(Object.keys(mealType ?? {}).sort()).toEqual(['createdAt', 'id', 'name']);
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
    ])('%s throws DatabaseUnavailable', async (_name, operation) => {
      const { prisma, repository: unreachableRepository } = unreachable();

      await expect(operation(unreachableRepository)).rejects.toBeInstanceOf(DatabaseUnavailable);

      await prisma.$disconnect();
    });
  });
});
