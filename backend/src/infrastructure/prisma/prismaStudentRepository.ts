import { MealTypeNotFound } from '../../domain/mealType/mealTypeErrors.js';
import type { SubjectColor } from '../../domain/subject/subject.js';
import type {
  NewStudent,
  Student,
  StudentChanges,
  StudentSummary,
  StudentUpdate,
} from '../../domain/student/student.js';
import { ClassNotFound, CourseNotFound } from '../../domain/student/studentErrors.js';
import type { StudentRepository } from '../../domain/student/studentRepository.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';

/** Lo que muestra el listado: el curso y la clase con su nombre; nunca los datos sensibles ni las fechas. */
const SUMMARY_FIELDS = {
  id: true,
  firstName: true,
  lastName: true,
  cafeteria: true,
  scholarship: true,
  course: { select: { id: true, name: true } },
  schoolClass: { select: { id: true, name: true } },
} as const;

/**
 * La ficha completa: el listado más los datos sensibles, que solo salen al leer o editar un alumno: el tipo
 * de comida (con el nombre y el color que tiene hoy en el catálogo) y las observaciones.
 */
const FULL_FIELDS = {
  ...SUMMARY_FIELDS,
  mealType: { select: { id: true, name: true, color: true } },
  observations: true,
} as const;

interface SummaryRow {
  id: string;
  firstName: string;
  lastName: string;
  cafeteria: boolean;
  scholarship: boolean | null;
  course: { id: string; name: string } | null;
  schoolClass: { id: string; name: string } | null;
}

function toSummary(row: SummaryRow): StudentSummary {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    course: row.course && { id: row.course.id, name: row.course.name },
    class: row.schoolClass && { id: row.schoolClass.id, name: row.schoolClass.name },
    cafeteria: row.cafeteria,
    scholarship: row.scholarship,
  };
}

interface FullRow extends SummaryRow {
  mealType: { id: string; name: string; color: SubjectColor } | null;
  observations: string | null;
}

function toStudent(row: FullRow): Student {
  return {
    ...toSummary(row),
    mealType: row.mealType && {
      id: row.mealType.id,
      name: row.mealType.name,
      color: row.mealType.color,
    },
    observations: row.observations,
  };
}

/**
 * Comprueba que el tipo de comida es del colegio (US-CONFIG-MEALS_c). No hace falta bloquearlo: los tipos no
 * se pueden borrar y la clave ajena `RESTRICT` lo impediría. Se filtra por colegio: lo ajeno no existe.
 */
async function assertMealTypeOfSchool(
  transaction: Pick<PrismaClient, 'mealType'>,
  schoolId: string,
  mealTypeId: string,
): Promise<void> {
  const mealType = await transaction.mealType.findFirst({
    where: { id: mealTypeId, schoolId },
    select: { id: true },
  });
  if (mealType === null) {
    throw new MealTypeNotFound();
  }
}

