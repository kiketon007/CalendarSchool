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
