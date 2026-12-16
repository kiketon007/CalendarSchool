import type { ReportClass, ReportList } from '../../domain/dining/diningReport.js';
import type {
  DiningReportData,
  DiningReportRepository,
} from '../../domain/dining/diningReportRepository.js';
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

/**
 * Lectura del informe del comedor en PostgreSQL. Los asistentes de cada lista se cuentan en la base de datos,
 * con un `GROUP BY` sobre el índice (`calendar_id`, `date`) y la clave primaria de `dining_attendances`: un
 * calendario completo son unas miles de filas agregadas y la aplicación nunca lee las asistencias una a una.
 * Cuenta también a los alumnos añadidos y a los ya borrados (la fila conserva su identificador).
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
      const [rows, classRows] = await Promise.all([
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
      return { lists, classes };
    });
  }
}
