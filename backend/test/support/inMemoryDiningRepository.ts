import type { DiningCalendar, DiningPrice } from '../../src/domain/dining/diningCalendar.js';
import type {
  DiningCalendarChanges,
  DiningCalendarRepository,
  NewDiningCalendar,
} from '../../src/domain/dining/diningCalendarRepository.js';
import {
  DiningCalendarAlreadyActive,
  DiningCalendarAlreadyExists,
  DiningCalendarArchived,
  DiningCalendarDaysWithoutList,
  DiningCalendarNotFound,
  DiningClosedDaysHaveLists,
  DiningPeriodExcludesLists,
} from '../../src/domain/dining/diningErrors.js';
import { daysWithoutList } from '../../src/domain/dining/diningRules.js';
import type { IsoDate } from '../../src/domain/time/isoDate.js';
import { isWeekend } from '../../src/domain/time/isoDate.js';

interface Stored {
  schoolId: string;
  normalizedName: string;
  calendar: DiningCalendar;
}

/**
 * Repositorio en memoria con las mismas garantías que el de Prisma (un vigente por colegio, nombre único,
 * solo lectura de los archivados, primer tramo de precio al adelantar el inicio, días fuera del periodo
 * borrados), para probar los casos de uso sin base de datos. `writes` cuenta las escrituras que llegaron.
 */
export class InMemoryDiningRepository implements DiningCalendarRepository {
  readonly stored = new Map<string, Stored>();
  /** Fechas con alguna lista de asistencia de cada calendario (las pone el test con `addList`). */
  readonly lists = new Map<string, Set<IsoDate>>();
  writes = 0;

  /** `today` es el «hoy» con el que se calculan los días sin lista (por omisión, el inicio de los tests: ninguno). */
  constructor(private readonly today: IsoDate = '2026-09-01') {}

  /** Da por pasada una lista de alguna clase ese día del calendario. */
  addList(calendarId: string, date: IsoDate): void {
    const dates = this.lists.get(calendarId) ?? new Set<IsoDate>();
    dates.add(date);
    this.lists.set(calendarId, dates);
  }

  private withDaysWithoutList(calendar: DiningCalendar): DiningCalendar {
    return {
      ...calendar,
      daysWithoutList: daysWithoutList(calendar, this.lists.get(calendar.id) ?? [], this.today),
    };
  }

  private get(schoolId: string, calendarId: string): Stored {
    const found = this.stored.get(calendarId);
    if (found?.schoolId !== schoolId) {
      throw new DiningCalendarNotFound();
    }
    return found;
  }

  private writable(schoolId: string, calendarId: string): Stored {
    const found = this.get(schoolId, calendarId);
    if (found.calendar.archivedAt !== null) {
      throw new DiningCalendarArchived();
    }
    return found;
  }

  private save(entry: Stored, changes: Partial<DiningCalendar>): DiningCalendar {
    this.writes += 1;
    entry.calendar = { ...entry.calendar, ...changes };
    return this.withDaysWithoutList(entry.calendar);
  }

  create(schoolId: string, input: NewDiningCalendar): Promise<DiningCalendar> {
    const sameSchool = [...this.stored.values()].filter((entry) => entry.schoolId === schoolId);
    if (sameSchool.some((entry) => entry.calendar.archivedAt === null)) {
      return Promise.reject(new DiningCalendarAlreadyActive());
    }
    if (sameSchool.some((entry) => entry.normalizedName === input.normalizedName)) {
      return Promise.reject(new DiningCalendarAlreadyExists());
    }
    this.writes += 1;
    const calendar: DiningCalendar = {
      id: input.id,
      name: input.name,
      startDate: input.startDate,
      endDate: input.endDate,
      archivedAt: null,
      closedDays: [],
      prices: [{ effectiveFrom: input.startDate, priceCents: input.priceCents }],
      daysWithoutList: [],
    };
    this.stored.set(input.id, { schoolId, normalizedName: input.normalizedName, calendar });
    return Promise.resolve(this.withDaysWithoutList(calendar));
  }

  listBySchool(schoolId: string) {
    return Promise.resolve(
      [...this.stored.values()]
        .filter((entry) => entry.schoolId === schoolId)
        .map(
          ({
            calendar: { closedDays: _days, prices: _prices, daysWithoutList: _missing, ...summary },
          }) => summary,
        ),
    );
  }

