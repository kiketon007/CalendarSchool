import type { IsoDate } from '../time/isoDate.js';
import type { DiningDayStatus } from './diningDayStatus.js';

/** Alumno de la lista de un día: con comedor en la clase o con fila ya guardada en esa lista. */
export interface AttendanceStudent {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  /** Cierto solo si hoy tiene comedor y beca. */
  readonly scholarship: boolean;
  readonly attended: boolean;
  /** No tenía comedor cuando entró en la lista del día. */
  readonly added: boolean;
}

/** Alumno de la clase sin comedor que aún no está en la lista: se puede añadir. */
export interface AddableStudent {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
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
}

/** Lo que cambia un guardado: solo los alumnos tocados y los «añadidos» que se quitan. */
export interface AttendanceSave {
  readonly changes: readonly AttendanceChange[];
  readonly removals: readonly string[];
}
