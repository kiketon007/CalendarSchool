# Paso 9: E2E con Cypress (us-ui-edit-nombres-clicables)

Fecha: 2026-12-19. Rama: `feature/us-ui-edit-nombres-clicables`.

## Specs adaptadas

- `courses.cy.ts`: pulsar el nombre de un curso abre `/cursos/<id>/editar` (con el nombre en el formulario), a 1280 px (`tbody th a`) y a 360 px (`main li h3 a`), y el enlace está subrayado (`text-decoration-line: underline`).
- `professors.cy.ts`:
  - la tabla tiene cuatro cabeceras y ninguna «Cargo», y la fila no muestra el cargo;
  - el test de edición ya no busca el cargo en la fila: abre la edición desde el nombre y comprueba en el formulario que «Director» sigue guardado;
  - pulsar el nombre abre la edición a 1280 px y a 360 px.
- `students.cy.ts`: con `?comedor=si`, pulsar el nombre abre la edición (el `href` solo lleva el identificador), «Cancelar» vuelve a `/alumnos?comedor=si`; a 360 px el nombre del `h3` abre la edición.
- `subjects.cy.ts`: el `ADMIN` pulsa el nombre a 1280 px y a 360 px y llega a la edición, subrayado; un `MEMBER` ve el `h3` sin enlace.
- `constraints.cy.ts`: el `ADMIN` pulsa «1º Primaria» en la regla de franjas prohibidas de Religión y llega a su cuadrícula; un `MEMBER` pulsa «1º Primaria: ver Máximo al día de Inglés» y llega a la carga sin poder guardar; a 360 px el enlace está dentro del `dd` del curso.

## Resultado

- Las cinco specs en modo headless: **145 de 145** (courses 39, professors 31, students 36, subjects 29, constraints 10).
- `npm run test:e2e` completo: **438 de 438 tests pasan**, sin fallos ni reintentos.
- Puertos 3000, 3001 y 4173 libres al terminar.

## Incidencias

- `npm run lint` detectó dos aserciones de tipo innecesarias en `subjects.cy.ts` (`width as number`); corregidas.
- Las tres pruebas con `a[aria-label^="Editar"]` existentes no se ven afectadas: los enlaces nuevos de `/reglas` empiezan por el curso («1º Primaria: editar …»), no por «Editar».

## Base de datos de test

El E2E vacía las tablas al empezar cada ejecución y nunca al terminar (ver `CLAUDE.md`), así que el esquema `public` de `calendarschool_test` conserva los datos de la última ejecución. `calendarschool` (desarrollo) y los esquemas `test_1` a `test_4` coinciden con la línea base del paso 7 (`_prisma_migrations` 26 y `municipalities` 542, sin más filas).
