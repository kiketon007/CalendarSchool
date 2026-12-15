import type { DiningCalendar } from '../../domain/dining/diningCalendar.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import { DiningClosedDaysHaveLists } from '../../domain/dining/diningErrors.js';
import { normalizeClosedDays } from '../../domain/dining/diningRules.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { ValidationError } from '../validationError.js';
import { parseClosedDaysRequest } from './closedDaysRequest.js';
import { loadWritableCalendar } from './loadWritableCalendar.js';

export interface ReplaceDiningClosedDaysDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findById' | 'replaceClosedDays'>;
  logger: ApplicationLogger;
}

export interface ReplaceDiningClosedDaysInput {
  schoolId: string;
  actorId: string;
  calendarId: string;
  body: unknown;
}

/**
 * Caso de uso: deja los días laborables sin comedor del calendario como el cuerpo (estado final). Ignora los
 * sábados y domingos, guarda los repetidos una vez y, si algún día laborable cae fuera del periodo, lanza
 * `ValidationError` con `OUT_OF_RANGE` en `closedDays[<i>]` sin guardar nada. Registra
 * `DINING_CALENDAR_UPDATED` con `changed: ['closedDays']` solo si el conjunto cambió.
 */
export class ReplaceDiningClosedDays {
  constructor(private readonly dependencies: ReplaceDiningClosedDaysDependencies) {}

  async execute({
    schoolId,
    actorId,
    calendarId,
    body,
  }: ReplaceDiningClosedDaysInput): Promise<DiningCalendar> {
    const { diningCalendarRepository, logger } = this.dependencies;

    const parsed = parseClosedDaysRequest(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.details);
    }

    const current = await loadWritableCalendar(diningCalendarRepository, schoolId, calendarId);
    const { days, outOfRange } = normalizeClosedDays(
      parsed.data,
      current.startDate,
      current.endDate,
    );
    if (outOfRange.length > 0) {
      throw new ValidationError(
        outOfRange.map((position) => ({
          field: `closedDays[${String(position)}]`,
          code: 'OUT_OF_RANGE' as const,
        })),
      );
    }

    const unchanged =
      days.length === current.closedDays.length &&
      days.every((day, index) => day === current.closedDays[index]);
    if (unchanged) {
      return current;
    }

    let updated: DiningCalendar;
    try {
      updated = await diningCalendarRepository.replaceClosedDays(schoolId, calendarId, days);
    } catch (error) {
      if (error instanceof DiningClosedDaysHaveLists) {
        // Un `NOT_ALLOWED` por cada posición del cuerpo cuyo día ya tiene lista.
        const withList = new Set(error.dates);
        throw new ValidationError(
          parsed.data.flatMap((date, position) =>
            withList.has(date)
              ? [{ field: `closedDays[${String(position)}]`, code: 'NOT_ALLOWED' as const }]
              : [],
          ),
        );
      }
      throw error;
    }
    logger.info(
      {
        event: 'DINING_CALENDAR_UPDATED',
        school_id: schoolId,
        actor_id: actorId,
        calendar_id: calendarId,
        changed: ['closedDays'],
      },
      'Días sin comedor actualizados',
    );
    return updated;
  }
}
