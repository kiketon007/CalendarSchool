# Paso 6: E2E con Cypress (us-ui-menu)

Fecha: 2026-12-20. Rama: `feature/us-ui-menu`.

## Specs adaptadas

- `shell.cy.ts`:
  - la barra a 1280 px y el panel de 360 px listan los 8 enlaces de «Espacio de trabajo» con «Comedor» primero y sin «Inicio»;
  - «Comedor» es el único enlace activo en `/comedor/asistencia/<uuid>`;
  - en `/onboarding` ningún enlace de la barra lleva `aria-current`.
- `onboarding.cy.ts`:
  - la primera tarjeta es «Comedor» y las ocho secciones van en el nuevo orden;
  - la barra no tiene «Inicio» y su único enlace a `/onboarding` es la marca, sin `aria-current`;
  - la vuelta a la portada desde una sección se hace con la marca.
- No hay otros usos de `es.shell.home` ni de «Inicio» como enlace del menú en `cypress/` (las demás coincidencias son campos de hora de calendarios y «Inicio de sesión»).

## Resultado

- `shell.cy.ts` y `onboarding.cy.ts` en modo headless: **18 de 18** (14 y 4).
- `npm run test:e2e` completo: **441 de 441 tests pasan**, sin fallos ni reintentos.
- Puertos 3001 y 4173 libres al terminar.

## Base de datos de test

El E2E vacía las tablas al empezar cada ejecución y nunca al terminar (ver `CLAUDE.md`), así que el esquema `public` de `calendarschool_test` conserva los datos de la última ejecución (por eso cambian los recuentos de `rate_limit_attempts` y `refresh_tokens` frente a la línea base del paso 4). `calendarschool` (desarrollo) y los esquemas `test_<n>` coinciden con la línea base (`_prisma_migrations` 26 y `municipalities` 542, sin más filas).
