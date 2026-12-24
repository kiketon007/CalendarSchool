import { describe, expect, it } from 'vitest';
import { comedorCases, studentFieldCases } from '../../../test/support/studentFixtures.js';
import { parseCreateStudentRequest } from './createStudentRequest.js';

const COURSE_ID = '0192f5a0-0000-7000-8000-0000000000d1';
const CLASS_ID = '0192f5a0-0000-7000-8000-0000000000e1';
const MEAL_TYPE_ID = '0192f5a0-0000-7000-8000-0000000000f1';

/** Cuerpo válido sobre el que cada test cambia solo lo que prueba. */
const BASE = {
  firstName: 'José María',
  lastName: 'García López',
  courseId: COURSE_ID,
  cafeteria: false,
};

/** Con comedor, para los campos que solo existen con él: la beca y el tipo de comida son obligatorios. */
const WITH_CAFETERIA = { ...BASE, cafeteria: true, scholarship: false, mealTypeId: MEAL_TYPE_ID };

const label = (value: unknown) => (JSON.stringify(value) ?? 'undefined').slice(0, 40);

describe('parseCreateStudentRequest', () => {
  describe.each([
    ['firstName', BASE],
    ['lastName', BASE],
    ['courseId', BASE],
    ['classId', BASE],
    ['cafeteria', BASE],
    ['scholarship', WITH_CAFETERIA],
    ['mealTypeId', BASE],
    ['observations', WITH_CAFETERIA],
  ] as const)('%s (shared table)', (field, base) => {
    const cases = studentFieldCases(field);

    it.each(cases.valid.map((value) => [label(value), value]))(
      'accepts the valid example %s',
      (_label, value) => {
        // Con comedor, la beca es obligatoria: el ejemplo `true` del comedor la trae.
        const extra =
          field === 'cafeteria' && value === true
            ? { scholarship: false, mealTypeId: MEAL_TYPE_ID }
            : {};

        expect(parseCreateStudentRequest({ ...base, [field]: value, ...extra }).success).toBe(true);
      },
    );

    it.each(cases.invalid.map(({ value, code }) => [label(value), value, code]))(
      'rejects the invalid example %s with %s',
      (_label, value, code) => {
        const result = parseCreateStudentRequest({ ...base, [field]: value });

        expect(result).toEqual({ success: false, details: [{ field, code }] });
      },
    );
  });

  describe('cafeteria, scholarship and meal type (shared table)', () => {
    const cases = comedorCases();

    it.each(cases.valid.map((body) => [label(body), body]))(
      'accepts the valid combination %s',
      (_label, body) => {
        expect(parseCreateStudentRequest({ ...BASE, ...body }).success).toBe(true);
      },
    );

    it.each(cases.invalid.map(({ body, errors }) => [label(body), body, errors]))(
      'rejects the invalid combination %s',
      (_label, body, errors) => {
        const result = parseCreateStudentRequest({ ...BASE, ...body });

        expect(result).toEqual({ success: false, details: errors });
      },
    );
  });

  describe('result', () => {
    it('cleans the names and keeps the optional fields empty', () => {
      const result = parseCreateStudentRequest({
        firstName: '  José   María ',
        lastName: ' García   López ',
        courseId: COURSE_ID,
        cafeteria: false,
      });

      expect(result).toEqual({
        success: true,
        data: {
          firstName: 'José María',
          lastName: 'García López',
          courseId: COURSE_ID,
          classId: null,
          cafeteria: false,
          scholarship: null,
          mealTypeId: null,
          observations: null,
        },
      });
    });

    it('ignores the scholarship but keeps the meal type of a student without cafeteria', () => {
      const result = parseCreateStudentRequest({
        ...BASE,
        cafeteria: false,
        scholarship: true,
        mealTypeId: MEAL_TYPE_ID,
      });

      expect(result).toMatchObject({
        success: true,
        data: { cafeteria: false, scholarship: null, mealTypeId: MEAL_TYPE_ID },
      });
    });

    it('requires the meal type with cafeteria, whether it is missing or null', () => {
      const { mealTypeId: _unused, ...withoutMealType } = WITH_CAFETERIA;

      expect(parseCreateStudentRequest(withoutMealType)).toEqual({
        success: false,
        details: [{ field: 'mealTypeId', code: 'REQUIRED' }],
      });
      expect(parseCreateStudentRequest({ ...WITH_CAFETERIA, mealTypeId: null })).toEqual({
        success: false,
        details: [{ field: 'mealTypeId', code: 'REQUIRED' }],
      });
    });

    it('rejects a meal type that is not a UUID also without cafeteria', () => {
      expect(parseCreateStudentRequest({ ...BASE, mealTypeId: 'abc' })).toEqual({
        success: false,
        details: [{ field: 'mealTypeId', code: 'INVALID_FORMAT' }],
      });
    });

    it('keeps the class, the scholarship, the meal type and the observations when they come', () => {
      const result = parseCreateStudentRequest({
        ...BASE,
        classId: CLASS_ID,
        cafeteria: true,
        scholarship: true,
        mealTypeId: MEAL_TYPE_ID,
        observations: '  Primera línea\nSegunda   línea  ',
      });

      expect(result).toEqual({
        success: true,
        data: {
          firstName: 'José María',
          lastName: 'García López',
          courseId: COURSE_ID,
          classId: CLASS_ID,
          cafeteria: true,
          scholarship: true,
          // Las observaciones solo se recortan: conservan los saltos de línea y los espacios interiores.
          mealTypeId: MEAL_TYPE_ID,
          observations: 'Primera línea\nSegunda   línea',
        },
      });
    });

    it('turns blank observations into null and a missing or null meal type without cafeteria into null', () => {
      const result = parseCreateStudentRequest({ ...WITH_CAFETERIA, observations: '\n  ' });

      expect(result).toMatchObject({ success: true, data: { observations: null } });
      expect(parseCreateStudentRequest({ ...BASE, mealTypeId: null })).toMatchObject({
        success: true,
        data: { mealTypeId: null },
      });
      expect(parseCreateStudentRequest(BASE)).toMatchObject({
        success: true,
        data: { mealTypeId: null },
      });
    });

    it('ignores a food type sent as free text', () => {
      const result = parseCreateStudentRequest({ ...BASE, foodType: 'Vegetariana' });

      expect(result).toMatchObject({ success: true, data: { mealTypeId: null } });
      expect(Object.keys((result as { data: object }).data)).not.toContain('foodType');
    });

    it('treats an explicit null class like a missing one', () => {
      const result = parseCreateStudentRequest({ ...BASE, classId: null });

      expect(result).toMatchObject({ success: true, data: { classId: null } });
    });

    it('measures the limits in characters, not in UTF-16 code units', () => {
      // 5000 puntos de código fuera del plano básico: 10000 unidades UTF-16.
      const result = parseCreateStudentRequest({
        ...WITH_CAFETERIA,
        observations: '😀'.repeat(5000),
      });

      expect(result.success).toBe(true);
      expect(
        parseCreateStudentRequest({ ...WITH_CAFETERIA, observations: '😀'.repeat(5001) }),
      ).toEqual({ success: false, details: [{ field: 'observations', code: 'INVALID_LENGTH' }] });
    });

    it('ignores unknown properties such as the school, the status or an email', () => {
      const result = parseCreateStudentRequest({
        ...BASE,
        schoolId: '0192f5a0-0000-7000-8000-000000000009',
        status: 'GRADUATED',
        email: 'juan@example.com',
      });

      expect(result).toMatchObject({ success: true });
      expect(Object.keys((result as { data: object }).data).sort()).toEqual(
        [
          'cafeteria',
          'classId',
          'courseId',
          'firstName',
          'lastName',
          'mealTypeId',
          'observations',
          'scholarship',
        ].sort(),
      );
    });

    it('reports every invalid field at once, in the order of the form', () => {
      const result = parseCreateStudentRequest({
        firstName: '',
        lastName: '<b>',
        courseId: 'abc',
        classId: 'abc',
        cafeteria: 'sí',
        scholarship: 'x',
        mealTypeId: 5,
        observations: 7,
      });

      expect(result).toEqual({
        success: false,
        details: [
          { field: 'firstName', code: 'REQUIRED' },
          { field: 'lastName', code: 'INVALID_CHARACTERS' },
          { field: 'courseId', code: 'INVALID_FORMAT' },
          { field: 'classId', code: 'INVALID_FORMAT' },
          { field: 'cafeteria', code: 'INVALID_FORMAT' },
          { field: 'observations', code: 'INVALID_FORMAT' },
        ],
      });
    });

    it('reports the scholarship before the meal type when both are wrong with cafeteria', () => {
      expect(parseCreateStudentRequest({ ...BASE, cafeteria: true })).toEqual({
        success: false,
        details: [
          { field: 'scholarship', code: 'REQUIRED' },
          { field: 'mealTypeId', code: 'REQUIRED' },
        ],
      });
    });

    it('does not judge the scholarship or the meal type while the cafeteria is invalid', () => {
      const result = parseCreateStudentRequest({
        ...BASE,
        cafeteria: undefined,
        scholarship: true,
        mealTypeId: 'x',
      });

      expect(result).toEqual({
        success: false,
        details: [{ field: 'cafeteria', code: 'REQUIRED' }],
      });
    });

    it('treats a body that is not an object as empty', () => {
      for (const body of [undefined, null, 'x', 5, []]) {
        expect(parseCreateStudentRequest(body)).toEqual({
          success: false,
          details: [
            { field: 'firstName', code: 'REQUIRED' },
            { field: 'lastName', code: 'REQUIRED' },
            { field: 'courseId', code: 'REQUIRED' },
            { field: 'cafeteria', code: 'REQUIRED' },
          ],
        });
      }
    });
  });
});
