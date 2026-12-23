import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import {
  buildDiningClassMonth,
  type DiningClassMonth,
} from '../../domain/dining/diningClassMonth.js';
import type { DiningClassMonthRepository } from '../../domain/dining/diningClassMonthRepository.js';
import { DiningCalendarNotFound, DiningClassNotFound } from '../../domain/dining/diningErrors.js';
import type { Clock } from '../../domain/time/clock.js';
import type { IsoDate } from '../../domain/time/isoDate.js';
import { ValidationError } from '../validationError.js';

export interface GetDiningClassMonthDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findById'>;
  diningClassMonthRepository: DiningClassMonthRepository;
  clock: Clock;
}

export interface GetDiningClassMonthInput {
  schoolId: string;
  calendarId: string;
  classId: string;
  /** El mes de la ruta tal como llegó: este caso de uso lo valida. */
  month: unknown;
}

export type DiningClassMonthResult = DiningClassMonth & {
  calendarId: string;
  month: string;
  classId: string;
};

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/u;

/** El primer y el último día de un mes `AAAA-MM` ya validado. */
function monthRange(year: number, month: number): { first: IsoDate; last: IsoDate } {
  const pad = (value: number, length: number) => String(value).padStart(length, '0');
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    first: `${pad(year, 4)}-${pad(month, 2)}-01`,
    last: `${pad(year, 4)}-${pad(month, 2)}-${pad(lastDay, 2)}`,
  };
}

/**
 * Caso de uso: la asistencia de una clase en un mes de un calendario del comedor, vigente o archivado, en solo
 * lectura (US-COMEDOR-13). Valida el mes `AAAA-MM` (`ValidationError`: `INVALID_FORMAT`, o `OUT_OF_RANGE` si
 * ningún día del mes cae en el periodo), lanza `DiningCalendarNotFound` si el calendario no es del colegio y
 * `DiningClassNotFound` si la clase no es del colegio y no tiene listas en el rango; una clase borrada con
 * listas sí responde. El rango es el mes recortado al periodo, el mismo que pide el cliente para el informe del
 * mes, y el dominio (`buildDiningClassMonth`) calcula los estados de los días y las filas. Quien lo llama es
 * siempre `ADMIN`: lo exige el router.
 */
export class GetDiningClassMonth {
  constructor(private readonly dependencies: GetDiningClassMonthDependencies) {}

  async execute({
    schoolId,
    calendarId,
    classId,
    month,
  }: GetDiningClassMonthInput): Promise<DiningClassMonthResult> {
    const { diningCalendarRepository, diningClassMonthRepository, clock } = this.dependencies;

    if (month === undefined || month === null) {
      throw new ValidationError([{ field: 'month', code: 'REQUIRED' }]);
    }
    const match = typeof month === 'string' ? MONTH.exec(month) : null;
    if (typeof month !== 'string' || match === null) {
      throw new ValidationError([{ field: 'month', code: 'INVALID_FORMAT' }]);
    }
    const calendar = await diningCalendarRepository.findById(schoolId, calendarId);
    if (calendar === null) {
      throw new DiningCalendarNotFound();
    }

    const { first, last } = monthRange(Number(match[1]), Number(match[2]));
    const from = first < calendar.startDate ? calendar.startDate : first;
    const to = last > calendar.endDate ? calendar.endDate : last;
    if (from > to) {
      throw new ValidationError([{ field: 'month', code: 'OUT_OF_RANGE' }]);
    }

    const data = await diningClassMonthRepository.getData(schoolId, calendarId, classId, from, to);
    if (data.currentClass === null && data.lists.length === 0) {
      throw new DiningClassNotFound();
    }
    return {
      ...buildDiningClassMonth({ calendar, from, to, today: clock.today(), ...data }),
      calendarId,
      month,
      classId,
    };
  }
}
