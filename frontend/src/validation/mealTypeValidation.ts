import type { components } from '../api/generated/schema';

export type FieldErrorCode = components['schemas']['FieldErrorCode'];
type FieldError = components['schemas']['FieldError'];

/** Máximo de caracteres del nombre de un tipo de comida, tras limpiarlo. */
export const MAX_MEAL_TYPE_NAME = 100;

/** Cualquier carácter de control (el tabulador y el salto de línea ya se colapsan como espacios). */
const CONTROL_CHARACTERS = /\p{Cc}/u;

/**
 * Limpia el nombre como el backend antes de validarlo y guardarlo: forma NFC, sin espacios en los extremos
 * y con cada tramo de espacios del interior reducido a uno.
 */
export function cleanMealTypeName(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

// Las reglas son las mismas que valida el backend (`createMealTypeRequest.ts`). Ambos lados recorren la
// tabla test-fixtures/meal-type-fields.json para que no diverjan.

/**
 * Valida el nombre de un tipo de comida ya limpio: obligatorio, de 1 a 100 caracteres (puntos de código,
 * como los cuenta la base de datos) y sin caracteres de control. Devuelve el motivo o `undefined` si vale.
 */
export function validateMealTypeName(value: string): FieldErrorCode | undefined {
  const name = cleanMealTypeName(value);
  if (name === '') {
    return 'REQUIRED';
  }
  if ([...name].length > MAX_MEAL_TYPE_NAME) {
    return 'INVALID_LENGTH';
  }
  return CONTROL_CHARACTERS.test(name) ? 'INVALID_CHARACTERS' : undefined;
}

/**
 * El motivo del error de `name` en un `400 VALIDATION_ERROR` del servidor, o `undefined` si el servidor no
 * marcó ese campo (el formulario tiene uno solo: cualquier otro error es un fallo general).
 */
export function mealTypeNameErrorFromServer(details: FieldError[]): FieldErrorCode | undefined {
  return details.find(({ field }) => field === 'name')?.code;
}
