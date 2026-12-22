# Paso 11: E2E con Cypress (us-comedor-9-pasar-lista-tipo-comida)

Fecha: 2026-12-22.

## Specs tocadas

`cypress/e2e/diningAttendance.cy.ts` pasa en local en modo headless: 8 de 8 (13 s). Casos nuevos o cambiados:

- el miembro ve el chip «Sin gluten» de Ana con el color de su estilo y `aria-describedby`, ninguno en Luis (que no tiene tipo) y ninguna marca de beca;
- añadir a Pablo (sin comedor, con «Vegetariana») muestra su chip antes y después de guardar y de recargar;
- un `ADMIN` ve lo mismo;
- cambiar el color de un tipo por la API se refleja en la lista;
- a 360 px, con un tipo de 100 caracteres, sin desplazamiento horizontal y con casillas de al menos 44 px.

La siembra crea los tipos por la API y deja a Pablo sin comedor con un `PUT` (el tipo se conserva). El resto de specs no escribía la beca del panel.

## E2E completo

- **En local:** `npm run test:e2e` no llegó a terminar: Claude Code lo detuvo porque el equipo se quedó sin memoria (no es un fallo de los tests; hasta ese punto no había ninguno). Se pararon a mano el backend (:3001), la vista previa (:4173) y Cypress que quedaron huérfanos, y los puertos 3000, 3001 y 4173 quedaron libres. No se repitió.
- **En la CI:** el E2E completo pasó en la PR #223 y en el CI de `main` tras integrarla.

## Base de datos de test

El E2E vacía las tablas del esquema `public` de `calendarschool_test` al empezar y nunca al terminar, así que conserva los datos de la última ejecución (la del E2E completo interrumpido: 179 colegios, 93 alumnos…). No es una línea base que restaurar; la base de desarrollo no se toca (vuelve a `_prisma_migrations` 28 y `municipalities` 542).