/** Alumnos en PostgreSQL. */
export class PrismaStudentRepository implements StudentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(
    schoolId: string,
    student: NewStudent,
    courseId: string,
    classId: string | null,
  ): Promise<Student> {
    return translateDatabaseErrors(() =>
      this.prisma.$transaction(async (transaction): Promise<Student> => {
        // Bloqueo compartido del curso: el borrado y la edición del curso lo toman en exclusivo (`FOR
        // UPDATE`), así que esperan a que termine el alta y esta no puede ver una clase que desaparece
        // justo después. Dos altas en el mismo curso no se bloquean entre sí. Se filtra por colegio: un
        // curso ajeno no existe.
        const locked = await transaction.$queryRaw<{ id: string }[]>`
          SELECT id FROM courses WHERE id = ${courseId}::uuid AND school_id = ${schoolId}::uuid FOR SHARE`;
        if (locked.length === 0) {
          throw new CourseNotFound();
        }
        if (classId !== null) {
          const schoolClass = await transaction.schoolClass.findFirst({
            where: { id: classId, courseId },
            select: { id: true },
          });
          if (schoolClass === null) {
            throw new ClassNotFound();
          }
        }
        // El tipo de comida, si se indica, debe ser del colegio, con o sin comedor (US-CONFIG-MEALS_d).
        if (student.mealTypeId !== null) {
          await assertMealTypeOfSchool(transaction, schoolId, student.mealTypeId);
        }

        const stored = await transaction.student.create({
          data: {
            ...student,
            schoolId,
            courseId,
            classId,
          },
          select: FULL_FIELDS,
        });
        // La respuesta sale de lo guardado, no de lo recibido.
        return toStudent(stored);
      }),
    );
  }

  async update(
    schoolId: string,
    studentId: string,
    changes: StudentChanges,
    courseId: string,
    classId: string | null,
  ): Promise<StudentUpdate | null> {
    return translateDatabaseErrors(() =>
      this.prisma.$transaction(async (transaction): Promise<StudentUpdate | null> => {
        // Primero el curso, en modo compartido, y después el alumno: es el orden del borrado y de la
        // edición del curso (toman el curso `FOR UPDATE` y luego escriben a sus alumnos), así que no hay
        // ciclo de bloqueos y esas operaciones esperan a que termine esta. Con el curso bloqueado, ni él
        // ni sus clases pueden desaparecer antes del `UPDATE`. Se filtra por colegio: lo ajeno no existe.
        const course = await transaction.$queryRaw<{ id: string }[]>`
          SELECT id FROM courses WHERE id = ${courseId}::uuid AND school_id = ${schoolId}::uuid FOR SHARE`;
        const locked = await transaction.$queryRaw<{ id: string }[]>`
          SELECT id FROM students WHERE id = ${studentId}::uuid AND school_id = ${schoolId}::uuid FOR UPDATE`;
        // Un alumno que no existe es un `404` aunque el curso tampoco exista.
        if (locked.length === 0) {
          return null;
        }
        if (course.length === 0) {
          throw new CourseNotFound();
        }
        if (classId !== null) {
          const schoolClass = await transaction.schoolClass.findFirst({
            where: { id: classId, courseId },
            select: { id: true },
          });
          if (schoolClass === null) {
            throw new ClassNotFound();
          }
        }
        if (changes.mealTypeId !== null && changes.mealTypeId !== undefined) {
          await assertMealTypeOfSchool(transaction, schoolId, changes.mealTypeId);
        }

        const previous = await transaction.student.findUniqueOrThrow({
          where: { id: studentId },
          select: FULL_FIELDS,
        });
        // Sin comedor, la beca guardada se conserva (US-COMEDOR-2): no se escribe. El tipo de comida se
        // escribe siempre que llegue (un identificador o `null`); ausente, se conserva el guardado.
        const { scholarship, mealTypeId, ...common } = changes;
        const stored = await transaction.student.update({
          where: { id: studentId },
          data: {
            ...common,
            ...(changes.cafeteria ? { scholarship } : {}),
            ...(mealTypeId === undefined ? {} : { mealTypeId }),
            courseId,
            classId,
          },
          select: FULL_FIELDS,
        });
        // El resultado sale de lo guardado, no de lo recibido.
        return { before: toStudent(previous), after: toStudent(stored) };
      }),
    );
  }

  async findById(schoolId: string, studentId: string): Promise<Student | null> {
    const row = await translateDatabaseErrors(() =>
      this.prisma.student.findFirst({ where: { id: studentId, schoolId }, select: FULL_FIELDS }),
    );
    return row && toStudent(row);
  }

  async delete(schoolId: string, studentId: string): Promise<boolean> {
    return translateDatabaseErrors(() =>
      this.prisma.$transaction(async (transaction): Promise<boolean> => {
        // Mismo bloqueo que la edición: un `PUT` o un segundo borrado del mismo alumno esperan y, si el
        // borrado confirma primero, no encuentran la fila. Se filtra por colegio: un alumno ajeno no
        // existe. Solo se bloquea al alumno, no su curso: el borrado del curso toma el curso y después
        // las filas de sus alumnos, y este no necesita el curso, así que no puede formar un ciclo con él.
        // `$queryRaw` porque hace falta saber si la fila existe.
        const locked = await transaction.$queryRaw<{ id: string }[]>`
          SELECT id FROM students WHERE id = ${studentId}::uuid AND school_id = ${schoolId}::uuid FOR UPDATE`;
        if (locked.length === 0) {
          return false;
        }

        // No se lee nada del alumno: sus datos sensibles no hacen falta para borrarlo. El alumno no tiene
        // tablas hijas, así que no hay nada más que borrar ni que liberar.
        await transaction.student.delete({ where: { id: studentId } });
        return true;
      }),
    );
  }

  async listBySchool(schoolId: string): Promise<StudentSummary[]> {
    const rows = await translateDatabaseErrors(() =>
      this.prisma.student.findMany({ where: { schoolId }, select: SUMMARY_FIELDS }),
    );
    return rows.map(toSummary);
  }
}
