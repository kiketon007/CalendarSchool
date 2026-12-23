import type { StudentMealType } from '../student/student.js';
import type { IsoDate } from '../time/isoDate.js';

/**
 * Los datos de la ficha de un alumno tal como constan hoy (sensibles: `mealType`, su tipo de comida del
 * catálogo con el color, y `observations`). La beca no se lee (US-COMEDOR-12).
 */
export interface ClassListStudentRecord {
  readonly lastName: string;
  readonly firstName: string;
  readonly mealType: StudentMealType | null;
  readonly observations: string | null;
}

/** Una asistencia de la lista, con la ficha del alumno o `null` si ya no existe. */
export interface ClassListAttendee {
  readonly studentId: string;
  readonly added: boolean;
  readonly record: ClassListStudentRecord | null;
}

/** Lo que el puerto lee de una lista guardada: sus nombres de entonces y sus asistentes sin ordenar. */
export interface ClassListData {
  readonly className: string;
  readonly courseName: string;
  readonly attendees: readonly ClassListAttendee[];
}

/** Un alumno de la lista; con `deleted` los cuatro datos de la ficha son nulos. */
export interface DiningClassListStudent {
  readonly studentId: string;
  readonly deleted: boolean;
  readonly lastName: string | null;
  readonly firstName: string | null;
  readonly mealType: StudentMealType | null;
  readonly observations: string | null;
  readonly added: boolean;
}

export interface DiningClassList {
  readonly calendarId: string;
  readonly date: IsoDate;
  readonly classId: string;
  readonly className: string;
  readonly courseName: string;
  readonly attendees: number;
  readonly students: readonly DiningClassListStudent[];
}

const collator = new Intl.Collator('es', { numeric: true });

function toStudent(attendee: ClassListAttendee): DiningClassListStudent {
  const { studentId, added, record } = attendee;
  if (record === null) {
    return {
      studentId,
      deleted: true,
      lastName: null,
      firstName: null,
      mealType: null,
      observations: null,
      added,
    };
  }
  return { studentId, deleted: false, ...record, added };
}

/** Lo mínimo para ordenar alumnos: su identificador y, si existe, su ficha con el nombre. */
export interface SortableStudent {
  readonly studentId: string;
  readonly record: { readonly lastName: string; readonly firstName: string } | null;
}

/**
 * Ordena alumnos por apellidos y después por nombre con la comparación del castellano, y los cuya ficha ya no
 * existe al final, por identificador para que el orden sea estable. Lo comparten la lista de una clase en un
 * día y la asistencia de una clase en un mes. No modifica la entrada.
 */
export function sortStudentsByName<T extends SortableStudent>(students: readonly T[]): T[] {
  const existing = students
    .filter((student) => student.record !== null)
    .sort(
      (a, b) =>
        collator.compare(a.record?.lastName ?? '', b.record?.lastName ?? '') ||
        collator.compare(a.record?.firstName ?? '', b.record?.firstName ?? ''),
    );
  const deleted = students
    .filter((student) => student.record === null)
    .sort((a, b) => (a.studentId < b.studentId ? -1 : a.studentId > b.studentId ? 1 : 0));
  return [...existing, ...deleted];
}

/**
 * Ordena los asistentes de una lista para mostrarlos (`sortStudentsByName`) y los pasa a su forma de respuesta.
 * No modifica la entrada.
 */
export function sortClassListStudents(
  attendees: readonly ClassListAttendee[],
): DiningClassListStudent[] {
  return sortStudentsByName(attendees).map(toStudent);
}
