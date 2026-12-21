import { SUBJECT_COLORS, type SubjectColor } from '../../domain/subject/subject.js';
import { isRecord } from '../courses/courseFields.js';
import { ValidationError } from '../validationError.js';

/**
 * Valida el cuerpo de `PATCH /api/meal-types/{id}` y devuelve el color pedido. Ignora las propiedades
 * desconocidas (el nombre no se cambia y el colegio nunca se lee del cuerpo).
 *
 * @throws ValidationError con `color` `REQUIRED` si falta (o el cuerpo no es un objeto) e `INVALID_FORMAT` si
 * no es una clave de la paleta
 */
export function parseChangeMealTypeColorRequest(body: unknown): SubjectColor {
  const color = isRecord(body) ? body.color : undefined;

  if (color === undefined || color === null) {
    throw new ValidationError([{ field: 'color', code: 'REQUIRED' }]);
  }
  if (typeof color !== 'string' || !(SUBJECT_COLORS as readonly string[]).includes(color)) {
    throw new ValidationError([{ field: 'color', code: 'INVALID_FORMAT' }]);
  }
  return color as SubjectColor;
}
