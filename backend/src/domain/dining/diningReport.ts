import type { StudentMealType } from '../student/student.js';
import { addDays, isWeekend, type IsoDate } from '../time/isoDate.js';
import type { DiningCalendar } from './diningCalendar.js';
import { priceOn } from './diningRules.js';

/** Estado de un día de comedor en el informe. */
export type DiningReportDayStatus = 'PENDING' | 'NO_LIST' | 'INCOMPLETE' | 'COMPLETE';

/** Una lista guardada, con la clase y el curso tal como se llamaban el día en que se creó. */
export interface ReportList {
  readonly date: IsoDate;
  readonly classId: string;
  readonly className: string;
  readonly courseName: string;
  /** Asistentes con `attended` cierto, también los añadidos y los de alumnos ya borrados. */
  readonly attendees: number;
}

/** Una clase del colegio con su nombre actual y el día (en Madrid) en que se creó. */
export interface ReportClass {
  readonly id: string;
  readonly name: string;
  readonly courseName: string;
  readonly createdOn: IsoDate;
}

/** Los asistentes de un día con un tipo de comida (el de su ficha hoy), o sin tipo si `mealType` es `null`. */
export interface ReportMealTypeCount {
  readonly mealType: StudentMealType | null;
  readonly attendees: number;
}

export interface BuildDiningReportInput {
  readonly calendar: Pick<DiningCalendar, 'startDate' | 'endDate' | 'closedDays' | 'prices'>;
  readonly from: IsoDate;
  readonly to: IsoDate;
  readonly today: IsoDate;
  /** Las listas del calendario dentro del rango. */
  readonly lists: readonly ReportList[];
  /** Todas las clases del colegio. */
  readonly classes: readonly ReportClass[];
  /** Los asistentes por tipo de comida, solo si el rango es un único día; `null` en los demás. */
  readonly mealTypes: readonly ReportMealTypeCount[] | null;
}

export interface DiningReportDayClass {
  readonly classId: string;
  readonly className: string;
  readonly courseName: string;
  readonly listed: boolean;
  readonly attendees: number;
  readonly costCents: number;
}

export interface DiningReportDay {
  readonly date: IsoDate;
  readonly status: DiningReportDayStatus;
  readonly attendees: number;
  readonly priceCents: number;
  readonly costCents: number;
  /** El desglose por clase, solo si el rango es un único día. */
  readonly classes: readonly DiningReportDayClass[] | null;
  /**
   * Los asistentes por tipo de comida, solo si el rango es un único día: los tipos con asistentes por nombre y,
   * al final, los que no tienen tipo (US-COMEDOR-11).
   */
  readonly mealTypes: readonly ReportMealTypeCount[] | null;
}

export interface DiningReportClass {
  readonly classId: string;
  readonly className: string;
  readonly courseName: string;
  readonly attendees: number;
  readonly costCents: number;
}

export interface DiningReportTotals {
  readonly attendees: number;
  readonly costCents: number;
  readonly daysWithoutList: number;
  readonly incompleteDays: number;
  readonly pendingDays: number;
}

export interface DiningReport {
  readonly from: IsoDate;
  readonly to: IsoDate;
  readonly today: IsoDate;
  /** El rango incluye hoy: las cifras llegan «hasta hoy». */
  readonly upToToday: boolean;
  readonly days: readonly DiningReportDay[];
  readonly classes: readonly DiningReportClass[];
  readonly totals: DiningReportTotals;
}

const collator = new Intl.Collator('es', { numeric: true });

/**
 * Los días de comedor de un rango: los laborables del periodo del calendario que no están marcados sin comedor,
 * en orden. El rango se recorta al periodo. Los comparten el informe y la asistencia de una clase en un mes.
 */
export function diningDaysBetween(
  calendar: Pick<DiningCalendar, 'startDate' | 'endDate' | 'closedDays'>,
  from: IsoDate,
  to: IsoDate,
): IsoDate[] {
  const closed = new Set(calendar.closedDays);
  const first = from < calendar.startDate ? calendar.startDate : from;
  const last = to > calendar.endDate ? calendar.endDate : to;
  const days: IsoDate[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) {
    if (!isWeekend(date) && !closed.has(date)) {
      days.push(date);
    }
  }
  return days;
}

function byCourseAndClass(
  a: { courseName: string; className: string },
  b: { courseName: string; className: string },
): number {
  return collator.compare(a.courseName, b.courseName) || collator.compare(a.className, b.className);
}

/** Quita las filas sin asistentes y ordena por nombre en castellano (y `id`), con los que no tienen tipo al final. */
function sortedMealTypes(counts: readonly ReportMealTypeCount[]): ReportMealTypeCount[] {
  return counts
    .filter(({ attendees }) => attendees > 0)
    .sort((a, b) => {
      if (a.mealType === null || b.mealType === null) {
        return Number(a.mealType === null) - Number(b.mealType === null);
      }
      return (
        collator.compare(a.mealType.name, b.mealType.name) ||
        collator.compare(a.mealType.id, b.mealType.id)
      );
    });
}

