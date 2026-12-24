import { describe, expect, it } from 'vitest';
import { comedorCases, studentFieldCases } from '../../../test/support/studentFixtures.js';
import { parseCreateStudentRequest } from './createStudentRequest.js';
import { parseUpdateStudentRequest } from './updateStudentRequest.js';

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

describe('parseUpdateStudentRequest', () => {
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
        const extra =
          field === 'cafeteria' && value === true
            ? { scholarship: false, mealTypeId: MEAL_TYPE_ID }
            : {};

        expect(parseUpdateStudentRequest({ ...base, [field]: value, ...extra }).success).toBe(true);
      },
    );

    it.each(cases.invalid.map(({ value, code }) => [label(value), value, code]))(
      'rejects the invalid example %s with %s',
      (_label, value, code) => {
        const result = parseUpdateStudentRequest({ ...base, [field]: value });

        expect(result).toEqual({ success: false, details: [{ field, code }] });
      },
    );
  });

  describe('cafeteria, scholarship and meal type (shared table)', () => {
    const cases = comedorCases();

    it.each(cases.valid.map((body) => [label(body), body]))(
      'accepts the valid combination %s',
      (_label, body) => {
        expect(parseUpdateStudentRequest({ ...BASE, ...body }).success).toBe(true);
      },
    );

    it.each(cases.invalid.map(({ body, errors }) => [label(body), body, errors]))(
      'rejects the invalid combination %s',
      (_label, body, errors) => {
        const result = parseUpdateStudentRequest({ ...BASE, ...body });

        expect(result).toEqual({ success: false, details: errors });
      },
    );
  });

  describe('final state', () => {
    it('leaves the class and the observations empty when they are missing', () => {
      const result = parseUpdateStudentRequest(WITH_CAFETERIA);

      expect(result).toEqual({
        success: true,
        data: {
          firstName: 'José María',
          lastName: 'García López',
          courseId: COURSE_ID,
          classId: null,
          cafeteria: true,
          scholarship: false,
          mealTypeId: MEAL_TYPE_ID,
          observations: null,
        },
      });
    });

    it('treats null and blank texts as empty', () => {
      const result = parseUpdateStudentRequest({
        ...WITH_CAFETERIA,
        classId: null,
        observations: null,
      });

      expect(result).toMatchObject({
        success: true,
        data: { classId: null, observations: null },
      });
    });

    it('requires the meal type with cafeteria in an edition too', () => {
      expect(parseUpdateStudentRequest({ ...WITH_CAFETERIA, mealTypeId: null })).toEqual({
        success: false,
        details: [{ field: 'mealTypeId', code: 'REQUIRED' }],
      });
    });

    it('tells apart a missing meal type (keep it) from null (remove it) without cafeteria', () => {
      const missing = parseUpdateStudentRequest(BASE);
      const removed = parseUpdateStudentRequest({ ...BASE, mealTypeId: null });
      const chosen = parseUpdateStudentRequest({ ...BASE, mealTypeId: MEAL_TYPE_ID });

      expect(missing).toMatchObject({ success: true, data: { mealTypeId: undefined } });
      expect(removed).toMatchObject({ success: true, data: { mealTypeId: null } });
      expect(chosen).toMatchObject({ success: true, data: { mealTypeId: MEAL_TYPE_ID } });
    });

    it('gives the same result and the same errors as the creation body, except a missing meal type', () => {
      const bodies = [
        { ...WITH_CAFETERIA, classId: CLASS_ID, observations: ' Nota ' },
        { ...BASE, scholarship: true, mealTypeId: MEAL_TYPE_ID },
        { firstName: '', lastName: '<b>', courseId: 'abc', cafeteria: 'sí' },
        { ...BASE, cafeteria: true },
        {},
        null,
      ];

      for (const body of bodies) {
        expect(parseUpdateStudentRequest(body)).toEqual(parseCreateStudentRequest(body));
      }
    });

    it('ignores the unknown properties, also the id and the school', () => {
      const result = parseUpdateStudentRequest({
        ...BASE,
        id: '0192f5a0-0000-7000-8000-0000000000a1',
        schoolId: '0192f5a0-0000-7000-8000-0000000000b1',
        status: 'DELETED',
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
          mealTypeId: undefined,
          observations: null,
        },
      });
    });
  });
});
