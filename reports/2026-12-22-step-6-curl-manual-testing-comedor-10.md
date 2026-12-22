# Step 6 Report - Pruebas manuales con curl

- Date: 2026-12-22
- Change: us-comedor-10-informes
- Agent: Claude

El cambio no toca la API (solo el `summary` del contrato): se comprueba que el informe responde igual.

## Entorno
- Backend compilado (`backend/dist/server.js`) en `:3000`, contra `calendarschool_test`, con `NODE_ENV=test` (captcha simulado) y `BUSINESS_DATE_OVERRIDE=2026-12-18`.
- Colegio, `ADMIN` y `MEMBER` (por invitación) creados con la API; sin credenciales ni tokens en este informe.

## Resultados
| Petición | Esperado | Obtenido |
|---|---|---|
| `GET /api/dining/calendars/{id}/report` como `ADMIN` | 200, `Cache-Control: no-store`, `report` con `days` | 200, `no-store`, informe del 2026-09-08 al 2027-06-22 |
| Mismo `GET` sin token | 401 | 401 `INVALID_SESSION` |
| `GET` con un id inexistente | 404 | 404 `NOT_FOUND` |
| Mismo `GET` como `MEMBER` | 403 | 403 `FORBIDDEN` |

## Limpieza
- Backend parado y puerto 3000 libre (0 procesos escuchando).
- Los datos creados (un colegio «Colegio Curl …» con calendario e invitación) quedan en el esquema `public` de `calendarschool_test`, que ya contenía restos de E2E anteriores (181 colegios); el E2E de la ejecución siguiente los vacía al empezar, y la base de desarrollo no se tocó.

## Outcome
- Step 6 status: PASS