  findActive(schoolId: string): Promise<DiningCalendar | null> {
    const found = [...this.stored.values()].find(
      (entry) => entry.schoolId === schoolId && entry.calendar.archivedAt === null,
    );
    return Promise.resolve(found === undefined ? null : this.withDaysWithoutList(found.calendar));
  }

  findById(schoolId: string, calendarId: string): Promise<DiningCalendar | null> {
    const found = this.stored.get(calendarId);
    return Promise.resolve(
      found?.schoolId === schoolId ? this.withDaysWithoutList(found.calendar) : null,
    );
  }

  update(
    schoolId: string,
    calendarId: string,
    changes: DiningCalendarChanges,
  ): Promise<DiningCalendar> {
    return rejecting(() => this.applyUpdate(schoolId, calendarId, changes));
  }

  private applyUpdate(
    schoolId: string,
    calendarId: string,
    changes: DiningCalendarChanges,
  ): DiningCalendar {
    const entry = this.writable(schoolId, calendarId);
    if (
      changes.normalizedName !== undefined &&
      [...this.stored.values()].some(
        (other) =>
          other !== entry &&
          other.schoolId === schoolId &&
          other.normalizedName === changes.normalizedName,
      )
    ) {
      throw new DiningCalendarAlreadyExists();
    }
    const startDate = changes.startDate ?? entry.calendar.startDate;
    const endDate = changes.endDate ?? entry.calendar.endDate;
    const listDates = [...(this.lists.get(calendarId) ?? [])].sort();
    const excluded: ('startDate' | 'endDate')[] = [];
    if (listDates.length > 0 && startDate > (listDates[0] ?? '')) {
      excluded.push('startDate');
    }
    if (listDates.length > 0 && endDate < (listDates[listDates.length - 1] ?? '')) {
      excluded.push('endDate');
    }
    if (excluded.length > 0) {
      throw new DiningPeriodExcludesLists(excluded);
    }
    const prices: DiningPrice[] = entry.calendar.prices.map((price, index) =>
      index === 0 && startDate < price.effectiveFrom
        ? { ...price, effectiveFrom: startDate }
        : price,
    );
    if (changes.normalizedName !== undefined) {
      entry.normalizedName = changes.normalizedName;
    }
    return this.save(entry, {
      name: changes.name ?? entry.calendar.name,
      startDate,
      endDate,
      prices,
      closedDays: entry.calendar.closedDays.filter((day) => day >= startDate && day <= endDate),
    });
  }

  replaceClosedDays(
    schoolId: string,
    calendarId: string,
    closedDays: readonly IsoDate[],
  ): Promise<DiningCalendar> {
    return rejecting(() => {
      const entry = this.writable(schoolId, calendarId);
      if (closedDays.some(isWeekend)) {
        throw new Error('Un fin de semana no se guarda');
      }
      const withList = closedDays.filter((day) => this.lists.get(calendarId)?.has(day) === true);
      if (withList.length > 0) {
        throw new DiningClosedDaysHaveLists([...withList].sort());
      }
      return this.save(entry, { closedDays: [...closedDays].sort() });
    });
  }

  changePrice(
    schoolId: string,
    calendarId: string,
    effectiveFrom: IsoDate,
    priceCents: number,
  ): Promise<DiningCalendar> {
    return rejecting(() => {
      const entry = this.writable(schoolId, calendarId);
      const others = entry.calendar.prices.filter((price) => price.effectiveFrom !== effectiveFrom);
      const prices = [...others, { effectiveFrom, priceCents }].sort((a, b) =>
        a.effectiveFrom.localeCompare(b.effectiveFrom),
      );
      return this.save(entry, { prices });
    });
  }

  archive(
    schoolId: string,
    calendarId: string,
    archivedAt: Date,
    confirmDaysWithoutList: boolean,
  ): Promise<DiningCalendar> {
    return rejecting(() => {
      const entry = this.writable(schoolId, calendarId);
      const { daysWithoutList: days } = this.withDaysWithoutList(entry.calendar);
      if (!confirmDaysWithoutList && days.length > 0) {
        throw new DiningCalendarDaysWithoutList(days);
      }
      return this.save(entry, { archivedAt });
    });
  }
}

/** Ejecuta la escritura y convierte sus excepciones en un rechazo, como hace el repositorio real. */
function rejecting<T>(write: () => T): Promise<T> {
  return new Promise((resolve) => {
    resolve(write());
  });
}
