## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear desde `main` la rama `feature/us-ui-edit-nombres-clicables` con los artefactos de este cambio y el ajuste de los criterios 5 y 6 de US-UI-EDIT_a en `docs/User_Stories_MVP.md`
- [x] 0.2 Verificar la rama actual, que el árbol de trabajo solo contiene esos ficheros y que `.claude/settings.json` está en Sonnet con esfuerzo medio al empezar la implementación

## 1. Frontend: `/cursos` (US-UI-EDIT_a, TDD)

- [x] 1.1 Escribir los tests que fallan de `pages/CoursesPage.test.tsx`:
  - en la tabla (1280 px), el `th scope="row"` contiene un `link` con el nombre accesible «1º Primaria» y `href` `/cursos/<id>/editar`;
  - en la tarjeta (360 px), el `h3` contiene ese mismo enlace;
  - siguen «Carga horaria», «Profesores», «Editar» y «Borrar» con sus nombres accesibles y destinos;
  - con una búsqueda activa, el nombre de la fila visible es un enlace y la línea de resultados no cambia;
  - pasa `axe`.
- [x] 1.2 Implementar en `pages/CoursesPage.tsx` el enlace del nombre reutilizando el mismo destino que `editLink` (una función local común) hasta que pasen

## 2. Frontend: `/profesores` (US-UI-EDIT_b, TDD)

- [x] 2.1 Escribir los tests que fallan de `pages/ProfessorsPage.test.tsx`:
  - las cabeceras de la tabla son Nombre, Asignaturas, Tutoría y Acciones, sin «Cargo»;
  - ni la tabla ni las filas de lista muestran «Jefe de estudios», «Director» ni «Sin cargo»;
  - el `th scope="row"` y el `h3` contienen un `link` con el nombre («García, Ana») hacia `/profesores/<id>/editar`;
  - siguen «Editar», «Disponibilidad» y «Borrar», la búsqueda y la paginación;
  - pasa `axe`.
- [x] 2.2 Implementar en `pages/ProfessorsPage.tsx`: quitar la columna y el `dt`/`dd` del cargo y `position` de `ProfessorRow`, y añadir el enlace del nombre con el mismo destino que «Editar», hasta que pasen
- [x] 2.3 Comprobar con una búsqueda en `frontend/src` que `professors.fields.position` y `professors.positions.none` ya no se usan y borrarlas de `es.json` y `en.json` (`locales.test.ts` en verde); comprobar que `ProfessorForm` sigue mostrando y guardando el cargo

## 3. Frontend: `/alumnos` (US-UI-EDIT_c, TDD)

- [x] 3.1 Escribir los tests que fallan de `pages/StudentsPage.test.tsx`:
  - el `th scope="row"` y el `h3` contienen un `link` con el nombre («García, Juan») hacia `/alumnos/<id>/editar`;
  - al pulsarlo con filtros y página en la URL, `EditStudentPage` recibe el mismo `state.listSearch` que con «Editar» (ruta de prueba que lee `location.state`);
  - el enlace, su `href` y su nombre accesible no contienen el tipo de comida ni las observaciones;
  - siguen «Editar» y «Borrar», los filtros y la paginación;
  - pasa `axe`.
- [x] 3.2 Implementar en `pages/StudentsPage.tsx` el enlace del nombre con el mismo destino y el mismo `state={{ listSearch: location.search }}` que «Editar» (calculados una sola vez) hasta que pasen

## 4. Frontend: `/asignaturas` (US-UI-EDIT_d, TDD)

- [x] 4.1 Escribir los tests que fallan de `pages/SubjectsPage.test.tsx`:
  - para el `ADMIN`, el `h3` de cada asignatura contiene un `link` con el nombre («Matemáticas») hacia `/asignaturas/<id>/editar`, también en una inactiva, que conserva «Inactiva»;
  - la muestra de color y el código quedan fuera del enlace;
  - el `article` sigue nombrado por el `h3`;
  - para el `MEMBER`, el nombre no es un enlace;
  - siguen «Editar» y «Borrar» (solo `ADMIN`), los filtros, la búsqueda y el desplegable de cursos;
  - pasa `axe`.
- [x] 4.2 Implementar en `SubjectItem` (`pages/SubjectsPage.tsx`) el enlace del nombre solo con `canEdit`, con el mismo destino que «Editar», hasta que pasen

## 5. Frontend: `/reglas` (US-UI-EDIT_e, TDD)

- [x] 5.1 Añadir en `es.json` y `en.json` las claves `constraints.courseEditAria` («{{course}}: editar {{rule}} de {{subject}}») y `constraints.courseViewAria` («{{course}}: ver {{rule}} de {{subject}}»), con `locales.test.ts` en verde
- [x] 5.2 Escribir los tests que fallan de `pages/ConstraintsPage.test.tsx`:
  - en la tabla, el `th scope="row"` contiene un `link` con el texto del curso, el nombre accesible «1º Primaria: editar Máximo al día de Matemáticas» (`ADMIN`) o «…: ver …» (`MEMBER`) y el mismo `href` que «Editar»/«Ver» para los cuatro tipos de regla;
  - en la lista de 360 px, el enlace está en el `dd` «Curso» y el `h3` (asignatura) no es un enlace;
  - sin sesión autenticada, el curso es texto;
  - siguen «Editar»/«Ver», los filtros, los avisos y el recuento;
  - pasa `axe`.
