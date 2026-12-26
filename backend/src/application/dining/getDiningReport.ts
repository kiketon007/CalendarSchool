import type { DiningCalendarSummary } from '../../domain/dining/diningCalendar.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import { DiningCalendarNotFound } from '../../domain/dining/diningErrors.js';
import { buildDiningReport, type DiningReport } from '../../domain/dining/diningReport.js';
import type { DiningReportRepository } from '../../domain/dining/diningReportRepository.js';
import type { Clock } from '../../domain/time/clock.js';
import { ValidationError, type FieldError } from '../validationError.js';
import { parseReportRange } from './reportRangeRequest.js';

export interface GetDiningReportDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findById'>;
  diningReportRepository: Pick<DiningReportRepository, 'getData'>;
  clock: Clock;
}

export interface GetDiningReportInput {
  schoolId: string;
  calendarId: string;
  /** Los parámetros de la consulta tal como llegaron: este caso de uso los valida. */
  query: unknown;
}

export type DiningReportResult = DiningReport & { calendar: DiningCalendarSummary };

/**
 * Caso de uso: el informe de recuentos y coste de un calendario del comedor, vigente o archivado, en solo
 * lectura. Valida el rango (`ValidationError`; sin rango, el periodo completo) y lanza `DiningCalendarNotFound`
 * si el calendario no es del colegio. Las listas se cuentan en la base de datos y el dominio
 * (`buildDiningReport`) calcula los estados de los días, las clases esperadas y el coste. Si el rango es un
 * día, el repositorio añade los asistentes agregados por tipo de comida (US-COMEDOR-11).
 */
export class GetDiningReport {
  constructor(private readonly dependencies: GetDiningReportDependencies) {}

  async execute({
    schoolId,
    calendarId,
    query,
  }: GetDiningReportInput): Promise<DiningReportResult> {
    const { diningCalendarRepository, diningReportRepository, clock } = this.dependencies;

    const parsed = parseReportRange(query);
    if (!parsed.success) {
      throw new ValidationError(parsed.details);
    }
    const calendar = await diningCalendarRepository.findById(schoolId, calendarId);
    if (calendar === null) {
      throw new DiningCalendarNotFound();
    }

    const from = parsed.range?.from ?? calendar.startDate;
    const to = parsed.range?.to ?? calendar.endDate;
    const outside: FieldError[] = [];
    if (from < calendar.startDate || from > calendar.endDate) {
      outside.push({ field: 'from', code: 'OUT_OF_RANGE' });
    }
    if (to < calendar.startDate || to > calendar.endDate) {
      outside.push({ field: 'to', code: 'OUT_OF_RANGE' });
    }
    if (outside.length > 0) {
      throw new ValidationError(outside);
    }

    const data = await diningReportRepository.getData(schoolId, calendarId, from, to);
    const report = buildDiningReport({
      calendar,
      from,
      to,
      today: clock.today(),
      lists: data.lists,
      classes: data.classes,
      mealTypes: data.mealTypes,
    });
    return {
      ...report,
      calendar: {
        id: calendar.id,
        name: calendar.name,
        startDate: calendar.startDate,
        endDate: calendar.endDate,
        archivedAt: calendar.archivedAt,
      },
    };
  }
}
