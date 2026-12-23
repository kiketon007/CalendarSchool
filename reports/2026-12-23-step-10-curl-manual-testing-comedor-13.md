# Step 10 Report - Pruebas manuales con curl

- Date: 2026-12-23
- Change: us-comedor-13-cuadricula-mes
- Agent: Claude

## Entorno
- Backend compilado (`backend/dist/server.js`) en `:3011`, contra `calendarschool_test`, con `NODE_ENV=test` (captcha simulado), `APP_ORIGIN=http://localhost:5173` y `BUSINESS_DATE_OVERRIDE=2026-12-18`, con la salida guardada en un fichero para revisar el log.
- El puerto 3000 lo ocupaba el `npm run dev` de la persona usuaria (base de desarrollo y captcha real); no se tocó y se probó en otro puerto.
- Colegio con un `ADMIN` (registro y `refresh`), un `MEMBER` (invitación, aceptación y login), un curso con una clase, un tipo de comida («Vegetariana», azul, el color que asigna el servidor), tres alumnos (Ana con «Vegetariana» y observaciones; Luis sin tipo, que se borró después; Pablo sin comedor, añadido a mano), un calendario (6,50 €) y las listas de la clase del 14 de diciembre (los tres), el 15 (Ana y Luis) y el 18, «hoy» (Ana). Para que hubiera días esperados sin lista se retrasó la creación de la clase al 1 de agosto con un `UPDATE` en `calendarschool_test`. Sin credenciales ni tokens en este informe.
- Nota: `curl.exe` de Windows no manda UTF-8 en los argumentos: se usaron nombres ASCII. El límite de intentos del registro se reinició vaciando `rate_limit_attempts` del esquema público de `calendarschool_test`, nunca de la base de desarrollo. El login del `MEMBER` necesita la cabecera `Origin`.

## Resultados
| Petición | Esperado | Obtenido |
|---|---|---|
| `GET /api/dining/calendars/{id}/report/classes/{classId}/months/2026-12` como `ADMIN` | 200, `no-store`, 23 días de comedor con su estado, alumnos por apellidos con sus fechas y `mealType`, el borrado al final | 200, `Cache-Control: no-store`; `from` 2026-12-01 y `to` 2026-12-31; `attendees` 6; días: 11 `NO_LIST`, 3 `LISTED` (14, 15 y 18 con 3, 2 y 1) y 9 `PENDING`; Mora (`null`, 14), Zapata («Vegetariana», azul, 14, 15 y 18) y el alumno borrado (`deleted: true`, nombre y tipo `null`, 14 y 15); claves de cada alumno: `attendedDates, deleted, firstName, lastName, mealType, studentId` |
| Coincide con `GET …/report?from=2026-12-01&to=2026-12-31` | mismo total y mismos días sin lista | `attendees` de la clase 6 y 6; `daysWithoutList` 11 y 11 `NO_LIST` |
| Mes `2026-13` | 400 `INVALID_FORMAT` en `month` | 400, `INVALID_FORMAT` |
| Mes `2025-01` (fuera del periodo) | 400 `OUT_OF_RANGE` en `month` | 400, `OUT_OF_RANGE` |
| Mes `2026-9` | 400 | 400 |
| Sin token | 401 | 401 |
| Como `MEMBER` | 403 | 403 |
| Clase inexistente | 404 | 404 |
| `classId` que no es UUID | 404 | 404 |
| Calendario que no es UUID | 404 | 404 |

## Limpieza
- Backend de pruebas parado y puerto 3011 libre; el 3000 sigue siendo el `npm run dev` de la persona usuaria.
- Los datos (un colegio «Colegio Curl13 …») quedan en `calendarschool_test`; el E2E siguiente los vacía al empezar.
- Base de desarrollo (`calendarschool`): sin cambios (siete recuentos a 0 antes y después).
- Log del backend (22 líneas): ningún nombre de alumno ni observación. El nombre del tipo solo sale en el evento `MEAL_TYPE_CREATED` del alta del catálogo (comportamiento existente de US-CONFIG-MEALS), no en la petición de la asistencia.

## Outcome
- Step 10 status: PASS
