# Step 10 Report - Pruebas manuales con curl

- Date: 2026-12-23
- Change: us-comedor-12-lista-clase-tipo-comida
- Agent: Claude

## Entorno
- Backend compilado (`backend/dist/server.js`) en `:3011`, contra `calendarschool_test`, con `NODE_ENV=test` (captcha simulado), `APP_ORIGIN=http://localhost:5173` y `BUSINESS_DATE_OVERRIDE=2026-12-18`, con la salida guardada en un fichero para revisar el log.
- El puerto 3000 lo ocupaba el `npm run dev` de la persona usuaria (base de desarrollo y captcha real); no se tocó y se probó en otro puerto.
- Colegio con un `ADMIN` (registro y `refresh`), un `MEMBER` (invitación, aceptación y login), un curso con una clase, dos tipos de comida («Vegetariana», azul, y «Sin gluten», índigo, los colores que asigna el servidor), tres alumnos (Ana con «Vegetariana», beca y observaciones; Luis sin tipo; Pablo con «Sin gluten» que se dejó después sin comedor), un calendario (6,50 €) y la lista de la clase del 2026-12-18 con los tres como asistentes. Sin credenciales ni tokens en este informe.
- Nota: `curl.exe` de Windows no manda UTF-8 en los argumentos: se usaron nombres ASCII. El límite de intentos del registro (429, `Retry-After` 630 s tras el E2E recién ejecutado) se resolvió vaciando `rate_limit_attempts` del esquema público de `calendarschool_test`, nunca de la base de desarrollo. El login del `MEMBER` necesita la cabecera `Origin`.

## Resultados
| Petición | Esperado | Obtenido |
|---|---|---|
| `PUT /api/dining/attendance/classes/{id}/days/2026-12-18` (3 asistentes) | 200 | 200 |
| `GET /api/dining/calendars/{id}/report/classes/{classId}/days/2026-12-18/students` como `ADMIN` | 200, `no-store`, `attendees` 3, alumnos por apellidos con `mealType` `{ id, name, color }` o `null`, sin `scholarship` ni `foodType` | 200, `Cache-Control: no-store`; Abad (`null`), Mora («Sin gluten», índigo, `added: true`, sin comedor hoy) y Zapata («Vegetariana», azul); claves de cada alumno: `added, deleted, firstName, lastName, mealType, observations, studentId` |
| Sin token | 401 | 401 |
| Como `MEMBER` | 403 | 403 |
| Fecha que no existe (`2026-02-30`) | 400 | 400 |
| Día sin lista (`2026-12-17`) | 404 | 404 |

Ana tiene beca en su ficha y la respuesta no la lleva.

## Limpieza
- Backend de pruebas parado y puerto 3011 libre; el 3000 sigue siendo el `npm run dev` de la persona usuaria.
- Los datos (un colegio «Colegio Curl12 …» y alguna prueba anterior fallida de la misma sesión) quedan en `calendarschool_test`; el E2E siguiente los vacía al empezar.
- Base de desarrollo (`calendarschool`): sin cambios (siete recuentos a 0 antes y después de los tests).
- Log del backend (72 líneas): ningún nombre de alumno, observación ni petición de la lista de una clase. Los nombres de los tipos solo salen en los tres eventos `MEAL_TYPE_CREATED` de las altas del catálogo (comportamiento existente de US-CONFIG-MEALS), no en el informe.

## Outcome
- Step 10 status: PASS