interface Accumulated {
  classId: string;
  className: string;
  courseName: string;
  /** Fecha de la última lista cuyo nombre se usa; vacía si todavía no se ha visto ninguna. */
  namedOn: IsoDate;
  attendees: number;
  costCents: number;
}

/**
 * Construye el informe de recuentos y coste de un rango de un calendario. Un día de comedor es un día laborable
 * del periodo que no está marcado sin comedor. Un día pasado es `NO_LIST` sin ninguna lista, `INCOMPLETE` si
 * falta la de alguna clase esperada y `COMPLETE` si están todas; hoy y los días futuros son `PENDING` (hoy suma
 * lo que lleve). Se esperan las clases creadas ese día o antes y las que tienen lista ese día. El coste de un día
 * son sus asistentes por el precio de ese día, en céntimos, y la clase de cada asistencia es la de su lista, con
 * el nombre guardado en ella. Un rango de un día lleva además los asistentes por tipo de comida, que trae la
 * base de datos ya agregados.
 */
export function buildDiningReport({
  calendar,
  from,
  to,
  today,
  lists,
  classes,
  mealTypes,
}: BuildDiningReportInput): DiningReport {
  const singleDay = from === to;

  const listsByDay = new Map<IsoDate, ReportList[]>();
  for (const entry of lists) {
    listsByDay.set(entry.date, [...(listsByDay.get(entry.date) ?? []), entry]);
  }

  const days: DiningReportDay[] = [];
  const perClass = new Map<string, Accumulated>();

  const accumulate = (
    classId: string,
    className: string,
    courseName: string,
    namedOn: IsoDate,
    attendees: number,
    costCents: number,
  ) => {
    const current = perClass.get(classId);
    if (current === undefined) {
      perClass.set(classId, { classId, className, courseName, namedOn, attendees, costCents });
      return;
    }
    current.attendees += attendees;
    current.costCents += costCents;
    // Con listas, vale el nombre de la más reciente; el actual solo se usa mientras no haya ninguna.
    if (namedOn !== '' && namedOn >= current.namedOn) {
      current.className = className;
      current.courseName = courseName;
      current.namedOn = namedOn;
    }
  };

  for (const date of diningDaysBetween(calendar, from, to)) {
    const dayLists = listsByDay.get(date) ?? [];
    const priceCents = priceOn(calendar.prices, date) ?? 0;

    // Las clases esperadas: las creadas ese día o antes, con el nombre actual, y las que tienen lista, con el
    // guardado en ella.
    const expected = new Map<string, { className: string; courseName: string }>();
    for (const schoolClass of classes) {
      if (schoolClass.createdOn <= date) {
        expected.set(schoolClass.id, {
          className: schoolClass.name,
          courseName: schoolClass.courseName,
        });
      }
    }
    const listed = new Map<string, ReportList>();
    for (const entry of dayLists) {
      listed.set(entry.classId, entry);
      expected.set(entry.classId, { className: entry.className, courseName: entry.courseName });
    }

    const attendees = dayLists.reduce((sum, entry) => sum + entry.attendees, 0);
    let status: DiningReportDayStatus;
    if (date >= today) {
      status = 'PENDING';
    } else if (dayLists.length === 0) {
      status = 'NO_LIST';
    } else {
      status = [...expected.keys()].every((id) => listed.has(id)) ? 'COMPLETE' : 'INCOMPLETE';
    }

    const dayClasses: DiningReportDayClass[] = [];
    for (const [classId, { className, courseName }] of expected) {
      const entry = listed.get(classId);
      const classAttendees = entry?.attendees ?? 0;
      const costCents = classAttendees * priceCents;
      dayClasses.push({
        classId,
        className,
        courseName,
        listed: entry !== undefined,
        attendees: classAttendees,
        costCents,
      });
      accumulate(
        classId,
        className,
        courseName,
        entry === undefined ? '' : date,
        classAttendees,
        costCents,
      );
    }
    dayClasses.sort(byCourseAndClass);

    days.push({
      date,
      status,
      attendees,
      priceCents,
      costCents: attendees * priceCents,
      classes: singleDay ? dayClasses : null,
      mealTypes: singleDay ? sortedMealTypes(mealTypes ?? []) : null,
    });
  }

  const classRows: DiningReportClass[] = [...perClass.values()]
    .map(({ classId, className, courseName, attendees, costCents }) => ({
      classId,
      className,
      courseName,
      attendees,
      costCents,
    }))
    .sort(byCourseAndClass);

  const count = (status: DiningReportDayStatus) =>
    days.filter((day) => day.status === status).length;
  return {
    from,
    to,
    today,
    upToToday: from <= today && today <= to,
    days,
    classes: classRows,
    totals: {
      attendees: days.reduce((sum, day) => sum + day.attendees, 0),
      costCents: days.reduce((sum, day) => sum + day.costCents, 0),
      daysWithoutList: count('NO_LIST'),
      incompleteDays: count('INCOMPLETE'),
      pendingDays: count('PENDING'),
    },
  };
}
