import { SUBJECT_COLORS, type SubjectColor } from '../../domain/subject/subject.js';
import { isRecord } from '../courses/courseFields.js';
import { ValidationError, type FieldError } from '../validationError.js';

/** Lo que cambia un `PATCH` de un tipo de comida: al menos uno de los dos campos. */
export interface MealTypeUpdate {
  readonly color?: SubjectColor;
  readonly isDefault?: boolean;
}

/**
 * Valida el cuerpo de `PATCH /api/meal-types/{id}` y devuelve lo pedido: `color` (US-CONFIG-MEALS_b) y/o
 * `isDefault` (US-CONFIG-MEALS_e). Ignora las propiedades desconocidas (el nombre no se cambia y el colegio
 * nunca se lee del cuerpo). Si un campo falla no se aplica ninguno.
 *
 * @throws ValidationError con `color` `REQUIRED` si no viene ninguno de los dos (o el cuerpo no es un objeto),
 * (un `color` `null` cuenta como ausente, como siempre), `color` `INVALID_FORMAT` si no es una clave de la paleta
 * e `isDefault` `INVALID_FORMAT` si no es un booleano (también `null`)
 */
export function parseUpdateMealTypeRequest(body: unknown): MealTypeUpdate {
  const source = isRecord(body) ? body : {};
  const hasColor = source.color !== undefined && source.color !== null;
  const hasDefault = source.isDefault !== undefined;

  if (!hasColor && !hasDefault) {
    throw new ValidationError([{ field: 'color', code: 'REQUIRED' }]);
  }

  const details: FieldError[] = [];
  if (hasColor && !(SUBJECT_COLORS as readonly unknown[]).includes(source.color)) {
    details.push({ field: 'color', code: 'INVALID_FORMAT' });
  }
  if (hasDefault && typeof source.isDefault !== 'boolean') {
    details.push({ field: 'isDefault', code: 'INVALID_FORMAT' });
  }
  if (details.length > 0) {
    throw new ValidationError(details);
  }

  return {
    ...(hasColor ? { color: source.color as SubjectColor } : {}),
    ...(hasDefault ? { isDefault: source.isDefault as boolean } : {}),
  };
}
