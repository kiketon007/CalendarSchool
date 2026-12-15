# Step 13 Report - E2E Testing with Cypress (us-comedor-asistencia)

Fecha: 2026-12-15.

## Spec nueva

`frontend/cypress/e2e/diningAttendance.cy.ts` (6 tests, en modo headless contra el build servido con `vite preview` y un backend real con `BUSINESS_DATE_OVERRIDE` fijado por `scripts/e2e.mjs` en el último día laborable):

1. Un `MEMBER` ve que hoy hay comedor, elige la clase, marca a todos, desmarca a uno, guarda y, tras recargar, ve la lista guardada.
2. Guardar la lista vacía: «Lista guardada» y «0 de 2» tras recargar.
3. Añadir a un alumno sin comedor («Añadido», cuenta en el recuento), guardar, recargar y quitarlo.
4. Aviso de cambios sin guardar al salir por la barra lateral: «Seguir en la lista» (foco inicial) y «Salir sin guardar».
5. Un administrador corrige la lista de un día pasado; el calendario rechaza marcar ese día sin comedor, rechaza acortar el periodo antes de la lista y exige confirmar los días sin lista al archivar.
6. El panel a 360 px sin desplazamiento horizontal y con filas de al menos 44 px.

## Ejecución

- `npm run test:e2e -- --spec cypress/e2e/diningAttendance.cy.ts`: 6 de 6.
- `npm run test:e2e` completo: 34 specs, **404 tests, todos en verde** (9 min 26 s).

Specs existentes actualizadas: `diningCalendar.cy.ts` (el diálogo de archivar ofrece «Archivar de todos modos» cuando el curso ya empezó) y `students.cy.ts` (al volver a «Sí» tras la baja del comedor reaparece el tipo de comida guardado).

## Base de datos

El E2E solo escribe en `calendarschool_test` (la limpieza se hace al empezar la siguiente ejecución). La base de desarrollo no se tocó: 0 filas en `schools`, `users`, `students` y las tablas del comedor. Los puertos 3001 y 4173 quedan libres.
