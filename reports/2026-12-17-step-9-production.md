# Step 9 Report - Production (us-comedor-meses-calendario)

- Date: 2026-12-17
- Change: us-comedor-meses-calendario
- Agent: Claude Sonnet 5.5

## Despliegue
- PR #205 integrada en `main` (`29470f8`) por la persona usuaria.
- El primer CI de `main` (run 50077377250) falló en «E2E con Cypress» por un test intermitente de `courses.cy.ts` (un modal que no se cerró en 4 s), ajeno a este cambio y que había pasado con el mismo código en la PR y en local. Al relanzar el job, E2E, «Lint, tests y build» y «Desplegar en producción» quedaron en verde; el smoke test va dentro del despliegue.

## Comprobaciones por HTTP en `https://app.calendarschools.es`
- `GET /api/health`: `200` (`status: ok`, `database: up`).
- `GET /comedor`: `200`, con la CSP.
- El bundle `index-CqLt-iLC.js` contiene `dining.report.months`, `months.toggle`, `months.title` y `byMonth`.
- `GET /api/dining/calendars/{id}/report` sin token: `401`.

## Comprobación en navegador real (persona usuaria, `ADMIN`)
- Pestaña «Calendario»: días agrupados por meses, plegados, con días, asistentes, coste y «Avisos».
- Expandir un mes muestra sus días; se vuelve a plegar.
- «Exportar a HTML»: documento con las tablas «Meses» y «Clases», sin filas de días.
- Confirmado por la persona usuaria: «Todo ok».

## Outcome
- Step 9 status: PASS
