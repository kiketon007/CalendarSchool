# Paso 13 · Comprobación en producción · US-COMEDOR-11

Fecha: 2026-12-23 · PR #227 integrada en `main` (`8c525dc`).

## Despliegue

- Run de CI de `main` (51270952340): **success**, con los tres jobs en verde: «Lint, tests y build», «E2E con Cypress» y «Desplegar en producción».
- Smoke test del despliegue: 4 comprobaciones OK (`GET /`, `GET <execute-api>/api/health` sin `X-Origin-Verify`, `POST /api/auth/login` y `GET /api/health`).

## Bundle de producción

`https://app.calendarschools.es/assets/index-BwH3qSIy.js` (el que referencia el `index.html` servido):

| Texto | Apariciones |
| --- | --- |
| `Por tipo de comida` | 1 |
| `Ningún asistente este día` | 1 |
| `By meal type` | 1 |
| `No attendees this day` | 1 |

## Comprobación visual

Confirmado por la persona usuaria (2026-12-23), con un navegador real: la sección «Por tipo de comida» en la pestaña «Día» del informe, con cada tipo sobre su color.
