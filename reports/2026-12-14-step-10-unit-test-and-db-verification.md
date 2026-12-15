# Paso 10: tests y verificación de la base de datos (us-comedor-calendario)

Fecha: 2026-12-14.

## Línea base de la base de datos (10.1)

Antes de aplicar la migración `add_dining_calendars` no existían las tres tablas del comedor. `calendarschool` (desarrollo) estaba vacía de datos de aplicación y los esquemas `test_<n>` de `calendarschool_test` se vacían con `resetDatabase()` antes de cada test. Tras aplicar la migración, `dining_calendars`, `dining_closed_days` y `dining_prices` tienen 0 filas en desarrollo.

## Tests (10.2)

`npm test` (backend unitarios e integración con PostgreSQL 17, frontend e infrastructure), código de salida 0 y sin errores «Unhandled»:

| Workspace | Ficheros | Tests |
|---|---|---|
| backend | 262 | 5196 |
| frontend | 168 | 5488 |
| infrastructure | 5 | 89 |

Tests nuevos: dominio (`isoDate`, `diningRules`), `madridClock`, parsers sobre `test-fixtures/dining-calendar-fields.json`, siete casos de uso (con un repositorio en memoria), ruta HTTP (`diningCalendarsRoute.test.ts`), esquema de base de datos (`diningCalendarsSchema.int.test.ts`: `CHECK`, índice parcial, cascada), repositorio con carreras (`prismaDiningCalendarRepository.int.test.ts`) y API completa (`diningCalendars.int.test.ts`), más servicio, utilidades, validación, `DiningMonthGrid`, `ArchiveDiningCalendarModal` (a través de la página), `DiningPage`, `CreateDiningCalendarPage` y `DiningCalendarPage` con `axe`.

## Comprobaciones estáticas (10.3)

`npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`: sin errores.

## Base de datos tras los tests (10.4)

La base de desarrollo conserva la migración aplicada y 0 filas en las tres tablas (los datos de la prueba manual con curl se borraron). Los tests de integración y el E2E trabajan solo sobre `calendarschool_test` y `resetDatabase()` la deja vacía.

## Notas

- `DiningPage` no cambia de presentación según el ancho, por lo que sus tests no se repiten a 360 px; el E2E mide la cuadrícula a 360 px.
- Con el nombre y el periodo repetidos a la vez, PostgreSQL señala primero el índice del nombre: la API responde `DINING_CALENDAR_ALREADY_EXISTS` y no `…_ALREADY_ACTIVE` (el E2E cambia el nombre para probar este último).
