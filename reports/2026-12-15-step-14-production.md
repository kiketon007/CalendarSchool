# Paso 14: despliegue y comprobación en producción (us-comedor-calendario)

Fecha: 2026-12-15.

## Integración y despliegue (14.1)

- PR #190 integrada en `main` (`5a5897f`). Un primer CI de la rama falló por cuatro errores `@typescript-eslint/require-await` en `backend/test/support/inMemoryDiningRepository.ts`; se corrigieron en `68b99ac` antes de integrar.
- CI de `main` (run 49490234299): «Lint, tests y build», «E2E con Cypress» y «Desplegar en producción» en verde.
- Migración: `22 migrations found`, `Applying migration 20261214120000_add_dining_calendars` y `All migrations have been successfully applied`.
- El smoke test del despliegue (`node scripts/smoke.mjs`) pasó.

## Comprobaciones con curl contra `https://app.calendarschools.es` (14.2)

| Comprobación | Resultado |
|---|---|
| `GET /comedor` | `200`, `text/html`, con `Content-Security-Policy` y `X-Content-Type-Options: nosniff` (sirve la SPA) |
| Bundle JS enlazado desde `/comedor` | contiene los textos nuevos del comedor |
| `GET /api/dining/calendars` sin token | `401 INVALID_SESSION` |
| `POST /api/dining/calendars` sin token | `401 INVALID_SESSION` (no se crea ningún dato) |

## Prueba en navegador real (14.2)

La persona usuaria lo probó en un navegador real, en escritorio y en el móvil: como `ADMIN` creó el calendario, marcó días y cambió el precio, y como `MEMBER` vio `/comedor` con el texto informativo. Todo correcto.
