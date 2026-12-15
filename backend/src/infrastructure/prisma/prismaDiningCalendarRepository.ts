import type { DiningCalendar, DiningCalendarSummary } from '../../domain/dining/diningCalendar.js';
import type {
  DiningCalendarChanges,
  DiningCalendarRepository,
  NewDiningCalendar,
} from '../../domain/dining/diningCalendarRepository.js';
import {
  DiningCalendarAlreadyActive,
  DiningCalendarAlreadyExists,
  DiningCalendarArchived,
  DiningCalendarDaysWithoutList,
  DiningCalendarNotFound,
  DiningClosedDaysHaveLists,
  DiningPeriodExcludesLists,
} from '../../domain/dining/diningErrors.js';
import { daysWithoutList } from '../../domain/dining/diningRules.js';
import type { Clock } from '../../domain/time/clock.js';
import type { IsoDate } from '../../domain/time/isoDate.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';
import {
  DINING_CALENDAR_ACTIVE_UNIQUE_INDEX,
  DINING_CALENDAR_NAME_UNIQUE_INDEX,
  violatedUniqueIndex,
} from './uniqueViolation.js';

type Transaction = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

const SUMMARY_FIELDS = {
  id: true,
  name: true,
  startDate: true,
  endDate: true,
  archivedAt: true,
} as const;

const CALENDAR_FIELDS = {
  ...SUMMARY_FIELDS,
  closedDays: { select: { date: true }, orderBy: { date: 'asc' } },
  prices: { select: { effectiveFrom: true, priceCents: true }, orderBy: { effectiveFrom: 'asc' } },
  attendanceLists: { select: { date: true }, distinct: 'date' },
} as const;

/** Una fecha `DATE` de Prisma (medianoche UTC) como `AAAA-MM-DD`: solo con los getters UTC, nunca la hora local. */
function toIsoDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

