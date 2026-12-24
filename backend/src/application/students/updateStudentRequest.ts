import {
  parseStudentBody,
  type ParseStudentBodyResult,
  type StudentBody,
} from './createStudentRequest.js';

/**
 * Estado final de un alumno ya validado: los mismos campos que el alta, con textos limpios. Sin comedor, un
 * tipo de comida ausente (`undefined`) significa «conservar el guardado»; `null` lo quita.
 */
export type UpdateStudentInput = StudentBody;

export type ParseUpdateStudentResult = ParseStudentBodyResult;

/**
 * Valida y limpia el cuerpo de `PUT /api/students/{id}` (US17). Es el **estado final** del alumno, con
 * las mismas reglas que el alta (mismos códigos, mismo orden de errores: `firstName`, `lastName`,
 * `courseId`, `classId`, `cafeteria`, `scholarship`, `mealTypeId` y `observations`), así que se reutiliza su
 * validación entera. A diferencia de la edición de un profesor, lo que falta o es `null` (`classId`,
 * `observations`) deja el campo vacío: no hay un «no tocar». La excepción es el tipo de comida de un alumno sin
 * comedor, que al faltar se conserva (US-CONFIG-MEALS_d); con comedor es obligatorio.
 */
export function parseUpdateStudentRequest(body: unknown): ParseUpdateStudentResult {
  return parseStudentBody(body);
}
