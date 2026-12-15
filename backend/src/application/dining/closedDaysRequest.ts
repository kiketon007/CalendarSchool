import type { IsoDate } from '../../domain/time/isoDate.js';
import { isRecord } from '../courses/courseFields.js';
import type { FieldError } from '../validationError.js';
import { MAX_CLOSED_DAYS, parseIsoDateField } from './diningFields.js';

export type ParseClosedDaysResult =
  { success: true; data: IsoDate[] } | { success: false; details: FieldError[] };

/**
 * Valida el cuerpo de `PUT /api/dining/calendars/{id}/days`: `closedDays` es una lista de como mucho 366
 * fechas `AAAA-MM-DD` (`REQUIRED` si falta o no es una lista, `INVALID_LENGTH` si es más larga) y cada
 * elemento inválido da su error en `closedDays[<i>]`. Devuelve las fechas tal como llegaron, en su orden y
 * con repetidos y fines de semana: normalizarlas y comprobar el periodo lo hace el caso de uso.
 */
export function parseClosedDaysRequest(body: unknown): ParseClosedDaysResult {
  const source = isRecord(body) ? body : {};
  const { closedDays } = source;
  if (!Array.isArray(closedDays)) {
    return { success: false, details: [{ field: 'closedDays', code: 'REQUIRED' }] };
  }
  if (closedDays.length > MAX_CLOSED_DAYS) {
    return { success: false, details: [{ field: 'closedDays', code: 'INVALID_LENGTH' }] };
  }

  const details: FieldError[] = [];
  const days = closedDays.map((raw: unknown, index) =>
    parseIsoDateField(raw, `closedDays[${String(index)}]`, details),
  );
  return details.length > 0
    ? { success: false, details }
    : { success: true, data: days as IsoDate[] };
}
