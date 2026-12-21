# Paso 11: E2E con Cypress (us-config-meals-color)

Fecha: 2026-12-21. Rama: `feature/us-config-meals-color`.

## Spec ampliada

`frontend/cypress/e2e/settings.cy.ts` (de 7 a 10 tests):

- El recorrido del administrador comprueba los colores por defecto: el primer tipo creado sale «Azul» y el segundo «Añil», también tras recargar. Las filas se leen ahora por `data-testid="meal-type-name"`, porque cada fila lleva además el color y el botón.
- Cambiar el color:
  - «Cambiar color de Halal» abre el diálogo «Color de Halal», con 12 opciones y «Azul» marcado;
  - «Añil» (el de «Vegetariana») está deshabilitado con «En uso: Vegetariana»;
  - elegir «Naranja» y guardar (`PATCH` `200`) cierra el diálogo, anuncia «Color de «Halal» cambiado a Naranja», devuelve el foco al botón y el color se conserva tras recargar.
- Escape cierra el diálogo sin enviar ningún `PATCH`, la fila conserva su color y el foco vuelve al botón.
- Un `PATCH` directo a la API con el color de otro tipo responde `409 MEAL_TYPE_COLOR_IN_USE`.
- A 360 y a 1280 px, con un nombre de 100 caracteres sin espacios: sin desplazamiento horizontal ni con el diálogo abierto, y los botones «Añadir» y «Cambiar color» y las opciones de color miden al menos 44 px.
- No hay otros E2E que dependan del texto de las filas de tipos de comida.

## Resultado

- `settings.cy.ts` en modo headless: **10 de 10**.
- `npm run test:e2e` completo: **444 de 444 tests pasan** (9 min 52 s), sin fallos.
- Puertos 3001 y 4173 libres al terminar.
- Un primer intento falló porque el `input` de una opción es hermano de su `label` y no hijo (se busca por su `id`).

## Base de datos de test

El E2E vacía las tablas al empezar cada ejecución y nunca al terminar (ver `CLAUDE.md`), así que el esquema `public` de `calendarschool_test` conserva los datos de esta ejecución. La migración `meal_type_color` se aplicó a ese esquema al arrancar el E2E (`_prisma_migrations` 27). `calendarschool` (desarrollo) coincide con la línea base del paso 9.
