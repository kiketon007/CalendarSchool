# Step 11 Report - Unit Tests and Database Verification (us-comedor-asistencia)

Fecha: 2026-12-15.

## Línea base de la base de datos (11.1)

Antes de ejecutar los tests, con PostgreSQL 17 de Docker Compose y la migración `20261215131504_add_dining_attendance` aplicada con `npm run db:migrate`:

| Base | Recuentos |
|---|---|
| `calendarschool` (desarrollo) | `schools`, `users`, `students`, `dining_calendars`, `dining_attendance_lists` y `dining_attendances`: 0 filas cada una |
| `calendarschool_test`, esquemas `test_1` a `test_4` | 0 filas en `schools` y en `dining_attendance_lists` de cada esquema |

El esquema `public` de `calendarschool_test` solo lo migra el E2E (`npm run test:e2e`), así que todavía no tiene las tablas nuevas.

## Commands Executed

```bash
npm exec -w backend -- vitest run <ficheros tocados>   # tras cada paso
npm exec -w frontend -- vitest run <ficheros tocados>
npm run lint
npm run typecheck --workspaces
npm test                                               # backend (unitarios e integración), frontend e infrastructure
npm run build
npm run api:types:check -w frontend
```

## Unit Test Results

`npm test` termina con código de salida 0 y sin errores «Unhandled»:

| Workspace | Ficheros | Tests |
|---|---|---|
| backend | 270 | 5351 |
| frontend | 173 | 5579 |
| infrastructure | 5 | 89 |

Tests nuevos: dominio (`diningDayStatus`, `daysWithoutList`, `planAttendanceSave`), parsers (`saveAttendanceRequest`, `archiveRequest`), casos de uso (`diningAttendanceUseCases`, con las tres reglas del calendario sobre `InMemoryDiningRepository`), rutas (`diningAttendanceRoute`), `config` (`BUSINESS_DATE_OVERRIDE`, rechazada en producción), esquema de la base de datos (`diningAttendanceSchema.int`: único por clase y día, `CHECK` de fin de semana, cascada de filas, historial sin clave ajena y alumno sin comedor con beca), repositorio con carreras (`prismaDiningAttendanceRepository.int`) y API completa (`diningAttendance.int`, 15 recorridos); en el frontend, `diningAttendanceService`, `attendanceDiff`, `UnsavedChangesGuard`, `DiningAttendanceSection`, `DiningAttendancePage` (con `axe`), el diálogo de archivar con días sin lista y los cambios de `DiningCalendarPage`, `StudentForm` y `App`.

Tests existentes actualizados sin cambiar su intención: la tabla `student-fields.json` (la beca y el tipo de comida sin comedor se ignoran), los tests de alumnos que esperaban `NOT_ALLOWED` o la restricción `students_cafeteria_check`, el repositorio y las rutas del calendario (`daysWithoutList`, `archive` con confirmación), `diningCalendars.int` (los archivados confirman los días sin lista del curso ya pasado) y los fixtures del frontend.

## Static checks

`npm run lint`, `npm run typecheck --workspaces` (incluye las specs de Cypress), `npm run build` y `npm run api:types:check -w frontend`: sin errores.

## Database State Verification (11.4)

Tras los tests, la base de desarrollo conserva la migración aplicada y 0 filas en las seis tablas anteriores; los cuatro esquemas `test_<n>` están vacíos (`resetDatabase()` los vacía antes de cada test y los tests nunca escriben en `calendarschool`).

## Outcome

Tests, lint, tipos y build en verde; la base de datos coincide con la línea base.

## Notes

- `docs/User_Stories_MVP.md` (línea 128) tenía una edición accidental («1111…» en lugar de «Migración por esquema»); se ha restaurado el texto original antes de actualizar el estado de la historia.
- Con el «hoy» a mitad del periodo, archivar un calendario sin confirmar da `409 DINING_CALENDAR_DAYS_WITHOUT_LIST`: los tests que recorren el ciclo del calendario envían `confirmDaysWithoutList: true`.
