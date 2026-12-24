import { describe, expect, it } from 'vitest';
import { studentFieldCases } from '../testSupport/studentFixtures';
import {
  hasStudentChanges,
  studentErrorsFromServer,
  validateStudent,
  type StudentFormValues,
} from './studentValidation';
import { validateField } from './registrationValidation';

const COURSE_ID = '0192f5a0-0000-7000-8000-0000000000d1';
const MEAL_TYPE_ID = '0192f5a0-0000-7000-8000-0000000000f1';
const OTHER_MEAL_TYPE_ID = '0192f5a0-0000-7000-8000-0000000000f2';

const VALID: StudentFormValues = {
  firstName: 'Juan',
  lastName: 'García',
  courseId: COURSE_ID,
  classId: '',
  cafeteria: 'no',
  scholarship: false,
  mealTypeId: '',
  observations: '',
};

const label = (value: unknown) => (JSON.stringify(value) ?? 'undefined').slice(0, 40);

/** Solo los ejemplos de texto: el formulario nunca produce otro tipo de valor. */
const isTextCase = (value: unknown): value is string | undefined =>
  value === undefined || typeof value === 'string';

/**
 * En el formulario, «sin clase» es la opción vacía (`''`), válida aunque la tabla compartida marque el
 * `''` como inválido para el cuerpo de la API, y el curso vacío es `REQUIRED` (no `INVALID_FORMAT`).
 */
const isNotEmpty = ({ value }: { value: unknown }) => value !== '';

/** El comedor del formulario es `''` (sin elegir), `'yes'` o `'no'`; la tabla lo expresa con booleanos. */
function cafeteriaOf(value: unknown): string {
  if (value === undefined || value === null) {
    return '';
  }
  if (typeof value === 'boolean') {
    return value ? 'yes' : 'no';
  }
  return typeof value === 'string' ? value : JSON.stringify(value);
}

describe.each([['firstName' as const], ['lastName' as const]])(
  'validateStudent %s (shared table of examples with the backend)',
  (field) => {
    const cases = studentFieldCases(field);
    const errorOf = (value: unknown) =>
      validateStudent({ ...VALID, [field]: (value as string | undefined) ?? '' })?.[field];

    it.each(cases.valid.map((value) => [label(value), value]))('accepts %s', (_label, value) => {
      expect(errorOf(value)).toBeUndefined();
    });

    it.each(
      cases.invalid
        .filter(({ value }) => isTextCase(value))
        .map(({ value, code }) => [label(value), value, code]),
    )('rejects %s with %s', (_label, value, code) => {
      expect(errorOf(value)).toBe(code);
    });

    it('uses the same rule as the registration', () => {
      for (const { value } of cases.invalid.filter(({ value }) => isTextCase(value))) {
        expect(errorOf(value)).toBe(validateField(field, (value as string | undefined) ?? ''));
      }
    });
  },
);

describe('validateStudent courseId (shared table of examples with the backend)', () => {
  const cases = studentFieldCases('courseId');
  const errorOf = (value: unknown) =>
    validateStudent({ ...VALID, courseId: (value as string | undefined) ?? '' })?.courseId;

  it.each(cases.valid.map((value) => [label(value), value]))('accepts %s', (_label, value) => {
    expect(errorOf(value)).toBeUndefined();
  });

  it.each(
    cases.invalid
      .filter(({ value }) => isTextCase(value) && value !== '')
      .map(({ value, code }) => [label(value), value, code]),
  )('rejects %s with %s', (_label, value, code) => {
    expect(errorOf(value)).toBe(code);
  });

  it('asks for the course when none is chosen, which the form shows as an empty option', () => {
    expect(errorOf('')).toBe('REQUIRED');
  });
});

describe('validateStudent classId (shared table of examples with the backend)', () => {
  const cases = studentFieldCases('classId');
  const errorOf = (value: unknown) =>
    validateStudent({ ...VALID, classId: (value as string | undefined) ?? '' })?.classId;

  it.each(cases.valid.map((value) => [label(value), value]))('accepts %s', (_label, value) => {
    expect(errorOf(value)).toBeUndefined();
  });

  it.each(
    cases.invalid
      .filter((testCase) => isTextCase(testCase.value) && isNotEmpty(testCase))
      .map(({ value, code }) => [label(value), value, code]),
  )('rejects %s with %s', (_label, value, code) => {
    expect(errorOf(value)).toBe(code);
  });

  it('accepts the empty option, which means no class', () => {
    expect(errorOf('')).toBeUndefined();
  });
});

