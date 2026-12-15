# Paso 15: despliegue y comprobación en producción (us-comedor-asistencia)

Fecha: 2026-12-15.

## Integración y despliegue (15.1)

- PR #192 integrada en `main` (`1728e9e`). CI de `main` (run 49569379165): «Lint, tests y build», «E2E con Cypress» y «Desplegar en producción» en verde.
- Migración: `Applying migration 20261215131504_add_dining_attendance` y `All migrations have been successfully applied`. El smoke test (`node scripts/smoke.mjs`) pasó.

## Comprobaciones con curl contra `https://app.calendarschools.es` (15.2)

| Comprobación | Resultado |
|---|---|
| `GET /comedor/asistencia/<uuid>` | `200`, sirve la SPA con `Content-Security-Policy` |
| Bundle JS enlazado desde `/comedor` | contiene «Pasar lista» |
| `GET /api/dining/today` sin token | `401 INVALID_SESSION` |
| `GET` y `PUT /api/dining/attendance/classes/<uuid>/days/<fecha>` sin token | `401 INVALID_SESSION` (no se crea ningún dato) |

## Prueba en navegador real (15.2)

La persona usuaria lo probó en un navegador real, en escritorio y en el móvil: como `MEMBER` pasó lista de una clase, y como `ADMIN` corrigió un día pasado. Todo correcto.
