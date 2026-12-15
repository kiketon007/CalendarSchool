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
  DiningCalendarNotFound,
} from '../../src/domain/dining/diningErrors.js';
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
  writes = 0;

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
    return entry.calendar;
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
    };
    this.stored.set(input.id, { schoolId, normalizedName: input.normalizedName, calendar });
    return Promise.resolve(calendar);
  }

  listBySchool(schoolId: string) {
    return Promise.resolve(
      [...this.stored.values()]
        .filter((entry) => entry.schoolId === schoolId)
        .map(({ calendar: { closedDays: _days, prices: _prices, ...summary } }) => summary),
    );
  }

  findById(schoolId: string, calendarId: string): Promise<DiningCalendar | null> {
    const found = this.stored.get(calendarId);
    return Promise.resolve(found?.schoolId === schoolId ? found.calendar : null);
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

  archive(schoolId: string, calendarId: string, archivedAt: Date): Promise<DiningCalendar> {
    return rejecting(() => this.save(this.writable(schoolId, calendarId), { archivedAt }));
  }
}

/** Ejecuta la escritura y convierte sus excepciones en un rechazo, como hace el repositorio real. */
function rejecting<T>(write: () => T): Promise<T> {
  return new Promise((resolve) => {
    resolve(write());
  });
}
