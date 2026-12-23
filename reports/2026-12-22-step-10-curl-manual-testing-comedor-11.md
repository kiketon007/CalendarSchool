# Step 10 Report - Pruebas manuales con curl

- Date: 2026-12-22
- Change: us-comedor-11-asistentes-tipo-comida
- Agent: Claude

## Entorno
- Backend compilado (`backend/dist/server.js`) en `:3011`, contra `calendarschool_test`, con `NODE_ENV=test` (captcha simulado) y `BUSINESS_DATE_OVERRIDE=2026-12-18`.
- El puerto 3000 lo ocupaba el `npm run dev` de la persona usuaria (backend de desarrollo con `tsx`, base de desarrollo y captcha real); no se tocó y se probó en otro puerto.
- Colegio con un `ADMIN` (registro y `refresh`), un `MEMBER` (invitación, aceptación y login), un curso con una clase, dos tipos de comida («Vegetariana» y «Sin gluten»), cuatro alumnos con comedor (2 «Vegetariana», 1 «Sin gluten», 1 sin tipo), un calendario (6,50 €) y la lista de la clase del 2026-12-18 con los cuatro como asistentes. Sin credenciales ni tokens en este informe.
- Nota: `curl.exe` de Windows no manda UTF-8 en los argumentos: «1º Primaria» dio `INVALID_CHARACTERS`; se usó un nombre ASCII.

## Resultados
| Petición | Esperado | Obtenido |
|---|---|---|
| `PUT /api/dining/attendance/classes/{id}/days/2026-12-18` (4 asistentes) | 200 | 200 |
| `GET /api/dining/calendars/{id}/report?from=2026-12-18&to=2026-12-18` como `ADMIN` | 200, `no-store`, `mealTypes` en orden con la fila nula al final | 200, `no-store`; «Sin gluten» 1, «Vegetariana» 2 y sin tipo 1 |
| Suma de `mealTypes` frente a `attendees` del día | iguales | 4 y 4 |
| Informe de una semana (14 a 18 de diciembre) | `mealTypes: null` en cada día | `null` en todos |
| Informe del calendario completo (sin rango) | `mealTypes: null` en cada día | `null` en todos |
| Un sábado (19 de diciembre) | sin días | 0 días |
| Sin token | 401 | 401 |
| Rango invertido | 400 | 400 |
| Como `MEMBER` | 403 | 403 |

El orden sale como pide la spec (por nombre en castellano y sin tipo al final) y cada fila lleva el color de su tipo.

## Limpieza
- Backend de pruebas parado y puerto 3011 libre; el 3000 sigue siendo el `npm run dev` de la persona usuaria.
- Los datos (un colegio «Colegio Curl11 …», con alguna prueba anterior fallida de la misma sesión) quedan en `calendarschool_test`, que ya contenía restos de E2E; el borrado de un colegio falla por la clave ajena de `users`, y el E2E siguiente los vacía al empezar.
- Base de desarrollo (`calendarschool`): sin cambios (siete recuentos a 0 antes y después).
- Los logs no se revisaron en esta prueba (el backend arrancó con `stdio` descartado); que el informe no escribe tipos de comida lo cubre `diningReports.int.test.ts` (`logs nothing about students when reporting`).

## Outcome
- Step 10 status: PASS
