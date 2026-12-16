# Step 6 Report - E2E with Cypress (us-comedor-enlace-informe)

- Date: 2026-12-16
- Change: us-comedor-enlace-informe
- Agent: Claude Sonnet 5.5

## Commands Executed
- `npm run test:e2e -- --spec cypress/e2e/diningReports.cy.ts`
- `npm run test:e2e` (suite completa, 35 specs, headless)
- `npm run test:e2e -- --spec cypress/e2e/scheduleConfirmation.cy.ts` (repetición de la spec que falló)
- `npm run lint` y `npm run typecheck --workspaces` tras ampliar la spec

## Scenarios (en `cypress/e2e/diningReports.cy.ts`, 8 tests: 5 anteriores y 3 nuevos)
- El `ADMIN` abre `/comedor`, pulsa «Recuentos y coste» en el bloque del vigente (su `href` es `/comedor/calendarios/<id>/informe`) y llega al informe con la vista por defecto (sin parámetros en la dirección).
- Un `MEMBER` abre `/comedor`: ve el total de hoy y ningún enlace «Recuentos y coste».
- A 360 px, «Recuentos y coste» y «Ver calendario» del vigente son visibles, miden al menos 44 px de alto (`getBoundingClientRect().height`) y la página no se desplaza en horizontal.
- Los recorridos de US-COMEDOR-3 de la misma spec siguen pasando sin cambios (incluido el `MEMBER` que, al abrir el informe a mano, vuelve a `/onboarding`).
- «Solo en el vigente» y «sin calendario vigente» los cubren los tests unitarios de `DiningPage` (el E2E no archiva calendarios).

## Results
- `diningReports.cy.ts`: 8 passing, 0 failing.
- Suite completa: 35 specs, 412 tests, 411 passing, 1 failing (`scheduleConfirmation.cy.ts`, «discards a draft, which disappears while the official stays»: esperaba `/horarios/oficial` y se quedó en `/horarios/borrador`). Es una pantalla que este cambio no toca; al repetir esa spec sola, 5 passing, 0 failing, así que se trata de una intermitencia ajena al cambio. Duración de la suite: 13 min 45 s.
- `npm run lint` y `npm run typecheck --workspaces`: código de salida 0.

## Data and environment
- `calendarschool` (desarrollo) sin tocar: 27 tablas y users, schools, dining_calendars, dining_attendance_lists, students y courses a 0, como en la línea base.
- `calendarschool_test`: el E2E, por diseño, solo vacía sus datos al empezar la siguiente ejecución (los datos únicos por test evitan choques), así que quedan los de esta ejecución en el esquema `public`.
- Los puertos 3001 y 4173 quedaron libres.

## Outcome
- Step 6 status: PASS (con una intermitencia ajena documentada)
