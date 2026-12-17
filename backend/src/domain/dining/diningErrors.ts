/**
 * Ya existe un calendario del comedor con ese nombre en el colegio, vigente o archivado, sin distinguir
 * mayúsculas ni espacios sobrantes (`409 DINING_CALENDAR_ALREADY_EXISTS`). Lo lanza el repositorio al
 * violarse el índice único del nombre normalizado.
 */
export class DiningCalendarAlreadyExists extends Error {
  constructor() {
    super('Ya existe un calendario del comedor con ese nombre en el colegio');
    this.name = 'DiningCalendarAlreadyExists';
  }
}

/**
 * El colegio ya tiene un calendario del comedor vigente (`409 DINING_CALENDAR_ALREADY_ACTIVE`). Lo lanza el
 * repositorio al violarse el índice único parcial de calendarios sin archivar.
 */
export class DiningCalendarAlreadyActive extends Error {
  constructor() {
    super('El colegio ya tiene un calendario del comedor vigente');
    this.name = 'DiningCalendarAlreadyActive';
  }
}

/** El calendario del comedor está archivado y es de solo lectura (`409 DINING_CALENDAR_ARCHIVED`). */
export class DiningCalendarArchived extends Error {
  constructor() {
    super('El calendario del comedor está archivado');
    this.name = 'DiningCalendarArchived';
  }
}

/**
 * El calendario del comedor no existe en el colegio de quien llama: es de otro colegio, no existe o su
 * identificador no es un UUID. No se distingue el caso (`404 NOT_FOUND`).
 */
export class DiningCalendarNotFound extends Error {
  constructor() {
    super('El calendario del comedor no existe');
    this.name = 'DiningCalendarNotFound';
  }
}

/**
 * El día no admite lista de asistencia (`409 DINING_DAY_NOT_OPEN`): es futuro, fin de semana, día sin
 * comedor, queda fuera del periodo del calendario vigente o el colegio no tiene calendario vigente.
 */
export class DiningDayNotOpen extends Error {
  constructor() {
    super('El día no admite lista de asistencia del comedor');
    this.name = 'DiningDayNotOpen';
  }
}

/**
 * Se archiva un calendario con días de comedor pasados sin ninguna lista y sin confirmarlo
 * (`409 DINING_CALENDAR_DAYS_WITHOUT_LIST`). Lleva los días para que quien llama pueda mostrarlos.
 */
export class DiningCalendarDaysWithoutList extends Error {
  constructor(public readonly days: readonly string[]) {
    super('El calendario del comedor tiene días de comedor pasados sin lista');
    this.name = 'DiningCalendarDaysWithoutList';
  }
}

/** La clase no existe en el colegio de quien llama (`404 NOT_FOUND`); no se distingue de la de otro colegio. */
export class DiningClassNotFound extends Error {
  constructor() {
    super('La clase no existe');
    this.name = 'DiningClassNotFound';
  }
}

/** La clase no tiene lista ese día en ese calendario (`404 NOT_FOUND`); no se distingue de los demás «no existe». */
export class DiningAttendanceListNotFound extends Error {
  constructor() {
    super('La lista de asistencia no existe');
    this.name = 'DiningAttendanceListNotFound';
  }
}

/**
 * Se intenta marcar sin comedor días que ya tienen lista de asistencia (`400 NOT_ALLOWED` en
 * `closedDays[<i>]`). Lleva las fechas afectadas; el caso de uso las traduce a posiciones del cuerpo.
 */
export class DiningClosedDaysHaveLists extends Error {
  constructor(public readonly dates: readonly string[]) {
    super('Hay días con lista de asistencia que no se pueden marcar sin comedor');
    this.name = 'DiningClosedDaysHaveLists';
  }
}

/**
 * El nuevo periodo deja fuera listas de asistencia ya guardadas (`400 NOT_ALLOWED` en `startDate` y/o
 * `endDate`): el fin queda antes de la última lista o el inicio después de la primera.
 */
export class DiningPeriodExcludesLists extends Error {
  constructor(public readonly fields: readonly ('startDate' | 'endDate')[]) {
    super('El periodo no puede dejar fuera listas de asistencia ya guardadas');
    this.name = 'DiningPeriodExcludesLists';
  }
}

/** El guardado de la lista tiene alumnos que no encajan (`400` por campo, con las posiciones del cuerpo). */
export class DiningAttendanceRejected extends Error {
  constructor(public readonly issues: readonly { field: string; code: string }[]) {
    super('El guardado de la lista de asistencia contiene alumnos no válidos');
    this.name = 'DiningAttendanceRejected';
  }
}
