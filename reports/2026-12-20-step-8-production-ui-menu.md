# Paso 8: comprobación en producción (us-ui-menu)

- Fecha: 2026-12-20
- Cambio: us-ui-menu
- Agente: Claude Sonnet 5.5

## Despliegue

- PR #216 integrada en `main`.
- CI de `main` (run 50667051592): «Lint, tests y build», «E2E con Cypress» y «Desplegar en producción» en verde, con el smoke test incluido. No hay migraciones: el cambio es solo de frontend.

## Comprobaciones HTTP (`https://app.calendarschools.es`)

| Comprobación                      | Resultado                            |
| --------------------------------- | ------------------------------------ |
| `GET /api/health`                 | `200`, `database: up`                |
| `GET /comedor`                    | `200`, con `Content-Security-Policy` |
| Bundle `assets/index-3dTXdUa0.js` | sin la etiqueta `"Inicio"`           |
| `node scripts/smoke.mjs`          | 3 de 3 OK                            |

## Comprobación manual (persona usuaria, navegador real)

- Comprobó que el menú lateral empieza por «Comedor» y no tiene «Inicio», que la portada empieza por la tarjeta «Comedor» y que la marca lleva a la portada.
- Resultado comunicado por la persona usuaria: «todo ok».

## Incidencias

- Ninguna. El smoke test se ejecutó con `NODE_OPTIONS=--use-system-ca` y `curl` con `--ssl-no-revoke`, como en pasos anteriores.

## Resultado

- Paso 8: PASS
