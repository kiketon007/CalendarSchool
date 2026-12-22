import { describe, expect, it } from 'vitest';
import { MealTypeNotFound } from '../../domain/mealType/mealTypeErrors.js';
import { ClassNotFound, CourseNotFound } from '../../domain/student/studentErrors.js';
import { missingReferenceOf } from './missingReference.js';

describe('missingReferenceOf', () => {
  it.each([
    [
      'CourseNotFound',
      new CourseNotFound(),
      {
        field: 'courseId',
        reason: 'course_not_found',
        description: 'el curso no existe en el colegio',
      },
    ],
    [
      'ClassNotFound',
      new ClassNotFound(),
      {
        field: 'classId',
        reason: 'class_not_found',
        description: 'la clase no existe en el curso',
      },
    ],
    [
      'MealTypeNotFound',
      new MealTypeNotFound(),
      {
        field: 'mealTypeId',
        reason: 'meal_type_not_found',
        description: 'el tipo de comida no existe en el colegio',
      },
    ],
  ])('turns %s into the field and the reason of the log', (_name, error, expected) => {
    expect(missingReferenceOf(error)).toEqual(expected);
  });

  it('leaves any other error to follow its way', () => {
    expect(missingReferenceOf(new Error('boom'))).toBeUndefined();
    expect(missingReferenceOf('texto')).toBeUndefined();
  });
});
