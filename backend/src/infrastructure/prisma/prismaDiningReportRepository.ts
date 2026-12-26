import type { DaySheetCount } from '../../domain/dining/diningDaySheet.js';
import type {
  ReportClass,
  ReportList,
  ReportMealTypeCount,
} from '../../domain/dining/diningReport.js';
import type {
  DiningReportData,
  DiningReportRepository,
} from '../../domain/dining/diningReportRepository.js';
import type { SubjectColor } from '../../domain/subject/subject.js';
import type { IsoDate } from '../../domain/time/isoDate.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';

/** Una fecha `DATE` de Prisma (medianoche UTC) como `AAAA-MM-DD`: solo con los getters UTC. */
function toIsoDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

function toDate(date: IsoDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

/** El día de calendario de un instante en Madrid (`en-CA` escribe `AAAA-MM-DD`). */
const madridDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

interface ListRow {
  date: Date;
  class_id: string;
  class_name: string;
  course_name: string;
  attendees: number;
}

interface ClassMealTypeRow {
  class_id: string;
  meal_type_id: string | null;
  attendees: number;
}

interface MealTypeRow {
  id: string | null;
  name: string | null;
  color: SubjectColor | null;
  attendees: number;
}

/**
 * Lectura del informe del comedor en PostgreSQL. Los asistentes de cada lista se cuentan en la base de datos,
 * con un `GROUP BY` sobre el índice (`calendar_id`, `date`) y la clave primaria de `dining_attendances`: un
 * calendario completo son unas miles de filas agregadas y la aplicación nunca lee las asistencias una a una.
 * Cuenta también a los alumnos añadidos y a los ya borrados (la fila conserva su identificador).
 *
 * Si el rango es un único día, una segunda consulta agregada cuenta esas mismas asistencias por el tipo de
 * comida de la ficha de hoy (US-COMEDOR-11): una ficha borrada, de otro colegio o sin tipo cae en el grupo sin
 * tipo, así que la suma de los grupos es siempre la de los asistentes del día.
 */
export class PrismaDiningReportRepository implements DiningReportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getData(
    schoolId: string,
    calendarId: string,
    from: IsoDate,
    to: IsoDate,
  ): Promise<DiningReportData> {
    return translateDatabaseErrors(async () => {
      const [rows, classRows, mealTypeRows] = await Promise.all([
        this.prisma.$queryRaw<ListRow[]>`
          SELECT l.date, l.class_id, l.class_name, l.course_name,
                 COALESCE(count(a.student_id) FILTER (WHERE a.attended), 0)::int AS attendees
          FROM dining_attendance_lists l
          LEFT JOIN dining_attendances a ON a.list_id = l.id
          WHERE l.school_id = ${schoolId}::uuid
            AND l.calendar_id = ${calendarId}::uuid
            AND l.date BETWEEN ${toDate(from)}::date AND ${toDate(to)}::date
          GROUP BY l.id`,
        this.prisma.schoolClass.findMany({
          where: { course: { schoolId } },
          select: { id: true, name: true, createdAt: true, course: { select: { name: true } } },
        }),
        from === to ? this.countByMealType(schoolId, calendarId, from) : Promise.resolve(null),
      ]);

      const lists: ReportList[] = rows.map((row) => ({
        date: toIsoDate(row.date),
        classId: row.class_id,
        className: row.class_name,
        courseName: row.course_name,
        attendees: row.attendees,
      }));
      const classes: ReportClass[] = classRows.map((schoolClass) => ({
        id: schoolClass.id,
        name: schoolClass.name,
        courseName: schoolClass.course.name,
        createdOn: madridDay.format(schoolClass.createdAt),
      }));
      const mealTypes: ReportMealTypeCount[] | null =
        mealTypeRows === null
          ? null
          : mealTypeRows.map((row) => ({
              mealType:
                row.id === null || row.name === null || row.color === null
                  ? null
                  : { id: row.id, name: row.name, color: row.color },
              attendees: row.attendees,
            }));
      return { lists, classes, mealTypes };
    });
  }

  /**
   * Los asistentes de un día por clase y tipo de comida, para la hoja de Google (US-COMEDOR-20). Es la consulta
   * de `countByMealType` agrupada también por clase: las mismas asistencias, el mismo cruce con la ficha de hoy
   * filtrado por el colegio de la lista, así que un alumno sin tipo, borrado o con un tipo ajeno cae en el grupo
   * nulo y la suma de todos los grupos es el total del día del informe (un test lo comprueba).
   */
  async getDayMealTypesByClass(
    schoolId: string,
    calendarId: string,
    day: IsoDate,
  ): Promise<readonly DaySheetCount[]> {
    const rows = await translateDatabaseErrors(
      () =>
        this.prisma.$queryRaw<ClassMealTypeRow[]>`
        SELECT l.class_id, mt.id AS meal_type_id, count(*)::int AS attendees
        FROM dining_attendance_lists l
        JOIN dining_attendances a ON a.list_id = l.id AND a.attended
        LEFT JOIN students s ON s.id = a.student_id AND s.school_id = l.school_id
        LEFT JOIN meal_types mt ON mt.id = s.meal_type_id AND mt.school_id = l.school_id
        WHERE l.school_id = ${schoolId}::uuid
          AND l.calendar_id = ${calendarId}::uuid
          AND l.date = ${toDate(day)}::date
        GROUP BY l.class_id, mt.id`,
    );
    return rows.map((row) => ({
      classId: row.class_id,
      mealTypeId: row.meal_type_id,
      attendees: row.attendees,
    }));
  }

  private countByMealType(
    schoolId: string,
    calendarId: string,
    day: IsoDate,
  ): Promise<MealTypeRow[]> {
    return this.prisma.$queryRaw<MealTypeRow[]>`
      SELECT mt.id, mt.name, mt.color::text AS color, count(*)::int AS attendees
      FROM dining_attendance_lists l
      JOIN dining_attendances a ON a.list_id = l.id AND a.attended
      LEFT JOIN students s ON s.id = a.student_id AND s.school_id = l.school_id
      LEFT JOIN meal_types mt ON mt.id = s.meal_type_id AND mt.school_id = l.school_id
      WHERE l.school_id = ${schoolId}::uuid
        AND l.calendar_id = ${calendarId}::uuid
        AND l.date = ${toDate(day)}::date
      GROUP BY mt.id, mt.name, mt.color`;
  }
}
