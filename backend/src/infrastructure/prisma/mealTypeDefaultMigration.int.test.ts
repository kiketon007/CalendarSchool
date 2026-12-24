import { beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(9000 + ++sequence).padStart(12, '0')}`;

const COLORS = ['blue', 'indigo', 'purple'] as const;

/** Crea un tipo de comida con un `INSERT` directo, sin pasar por la aplicación. */
function insertMealType(schoolId: string, name: string, color: string, isDefault: boolean) {
  return testPrisma.$executeRaw`INSERT INTO meal_types (id, school_id, name, normalized_name, color, is_default, created_at, updated_at)
    VALUES (${nextId()}::uuid, ${schoolId}::uuid, ${name}, ${name.toLowerCase()}, ${color}::"SubjectColor", ${isDefault}, now(), now())`;
}

describe('the meal_type_default migration', () => {
  beforeEach(async () => {
    sequence = 0;
    for (const [id, name] of [
      [SCHOOL_ID, 'ceipuno'],
      [OTHER_SCHOOL_ID, 'ceipdos'],
    ] as const) {
      await testPrisma.school.create({
        data: {
          id,
          name,
          normalizedName: name,
          municipality: { connect: { code: '46250' } },
        },
      });
    }
  });

  it('leaves the types that already exist without the default mark', async () => {
    await testPrisma.$executeRaw`INSERT INTO meal_types (id, school_id, name, normalized_name, color, created_at, updated_at)
      VALUES (${nextId()}::uuid, ${SCHOOL_ID}::uuid, 'Halal', 'halal', 'blue'::"SubjectColor", now(), now())`;

    const rows = await testPrisma.mealType.findMany();

    expect(rows.map(({ isDefault }) => isDefault)).toEqual([false]);
  });

  it('lets a school have many types that are not the default', async () => {
    for (const [index, color] of COLORS.entries()) {
      await insertMealType(SCHOOL_ID, `Tipo ${String(index)}`, color, false);
    }

    await expect(testPrisma.mealType.count({ where: { schoolId: SCHOOL_ID } })).resolves.toBe(3);
  });

  it('rejects a second default in the same school with the partial unique index', async () => {
    await insertMealType(SCHOOL_ID, 'Halal', 'blue', true);

    await expect(insertMealType(SCHOOL_ID, 'Vegetariana', 'indigo', true)).rejects.toThrow(
      /meal_types_school_default_key/u,
    );
  });

  it('lets two schools have their own default', async () => {
    await insertMealType(SCHOOL_ID, 'Halal', 'blue', true);
    await insertMealType(OTHER_SCHOOL_ID, 'Halal', 'blue', true);

    await expect(testPrisma.mealType.count({ where: { isDefault: true } })).resolves.toBe(2);
  });
});
