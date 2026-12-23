# Step 11 Report - E2E con Cypress

- Date: 2026-12-23
- Change: us-comedor-12-lista-clase-tipo-comida
- Agent: Claude

## Tests
- `frontend/cypress/e2e/diningReports.cy.ts`, en «los alumnos de una clase del día»:
  - el test de expandir y plegar ahora comprueba el chip del tipo («Vegetariana») con su fondo de color solo en quien tiene tipo, que ninguna fila dice «Beca» aunque Marta la tenga en su ficha, y que «Añadido» sigue;
  - test nuevo: con un tipo de nombre largo, a 360 px no hay desplazamiento horizontal y el HTML exportado lleva el chip con su color en línea, `print-color-adjust: exact` y «Añadido», y no lleva «Beca».
- `axe` con los 12 colores lo cubren los tests de componente (`DiningClassStudents.test.tsx`).

## Resultados
- `diningReports.cy.ts` en modo headless: 21 passing (20 de antes + 1 nuevo).
- Suite completa (`npm run test:e2e`, 10 min 31 s): 459 tests, 458 passing, 1 failing: `scheduleConfirmation.cy.ts` («discards a draft, which disappears while the official stays», un `url` que esperaba `/horarios/oficial` y seguía en `/horarios/borrador` tras 4 s). No toca el comedor. Vuelto a ejecutar solo: 5/5 passing. Se considera inestable por tiempos y queda anotado.

## Base de datos y puertos
- `calendarschool` (desarrollo): siete recuentos a 0 antes y después.
- `calendarschool_test`: la vacía el E2E al empezar y nunca al terminar; quedan los datos de las ejecuciones y de las pruebas con curl.
- Puertos 3001, 4173 y 3011 libres; el 3000 sigue siendo el `npm run dev` de la persona usuaria.

## Outcome
- Step 11 status: PASS (con un test ajeno inestable)
