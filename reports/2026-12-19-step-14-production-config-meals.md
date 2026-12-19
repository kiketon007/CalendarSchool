# Paso 14: comprobación en producción (us-config-meals)

- Fecha: 2026-12-19
- Cambio: us-config-meals
- Agente: Claude Sonnet 5.5

## Despliegue

- PR #212 integrada en `main`.
- CI de `main` (run 50511083408): «Lint, tests y build», «E2E con Cypress» y «Desplegar en producción» en verde, con el smoke test incluido. El despliegue aplicó la migración `20261219114811_meal_types` (una tabla nueva).

## Comprobaciones HTTP (`https://app.calendarschools.es`)

| Comprobación                      | Resultado                                                     |
| --------------------------------- | ------------------------------------------------------------- |
| `GET /api/health`                 | `200`, `database: up`                                         |
| `GET /configuracion`              | `200`, con `Content-Security-Policy`                          |
| `GET /api/meal-types` sin token   | `401` (una ruta inexistente da `404`: la ruta está desplegada) |
| Bundle `assets/index-CASB4Jph.js` | contiene `api/meal-types`                                     |
| `node scripts/smoke.mjs`          | 3 de 3 OK                                                     |

## Comprobación manual (persona usuaria, navegador real, rol `ADMIN`)

- Dio de alta un tipo de comida desde `/configuracion`.
- Resultado comunicado por la persona usuaria: «todo ok».

## Incidencias

- `node scripts/smoke.mjs` falló al principio con `SELF_SIGNED_CERT_IN_CHAIN` (certificado autofirmado en la cadena del equipo local, no de producción); con `NODE_OPTIONS=--use-system-ca` pasó. `curl` necesita `--ssl-no-revoke` en este equipo.

## Resultado

- Paso 14: PASS
