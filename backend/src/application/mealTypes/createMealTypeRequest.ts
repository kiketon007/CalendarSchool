import { z } from 'zod';
import { cleanName } from '../../domain/text/names.js';
import { text } from '../credentials/credentialFields.js';
import { isRecord } from '../courses/courseFields.js';
import type { FieldError, FieldErrorCode } from '../validationError.js';

/** Máximo de caracteres del nombre de un tipo de comida, tras limpiarlo. */
export const MAX_MEAL_TYPE_NAME = 100;

/** Cualquier carácter de control (el tabulador y el salto de línea ya se colapsaron como espacios). */
const CONTROL_CHARACTERS = /\p{Cc}/u;

/**
 * Nombre obligatorio, limpio (NFC, sin espacios de más) y de 1 a 100 caracteres (puntos de código, como los
 * cuenta la base de datos) sin caracteres de control. Un tipo de comida describe una dieta o una alergia y
 * necesita paréntesis y otros signos, así que no hay una lista cerrada de caracteres como en las asignaturas.
 */
const MEAL_TYPE_NAME = text()
  .transform(cleanName)
  .pipe(
    z
      .string()
      .min(1, { error: 'REQUIRED' })
      .refine((name) => [...name].length <= MAX_MEAL_TYPE_NAME, { error: 'INVALID_LENGTH' })
      .refine((name) => !CONTROL_CHARACTERS.test(name), { error: 'INVALID_CHARACTERS' }),
  );

export type ParseCreateMealTypeResult =
  { success: true; data: { name: string } } | { success: false; details: FieldError[] };

/**
 * Valida el cuerpo del alta de un tipo de comida: `name` limpio y válido. Un cuerpo que no es un objeto
 * cuenta como sin `name`. Ignora las propiedades desconocidas (el colegio nunca se lee del cuerpo).
 */
export function parseCreateMealTypeRequest(body: unknown): ParseCreateMealTypeResult {
  const source = isRecord(body) ? body : {};
  const name = MEAL_TYPE_NAME.safeParse(source.name);
  if (!name.success) {
    return {
      success: false,
      details: [{ field: 'name', code: name.error.issues[0]?.message as FieldErrorCode }],
    };
  }
  return { success: true, data: { name: name.data } };
}
