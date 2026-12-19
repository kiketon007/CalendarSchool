## Why

En los listados de cursos, profesores, alumnos, asignaturas y reglas, el nombre de cada elemento es texto plano y para editarlo hay que buscar el botón «Editar» al final de la fila. US-UI-EDIT_a a e (`docs/User_Stories_MVP.md`, módulo «Administración y mejoras de navegación», validadas por el responsable de producto el 2026-12-18 y precisadas en la exploración del 2026-12-19) piden que el nombre lleve directamente a su edición. Salen del uso real de la aplicación y no tienen sección propia en el PRD, que es lo que justifica su validación expresa.

Son cinco historias independientes; la persona usuaria decidió hacerlas en un solo cambio porque comparten el patrón, solo tocan el frontend y no cambian la API.

## What Changes

- **`/cursos` (US-UI-EDIT_a):** el nombre del curso es un enlace a `/cursos/<id>/editar`, en la cabecera de su fila y en el `h3` de su tarjeta, para los dos roles. Siguen «Carga horaria», «Profesores», «Editar» y «Borrar».
- **`/profesores` (US-UI-EDIT_b):** el nombre del profesor es un enlace a `/profesores/<id>/editar`, para los dos roles; la columna «Cargo» desaparece de la tabla y el cargo, de las tarjetas. El campo «Cargo» sigue en el formulario de alta y de edición, con su validación y su guardado. Siguen «Editar», «Disponibilidad» y «Borrar».
- **`/alumnos` (US-UI-EDIT_c):** el nombre del alumno es un enlace a `/alumnos/<id>/editar`, para los dos roles, que conserva los filtros y la página al volver igual que «Editar». El tipo de comida y las observaciones siguen sin aparecer en el listado, la URL o el texto accesible.
- **`/asignaturas` (US-UI-EDIT_d):** el nombre de la asignatura es un enlace a `/asignaturas/<id>/editar` **solo para el `ADMIN`** (un `MEMBER` no puede editar asignaturas y ve el nombre como texto), también en las inactivas; el enlace no abarca el color, que sigue siendo decorativo.
- **`/reglas` (US-UI-EDIT_e):** el nombre del curso de cada regla es un enlace al mismo destino que su botón «Editar» (`ADMIN`) o «Ver» (`MEMBER`): la carga del curso o su cuadrícula de franjas. Su nombre accesible empieza por el texto visible y dice la regla que abre («1º Primaria: editar Máximo al día de Matemáticas»).
- En todos los casos el enlace es distinguible del texto sin depender solo del color (subrayado), enfocable con Tab y activable con Intro, y el orden, la búsqueda, los filtros, la paginación, los datos y los estados de carga, vacío y error no cambian.
- `docs/User_Stories_MVP.md`: se precisan los criterios 5 (el nombre es enlace para los dos roles, porque los dos editan cursos) y 6 (no hay paginación en `/cursos`) de US-UI-EDIT_a.

Fuera de alcance:
- quitar los botones «Editar» o «Ver» de las filas (se mantienen todos);
- hacer clicable la fila entera u otras columnas;
- otros listados (`/usuarios`, `/calendarios`, `/comedor`, `/horarios`);
- cambiar permisos: cada rol sigue pudiendo editar lo mismo que hoy;
- quitar el cargo del modelo de datos o de la API (solo se oculta en el listado).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `school-courses`: la página de listado muestra el nombre del curso como enlace a su edición.
- `school-professors`: la página de listado muestra el nombre como enlace a su edición y deja de mostrar el cargo.
- `school-students`: la página de listado muestra el nombre como enlace a su edición, conservando filtros y página.
- `school-subjects`: el listado muestra el nombre como enlace a su edición para el `ADMIN`.
- `constraints-list`: el listado muestra el curso de cada regla como enlace al destino de «Editar» o «Ver».

## Impact

- **Frontend:** `pages/CoursesPage.tsx`, `pages/ProfessorsPage.tsx`, `pages/StudentsPage.tsx`, `pages/SubjectsPage.tsx`, `pages/ConstraintsPage.tsx`, sus tests unitarios, i18n (`es.json` y `en.json`: una clave nueva para el nombre accesible de `/reglas` y las claves del cargo del listado, que se borran si nada más las usa).
- **E2E:** `courses.cy.ts`, `professors.cy.ts`, `students.cy.ts`, `subjects.cy.ts` y `constraints.cy.ts` (o los que cubran esos listados): pulsar el nombre lleva a la edición; los que comprobaban el cargo en la fila lo comprueban en la edición.
- **Backend, contrato (`docs/api-spec.yml`) y modelo de datos:** sin cambios.
- **Documentación:** `frontend/CLAUDE.md` (patrón del nombre como enlace) y el estado de las historias en `docs/User_Stories_MVP.md`.
- Sin cambios de infraestructura.
