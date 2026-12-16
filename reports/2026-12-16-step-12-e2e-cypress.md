# Step 12 Report - E2E Testing with Cypress (us-comedor-informes)

Fecha: 2026-12-16.

## Spec nueva

`frontend/cypress/e2e/diningReports.cy.ts` (5 tests, headless contra el build servido con `vite preview` y un backend real con `BUSINESS_DATE_OVERRIDE` en el último día laborable):

1. Un día con la lista de la clase A y sin la de B: el día es «Incompleto», con 1 asistente y 6,50 €, y B se ve «Sin lista». Se llega desde «Recuentos y coste» del calendario.
2. El mes con un día sin lista: tabla de días y de clases y el aviso de los días que no suman.
3. El calendario completo con los estados Completo, Incompleto y Sin lista, 4 asistentes y el coste registrado de 26,00 €, y la exportación a HTML leída de la carpeta de descargas con las mismas cifras, `@page { size: A4 }` y sin botones.
4. Un `MEMBER` ve cuántos alumnos han comido hoy en `/comedor` y `/comedor/calendarios/:id/informe` lo lleva a `/onboarding`.
5. El mes a 360 px como tarjetas, sin tablas y sin desplazamiento horizontal.

Para que haya días «incompletos» el E2E necesita clases anteriores al calendario (se crean hoy): se añadió la tarea de Cypress `backdateClasses` (`scripts/e2eData.mjs`, solo sobre bases `*_test`, con su test de integración).

## Ejecución

- `npm run test:e2e -- --spec cypress/e2e/diningReports.cy.ts`: 5 de 5. Un primer intento falló dos veces: las clases se creaban hoy y ningún día salía incompleto (se resolvió con `backdateClasses`), y un `cy.stub` de `createObjectURL` sin alias (se sustituyó por leer la descarga del disco).
- `npm run test:e2e` completo: **409 tests, todos en verde** (9 min 43 s).

## Base de datos

El E2E solo escribe en `calendarschool_test`. La base de desarrollo conserva 0 filas en las tablas del comedor y en `schools`, `users` y `students`.
