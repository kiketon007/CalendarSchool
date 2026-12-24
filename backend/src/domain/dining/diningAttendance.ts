import type { StudentMealType } from '../student/student.js';
import type { IsoDate } from '../time/isoDate.js';
import type { DiningDayStatus } from './diningDayStatus.js';

/** Alumno de la lista de un día: con comedor en la clase o con fila ya guardada en esa lista. */
export interface AttendanceStudent {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  /**
   * Tipo de comida de la ficha con su nombre y su color de hoy, o `null` (US-COMEDOR-9). Se muestra también
   * sin comedor, porque el tipo se conserva. Relacionado con un alumno es un dato sensible: nunca va al log.
   */
  readonly mealType: StudentMealType | null;
  readonly attended: boolean;
  /** No tenía comedor cuando entró en la lista del día. */
  readonly added: boolean;
}

/** Alumno de la clase sin comedor que aún no está en la lista: se puede añadir. */
export interface AddableStudent {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  /** El mismo tipo que tendrá al añadirlo a la lista (dato sensible). */
  readonly mealType: StudentMealType | null;
}

export interface NamedReference {
  readonly id: string;
  readonly name: string;
}

/** Panel para pasar lista de una clase en un día. Con el día no abierto, las dos listas van vacías. */
export interface DiningAttendancePanel {
  readonly date: IsoDate;
  readonly status: DiningDayStatus;
  readonly class: NamedReference;
  readonly course: NamedReference;
  readonly listSaved: boolean;
  readonly savedAt: Date | null;
  readonly students: readonly AttendanceStudent[];
  readonly addableStudents: readonly AddableStudent[];
}

/** Un alumno cuya asistencia se escribe: se crea o se actualiza su fila. */
export interface AttendanceChange {
  readonly studentId: string;
  readonly attended: boolean;
  /**
   * Tipo de comida que se asigna a la ficha de un alumno **añadido** (US-COMEDOR-19), en la misma transacción
   * que la lista. Ausente, la ficha no cambia. Dato sensible: nunca va al log.
   */
  readonly mealTypeId?: string;
}

/** Lo que cambia un guardado: solo los alumnos tocados y los «añadidos» que se quitan. */
export interface AttendanceSave {
  readonly changes: readonly AttendanceChange[];
  readonly removals: readonly string[];
}
