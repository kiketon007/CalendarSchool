/**
 * Tipo de comida que ofrece un colegio (US-CONFIG-MEALS). Es un catálogo del colegio, no un dato de un
 * alumno: mientras no se enlace con ninguno, su nombre no es un dato personal.
 */
export interface MealType {
  /** UUIDv7. */
  readonly id: string;
  /** Nombre ya limpio (NFC, sin espacios en los extremos y con los interiores colapsados). */
  readonly name: string;
  readonly createdAt: Date;
}
