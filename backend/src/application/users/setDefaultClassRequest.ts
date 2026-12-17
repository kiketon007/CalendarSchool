import { z } from 'zod';
import { ValidationError } from '../validationError.js';

const classIdSchema = z.uuid();

/**
 * Valida el cuerpo de `PUT /api/users/{id}/default-class` y devuelve el identificador de la clase, o
 * `null` para quitar la clase por defecto. Ignora las propiedades desconocidas: el colegio y el
 * usuario que actúa no se leen nunca del cuerpo.
 *
 * @throws ValidationError con `REQUIRED` si falta `classId` e `INVALID_FORMAT` si no es un UUID ni `null`
 */
export function parseSetDefaultClassRequest(body: unknown): string | null {
  const classId =
    typeof body === 'object' && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>).classId
      : undefined;

  if (classId === undefined || classId === '') {
    throw new ValidationError([{ field: 'classId', code: 'REQUIRED' }]);
  }
  if (classId === null) {
    return null;
  }
  const parsed = classIdSchema.safeParse(classId);
  if (!parsed.success) {
    throw new ValidationError([{ field: 'classId', code: 'INVALID_FORMAT' }]);
  }
  return parsed.data;
}
