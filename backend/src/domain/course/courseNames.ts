/**
 * Las funciones de limpieza y normalización de nombres viven ahora en `domain/text/names.ts` porque las
 * comparten cursos, calendarios, asignaturas y tipos de comida; se reexportan aquí para no tocar a quien ya
 * las importa desde el módulo de cursos.
 */
export { cleanName, normalizeName } from '../text/names.js';