describe('validateStudent cafeteria (shared table of examples with the backend)', () => {
  const cases = studentFieldCases('cafeteria');
  const errorOf = (value: unknown) =>
    validateStudent({
      ...VALID,
      cafeteria: cafeteriaOf(value) as StudentFormValues['cafeteria'],
    })?.cafeteria;

  it.each(cases.valid.map((value) => [label(value), value]))('accepts %s', (_label, value) => {
    expect(errorOf(value)).toBeUndefined();
  });

  it.each(cases.invalid.map(({ value, code }) => [label(value), value, code]))(
    'rejects %s with %s',
    (_label, value, code) => {
      expect(errorOf(value)).toBe(code);
    },
  );

  it('asks for an answer while none is chosen', () => {
    expect(validateStudent({ ...VALID, cafeteria: '' })).toEqual({ cafeteria: 'REQUIRED' });
  });
});

describe('validateStudent mealTypeId (shared table of examples with the backend)', () => {
  const cases = studentFieldCases('mealTypeId');
  // La tabla se prueba sin comedor, donde el tipo es opcional (con comedor, `null` es `REQUIRED`).
  const errorOf = (value: unknown) =>
    validateStudent({
      ...VALID,
      cafeteria: 'no',
      mealTypeId: (value as string | undefined) ?? '',
    })?.mealTypeId;

  it.each(cases.valid.map((value) => [label(value), value]))('accepts %s', (_label, value) => {
    expect(errorOf(value)).toBeUndefined();
  });

  it.each(
    cases.invalid
      .filter((testCase) => isTextCase(testCase.value) && isNotEmpty(testCase))
      .map(({ value, code }) => [label(value), value, code]),
  )('rejects %s with %s', (_label, value, code) => {
    expect(errorOf(value)).toBe(code);
  });

  it('accepts the empty option, which means no meal type, without cafeteria', () => {
    expect(errorOf('')).toBeUndefined();
  });

  it('requires a meal type with cafeteria (US-CONFIG-MEALS_f)', () => {
    expect(validateStudent({ ...VALID, cafeteria: 'yes', mealTypeId: '' })).toEqual({
      mealTypeId: 'REQUIRED',
    });
    expect(validateStudent({ ...VALID, cafeteria: 'yes', mealTypeId: MEAL_TYPE_ID })).toBeNull();
  });

  it('does not require it while the cafeteria is not answered yet', () => {
    expect(validateStudent({ ...VALID, cafeteria: '', mealTypeId: '' })).toEqual({
      cafeteria: 'REQUIRED',
    });
  });
});

describe('validateStudent observations (shared table of examples with the backend)', () => {
  const cases = studentFieldCases('observations');
  const errorOf = (value: unknown) =>
    validateStudent({
      ...VALID,
      cafeteria: 'yes',
      observations: (value as string | undefined) ?? '',
    })?.observations;

  it.each(cases.valid.map((value) => [label(value), value]))('accepts %s', (_label, value) => {
    expect(errorOf(value)).toBeUndefined();
  });

  it.each(
    cases.invalid
      .filter(({ value }) => isTextCase(value))
      .map(({ value, code }) => [label(value), value, code]),
  )('rejects %s with %s', (_label, value, code) => {
    expect(errorOf(value)).toBe(code);
  });
});

describe('validateStudent', () => {
  it('returns null for a valid student', () => {
    expect(validateStudent(VALID)).toBeNull();
  });

  it('judges the format of the meal type also when the student does not eat at school', () => {
    expect(validateStudent({ ...VALID, cafeteria: 'no', mealTypeId: 'abc' })).toEqual({
      mealTypeId: 'INVALID_FORMAT',
    });
    expect(validateStudent({ ...VALID, cafeteria: 'no', mealTypeId: MEAL_TYPE_ID })).toBeNull();
  });

  it('measures the limits in characters, like the backend', () => {
    expect(validateStudent({ ...VALID, observations: '😀'.repeat(5000) })).toBeNull();
    expect(validateStudent({ ...VALID, observations: '😀'.repeat(5001) })).toEqual({
      observations: 'INVALID_LENGTH',
    });
  });

  it('ignores the spaces at the ends and keeps the line breaks inside the observations', () => {
    expect(
      validateStudent({ ...VALID, observations: `  ${'a'.repeat(4990)}\n${'b'.repeat(9)}  ` }),
    ).toBeNull();
  });

  it('reports every invalid field at once', () => {
    expect(
      validateStudent({
        firstName: '',
        lastName: '<b>',
        courseId: '',
        classId: 'abc',
        cafeteria: '',
        scholarship: false,
        mealTypeId: '',
        observations: 'a'.repeat(5001),
      }),
    ).toEqual({
      firstName: 'REQUIRED',
      lastName: 'INVALID_CHARACTERS',
      courseId: 'REQUIRED',
      classId: 'INVALID_FORMAT',
      cafeteria: 'REQUIRED',
      observations: 'INVALID_LENGTH',
    });
  });
});