- [x] 5.3 Implementar en `pages/ConstraintsPage.tsx` el enlace del curso dentro de `describe(rule)`, con el mismo `ruleLink(rule)` que el botón, hasta que pasen

## 6. Revisar los tests existentes (MANDATORY)

- [x] 6.1 Revisar y actualizar, conservando lo que comprobaban:
  - los tests de las cinco páginas que buscan el nombre por texto o por rol (`getByRole('rowheader')`, `getByRole('heading')`) y que ahora encuentran también el enlace;
  - los de `ProfessorsPage` que comprobaban el cargo en el listado (`es.professors.fields.position`, `positions.none`), que pasan a comprobar su ausencia;
  - los de `ProfessorForm`, `CreateProfessorPage` y `EditProfessorPage`, que no deben cambiar.

## 7. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 7.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 7.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 7.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 7.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 7.5 Documentar el resultado en `reports/<fecha>-step-7-unit-test-and-db-verification-ui-edit.md` y marcar el paso solo con los tests en verde y el informe creado

## 8. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

No hay endpoints nuevos: se comprueban con `curl` los permisos de los existentes en los que se basa la decisión de qué rol ve el enlace.

- [x] 8.1 Arrancar el backend local y preparar un colegio con un `ADMIN`, un `MEMBER`, un curso, un profesor, un alumno, una asignatura y una regla
- [x] 8.2 Comprobar con `curl` como `MEMBER`:
  - `GET` y `PUT` de `/api/courses/{id}`, `/api/professors/{id}` y `/api/students/{id}` responden `200` (los dos roles editan: el nombre es enlace para los dos);
  - `PUT /api/subjects/{id}` responde `403` (el nombre de la asignatura no es enlace para el `MEMBER`);
  - `GET /api/constraints` responde `200` con el curso y la asignatura de cada regla (los datos del enlace de `/reglas`).
- [x] 8.3 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 8.4 Documentar los comandos y respuestas (sin contraseñas, tokens ni datos personales) en `reports/<fecha>-step-8-curl-manual-testing-ui-edit.md`

## 9. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 9.1 `cypress/e2e/courses.cy.ts`: pulsar el nombre de un curso lleva a `/cursos/<id>/editar` a 1280 px y a 360 px, y el nombre está subrayado (`text-decoration-line: underline`)
- [x] 9.2 `cypress/e2e/professors.cy.ts`: pulsar el nombre lleva a la edición; la tabla no tiene «Cargo»; los tests que comprobaban el cargo en la fila lo comprueban en el formulario de edición
- [x] 9.3 `cypress/e2e/students.cy.ts`: con un filtro y la página 2, pulsar el nombre de un alumno, cancelar y volver al listado con los mismos parámetros
- [x] 9.4 `cypress/e2e/subjects.cy.ts`: el `ADMIN` pulsa el nombre y llega a la edición; un `MEMBER` (tarea `createUser`) no ve el nombre como enlace
- [x] 9.5 `cypress/e2e/constraints.cy.ts`: el `ADMIN` pulsa el curso de una regla de franjas y llega a su cuadrícula; un `MEMBER` pulsa el curso de un máximo al día y llega a la carga en modo consulta; a 360 px el enlace está en «Curso»
- [x] 9.6 Ejecutar en modo headless las cinco specs y después `npm run test:e2e` completo
- [x] 9.7 Verificar y restaurar la base de datos de test
- [x] 9.8 Documentar el resultado en `reports/<fecha>-step-9-e2e-cypress-ui-edit.md`

## 10. Documentación (MANDATORY)

- [x] 10.1 Actualizar el estado de US-UI-EDIT_a a e en `docs/User_Stories_MVP.md` (tabla de módulos)
- [x] 10.2 Aplicar la skill `update-docs`: actualizar `frontend/CLAUDE.md` (el nombre como enlace a la edición en los listados, el caso de `/reglas` con su `aria-label` y `/profesores` sin cargo)
- [x] 10.3 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio
- [x] 10.4 Ejecutar `graphify update .` y verificar con `openspec validate us-ui-edit-nombres-clicables --strict` que el cambio es válido

## 11. Despliegue y comprobación en producción

- [x] 11.1 Abrir la PR con los grupos 0–10 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [x] 11.2 Comprobar en producción que `/cursos` sirve la SPA con la CSP y que el bundle contiene el cambio (`courseEditAria`), y que la persona usuaria, con un navegador real, abre la edición pulsando un nombre
- [x] 11.3 Documentar el resultado en `reports/<fecha>-step-11-production-ui-edit.md`
