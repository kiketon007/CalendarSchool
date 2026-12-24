import { z } from 'zod';
import type { AttendanceChange, AttendanceSave } from '../../domain/dining/diningAttendance.js';
import { isRecord } from '../courses/courseFields.js';
import type { FieldError } from '../validationError.js';

/** Máximo de alumnos que cambian, o que se quitan, en un guardado (una clase entera con margen). */
export const MAX_ATTENDANCE_ITEMS = 200;

const uuid = z.uuid();

export type ParseSaveAttendanceResult =
  { success: true; data: AttendanceSave } | { success: false; details: FieldError[] };

/** Un identificador de alumno: `REQUIRED` si falta, `INVALID_FORMAT` si no es un UUID. */
function studentId(value: unknown, field: string, details: FieldError[]): string | undefined {
  if (value === undefined || value === null) {
    details.push({ field, code: 'REQUIRED' });
    return undefined;
  }
  const parsed = uuid.safeParse(value);
  if (!parsed.success) {
    details.push({ field, code: 'INVALID_FORMAT' });
    return undefined;
  }
  return parsed.data;
}

/** Lee la lista `field` del cuerpo: opcional, de como mucho 200 elementos (`INVALID_LENGTH`) y una lista. */
function listOf(value: unknown, field: string, details: FieldError[]): unknown[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    details.push({ field, code: 'INVALID_FORMAT' });
    return [];
  }
  if (value.length > MAX_ATTENDANCE_ITEMS) {
    details.push({ field, code: 'INVALID_LENGTH' });
    return [];
  }
  return value as unknown[];
}

/**
 * Valida el cuerpo de `PUT /api/dining/attendance/classes/{classId}/days/{date}`: `changes` (alumnos con su
 * `attended` y, solo para un alumno añadido, un `mealTypeId` opcional) y `removals` (alumnos añadidos que se
 * quitan), ambos opcionales, con como mucho 200 elementos, UUID válidos y sin repetidos (`DUPLICATE` en el
 * segundo). Que el alumno sea de la clase y que el tipo sea del colegio lo comprueba el repositorio, bajo el
 * bloqueo.
 */
export function parseSaveAttendanceRequest(body: unknown): ParseSaveAttendanceResult {
  const source = isRecord(body) ? body : {};
  const details: FieldError[] = [];
  const changes: AttendanceChange[] = [];
  const removals: string[] = [];

  const seenChanges = new Set<string>();
  listOf(source.changes, 'changes', details).forEach((raw, index) => {
    const prefix = `changes[${String(index)}]`;
    const item = isRecord(raw) ? raw : {};
    const id = studentId(item.studentId, `${prefix}.studentId`, details);
    const { attended } = item;
    if (attended === undefined || attended === null) {
      details.push({ field: `${prefix}.attended`, code: 'REQUIRED' });
    } else if (typeof attended !== 'boolean') {
      details.push({ field: `${prefix}.attended`, code: 'INVALID_FORMAT' });
    }
    // El tipo de comida es opcional, pero si viene (incluso `null`) debe ser un UUID.
    let mealTypeId: string | undefined;
    if (item.mealTypeId !== undefined) {
      const parsedMealType = uuid.safeParse(item.mealTypeId);
      if (parsedMealType.success) {
        mealTypeId = parsedMealType.data;
      } else {
        details.push({ field: `${prefix}.mealTypeId`, code: 'INVALID_FORMAT' });
      }
    }
    if (id === undefined) {
      return;
    }
    if (seenChanges.has(id)) {
      details.push({ field: `${prefix}.studentId`, code: 'DUPLICATE' });
      return;
    }
    seenChanges.add(id);
    if (typeof attended === 'boolean') {
      changes.push({
        studentId: id,
        attended,
        ...(mealTypeId === undefined ? {} : { mealTypeId }),
      });
    }
  });

  const seenRemovals = new Set<string>();
  listOf(source.removals, 'removals', details).forEach((raw, index) => {
    const id = studentId(raw, `removals[${String(index)}]`, details);
    if (id === undefined) {
      return;
    }
    if (seenRemovals.has(id)) {
      details.push({ field: `removals[${String(index)}]`, code: 'DUPLICATE' });
      return;
    }
    seenRemovals.add(id);
    removals.push(id);
  });

  return details.length > 0
    ? { success: false, details }
    : { success: true, data: { changes, removals } };
}