/** Una fecha `AAAA-MM-DD` como la espera una columna `DATE` de Prisma (medianoche UTC). */
function toDate(date: IsoDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

interface SummaryRow {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  archivedAt: Date | null;
}

function toSummary(row: SummaryRow): DiningCalendarSummary {
  return {
    id: row.id,
    name: row.name,
    startDate: toIsoDate(row.startDate),
    endDate: toIsoDate(row.endDate),
    archivedAt: row.archivedAt,
  };
}

interface CalendarRow extends SummaryRow {
  closedDays: { date: Date }[];
  prices: { effectiveFrom: Date; priceCents: number }[];
  attendanceLists: { date: Date }[];
}

function toCalendar(row: CalendarRow, today: IsoDate): DiningCalendar {
  const summary = toSummary(row);
  const closedDays = row.closedDays.map(({ date }) => toIsoDate(date));
  return {
    ...summary,
    closedDays,
    prices: row.prices.map(({ effectiveFrom, priceCents }) => ({
      effectiveFrom: toIsoDate(effectiveFrom),
      priceCents,
    })),
    daysWithoutList: daysWithoutList(
      { startDate: summary.startDate, endDate: summary.endDate, closedDays },
      row.attendanceLists.map(({ date }) => toIsoDate(date)),
      today,
    ),
  };
}

/**
 * Calendarios del comedor, sus días sin comedor y sus precios en PostgreSQL. Cada escritura es una
 * transacción que toma el calendario `FOR UPDATE` filtrando por colegio (un calendario de otro colegio no
 * existe; uno archivado es de solo lectura), escribe y devuelve el calendario releído dentro de la misma
 * transacción. Dos escrituras sobre el mismo calendario se serializan en ese bloqueo. Las fechas se
 * convierten a `AAAA-MM-DD` solo aquí, con los getters UTC.
 */
export class PrismaDiningCalendarRepository implements DiningCalendarRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly clock: Clock,
  ) {}

  async create(schoolId: string, calendar: NewDiningCalendar): Promise<DiningCalendar> {
    try {
      const stored = await translateDatabaseErrors(() =>
        // La unicidad (un vigente por colegio y el nombre) la garantizan los índices, no una consulta
        // previa: dos altas simultáneas dan una fila y un error de dominio.
        this.prisma.diningCalendar.create({
          data: {
            id: calendar.id,
            schoolId,
            name: calendar.name,
            normalizedName: calendar.normalizedName,
            startDate: toDate(calendar.startDate),
            endDate: toDate(calendar.endDate),
            prices: {
              create: {
                effectiveFrom: toDate(calendar.startDate),
                priceCents: calendar.priceCents,
              },
            },
          },
          select: CALENDAR_FIELDS,
        }),
      );
      return toCalendar(stored, this.clock.today());
    } catch (error) {
      throw this.translate(error);
    }
  }

  async listBySchool(schoolId: string): Promise<DiningCalendarSummary[]> {
    const rows = await translateDatabaseErrors(() =>
      this.prisma.diningCalendar.findMany({ where: { schoolId }, select: SUMMARY_FIELDS }),
    );
    return rows.map(toSummary);
  }

  async findActive(schoolId: string): Promise<DiningCalendar | null> {
    const row = await translateDatabaseErrors(() =>
      this.prisma.diningCalendar.findFirst({
        where: { schoolId, archivedAt: null },
        select: CALENDAR_FIELDS,
      }),
    );
    return row === null ? null : toCalendar(row, this.clock.today());
  }

  async findById(schoolId: string, calendarId: string): Promise<DiningCalendar | null> {
    const row = await translateDatabaseErrors(() =>
      this.prisma.diningCalendar.findFirst({
        where: { id: calendarId, schoolId },
        select: CALENDAR_FIELDS,
      }),
    );
    return row === null ? null : toCalendar(row, this.clock.today());
  }

  async update(
    schoolId: string,
    calendarId: string,
    changes: DiningCalendarChanges,
  ): Promise<DiningCalendar> {
    return this.write(schoolId, calendarId, async (transaction) => {
      const current = await transaction.diningCalendar.findUniqueOrThrow({
        where: { id: calendarId },
        select: { startDate: true, endDate: true },
      });
      const startDate =
        changes.startDate === undefined ? current.startDate : toDate(changes.startDate);
      const endDate = changes.endDate === undefined ? current.endDate : toDate(changes.endDate);

      await transaction.diningCalendar.update({
        where: { id: calendarId },
        data: {
          ...(changes.name === undefined ? {} : { name: changes.name }),
          ...(changes.normalizedName === undefined
            ? {}
            : { normalizedName: changes.normalizedName }),
          startDate,
          endDate,
        },
      });

      // Al adelantar el inicio, el primer tramo pasa al nuevo inicio: los días nuevos toman el primer
      // precio y el de ningún día que ya estaba en el periodo cambia.
      const first = await transaction.diningPrice.findFirst({
        where: { calendarId },
        orderBy: { effectiveFrom: 'asc' },
        select: { effectiveFrom: true },
      });
      if (first !== null && startDate < first.effectiveFrom) {
        await transaction.diningPrice.update({
          where: { calendarId_effectiveFrom: { calendarId, effectiveFrom: first.effectiveFrom } },
          data: { effectiveFrom: startDate },
        });
      }

      // El periodo no puede dejar fuera una lista ya guardada (US-COMEDOR-2, criterio 21).
      const lists = await transaction.diningAttendanceList.aggregate({
        where: { calendarId },
        _min: { date: true },
        _max: { date: true },
      });
      const excluded: ('startDate' | 'endDate')[] = [];
      if (lists._min.date !== null && startDate > lists._min.date) {
        excluded.push('startDate');
      }
      if (lists._max.date !== null && endDate < lists._max.date) {
        excluded.push('endDate');
      }
      if (excluded.length > 0) {
        throw new DiningPeriodExcludesLists(excluded);
      }

      // Los días sin comedor que quedan fuera del nuevo periodo se borran en la misma transacción.
      await transaction.diningClosedDay.deleteMany({
        where: { calendarId, OR: [{ date: { lt: startDate } }, { date: { gt: endDate } }] },
      });
    });
  }

  async replaceClosedDays(
    schoolId: string,
    calendarId: string,
    closedDays: readonly IsoDate[],
  ): Promise<DiningCalendar> {
    return this.write(schoolId, calendarId, async (transaction) => {
      // Un día con lista no puede marcarse sin comedor (US-COMEDOR-2, criterio 20). Con el calendario
      // bloqueado, una lista que se guarda a la vez espera aquí y se rechaza como día cerrado después.
      const withList = await transaction.diningAttendanceList.findMany({
        where: { calendarId, date: { in: closedDays.map(toDate) } },
        select: { date: true },
        distinct: ['date'],
        orderBy: { date: 'asc' },
      });
      if (withList.length > 0) {
        throw new DiningClosedDaysHaveLists(withList.map(({ date }) => toIsoDate(date)));
      }

      await transaction.diningClosedDay.deleteMany({ where: { calendarId } });
      if (closedDays.length > 0) {
        await transaction.diningClosedDay.createMany({
          data: closedDays.map((date) => ({ calendarId, date: toDate(date) })),
        });
      }
    });
  }

  async changePrice(
    schoolId: string,
    calendarId: string,
    effectiveFrom: IsoDate,
    priceCents: number,
  ): Promise<DiningCalendar> {
    return this.write(schoolId, calendarId, async (transaction) => {
      // Solo se escribe el tramo de `effectiveFrom`: ningún tramo anterior se toca.
      await transaction.diningPrice.upsert({
        where: { calendarId_effectiveFrom: { calendarId, effectiveFrom: toDate(effectiveFrom) } },
        create: { calendarId, effectiveFrom: toDate(effectiveFrom), priceCents },
        update: { priceCents },
      });
    });
  }

  async archive(
    schoolId: string,
    calendarId: string,
    archivedAt: Date,
    confirmDaysWithoutList: boolean,
  ): Promise<DiningCalendar> {
    return this.write(schoolId, calendarId, async (transaction) => {
      if (!confirmDaysWithoutList) {
        // Se calcula bajo el bloqueo: una lista que se guarda a la vez ya cuenta o espera.
        const row = await transaction.diningCalendar.findUniqueOrThrow({
          where: { id: calendarId },
          select: CALENDAR_FIELDS,
        });
        const { daysWithoutList: days } = toCalendar(row, this.clock.today());
        if (days.length > 0) {
          throw new DiningCalendarDaysWithoutList(days);
        }
      }
      await transaction.diningCalendar.update({ where: { id: calendarId }, data: { archivedAt } });
    });
  }

  /**
   * Bloquea el calendario del colegio, ejecuta la escritura y devuelve el calendario releído, todo en una
   * transacción. `DiningCalendarNotFound` si no es del colegio y `DiningCalendarArchived` si lo está, sin
   * escribir nada.
   */
  private async write(
    schoolId: string,
    calendarId: string,
    apply: (transaction: Transaction) => Promise<void>,
  ): Promise<DiningCalendar> {
    try {
      return await translateDatabaseErrors(() =>
        this.prisma.$transaction(async (transaction): Promise<DiningCalendar> => {
          const locked = await transaction.$queryRaw<{ archived_at: Date | null }[]>`
            SELECT archived_at FROM dining_calendars
            WHERE id = ${calendarId}::uuid AND school_id = ${schoolId}::uuid
            FOR UPDATE`;
          const [row] = locked;
          if (row === undefined) {
            throw new DiningCalendarNotFound();
          }
          if (row.archived_at !== null) {
            throw new DiningCalendarArchived();
          }

          await apply(transaction);

          const stored = await transaction.diningCalendar.findUniqueOrThrow({
            where: { id: calendarId },
            select: CALENDAR_FIELDS,
          });
          return toCalendar(stored, this.clock.today());
        }),
      );
    } catch (error) {
      throw this.translate(error);
    }
  }

  /** Traduce la violación de un índice único al error de dominio; deja pasar cualquier otro error. */
  private translate(error: unknown): Error {
    switch (violatedUniqueIndex(error)) {
      case DINING_CALENDAR_NAME_UNIQUE_INDEX:
        return new DiningCalendarAlreadyExists();
      case DINING_CALENDAR_ACTIVE_UNIQUE_INDEX:
        return new DiningCalendarAlreadyActive();
      default:
        return error as Error;
    }
  }
}
