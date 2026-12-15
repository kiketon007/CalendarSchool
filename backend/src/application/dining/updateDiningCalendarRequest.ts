import { isRecord } from '../courses/courseFields.js';
import type { IsoDate } from '../../domain/time/isoDate.js';
import type { FieldError } from '../validationError.js';
import { parseDiningName, parseIsoDateField } from './diningFields.js';

/** Cambios ya validados de un calendario del comedor: solo los campos que llegaron en el cuerpo. */
export interface UpdateDiningCalendarData {
  name?: string;
  startDate?: IsoDate;
  endDate?: IsoDate;
}

export type ParseUpdateDiningCalendarResult =
  { success: true; data: UpdateDiningCalendarData } | { success: false; details: FieldError[] };

/**
 * Valida el cuerpo de `PATCH /api/dining/calendars/{id}`: al menos uno de `name`, `startDate` y `endDate`
 * (sin ninguno, `REQUIRED` en `name`), y los que lleva con las reglas del alta. Un campo con `undefined` cuenta como
 * enviado y falla con `REQUIRED`. El periodo resultante lo comprueba el caso de uso, que conoce el calendario.
 */
export function parseUpdateDiningCalendarRequest(body: unknown): ParseUpdateDiningCalendarResult {
  const source = isRecord(body) ? body : {};
  const details: FieldError[] = [];
  const data: UpdateDiningCalendarData = {};

  const sent = (['name', 'startDate', 'endDate'] as const).filter((key) => key in source);
  if (sent.length === 0) {
    return { success: false, details: [{ field: 'name', code: 'REQUIRED' }] };
  }

  if (sent.includes('name')) {
    const name = parseDiningName(source.name, details);
    if (name !== undefined) {
      data.name = name;
    }
  }
  if (sent.includes('startDate')) {
    const startDate = parseIsoDateField(source.startDate, 'startDate', details);
    if (startDate !== undefined) {
      data.startDate = startDate;
    }
  }
  if (sent.includes('endDate')) {
    const endDate = parseIsoDateField(source.endDate, 'endDate', details);
    if (endDate !== undefined) {
      data.endDate = endDate;
    }
  }

  return details.length > 0 ? { success: false, details } : { success: true, data };
}
