# Paso 12: E2E con Cypress (us-config-meals)

Fecha: 2026-12-19. Rama: `feature/us-config-meals`.

## Specs nuevas y adaptadas

- `settings.cy.ts` (nueva, 7 tests):
  - el administrador entra desde la barra lateral, ve el vacío, añade «Vegetariana» y « halal » (el campo se vacía y conserva el foco, y un `role="status"` lo confirma), ve el orden («halal», «Vegetariana») y el total, intenta «VEGETARIANA » y ve el `409` con el campo marcado y lo escrito conservado, y tras recargar la lista se conserva;
  - valida el nombre en el navegador sin enviar nada;
  - llega también desde la tarjeta «Configuración» de `/onboarding`, con `aria-current` en la barra;
  - un `MEMBER` no ve la entrada ni la tarjeta y `/configuracion` lo lleva a `/onboarding` sin pedir la lista;
  - un `MEMBER` que llama a `GET /api/meal-types` recibe `403`;
  - a 360 y a 1280 px no hay desplazamiento horizontal, también con un nombre de 100 caracteres sin espacios, y «Añadir» mide al menos 44 px.
- `shell.cy.ts`: el grupo «Administración» tiene dos enlaces, «Usuarios» y «Configuración» (en ese orden), y un `MEMBER` no ve ninguno.
- `onboarding.cy.ts`: un `MEMBER` no ve la tarjeta «Configuración» y, a 360 px, hay diez tarjetas en una columna.

## Resultado

- Las tres specs, en modo headless: 22 de 22 tests pasan (`settings` 7, `shell` 11, `onboarding` 4).
- `npm run test:e2e` completo: **430 de 430 tests pasan** en la segunda ejecución, sin fallos.
- Puertos 3000, 3001 y 4173 libres al terminar.

## Incidencias

- **Un desbordamiento real a 360 px, detectado por el E2E y no por jsdom.** La primera ejecución de `settings.cy.ts` falló en el test del nombre de 100 caracteres sin espacios (`scrollWidth` 863 frente a 360): el aviso de confirmación, que repite el nombre, no se partía. Se añadió `text-break` al `role="status"` y un test unitario fija la clase.
- **Un fallo intermitente ajeno a esta historia.** En la primera ejecución completa (429 de 430), `scheduleConfirmation.cy.ts` > «discards a draft, which disappears while the official stays» no llegó a `/horarios/borrador` a tiempo tras pulsar «Ver horario». Repetida en solitario pasó 5 de 5 y la suite completa repetida pasó 430 de 430; no se ha tocado esa spec ni nada que use.
- `describe.each` no existe en Mocha (Cypress): la spec nueva usa `forEach` sobre las dos anchuras.

## Base de datos de test

El E2E vacía las tablas al empezar cada ejecución y nunca al terminar (ver `CLAUDE.md`), así que el esquema `public` de `calendarschool_test` conserva los datos de la última ejecución (incluidas 4 filas de `meal_types` de `settings.cy.ts`), como ya los conservaba antes. `calendarschool` (desarrollo) y los esquemas `test_1` a `test_4` coinciden con la línea base: `_prisma_migrations` 26 y `municipalities` 542, sin más filas.
