import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(7000 + ++sequence).padStart(12, '0')}`;

/**
 * Las sentencias de la migración que rellenan y aprietan la columna (todas menos el `ADD COLUMN`, que aquí ya
 * está hecho), sin comentarios y respetando que un bloque `DO $$ … $$` lleva puntos y comas dentro.
 */
function backfillStatements(): string[] {
  const sql = readFileSync(
    new URL(
      '../../../prisma/migrations/20261221120000_meal_type_color/migration.sql',
      import.meta.url,
    ),
    'utf-8',
  );
  const withoutComments = sql
    .split(String.fromCharCode(10))
    .filter((line) => !line.trim().startsWith('--'))
    .join(String.fromCharCode(10));

  const statements: string[] = [];
  let current = '';
  for (const piece of withoutComments.split(';')) {
    current = current === '' ? piece : `${current};${piece}`;
    if ((current.match(/\$\$/g) ?? []).length % 2 === 0) {
      if (current.trim() !== '') {
        statements.push(current.trim());
      }
      current = '';
    }
  }
  return statements.filter(
    (statement) => !statement.startsWith('ALTER TABLE "meal_types" ADD COLUMN'),
  );
}

async function insertLegacy(schoolId: string, names: string[]): Promise<void> {
  for (const name of names) {
    await testPrisma.$executeRaw`INSERT INTO meal_types (id, school_id, name, normalized_name, created_at, updated_at)
      VALUES (${nextId()}::uuid, ${schoolId}::uuid, ${name}, ${name.toLowerCase()}, now(), now())`;
  }
}

async function colorsBySchool(schoolId: string): Promise<[string, string | null][]> {
  const rows = await testPrisma.$queryRaw<{ name: string; color: string | null }[]>`
    SELECT name, color::text AS color FROM meal_types WHERE school_id = ${schoolId}::uuid ORDER BY name COLLATE "es-x-icu", id`;
  return rows.map(({ name, color }) => [name, color]);
}

async function applyMigration(): Promise<void> {
  const statements = backfillStatements();
  expect(statements).toHaveLength(4);
  await testPrisma.$transaction(async (transaction) => {
    for (const statement of statements) {
      await transaction.$executeRawUnsafe(statement);
    }
  });
}

describe('migración del color de los tipos de comida', () => {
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
    // Vuelve al estado anterior a la migración: sin índice único del color y con la columna admitiendo nulos.
    await testPrisma.$executeRawUnsafe('DROP INDEX "meal_types_school_id_color_key"');
    await testPrisma.$executeRawUnsafe('ALTER TABLE meal_types ALTER COLUMN color DROP NOT NULL');
  });

  afterEach(async () => {
    // Deja el esquema del worker como lo dejan las migraciones, también si la migración falló.
    await testPrisma.mealType.deleteMany();
    await testPrisma.$executeRawUnsafe('ALTER TABLE meal_types ALTER COLUMN color SET NOT NULL');
    await testPrisma.$executeRawUnsafe(
      'CREATE UNIQUE INDEX IF NOT EXISTS "meal_types_school_id_color_key" ON meal_types(school_id, color)',
    );
  });

  it('gives the colors of the palette in alphabetical order of the school', async () => {
    await insertLegacy(SCHOOL_ID, ['Vegetariana', 'halal', 'Sin gluten']);

    await applyMigration();

    expect(await colorsBySchool(SCHOOL_ID)).toEqual([
      ['halal', 'blue'],
      ['Sin gluten', 'indigo'],
      ['Vegetariana', 'purple'],
    ]);
  });

  it('sorts with the rules of Spanish: accents next to their vowel and the ñ after the n', async () => {
    await insertLegacy(SCHOOL_ID, ['Ñoquis', 'Normal', 'Árabe', 'Zeta']);

    await applyMigration();

    expect(await colorsBySchool(SCHOOL_ID)).toEqual([
      ['Árabe', 'blue'],
      ['Normal', 'indigo'],
      ['Ñoquis', 'purple'],
      ['Zeta', 'pink'],
    ]);
  });

  it('starts the palette again in every school', async () => {
    await insertLegacy(SCHOOL_ID, ['Halal']);
    await insertLegacy(OTHER_SCHOOL_ID, ['Vegetariana']);

    await applyMigration();

    expect(await colorsBySchool(SCHOOL_ID)).toEqual([['Halal', 'blue']]);
    expect(await colorsBySchool(OTHER_SCHOOL_ID)).toEqual([['Vegetariana', 'blue']]);
  });

  it('fills the 12 types of a school, one per color, and leaves none without color', async () => {
    await insertLegacy(
      SCHOOL_ID,
      Array.from({ length: 12 }, (_, index) => `Tipo ${String(index + 10)}`),
    );

    await applyMigration();

    const colors = (await colorsBySchool(SCHOOL_ID)).map(([, color]) => color);
    expect(new Set(colors).size).toBe(12);
    expect(colors).not.toContain(null);
  });

  it('makes the color required and unique per school afterwards', async () => {
    await insertLegacy(SCHOOL_ID, ['Halal']);
    await applyMigration();

    await expect(
      testPrisma.$executeRaw`INSERT INTO meal_types (id, school_id, name, normalized_name, color, created_at, updated_at)
        VALUES (${nextId()}::uuid, ${SCHOOL_ID}::uuid, 'Otra', 'otra', 'blue', now(), now())`,
    ).rejects.toThrow(/meal_types_school_id_color_key/);
    await expect(
      testPrisma.$executeRaw`INSERT INTO meal_types (id, school_id, name, normalized_name, created_at, updated_at)
        VALUES (${nextId()}::uuid, ${SCHOOL_ID}::uuid, 'Sin color', 'sin color', now(), now())`,
    ).rejects.toThrow(/color/);
  });

  it('stops and changes nothing when a school has more than 12 types', async () => {
    await insertLegacy(
      SCHOOL_ID,
      Array.from({ length: 13 }, (_, index) => `Tipo ${String(index + 10)}`),
    );
    await insertLegacy(OTHER_SCHOOL_ID, ['Halal']);

    await expect(applyMigration()).rejects.toThrow(
      new RegExp(`${SCHOOL_ID}.*más de 12 tipos`, 'u'),
    );

    expect((await colorsBySchool(SCHOOL_ID)).every(([, color]) => color === null)).toBe(true);
    expect(await colorsBySchool(OTHER_SCHOOL_ID)).toEqual([['Halal', null]]);
  });
});
