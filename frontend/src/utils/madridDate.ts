/** El periodo y el nombre que se proponen al crear el calendario del comedor. */
export interface ProposedPeriod {
  /** «AAAA-AAAA» de los dos años del curso. */
  name: string;
  /** `AAAA-09-01`. */
  startDate: string;
  /** `AAAA-06-30`. */
  endDate: string;
}

/**
 * El día de hoy en Europe/Madrid como `AAAA-MM-DD`, igual que el reloj del servidor. Solo sirve para proponer
 * valores y para la ayuda «Se aplicará desde…»: la fecha que manda es la del servidor. `now` permite fijar el
 * instante en los tests.
 */
export function madridToday(now: Date = new Date()): string {
  // `en-CA` escribe la fecha como AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Propone el curso escolar según la fecha de hoy: de julio a diciembre, el que empieza (1 de septiembre de
 * ese año al 30 de junio del siguiente); de enero a junio, el que está en marcha (del 1 de septiembre del año
 * anterior al 30 de junio de ese año).
 */
export function proposedPeriod(today: string): ProposedPeriod {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const startYear = month >= 7 ? year : year - 1;
  return {
    name: `${String(startYear)}-${String(startYear + 1)}`,
    startDate: `${String(startYear)}-09-01`,
    endDate: `${String(startYear + 1)}-06-30`,
  };
}
