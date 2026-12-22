import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const MEAL_TYPE_PREFIX = 'Tipo de comida anterior: ';

let sequence = 0;
const nextId = () => `0192f5a0-0000-7000-8000-${String(7000 + ++sequence).padStart(12, '0')}`;

/**
 * Las sentencias de la migración, sin comentarios y respetando que un bloque `DO $$ … $$` lleva puntos y
 * comas dentro. Las tres primeras crean la columna nueva, su índice y su clave ajena (la estructura); el
 * resto mueve los datos y retira la columna de texto.
 */
function migrationStatements(): { structure: string[]; data: string[] } {
  const sql = readFileSync(
    new URL(
      '../../../prisma/migrations/20261222120000_student_meal_type/migration.sql',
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
  expect(statements).toHaveLength(7);
  return { structure: statements.slice(0, 3), data: statements.slice(3) };
}

async function applyMigration(): Promise<void> {
  const { structure, data } = migrationStatements();
  await testPrisma.$transaction(async (transaction) => {
    for (const statement of [...structure, ...data]) {
      await transaction.$executeRawUnsafe(statement);
    }
  });
}

async function insertMealType(schoolId: string, name: string): Promise<string> {
  const id = nextId();
  await testPrisma.$executeRaw`INSERT INTO meal_types (id, school_id, name, normalized_name, color, created_at, updated_at)
    VALUES (${id}::uuid, ${schoolId}::uuid, ${name}, ${name.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('es')},
      (enum_range(NULL::"SubjectColor"))[${sequence}], now(), now())`;
  return id;
}

/** Un alumno en el estado anterior a la migración: con el tipo de comida como texto. */
async function insertLegacyStudent(options: {
  schoolId?: string;
  foodType: string | null;
  observations?: string | null;
  cafeteria?: boolean;
}): Promise<string> {
  const id = nextId();
  const cafeteria = options.cafeteria ?? true;
  await testPrisma.$executeRaw`INSERT INTO students (id, school_id, first_name, last_name, cafeteria, scholarship, food_type, observations, created_at, updated_at)
    VALUES (${id}::uuid, ${options.schoolId ?? SCHOOL_ID}::uuid, 'Juan', 'García', ${cafeteria}, ${cafeteria ? false : null},
      ${options.foodType}, ${options.observations ?? null}, now(), now())`;
  return id;
}

async function readStudent(
  id: string,
): Promise<{ mealTypeId: string | null; observations: string | null }> {
  const rows = await testPrisma.$queryRaw<
    { meal_type_id: string | null; observations: string | null }[]
  >`
    SELECT meal_type_id::text AS meal_type_id, observations FROM students WHERE id = ${id}::uuid`;
  const row = rows[0];
  if (!row) {
    throw new Error('El alumno no existe');
  }
  return { mealTypeId: row.meal_type_id, observations: row.observations };
}

async function columnsOfStudents(): Promise<string[]> {
  const rows = await testPrisma.$queryRaw<{ column_name: string }[]>`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'students'`;
  return rows.map(({ column_name }) => column_name);
}

describe('migración del tipo de comida de los alumnos', () => {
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
    // Vuelve al estado anterior a la migración: el tipo de comida como texto y sin la columna nueva (al
    // quitarla se van también su índice y su clave ajena).
    await testPrisma.$executeRawUnsafe('ALTER TABLE students DROP COLUMN meal_type_id');
    await testPrisma.$executeRawUnsafe('ALTER TABLE students ADD COLUMN food_type VARCHAR(255)');
  });

  afterEach(async () => {
    // Deja el esquema del worker como lo dejan las migraciones, también si la migración falló.
    await testPrisma.student.deleteMany();
    await testPrisma.mealType.deleteMany();
    await testPrisma.$executeRawUnsafe('ALTER TABLE students DROP COLUMN IF EXISTS food_type');
    await testPrisma.$executeRawUnsafe('ALTER TABLE students DROP COLUMN IF EXISTS meal_type_id');
    for (const statement of migrationStatements().structure) {
      await testPrisma.$executeRawUnsafe(statement);
    }
  });

  it('links a text that matches a type of the school, ignoring case and extra spaces', async () => {
    const sinGluten = await insertMealType(SCHOOL_ID, 'Sin gluten');
    const student = await insertLegacyStudent({
      foodType: ' sin  gluten ',
      observations: 'Necesita apoyo',
    });

    await applyMigration();

    expect(await readStudent(student)).toEqual({
      mealTypeId: sinGluten,
      observations: 'Necesita apoyo',
    });
  });

  it('keeps the accents as a difference: «Celiaco» does not match «Celíaco»', async () => {
    await insertMealType(SCHOOL_ID, 'Celíaco');
    const student = await insertLegacyStudent({ foodType: 'Celiaco' });

    await applyMigration();

    expect(await readStudent(student)).toEqual({
      mealTypeId: null,
      observations: `${MEAL_TYPE_PREFIX}Celiaco`,
    });
  });

  it('compares upper case letters of Spanish: «Ñ», «Á» and «Ü»', async () => {
    const tipo = await insertMealType(SCHOOL_ID, 'Ñandú Árabe Güell');
    const student = await insertLegacyStudent({ foodType: 'ÑANDÚ ÁRABE GÜELL' });

    await applyMigration();

    expect((await readStudent(student)).mealTypeId).toBe(tipo);
  });

  it('does not link a type of another school', async () => {
    await insertMealType(OTHER_SCHOOL_ID, 'Halal');
    const student = await insertLegacyStudent({ foodType: 'Halal' });

    await applyMigration();

    expect(await readStudent(student)).toEqual({
      mealTypeId: null,
      observations: `${MEAL_TYPE_PREFIX}Halal`,
    });
  });

  it('adds the text that matches nothing after the observations, on a new line', async () => {
    const student = await insertLegacyStudent({
      foodType: 'Sin lactosa',
      observations: 'Necesita apoyo',
    });

    await applyMigration();

    expect(await readStudent(student)).toEqual({
      mealTypeId: null,
      observations: `Necesita apoyo\n${MEAL_TYPE_PREFIX}Sin lactosa`,
    });
  });

  it('leaves the text as the only observation when there were none, or they were empty', async () => {
    const withNull = await insertLegacyStudent({ foodType: 'Sin lactosa' });
    const withEmpty = await insertLegacyStudent({ foodType: 'Sin huevo', observations: '' });

    await applyMigration();

    expect((await readStudent(withNull)).observations).toBe(`${MEAL_TYPE_PREFIX}Sin lactosa`);
    expect((await readStudent(withEmpty)).observations).toBe(`${MEAL_TYPE_PREFIX}Sin huevo`);
  });

  it('migrates also a student without cafeteria that keeps its type', async () => {
    const vegetariana = await insertMealType(SCHOOL_ID, 'Vegetariana');
    const linked = await insertLegacyStudent({ foodType: 'Vegetariana', cafeteria: false });
    const unlinked = await insertLegacyStudent({ foodType: 'Otro', cafeteria: false });

    await applyMigration();

    expect((await readStudent(linked)).mealTypeId).toBe(vegetariana);
    expect(await readStudent(unlinked)).toEqual({
      mealTypeId: null,
      observations: `${MEAL_TYPE_PREFIX}Otro`,
    });
  });

  it('touches nothing of a student without type, or with a blank one', async () => {
    const without = await insertLegacyStudent({ foodType: null, observations: 'Nota' });
    const blank = await insertLegacyStudent({ foodType: '   ', observations: 'Nota' });

    await applyMigration();

    expect(await readStudent(without)).toEqual({ mealTypeId: null, observations: 'Nota' });
    expect(await readStudent(blank)).toEqual({ mealTypeId: null, observations: 'Nota' });
  });

  it('takes the observations up to exactly 5000 characters', async () => {
    const text = 'Sin lactosa';
    const room = 5000 - `\n${MEAL_TYPE_PREFIX}${text}`.length;
    const student = await insertLegacyStudent({
      foodType: text,
      observations: 'x'.repeat(room),
    });

    await applyMigration();

    expect((await readStudent(student)).observations).toHaveLength(5000);
  });

  it('stops and changes nothing when the observations would exceed 5000 characters', async () => {
    const fine = await insertLegacyStudent({ foodType: 'Sin lactosa', observations: 'Nota' });
    const tooLong = await insertLegacyStudent({
      foodType: 'Sin lactosa',
      observations: 'x'.repeat(4990),
    });

    const attempt = applyMigration();

    // El mensaje dice cuántos son, sin ningún texto de alumnos.
    await expect(attempt).rejects.toThrow(/Hay 1 alumnos cuyas observaciones superarían los 5000/u);
    await expect(attempt).rejects.not.toThrow(/Sin lactosa/u);
    expect(await columnsOfStudents()).toContain('food_type');
    expect(await columnsOfStudents()).not.toContain('meal_type_id');
    const rows = await testPrisma.$queryRaw<
      { id: string; food_type: string; observations: string }[]
    >`
      SELECT id::text AS id, food_type, observations FROM students WHERE id IN (${fine}::uuid, ${tooLong}::uuid) ORDER BY id`;
    expect(rows.map(({ food_type }) => food_type)).toEqual(['Sin lactosa', 'Sin lactosa']);
    expect(rows.find(({ id }) => id === fine)?.observations).toBe('Nota');
    expect(rows.find(({ id }) => id === tooLong)?.observations).toHaveLength(4990);
  });

  it('does not count a text that matches a type as a long observation', async () => {
    const tipo = await insertMealType(SCHOOL_ID, 'Sin lactosa');
    const student = await insertLegacyStudent({
      foodType: 'Sin lactosa',
      observations: 'x'.repeat(4990),
    });

    await applyMigration();

    expect(await readStudent(student)).toEqual({
      mealTypeId: tipo,
      observations: 'x'.repeat(4990),
    });
  });

  it('removes the text column and leaves the reference with its index and its restrictive foreign key', async () => {
    const tipo = await insertMealType(SCHOOL_ID, 'Halal');
    await insertLegacyStudent({ foodType: 'Halal' });

    await applyMigration();

    const columns = await columnsOfStudents();
    expect(columns).not.toContain('food_type');
    expect(columns).toContain('meal_type_id');
    await expect(
      testPrisma.$executeRaw`DELETE FROM meal_types WHERE id = ${tipo}::uuid`,
    ).rejects.toThrow(/students_meal_type_id_fkey/u);
    await expect(
      testPrisma.$executeRaw`UPDATE students SET meal_type_id = ${nextId()}::uuid`,
    ).rejects.toThrow(/students_meal_type_id_fkey/u);
  });
});
