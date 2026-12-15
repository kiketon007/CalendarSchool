import { isRecord } from '../courses/courseFields.js';
import type { FieldError } from '../validationError.js';

export type ParseArchiveResult =
  | { success: true; data: { confirmDaysWithoutList: boolean } }
  | { success: false; details: FieldError[] };

/**
 * Valida el cuerpo, opcional, de `POST /api/dining/calendars/{id}/archive`: `{ confirmDaysWithoutList }`
 * booleano (`INVALID_FORMAT` si es de otro tipo). Sin cuerpo, o con un cuerpo vacío, no se confirma nada.
 */
export function parseArchiveRequest(body: unknown): ParseArchiveResult {
  const source = isRecord(body) ? body : {};
  const { confirmDaysWithoutList } = source;
  if (confirmDaysWithoutList === undefined || confirmDaysWithoutList === null) {
    return { success: true, data: { confirmDaysWithoutList: false } };
  }
  if (typeof confirmDaysWithoutList !== 'boolean') {
    return {
      success: false,
      details: [{ field: 'confirmDaysWithoutList', code: 'INVALID_FORMAT' }],
    };
  }
  return { success: true, data: { confirmDaysWithoutList } };
}
