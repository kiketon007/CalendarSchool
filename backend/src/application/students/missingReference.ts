import { MealTypeNotFound } from '../../domain/mealType/mealTypeErrors.js';
import { ClassNotFound, CourseNotFound } from '../../domain/student/studentErrors.js';

/**
 * El curso, la clase o el tipo de comida que el alumno pide y que no existen en el colegio, tal como los
 * ve el cliente.
 */
export interface MissingReference {
  /** Campo del cuerpo que se marca con `NOT_FOUND` (`400`). */
  field: 'courseId' | 'classId' | 'mealTypeId';
  /** Motivo que se escribe en el evento de rechazo. */
  reason: 'course_not_found' | 'class_not_found' | 'meal_type_not_found';
  /** Qué falta, en castellano, para el mensaje del log (sin ningún identificador ni dato del alumno). */
  description: string;
}

/**
 * Traduce los errores de dominio del curso, la clase y el tipo de comida de un alumno (los lanzan el alta y
 * la edición) al campo que se marca y al motivo del log; `undefined` si el error es de otra cosa y debe seguir su
 * camino.
 */
export function missingReferenceOf(error: unknown): MissingReference | undefined {
  if (error instanceof CourseNotFound) {
    return {
      field: 'courseId',
      reason: 'course_not_found',
      description: 'el curso no existe en el colegio',
    };
  }
  if (error instanceof ClassNotFound) {
    return {
      field: 'classId',
      reason: 'class_not_found',
      description: 'la clase no existe en el curso',
    };
  }
  if (error instanceof MealTypeNotFound) {
    return {
      field: 'mealTypeId',
      reason: 'meal_type_not_found',
      description: 'el tipo de comida no existe en el colegio',
    };
  }
  return undefined;
}
