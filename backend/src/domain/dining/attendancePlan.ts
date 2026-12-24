import type { AttendanceChange } from './diningAttendance.js';

/** Error de un guardado de la lista, con la posición del elemento del cuerpo que lo causa. */
export interface AttendanceIssue {
  readonly field: string;
  readonly code: 'NOT_FOUND' | 'NOT_ALLOWED' | 'DUPLICATE';
}

/** Fila de asistencia que se escribe: crea la del alumno o actualiza la suya. */
export interface AttendanceUpsert {
  readonly studentId: string;
  readonly attended: boolean;
  readonly added: boolean;
}

/** Tipo de comida que pasa a la ficha de un alumno añadido, con la posición de su cambio en el cuerpo. */
export interface MealTypeUpdate {
  readonly changeIndex: number;
  readonly studentId: string;
  readonly mealTypeId: string;
}

export type AttendancePlan =
  | {
      readonly success: true;
      readonly upserts: AttendanceUpsert[];
      readonly removals: string[];
      readonly mealTypeUpdates: MealTypeUpdate[];
    }
  | { readonly success: false; readonly issues: AttendanceIssue[] };

export interface PlanAttendanceSaveInput {
  readonly changes: readonly AttendanceChange[];
  readonly removals: readonly string[];
  /** Alumnos que hoy están en la clase, con si tienen comedor. */
  readonly classStudents: ReadonlyMap<string, { readonly cafeteria: boolean }>;
  /** Filas que la lista ya tiene, con su marca de «añadido». */
  readonly rows: ReadonlyMap<string, { readonly added: boolean }>;
}

/**
 * Decide qué filas escribe un guardado y rechaza lo que no encaja. Un cambio es válido si el alumno está hoy
 * en la clase o ya tiene fila en la lista; una fila nueva de un alumno sin comedor queda «añadida» y una
 * existente conserva su marca. Solo se quitan filas «añadidas», y un alumno no puede cambiarse y quitarse a
 * la vez. Un `mealTypeId` solo se admite si la fila queda «añadida» (`NOT_ALLOWED` en
 * `changes[<i>].mealTypeId`, US-COMEDOR-19). Las posiciones de los errores son las del cuerpo
 * (`changes[<i>].studentId`, `removals[<i>]`).
 */
export function planAttendanceSave({
  changes,
  removals,
  classStudents,
  rows,
}: PlanAttendanceSaveInput): AttendancePlan {
  const issues: AttendanceIssue[] = [];
  const upserts: AttendanceUpsert[] = [];
  const mealTypeUpdates: MealTypeUpdate[] = [];
  const changed = new Set<string>();

  changes.forEach(({ studentId, attended, mealTypeId }, index) => {
    const row = rows.get(studentId);
    const member = classStudents.get(studentId);
    if (member === undefined && row === undefined) {
      issues.push({ field: `changes[${String(index)}].studentId`, code: 'NOT_FOUND' });
      return;
    }
    changed.add(studentId);
    const added = row?.added ?? !(member?.cafeteria ?? false);
    upserts.push({ studentId, attended, added });
    if (mealTypeId !== undefined) {
      if (added) {
        mealTypeUpdates.push({ changeIndex: index, studentId, mealTypeId });
      } else {
        issues.push({ field: `changes[${String(index)}].mealTypeId`, code: 'NOT_ALLOWED' });
      }
    }
  });

  removals.forEach((studentId, index) => {
    if (changed.has(studentId)) {
      issues.push({ field: `removals[${String(index)}]`, code: 'DUPLICATE' });
    } else if (rows.get(studentId)?.added !== true) {
      issues.push({ field: `removals[${String(index)}]`, code: 'NOT_ALLOWED' });
    }
  });

  return issues.length > 0
    ? { success: false, issues }
    : { success: true, upserts, removals: [...removals], mealTypeUpdates };
}
