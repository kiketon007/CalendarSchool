# Paso 11: comprobación en producción (us-ui-edit-nombres-clicables)

- Fecha: 2026-12-20
- Cambio: us-ui-edit-nombres-clicables
- Agente: Claude Sonnet 5.5

## Despliegue

- PR #214 integrada en `main`.
- CI de `main` (run 50537603504): «Lint, tests y build», «E2E con Cypress» y «Desplegar en producción» en verde, con el smoke test incluido. No hay migraciones: el cambio es solo de frontend.

## Comprobaciones HTTP (`https://app.calendarschools.es`)

| Comprobación                      | Resultado                                  |
| --------------------------------- | ------------------------------------------ |
| `GET /api/health`                 | `200`, `database: up`                      |
| `GET /cursos`                     | `200`, con `Content-Security-Policy`       |
| Bundle `assets/index-6pgYdDRA.js` | contiene `courseEditAria`                  |
| `node scripts/smoke.mjs`          | 3 de 3 OK                                  |

## Comprobación manual (persona usuaria, navegador real)

- Pulsó el nombre en los listados y abrió la pantalla de edición correspondiente.
- Resultado comunicado por la persona usuaria: «todo ok».

## Incidencias

- Ninguna. Se usó `NODE_OPTIONS=--use-system-ca` para el smoke test, como en el paso 14 anterior.

## Resultado

- Paso 11: PASS
