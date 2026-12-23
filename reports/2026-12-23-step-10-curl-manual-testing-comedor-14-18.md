# Step 10 Report - Pruebas manuales con curl

- Date: 2026-12-23
- Change: us-comedor-14-18-retoques-informe
- Agent: Claude

## Alcance
- Este cambio es solo de frontend. `git diff main --name-only -- backend docs/api-spec.yml` no devuelve ningún fichero: no hay cambios de backend, de contrato ni de base de datos. Las pruebas comprueban que las tres respuestas que usan las pantallas retocadas siguen siendo las mismas.

## Entorno
- Backend compilado (`backend/dist/server.js`) en `:3011`, contra `calendarschool_test`, con `NODE_ENV=test` (captcha simulado), `APP_ORIGIN=http://localhost:5173` y `BUSINESS_DATE_OVERRIDE=2026-12-18`, con la salida guardada en un fichero para revisar el log.
- El puerto 3000 lo ocupaba el `npm run dev` de la persona usuaria; no se tocó.
- Colegio con un `ADMIN`, un `MEMBER`, un curso con una clase, un tipo de comida («Vegetariana»), tres alumnos (Ana con tipo y observaciones, Luis sin tipo y Pablo sin comedor, añadido a mano), un calendario y la lista del 14 de diciembre con los tres. Sin credenciales ni tokens en este informe. El límite de intentos del registro se reinició vaciando `rate_limit_attempts` de `calendarschool_test`.

## Resultados
| Petición | Esperado | Obtenido |
|---|---|---|
| `GET …/report?from=2026-12-14&to=2026-12-14` | 200, `no-store`, el día con `classes` y `mealTypes` | 200, `no-store`; claves `attendees, classes, costCents, date, mealTypes, priceCents, status`; `mealTypes`: «Vegetariana» 1 y sin tipo 2 |
| `GET …/report/classes/{classId}/days/2026-12-14/students` | 200, `no-store`, `mealType` por alumno, sin beca | 200, `no-store`; `attendees` 3; claves `added, deleted, firstName, lastName, mealType, observations, studentId` |
| `GET …/report/classes/{classId}/months/2026-12` | 200, `no-store`, 23 días y alumnos con sus fechas | 200, `no-store`; `attendees` 3, 23 días; claves `attendedDates, deleted, firstName, lastName, mealType, studentId` |
| El mes sin token | 401 | 401 |
| El mes como `MEMBER` | 403 | 403 |

## Limpieza
- Backend de pruebas parado y puerto 3011 libre; el 3000 sigue siendo el `npm run dev` de la persona usuaria.
- Los datos (un colegio «Colegio Curl13 …») quedan en `calendarschool_test`; el E2E siguiente los vacía al empezar.
- Base de desarrollo (`calendarschool`): sin cambios (siete recuentos a 0 antes y después).
- Log del backend: ningún nombre de alumno ni observación.

## Outcome
- Step 10 status: PASS
