import type { IsoDate } from '../time/isoDate.js';

/**
 * Los datos de la ficha de un alumno tal como constan hoy (sensibles: `foodType`, el nombre del tipo de
 * comida del catálogo, y `observations`).
 */
export interface ClassListStudentRecord {
  readonly lastName: string;
  readonly firstName: string;
  readonly foodType: string | null;
  readonly observations: string | null;
  readonly scholarship: boolean | null;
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

/** Un alumno de la lista; con `deleted` los cinco datos de la ficha son nulos. */
export interface DiningClassListStudent {
  readonly studentId: string;
  readonly deleted: boolean;
  readonly lastName: string | null;
  readonly firstName: string | null;
  readonly foodType: string | null;
  readonly observations: string | null;
  readonly scholarship: boolean | null;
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
      foodType: null,
      observations: null,
      scholarship: null,
      added,
    };
  }
  return { studentId, deleted: false, ...record, added };
}

/**
 * Ordena los asistentes de una lista para mostrarlos: por apellidos y después por nombre con la comparación
 * del castellano, y los alumnos cuya ficha ya no existe al final, por identificador para que el orden sea
 * estable. No modifica la entrada.
 */
export function sortClassListStudents(
  attendees: readonly ClassListAttendee[],
): DiningClassListStudent[] {
  const existing = attendees
    .filter((attendee) => attendee.record !== null)
    .sort(
      (a, b) =>
        collator.compare(a.record?.lastName ?? '', b.record?.lastName ?? '') ||
        collator.compare(a.record?.firstName ?? '', b.record?.firstName ?? ''),
    );
  const deleted = attendees
    .filter((attendee) => attendee.record === null)
    .sort((a, b) => (a.studentId < b.studentId ? -1 : a.studentId > b.studentId ? 1 : 0));
  return [...existing, ...deleted].map(toStudent);
}
