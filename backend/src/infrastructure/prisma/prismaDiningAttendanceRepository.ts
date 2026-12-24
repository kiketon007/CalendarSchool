import type {
  AddableStudent,
  AttendanceStudent,
  DiningAttendancePanel,
} from '../../domain/dining/diningAttendance.js';
import type { DiningAttendanceRepository } from '../../domain/dining/diningAttendanceRepository.js';
import { planAttendanceSave } from '../../domain/dining/attendancePlan.js';
import { diningDayStatus, type DiningDayStatus } from '../../domain/dining/diningDayStatus.js';
import {
  DiningAttendanceRejected,
  DiningClassNotFound,
  DiningDayNotOpen,
} from '../../domain/dining/diningErrors.js';
import type { IsoDate } from '../../domain/time/isoDate.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';

type Transaction = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];
type Reader = PrismaClient | Transaction;

const collator = new Intl.Collator('es', { numeric: true });

/** Una fecha `DATE` de Prisma (medianoche UTC) como `AAAA-MM-DD`: solo con los getters UTC. */
function toIsoDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

function toDate(date: IsoDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

interface ClassRef {
  id: string;
  name: string;
  course: { id: string; name: string };
}

/** Orden alfabético por apellidos y nombre con la comparación del castellano. */
function byName(
  a: { firstName: string; lastName: string },
  b: { firstName: string; lastName: string },
) {
  return collator.compare(a.lastName, b.lastName) || collator.compare(a.firstName, b.firstName);
}

/**
 * Listas de asistencia del comedor en PostgreSQL. Guardar es una transacción que bloquea en modo compartido el
 * calendario vigente (así dos guardados no se esperan entre sí, pero sí a cualquier escritura del calendario,
 * que lo toma `FOR UPDATE`), recalcula el estado del día, crea o sella la lista con un `INSERT … ON CONFLICT`
 * y escribe fila a fila solo los alumnos que llegan. Las filas no tienen clave ajena al alumno ni a la clase:
 * este repositorio es el único que las escribe y siempre comprueba antes, en la transacción, que el alumno es
 * de la clase del colegio.
 */
export class PrismaDiningAttendanceRepository implements DiningAttendanceRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly newId: () => string,
  ) {}

  async getPanel(
    schoolId: string,
    classId: string,
    date: IsoDate,
    today: IsoDate,
  ): Promise<DiningAttendancePanel> {
    return translateDatabaseErrors(async () => {
      const schoolClass = await this.findClass(this.prisma, schoolId, classId);
      return this.buildPanel(this.prisma, schoolId, schoolClass, date, today);
    });
  }

  async save({
    schoolId,
    classId,
    date,
    today,
    actorId,
    save,
  }: Parameters<DiningAttendanceRepository['save']>[0]): ReturnType<
    DiningAttendanceRepository['save']
  > {
    return translateDatabaseErrors(() =>
      this.prisma.$transaction(async (transaction) => {
        const schoolClass = await this.findClass(transaction, schoolId, classId);

        // El calendario vigente, bloqueado en modo compartido: una escritura del calendario (marcar el día
        // sin comedor, mover el periodo, archivar) espera a este guardado o ve ya su lista.
        const locked = await transaction.$queryRaw<{ id: string }[]>`
          SELECT id FROM dining_calendars
          WHERE school_id = ${schoolId}::uuid AND archived_at IS NULL
          FOR SHARE`;
        const [calendar] = locked;
        if (calendar === undefined) {
          throw new DiningDayNotOpen();
        }
        const status = await this.statusOf(transaction, schoolId, date, today);
        if (status !== 'OPEN') {
          throw new DiningDayNotOpen();
        }

        // La lista se crea o se sella: dos guardados simultáneos se serializan en esta fila.
        const [list] = await transaction.$queryRaw<{ id: string; created: boolean }[]>`
          INSERT INTO dining_attendance_lists
            (id, school_id, calendar_id, class_id, class_name, course_name, date, created_by, updated_by,
             created_at, updated_at)
          VALUES
            (${this.newId()}::uuid, ${schoolId}::uuid, ${calendar.id}::uuid, ${classId}::uuid,
             ${schoolClass.name}, ${schoolClass.course.name}, ${toDate(date)}::date, ${actorId}::uuid,
             ${actorId}::uuid, now(), now())
          ON CONFLICT (school_id, class_id, date)
          -- Los nombres de la clase y del curso son los del día en que se creó la lista: no se tocan.
          DO UPDATE SET updated_by = EXCLUDED.updated_by, updated_at = now()
          RETURNING id, (xmax = 0) AS created`;
        if (list === undefined) {
          throw new Error('La lista de asistencia no se pudo crear');
        }

        const classStudents = await transaction.student.findMany({
          where: { schoolId, classId },
          select: { id: true, cafeteria: true },
        });
        const rows = await transaction.diningAttendance.findMany({
          where: { listId: list.id },
          select: { studentId: true, added: true },
        });
        const plan = planAttendanceSave({
          changes: save.changes,
          removals: save.removals,
          classStudents: new Map(classStudents.map((s) => [s.id, { cafeteria: s.cafeteria }])),
          rows: new Map(rows.map((row) => [row.studentId, { added: row.added }])),
        });
        if (!plan.success) {
          // Se lanza dentro de la transacción: la lista recién creada se deshace con ella.
          throw new DiningAttendanceRejected(plan.issues);
        }

        // Los tipos de comida pedidos deben ser del colegio (US-COMEDOR-19). Una sola consulta; el que falte
        // da `NOT_FOUND` en el cambio que lo trae y se deshace todo, la lista incluida.
        const requestedMealTypes = [...new Set(plan.mealTypeUpdates.map((u) => u.mealTypeId))];
        if (requestedMealTypes.length > 0) {
          const found = new Set(
            (
              await transaction.mealType.findMany({
                where: { id: { in: requestedMealTypes }, schoolId },
                select: { id: true },
              })
            ).map(({ id }) => id),
          );
          const missing = plan.mealTypeUpdates.filter(({ mealTypeId }) => !found.has(mealTypeId));
          if (missing.length > 0) {
            throw new DiningAttendanceRejected(
              missing.map(({ changeIndex }) => ({
                field: `changes[${String(changeIndex)}].mealTypeId`,
                code: 'NOT_FOUND' as const,
              })),
            );
          }
        }

        for (const upsert of plan.upserts) {
          await transaction.diningAttendance.upsert({
            where: { listId_studentId: { listId: list.id, studentId: upsert.studentId } },
            create: {
              listId: list.id,
              studentId: upsert.studentId,
              attended: upsert.attended,
              added: upsert.added,
              updatedBy: actorId,
            },
            // `added` no cambia: el alumno entró en la lista sin comedor o con él, y así se queda.
            update: { attended: upsert.attended, updatedBy: actorId, updatedAt: new Date() },
          });
        }
        if (plan.removals.length > 0) {
          await transaction.diningAttendance.deleteMany({
            where: { listId: list.id, studentId: { in: plan.removals }, added: true },
          });
        }
        // El tipo de comida pasa a la ficha del alumno añadido; `cafeteria` no se toca.
        for (const { studentId, mealTypeId } of plan.mealTypeUpdates) {
          await transaction.student.updateMany({
            where: { id: studentId, schoolId },
            data: { mealTypeId },
          });
        }

        const panel = await this.buildPanel(transaction, schoolId, schoolClass, date, today);
        return { panel, listCreated: list.created };
      }),
    );
  }

  async countAttendees(schoolId: string, date: IsoDate): Promise<number> {
    return translateDatabaseErrors(() =>
      this.prisma.diningAttendance.count({
        where: { attended: true, list: { schoolId, date: toDate(date) } },
      }),
    );
  }

  /** La clase con su curso, solo si es del colegio. */
  private async findClass(reader: Reader, schoolId: string, classId: string): Promise<ClassRef> {
    const found = await reader.schoolClass.findFirst({
      where: { id: classId, course: { schoolId } },
      select: { id: true, name: true, course: { select: { id: true, name: true } } },
    });
    if (found === null) {
      throw new DiningClassNotFound();
    }
    return found;
  }

  /** El estado de `date` frente al calendario vigente del colegio. */
  private async statusOf(
    reader: Reader,
    schoolId: string,
    date: IsoDate,
    today: IsoDate,
  ): Promise<DiningDayStatus> {
    const calendar = await reader.diningCalendar.findFirst({
      where: { schoolId, archivedAt: null },
      select: {
        startDate: true,
        endDate: true,
        archivedAt: true,
        closedDays: { select: { date: true } },
      },
    });
    return diningDayStatus(
      calendar === null
        ? null
        : {
            startDate: toIsoDate(calendar.startDate),
            endDate: toIsoDate(calendar.endDate),
            archivedAt: calendar.archivedAt,
            closedDays: calendar.closedDays.map((day) => toIsoDate(day.date)),
          },
      date,
      today,
    );
  }

  /** El panel de la clase en un día; con el día no abierto, sin alumnos. */
  private async buildPanel(
    reader: Reader,
    schoolId: string,
    schoolClass: ClassRef,
    date: IsoDate,
    today: IsoDate,
  ): Promise<DiningAttendancePanel> {
    const status = await this.statusOf(reader, schoolId, date, today);
    const base = {
      date,
      status,
      class: { id: schoolClass.id, name: schoolClass.name },
      course: schoolClass.course,
    };
    if (status !== 'OPEN') {
      return { ...base, listSaved: false, savedAt: null, students: [], addableStudents: [] };
    }

    const list = await reader.diningAttendanceList.findUnique({
      where: { schoolId_classId_date: { schoolId, classId: schoolClass.id, date: toDate(date) } },
      select: {
        updatedAt: true,
        attendances: { select: { studentId: true, attended: true, added: true } },
      },
    });
    const rows = new Map((list?.attendances ?? []).map((row) => [row.studentId, row]));

    // Los de la clase (con comedor o con fila) y los que tienen fila aunque hoy estén en otra clase. El tipo
    // de comida se lee con la misma consulta (nombre y color de hoy) y se muestra también sin comedor.
    const select = {
      id: true,
      firstName: true,
      lastName: true,
      cafeteria: true,
      mealType: { select: { id: true, name: true, color: true } },
    } as const;
    const inClass = await reader.student.findMany({
      where: { schoolId, classId: schoolClass.id },
      select,
    });
    const known = new Set(inClass.map((student) => student.id));
    const elsewhere = await reader.student.findMany({
      where: { schoolId, id: { in: [...rows.keys()].filter((id) => !known.has(id)) } },
      select,
    });

    const students: AttendanceStudent[] = [...inClass, ...elsewhere]
      .filter((student) => student.cafeteria || rows.has(student.id))
      .map((student) => ({
        id: student.id,
        firstName: student.firstName,
        lastName: student.lastName,
        mealType: student.mealType,
        attended: rows.get(student.id)?.attended ?? false,
        added: rows.get(student.id)?.added ?? false,
      }))
      .sort(byName);
    const addableStudents: AddableStudent[] = inClass
      .filter((student) => !student.cafeteria && !rows.has(student.id))
      .map(({ id, firstName, lastName, mealType }) => ({ id, firstName, lastName, mealType }))
      .sort(byName);

    return {
      ...base,
      listSaved: list !== null,
      savedAt: list?.updatedAt ?? null,
      students,
      addableStudents,
    };
  }
}
