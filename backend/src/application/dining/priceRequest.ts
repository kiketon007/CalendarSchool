import { isRecord } from '../courses/courseFields.js';
import type { FieldError } from '../validationError.js';
import { parsePriceCents } from './diningFields.js';

export type ParsePriceResult =
  { success: true; data: number } | { success: false; details: FieldError[] };

/** Valida el cuerpo de `PUT /api/dining/calendars/{id}/price`: `priceCents`, un entero de 0 a 9999. */
export function parsePriceRequest(body: unknown): ParsePriceResult {
  const details: FieldError[] = [];
  const priceCents = parsePriceCents(isRecord(body) ? body.priceCents : undefined, details);
  return priceCents === undefined || details.length > 0
    ? { success: false, details }
    : { success: true, data: priceCents };
}
