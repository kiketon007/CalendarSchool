# Step 6 Report - Manual Endpoint Testing with curl (us-comedor-meses-calendario)

- Date: 2026-12-17
- Change: us-comedor-meses-calendario
- Agent: Claude Opus 5.5

El cambio no crea ni modifica endpoints (solo frontend). Se comprueba con `curl` lo que la agrupación por meses da por supuesto: el informe del calendario completo (sin rango) trae los días de comedor de varios meses con su estado, asistentes y coste, ya recortados al periodo, y su suma es la de los totales.

## Entorno
Backend local en `:3000` con un fichero de entorno temporal (sin secretos de reCAPTCHA, que activa el verificador falso) sobre la base `calendarschool` migrada y vacía. El recorrido registra un colegio y un administrador, crea un curso con una clase y una alumna, y un calendario del comedor de 60 días atrás a 150 días adelante (6,50 €). La clase se lleva a antes del calendario con un `UPDATE`, como hace el E2E, para que se esperen los días pasados. Se guardan las listas de dos días de noviembre, y el miembro entra por invitación (las peticiones de sesión llevan `Origin`).

## Resultados

| Caso | Respuesta |
|---|---|
| `POST /api/auth/register`, curso, alumna, calendario | `201` |
| `PUT /api/dining/attendance/...` (2 días de noviembre) | `200` |
| `GET /api/dining/calendars/{id}/report` sin rango (administrador) | `200`, `Cache-Control: no-store`; `from` 2026-10-18 y `to` 2027-05-16, `today` 2026-12-17, `upToToday` cierto |
| Sin token | `401` |
| `MEMBER` real (invitación aceptada `201`, login `204`) | `403` `FORBIDDEN` |

Días del informe agrupados por mes (lo que calcula `groupDaysByMonth` en el navegador):

| Mes | Días | Estados | Asistentes | Coste |
|---|---|---|---|---|
| 2026-10 (desde el 18) | 10 | 10 sin lista | 0 | 0 |
| 2026-11 | 21 | 2 completos, 19 sin lista | 2 | 1300 |
| 2026-12 (en curso) | 23 | 12 sin lista, 11 pendientes | 0 | 0 |
| 2027-01 a 2027-04 | 21, 20, 23, 22 | todos pendientes | 0 | 0 |
| 2027-05 (hasta el 16) | 10 | todos pendientes | 0 | 0 |

La suma de los meses es la de `totals`: 2 asistentes, 1300 céntimos, 41 días sin lista (10 + 19 + 12) y 107 pendientes (11 + 21 + 20 + 23 + 22 + 10).

## Limpieza
- Se vaciaron con `TRUNCATE … CASCADE` todas las tablas de `calendarschool` salvo `_prisma_migrations` y `municipalities`.
- Comprobación posterior: 27 tablas; users, schools, dining_calendars, dining_attendance_lists, students y courses a 0, igual que la línea base del paso 5; `municipalities` conserva sus 542 filas.
- Se paró el backend (el proceso que escuchaba en el puerto 3000) y el puerto quedó libre.
- No se guardan contraseñas ni tokens en este informe; se borraron los ficheros temporales (entorno, cookies, cuerpos, script y log).

## Outcome
- Step 6 status: PASS
