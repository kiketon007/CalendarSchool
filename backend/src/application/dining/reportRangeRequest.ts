import type { IsoDate } from '../../domain/time/isoDate.js';
import { isRecord } from '../courses/courseFields.js';
import type { FieldError } from '../validationError.js';
import { parseIsoDateField } from './diningFields.js';

export type ParseReportRangeResult =
  /** `range` es `null` cuando no vienen ni `from` ni `to`: el informe cubre el periodo completo. */
  | { success: true; range: { from: IsoDate; to: IsoDate } | null }
  | { success: false; details: FieldError[] };

/** Un parámetro ausente: no viene o viene vacío. */
const isAbsent = (value: unknown) => value === undefined || value === null || value === '';

/**
 * Valida el rango de `GET /api/dining/calendars/{id}/report`: `from` y `to` vienen los dos o ninguno
 * (`REQUIRED` en el que falta), son fechas reales `AAAA-MM-DD` (`INVALID_FORMAT`) y `to` no es anterior a `from`
 * (`INVALID_RANGE` en `to`). Que el rango quede dentro del periodo del calendario lo comprueba el caso de uso.
 */
export function parseReportRange(query: unknown): ParseReportRangeResult {
  const source = isRecord(query) ? query : {};
  const rawFrom = isAbsent(source.from) ? undefined : source.from;
  const rawTo = isAbsent(source.to) ? undefined : source.to;
  if (rawFrom === undefined && rawTo === undefined) {
    return { success: true, range: null };
  }

  const details: FieldError[] = [];
  const from = parseIsoDateField(rawFrom, 'from', details);
  const to = parseIsoDateField(rawTo, 'to', details);
  if (details.length > 0 || from === undefined || to === undefined) {
    return { success: false, details };
  }
  if (to < from) {
    return { success: false, details: [{ field: 'to', code: 'INVALID_RANGE' }] };
  }
  return { success: true, range: { from, to } };
}
