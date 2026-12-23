import type { ClassMonthData } from '../../domain/dining/diningClassMonth.js';
import type { DiningClassMonthRepository } from '../../domain/dining/diningClassMonthRepository.js';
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

/**
 * Lectura de la asistencia de una clase en un rango (US-COMEDOR-13) en PostgreSQL, en tres lecturas indexadas
 * y sin migración: la clase actual con su curso (en paralelo con las listas de la clase en el calendario y el
 * rango, por el índice único colegio, clase y día, con sus asistencias `attended`), y después las fichas de
 * esos alumnos por `id` y colegio. `dining_attendance_lists.class_id` y `dining_attendances.student_id` no
 * tienen clave ajena, así que una clase o un alumno borrados conservan su historial; un alumno de otro colegio
 * con el mismo identificador tampoco devuelve datos. Son datos sensibles: nunca se registran.
 */
export class PrismaDiningClassMonthRepository implements DiningClassMonthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getData(
    schoolId: string,
    calendarId: string,
    classId: string,
    from: IsoDate,
    to: IsoDate,
  ): Promise<ClassMonthData> {
    return translateDatabaseErrors(async () => {
      const [schoolClass, lists] = await Promise.all([
        this.prisma.schoolClass.findFirst({
          where: { id: classId, course: { schoolId } },
          select: { name: true, createdAt: true, course: { select: { name: true } } },
        }),
        this.prisma.diningAttendanceList.findMany({
          where: { schoolId, calendarId, classId, date: { gte: toDate(from), lte: toDate(to) } },
          select: {
            date: true,
            className: true,
            courseName: true,
            attendances: { where: { attended: true }, select: { studentId: true } },
          },
        }),
      ]);

      const studentIds = [
        ...new Set(lists.flatMap((list) => list.attendances.map(({ studentId }) => studentId))),
      ];
      const students =
        studentIds.length === 0
          ? []
          : await this.prisma.student.findMany({
              where: { schoolId, id: { in: studentIds } },
              select: {
                id: true,
                lastName: true,
                firstName: true,
                mealType: { select: { id: true, name: true, color: true } },
              },
            });

      return {
        currentClass:
          schoolClass === null
            ? null
            : {
                name: schoolClass.name,
                courseName: schoolClass.course.name,
                createdOn: madridDay.format(schoolClass.createdAt),
              },
        lists: lists.map((list) => ({
          date: toIsoDate(list.date),
          className: list.className,
          courseName: list.courseName,
          studentIds: list.attendances.map(({ studentId }) => studentId),
        })),
        students: students.map((student) => ({
          studentId: student.id,
          lastName: student.lastName,
          firstName: student.firstName,
          mealType: student.mealType,
        })),
      };
    });
  }
}
