import type { SubjectColor } from '../subject/subject.js';

/**
 * Tipo de comida que ofrece un colegio (US-CONFIG-MEALS). Es un catálogo del colegio, no un dato de un
 * alumno: mientras no se enlace con ninguno, su nombre no es un dato personal.
 */
export interface MealType {
  /** UUIDv7. */
  readonly id: string;
  /** Nombre ya limpio (NFC, sin espacios en los extremos y con los interiores colapsados). */
  readonly name: string;
  /**
   * Color del tipo (US-CONFIG-MEALS_b): una clave de la paleta de las asignaturas, `SubjectColor`. A diferencia
   * de ellas, es único en el colegio (índice único), así que un colegio tiene como mucho 12 tipos.
   */
  readonly color: SubjectColor;
  /**
   * Si es el tipo predeterminado del colegio (US-CONFIG-MEALS_e): como mucho uno lo es. Solo es una propuesta del
   * formulario del alumno y de pasar lista; cambiarlo no toca el tipo de ningún alumno.
   */
  readonly isDefault: boolean;
  readonly createdAt: Date;
}
