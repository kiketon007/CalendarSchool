import { SUBJECT_COLORS, type SubjectColor } from '../subject/subject.js';

/**
 * Máximo de tipos de comida de un colegio. El color de un tipo es único en el colegio y sale de la paleta de
 * las asignaturas (`SUBJECT_COLORS`), así que no puede haber más tipos que colores.
 */
export const MEAL_TYPE_LIMIT = SUBJECT_COLORS.length;

/**
 * El color que recibe un tipo de comida nuevo: el primero de la paleta, en su orden, que no usa ninguno de los
 * tipos del colegio, o `null` si los usan todos (el colegio ya tiene el máximo de tipos). No es el siguiente al
 * último usado: si un tipo cambió de color, se reutiliza el hueco.
 */
export function firstFreeMealTypeColor(usedColors: Iterable<SubjectColor>): SubjectColor | null {
  const used = new Set(usedColors);
  return SUBJECT_COLORS.find((color) => !used.has(color)) ?? null;
}
