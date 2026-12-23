import type { StudentMealType } from '../student/student.js';
import type { IsoDate } from '../time/isoDate.js';
import type { DiningCalendar } from './diningCalendar.js';
import { sortStudentsByName } from './diningClassList.js';
import { diningDaysBetween } from './diningReport.js';

/**
 * Estado de un día de comedor para una clase: con lista (`LISTED`), pasado y esperado sin lista (`NO_LIST`),
 * hoy o futuro sin lista (`PENDING`), o sin lista y con la clase todavía sin crear o ya borrada (`NOT_EXPECTED`).
 */
export type DiningClassMonthDayStatus = 'LISTED' | 'NO_LIST' | 'PENDING' | 'NOT_EXPECTED';

/** Una lista guardada de la clase, con sus nombres de entonces y los alumnos con `attended`. */
export interface ClassMonthList {
  readonly date: IsoDate;
  readonly className: string;
  readonly courseName: string;
  /** Los alumnos que asistieron, también los añadidos a mano y los de fichas ya borradas. */
  readonly studentIds: readonly string[];
}

/** La clase tal como existe hoy y el día (en Madrid) en que se creó. */
export interface ClassMonthCurrentClass {
  readonly name: string;
  readonly courseName: string;
  readonly createdOn: IsoDate;
}

/** La ficha de un alumno tal como consta hoy (sensible: `mealType`). */
export interface ClassMonthStudentRecord {
  readonly studentId: string;
  readonly lastName: string;
  readonly firstName: string;
  readonly mealType: StudentMealType | null;
}

/** Lo que el puerto lee de la base de datos para la asistencia de una clase en un rango. */
export interface ClassMonthData {
  /** La clase del colegio, o `null` si ya no existe (o no es del colegio). */
  readonly currentClass: ClassMonthCurrentClass | null;
  /** Las listas de la clase en el rango y el calendario. */
  readonly lists: readonly ClassMonthList[];
  /** Las fichas de los alumnos de esas listas; falta la de los borrados. */
  readonly students: readonly ClassMonthStudentRecord[];
}

export interface BuildDiningClassMonthInput extends ClassMonthData {
  readonly calendar: Pick<DiningCalendar, 'startDate' | 'endDate' | 'closedDays'>;
  readonly from: IsoDate;
  readonly to: IsoDate;
  readonly today: IsoDate;
}

export interface DiningClassMonthDay {
  readonly date: IsoDate;
  readonly status: DiningClassMonthDayStatus;
  readonly attendees: number;
}

/** Un alumno del mes; con `deleted` los tres datos de la ficha son nulos. */
export interface DiningClassMonthStudent {
  readonly studentId: string;
  readonly deleted: boolean;
  readonly lastName: string | null;
  readonly firstName: string | null;
  readonly mealType: StudentMealType | null;
  readonly attendedDates: readonly IsoDate[];
}

export interface DiningClassMonth {
  readonly from: IsoDate;
  readonly to: IsoDate;
  readonly className: string;
  readonly courseName: string;
  readonly attendees: number;
  readonly days: readonly DiningClassMonthDay[];
  readonly students: readonly DiningClassMonthStudent[];
}

/**
 * Construye la asistencia de una clase en un rango (un mes recortado al periodo). Un día de comedor es uno
 * laborable del periodo que no está marcado sin comedor (`diningDaysBetween`, el mismo del informe). Un día con
 * lista es `LISTED`; sin ella, `NOT_EXPECTED` si la clase aún no existía o ya no existe, y si no `PENDING`
 * desde hoy y `NO_LIST` antes: la misma regla de «clase esperada» del informe. Los nombres son los de la lista
 * más reciente o, sin listas, los actuales. Cada alumno lleva las fechas de sus listas y su ficha de hoy, o sale
 * borrado si ya no existe; el orden es el de la lista de una clase en un día.
 */
export function buildDiningClassMonth({
  calendar,
  from,
  to,
  today,
  currentClass,
  lists,
  students,
}: BuildDiningClassMonthInput): DiningClassMonth {
  const listsByDate = new Map(lists.map((entry) => [entry.date, entry]));

  const days: DiningClassMonthDay[] = diningDaysBetween(calendar, from, to).map((date) => {
    const entry = listsByDate.get(date);
    if (entry !== undefined) {
      return { date, status: 'LISTED', attendees: entry.studentIds.length };
    }
    if (currentClass === null || currentClass.createdOn > date) {
      return { date, status: 'NOT_EXPECTED', attendees: 0 };
    }
    return { date, status: date >= today ? 'PENDING' : 'NO_LIST', attendees: 0 };
  });

  const datesByStudent = new Map<string, IsoDate[]>();
  for (const entry of [...lists].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    for (const studentId of entry.studentIds) {
      datesByStudent.set(studentId, [...(datesByStudent.get(studentId) ?? []), entry.date]);
    }
  }
  const recordById = new Map(students.map((student) => [student.studentId, student]));
  const sorted = sortStudentsByName(
    [...datesByStudent.keys()].map((studentId) => ({
      studentId,
      record: recordById.get(studentId) ?? null,
    })),
  );

  const latest = [...lists].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0];
  return {
    from,
    to,
    className: latest?.className ?? currentClass?.name ?? '',
    courseName: latest?.courseName ?? currentClass?.courseName ?? '',
    attendees: days.reduce((sum, day) => sum + day.attendees, 0),
    days,
    students: sorted.map(({ studentId, record }) => ({
      studentId,
      deleted: record === null,
      lastName: record?.lastName ?? null,
      firstName: record?.firstName ?? null,
      mealType: record?.mealType ?? null,
      attendedDates: datesByStudent.get(studentId) ?? [],
    })),
  };
}