describe('studentErrorsFromServer', () => {
  it('translates the fields of a 400 into the form fields, including NOT_FOUND and NOT_ALLOWED', () => {
    expect(
      studentErrorsFromServer([
        { field: 'firstName', code: 'REQUIRED' },
        { field: 'courseId', code: 'NOT_FOUND' },
        { field: 'classId', code: 'NOT_FOUND' },
        { field: 'scholarship', code: 'NOT_ALLOWED' },
        { field: 'mealTypeId', code: 'NOT_FOUND' },
      ]),
    ).toEqual({
      firstName: 'REQUIRED',
      courseId: 'NOT_FOUND',
      classId: 'NOT_FOUND',
      scholarship: 'NOT_ALLOWED',
      mealTypeId: 'NOT_FOUND',
    });
  });

  it('ignores the fields that the form does not have', () => {
    expect(studentErrorsFromServer([{ field: 'schoolId', code: 'REQUIRED' }])).toEqual({});
  });
});

describe('hasStudentChanges', () => {
  const OTHER_COURSE_ID = '0192f5a0-0000-7000-8000-0000000000d2';
  const CLASS_ID = '0192f5a0-0000-7000-8000-0000000000e1';
  const WITH_CAFETERIA: StudentFormValues = {
    ...VALID,
    classId: CLASS_ID,
    cafeteria: 'yes',
    scholarship: true,
    mealTypeId: MEAL_TYPE_ID,
    observations: 'Necesita apoyo',
  };

  it('is false for the same values', () => {
    expect(hasStudentChanges(VALID, { ...VALID })).toBe(false);
    expect(hasStudentChanges(WITH_CAFETERIA, { ...WITH_CAFETERIA })).toBe(false);
  });

  it.each<[string, Partial<StudentFormValues>]>([
    ['the first name', { firstName: 'Juanito' }],
    ['the last name', { lastName: 'García López' }],
    ['the course', { courseId: OTHER_COURSE_ID }],
    ['the class', { classId: CLASS_ID }],
    ['the cafeteria', { cafeteria: 'yes' }],
  ])('is true when %s changes', (_name, change) => {
    expect(hasStudentChanges(VALID, { ...VALID, ...change })).toBe(true);
  });

  it.each<[string, Partial<StudentFormValues>]>([
    ['the scholarship', { scholarship: false }],
    ['the meal type', { mealTypeId: OTHER_MEAL_TYPE_ID }],
    ['the observations', { observations: 'Otra nota' }],
    ['the class removed', { classId: '' }],
    ['the observations emptied', { observations: '' }],
    ['the meal type removed', { mealTypeId: '' }],
  ])('is true when %s changes with cafeteria', (_name, change) => {
    expect(hasStudentChanges(WITH_CAFETERIA, { ...WITH_CAFETERIA, ...change })).toBe(true);
  });

  it('ignores spaces at the ends and repeated spaces in the names', () => {
    expect(
      hasStudentChanges(WITH_CAFETERIA, {
        ...WITH_CAFETERIA,
        firstName: '  Juan ',
        lastName: 'García  ',
      }),
    ).toBe(false);
    expect(
      hasStudentChanges(
        { ...VALID, firstName: 'José María' },
        { ...VALID, firstName: 'José    María' },
      ),
    ).toBe(false);
  });

  it('ignores spaces at the ends of the observations but not the ones inside', () => {
    expect(
      hasStudentChanges(WITH_CAFETERIA, { ...WITH_CAFETERIA, observations: '  Necesita apoyo\n ' }),
    ).toBe(false);
    expect(
      hasStudentChanges(WITH_CAFETERIA, { ...WITH_CAFETERIA, observations: 'Necesita  apoyo' }),
    ).toBe(true);
  });

  it('treats blank texts as empty', () => {
    expect(
      hasStudentChanges(
        { ...WITH_CAFETERIA, observations: '' },
        { ...WITH_CAFETERIA, observations: ' \n ' },
      ),
    ).toBe(false);
  });

  it('does not count the scholarship once the student does not eat at school, but counts the meal type', () => {
    // «Sí → No»: la beca no se envía, así que no cuenta; el tipo de comida sí (US-CONFIG-MEALS_d).
    expect(
      hasStudentChanges(
        { ...VALID, cafeteria: 'no', scholarship: false, mealTypeId: MEAL_TYPE_ID },
        { ...VALID, cafeteria: 'no', scholarship: true, mealTypeId: MEAL_TYPE_ID },
      ),
    ).toBe(false);
    expect(
      hasStudentChanges(
        { ...VALID, cafeteria: 'no', mealTypeId: '' },
        { ...VALID, cafeteria: 'no', mealTypeId: MEAL_TYPE_ID },
      ),
    ).toBe(true);
  });

  it('is true when a student with cafeteria stops having it, and false after going back', () => {
    const stopped: StudentFormValues = { ...WITH_CAFETERIA, cafeteria: 'no' };

    expect(hasStudentChanges(WITH_CAFETERIA, stopped)).toBe(true);
    expect(hasStudentChanges(WITH_CAFETERIA, { ...stopped, cafeteria: 'yes' })).toBe(false);
  });

  it('is true for a student without course that gets one', () => {
    expect(hasStudentChanges({ ...VALID, courseId: '' }, VALID)).toBe(true);
  });
});
