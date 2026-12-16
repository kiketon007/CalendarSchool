# Step 5 Report - Manual Endpoint Testing with curl (us-comedor-enlace-informe)

- Date: 2026-12-16
- Change: us-comedor-enlace-informe
- Agent: Claude Sonnet 5.5

El cambio no crea ni modifica endpoints (solo frontend). Se comprueba con `curl` lo que el enlace nuevo da por supuesto: el acceso al informe del calendario vigente (criterio 5 de la historia).

## Entorno
Backend local en `:3000` con un fichero de entorno temporal (sin secretos de reCAPTCHA, que activa el verificador falso) sobre la base `calendarschool` migrada y vacía. El recorrido registra un colegio y un administrador, crea un calendario del comedor (30 días atrás a 150 días adelante, 6,50 €), genera una invitación `MEMBER`, la acepta y entra con esa cuenta.

## Resultados

| Caso | Respuesta |
|---|---|
| `POST /api/auth/register` | `201` |
| `POST /api/dining/calendars` (administrador) | `201` |
| `GET /api/dining/calendars/{id}/report?from=…&to=…` del calendario vigente, administrador | `200` |
| Lo mismo sin token | `401` |
| `POST /api/invitations/accept` (miembro) | `201` |
| El miembro pide el informe del calendario vigente | `403 FORBIDDEN` |
| El miembro pide `GET /api/dining/today` | `200` |

## Limpieza
- Se paró el backend (PID 84544) y el puerto 3000 quedó libre.
- Se vaciaron con `TRUNCATE … CASCADE` todas las tablas de `calendarschool` salvo `_prisma_migrations` y `municipalities` (como `resetDatabase()`).
- Comprobación posterior: 27 tablas; users, schools, dining_calendars, dining_attendance_lists, students y courses a 0, igual que la línea base del paso 4.
- No se guardan contraseñas ni tokens en este informe.

## Outcome
- Step 5 status: PASS
