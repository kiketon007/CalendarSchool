import type { DiningCalendar } from '../../domain/dining/diningCalendar.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import { priceChangeDate } from '../../domain/dining/diningRules.js';
import type { Clock } from '../../domain/time/clock.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { ValidationError } from '../validationError.js';
import { loadWritableCalendar } from './loadWritableCalendar.js';
import { parsePriceRequest } from './priceRequest.js';

export interface ChangeDiningPriceDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findById' | 'changePrice'>;
  clock: Clock;
  logger: ApplicationLogger;
}

export interface ChangeDiningPriceInput {
  schoolId: string;
  actorId: string;
  calendarId: string;
  body: unknown;
}

/**
 * Caso de uso: cambia el precio del comedor desde mañana (hora de Madrid), o desde el inicio del periodo si
 * aún no ha empezado. Dos cambios el mismo día dan una sola fila, la del último. Si ya no queda ningún día
 * del periodo por delante lanza `ValidationError` con `NOT_ALLOWED` en `priceCents` sin grabar nada. Los
 * tramos de hoy y anteriores nunca se tocan. Registra `DINING_CALENDAR_UPDATED` con `changed: ['price']`,
 * sin el importe.
 */
export class ChangeDiningPrice {
  constructor(private readonly dependencies: ChangeDiningPriceDependencies) {}

  async execute({
    schoolId,
    actorId,
    calendarId,
    body,
  }: ChangeDiningPriceInput): Promise<DiningCalendar> {
    const { diningCalendarRepository, clock, logger } = this.dependencies;

    const parsed = parsePriceRequest(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.details);
    }

    const current = await loadWritableCalendar(diningCalendarRepository, schoolId, calendarId);
    const effectiveFrom = priceChangeDate(clock.today(), current.startDate, current.endDate);
    if (effectiveFrom === null) {
      throw new ValidationError([{ field: 'priceCents', code: 'NOT_ALLOWED' }]);
    }

    const updated = await diningCalendarRepository.changePrice(
      schoolId,
      calendarId,
      effectiveFrom,
      parsed.data,
    );
    logger.info(
      {
        event: 'DINING_CALENDAR_UPDATED',
        school_id: schoolId,
        actor_id: actorId,
        calendar_id: calendarId,
        changed: ['price'],
      },
      'Precio del comedor actualizado',
    );
    return updated;
  }
}
