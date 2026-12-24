import type { SubjectColor } from '../subject/subject.js';

/** Un curso o una clase de un alumno, con su nombre. */
export interface StudentReference {
  /** UUIDv7. */
  readonly id: string;
  readonly name: string;
}

/**
 * Tipo de comida de un alumno tal como está hoy en el catálogo del colegio (US-CONFIG-MEALS_c): el nombre y
 * el color se leen del tipo, así que un cambio de color se ve en la ficha sin tocarla. Relacionado con un
 * alumno es un dato sensible.
 */
export interface StudentMealType {
  /** UUIDv7 del tipo de comida. */
  readonly id: string;
  readonly name: string;
  /** Clave de la paleta compartida con las asignaturas (`SubjectColor`). */
  readonly color: SubjectColor;
}

/**
 * Alumno de un colegio tal como lo muestra el listado: sin los datos sensibles (tipo de comida y
 * observaciones), que nunca salen de la ficha ni van a los logs.
 */
export interface StudentSummary {
  /** UUIDv7. */
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  /** `null` si el curso del alumno se borró. */
  readonly course: StudentReference | null;
  /** `null` si el alumno no tiene clase, o se quitó su clase o se borró su curso. */
  readonly class: StudentReference | null;
  /** Si come en el comedor. */
  readonly cafeteria: boolean;
  /** Beca de comedor: `null` si no come en el comedor. */
  readonly scholarship: boolean | null;
}

/** Alumno con todos sus datos, incluidos los sensibles (solo la respuesta del alta los lleva). */
export interface Student extends StudentSummary {
  /** Tipo de comida del catálogo del colegio (dato sensible), o `null`. */
  readonly mealType: StudentMealType | null;
  /** Observaciones (dato sensible), o `null`. */
  readonly observations: string | null;
}

/** Alumno nuevo, con los textos ya limpios y su identificador. */
export interface NewStudent {
  /** UUIDv7. */
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly cafeteria: boolean;
  /** `null` si no come en el comedor; con comedor, siempre un booleano. */
  readonly scholarship: boolean | null;
  /**
   * Tipo de comida (dato sensible): el identificador de un tipo del catálogo del colegio, o `null` si no
   * se indicó, con o sin comedor (US-CONFIG-MEALS_d). Si es un identificador, el repositorio comprueba que es
   * del colegio.
   */
  readonly mealTypeId: string | null;
  readonly observations: string | null;
}

/**
 * Estado final de un alumno al editarlo, con los textos ya limpios (el identificador no cambia). Sin comedor,
 * un `mealTypeId` ausente (`undefined`) conserva el tipo guardado y `null` lo quita.
 */
export type StudentChanges = Omit<NewStudent, 'id' | 'mealTypeId'> & {
  readonly mealTypeId: string | null | undefined;
};

/** Resultado de editar un alumno: cómo estaba y cómo quedó, para saber qué campos cambiaron. */
export interface StudentUpdate {
  readonly before: Student;
  readonly after: Student;
}
