import type { ClassListData } from '../../domain/dining/diningClassList.js';
import type { DiningClassListRepository } from '../../domain/dining/diningClassListRepository.js';
import type { IsoDate } from '../../domain/time/isoDate.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';

function toDate(date: IsoDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

/**
 * Lectura de los alumnos que comieron en una clase un día (US-COMEDOR-6) en PostgreSQL, en dos lecturas
 * indexadas: la lista, por su índice único (colegio, clase y día) y el calendario, con sus asistencias
 * `attended`, y después las fichas de esos alumnos por `id` y colegio. `dining_attendances.student_id` no
 * tiene clave ajena, así que un alumno borrado conserva su fila y sale sin ficha; uno de otro colegio con el
 * mismo identificador tampoco devuelve datos. Son datos sensibles: nunca se registran.
 */
export class PrismaDiningClassListRepository implements DiningClassListRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findAttendees(
    schoolId: string,
    calendarId: string,
    classId: string,
    date: IsoDate,
  ): Promise<ClassListData | null> {
    return translateDatabaseErrors(async () => {
      const list = await this.prisma.diningAttendanceList.findFirst({
        where: { schoolId, calendarId, classId, date: toDate(date) },
        select: {
          className: true,
          courseName: true,
          attendances: {
            where: { attended: true },
            select: { studentId: true, added: true },
          },
        },
      });
      if (list === null) {
        return null;
      }

      const students = await this.prisma.student.findMany({
        where: { schoolId, id: { in: list.attendances.map((attendance) => attendance.studentId) } },
        select: {
          id: true,
          lastName: true,
          firstName: true,
          mealType: { select: { name: true } },
          observations: true,
          scholarship: true,
        },
      });
      const byId = new Map(students.map((student) => [student.id, student]));

      return {
        className: list.className,
        courseName: list.courseName,
        attendees: list.attendances.map(({ studentId, added }) => {
          const student = byId.get(studentId);
          return {
            studentId,
            added,
            record:
              student === undefined
                ? null
                : {
                    lastName: student.lastName,
                    firstName: student.firstName,
                    foodType: student.mealType?.name ?? null,
                    observations: student.observations,
                    scholarship: student.scholarship,
                  },
          };
        }),
      };
    });
  }
}
