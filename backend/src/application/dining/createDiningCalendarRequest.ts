import { periodErrors } from '../../domain/dining/diningRules.js';
import type { IsoDate } from '../../domain/time/isoDate.js';
import { isRecord } from '../courses/courseFields.js';
import type { FieldError } from '../validationError.js';
import { parseDiningName, parseIsoDateField, parsePriceCents } from './diningFields.js';

/** Calendario del comedor nuevo ya validado: nombre limpio, fechas `AAAA-MM-DD` y precio en céntimos. */
export interface CreateDiningCalendarData {
  name: string;
  startDate: IsoDate;
  endDate: IsoDate;
  priceCents: number;
}

export type ParseCreateDiningCalendarResult =
  { success: true; data: CreateDiningCalendarData } | { success: false; details: FieldError[] };

/**
 * Valida y limpia el cuerpo de `POST /api/dining/calendars`. Devuelve un `{ field, code }` por campo
 * inválido, sin detenerse en el primero y en el orden del cuerpo: `name`, `startDate`, `endDate`, el periodo
 * (`INVALID_RANGE` o `TOO_LONG` en `endDate`, solo si las dos fechas son válidas) y `priceCents`. Ignora las
 * propiedades desconocidas (el colegio nunca se lee del cuerpo).
 */
export function parseCreateDiningCalendarRequest(body: unknown): ParseCreateDiningCalendarResult {
  const source = isRecord(body) ? body : {};
  const details: FieldError[] = [];

  const name = parseDiningName(source.name, details);
  const startDate = parseIsoDateField(source.startDate, 'startDate', details);
  const endDate = parseIsoDateField(source.endDate, 'endDate', details);
  if (startDate !== undefined && endDate !== undefined) {
    details.push(...periodErrors(startDate, endDate));
  }
  const priceCents = parsePriceCents(source.priceCents, details);

  if (
    details.length > 0 ||
    name === undefined ||
    startDate === undefined ||
    endDate === undefined ||
    priceCents === undefined
  ) {
    return { success: false, details };
  }
  return { success: true, data: { name, startDate, endDate, priceCents } };
}
