## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear desde `main` la rama `feature/us-comedor-alumnos-clase` con los artefactos de este cambio y la corrección de US-COMEDOR-6 en `docs/User_Stories_MVP.md` (sin `.claude/settings.json.graphify-bak`)
- [x] 0.2 Verificar la rama actual, que el árbol de trabajo solo contiene esos ficheros y `.claude/settings.json`, y que este vuelve a Sonnet con esfuerzo medio al empezar la implementación

## 1. Contrato (primero)

- [x] 1.1 Añadir a `docs/api-spec.yml` la operación `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students` (`getDiningClassList`, tag `Dining`, `bearerAuth`, solo `ADMIN`), con los esquemas `DiningClassListStudent`, `DiningClassList` y `DiningClassListResponse`, la cabecera `NoStore`, un ejemplo con un alumno borrado al final y las respuestas comunes `400`, `401`, `403` y `404`, reutilizando los parámetros de `classId` y `date` de la asistencia
- [x] 1.2 Regenerar `frontend/src/api/generated/schema.ts` con `npm run api:types -w frontend` y comprobar `npm run api:types:check -w frontend`

## 2. Backend: dominio (TDD)

- [x] 2.1 Escribir los tests que fallan de `sortClassListStudents` en `domain/dining/diningClassList.test.ts`:
  - orden por apellidos y nombre con la comparación del castellano (tildes y «ñ»);
  - mismo apellido, ordenado por nombre;
  - borrados al final, ordenados por `studentId`;
  - lista vacía.
- [x] 2.2 Implementar en `domain/dining/diningClassList.ts` los tipos de la lista y de sus alumnos (con `deleted`) y `sortClassListStudents` hasta que pasen; definir el puerto `DiningClassListRepository.findAttendees` en `domain/dining/diningClassListRepository.ts` y el error `DiningAttendanceListNotFound` en `diningErrors.ts`

## 3. Backend: aplicación (TDD)

- [x] 3.1 Escribir los tests que fallan de `GetDiningClassList` con dobles del puerto, del repositorio de calendarios y del reloj:
  - fecha que no existe → `ValidationError` con `INVALID_FORMAT` en `date`;
  - calendario inexistente o de otro colegio → `DiningCalendarNotFound`;
  - sin lista → `DiningAttendanceListNotFound`;
  - con lista → alumnos ordenados con los borrados al final y `attendees` igual al número de alumnos;
  - funciona igual en un calendario archivado.
- [x] 3.2 Implementar `application/dining/getDiningClassList.ts` hasta que pasen, reutilizando la validación de fecha de la asistencia
- [x] 3.3 Traducir `DiningAttendanceListNotFound` a `404 NOT_FOUND` en el `errorHandler`, con su test

## 4. Backend: infraestructura (TDD, integración)

- [x] 4.1 Escribir los tests de integración que fallan de `PrismaDiningClassListRepository` (`*.int.test.ts`):
  - solo devuelve las filas con `attended`, incluidas las añadidas;
  - lee los datos actuales de la ficha (`foodType`, `observations`, `scholarship`);
  - un alumno borrado sale sin ficha;
  - un alumno que cambió de clase sigue en la lista del día;
  - conserva `class_name` y `course_name` guardados;
  - devuelve `null` sin lista, con otro calendario, con otro colegio o con otra fecha;
  - una lista con 0 asistentes devuelve la lista vacía;
  - la lectura de 30 asistentes tarda menos de 1 s.
- [x] 4.2 Implementar `infrastructure/prisma/prismaDiningClassListRepository.ts` con dos lecturas indexadas (la lista con sus asistencias `attended` por el índice único y las fichas de esos alumnos por `id` y colegio) dentro de `translateDatabaseErrors`, hasta que pasen

## 5. Backend: presentación y composición (TDD)

- [x] 5.1 Escribir los tests que fallan de la ruta en `diningCalendarsRoute.test.ts`:
  - `200` con `data.classList` y `Cache-Control: no-store`;
  - `401` sin token;
  - `403` a un `MEMBER` aunque los parámetros no sean válidos;
  - `404` con `id` o `classId` que no son UUID, con calendario inexistente y sin lista;
  - `400` con fecha que no existe;
  - el logger no recibe nombres, tipo de comida ni observaciones.
- [x] 5.2 Añadir la ruta `GET /:id/report/classes/:classId/days/:date/students` a `diningCalendarsRouter` y componer `GetDiningClassList` y `PrismaDiningClassListRepository` en `composeApp.ts` y `app.ts`, hasta que pasen
- [x] 5.3 Añadir un test de integración de extremo a extremo de la API (sesión real, `ADMIN` y `MEMBER`) si los existentes del comedor siguen ese patrón

## 6. Frontend: servicio y exportación (TDD)

- [x] 6.1 Escribir los tests que fallan de `diningReportsService.getClassList(calendarId, classId, date)`: la URL, el tipo generado y los errores `404`, `403` y de red como en el resto del servicio
- [x] 6.2 Implementar `getClassList` en `services/diningReportsService.ts` hasta que pasen
- [x] 6.3 Exportar `slugOf` desde `utils/scheduleExport.ts` con sus tests (`º`/`ª`, tildes, extremos) y borrar su copia idéntica de `utils/diningReportExport.ts`, sin cambiar el nombre de los ficheros del informe
- [x] 6.4 Escribir los tests que fallan de `diningClassListFile(calendarName, classList, t, locale)` en `utils/diningClassListExport.test.ts`:
  - el nombre del fichero es `lista-comedor-1o-primaria-a-2026-12-14.html`;
  - el documento lleva el calendario, el curso y la clase, la fecha y el total;
  - las filas van en orden, con el tipo de comida, las observaciones, «Beca» y «Añadido»;
  - un alumno borrado sale al final como «Alumno borrado»;
  - el texto va escapado (`<script>`);
  - las observaciones se pueden partir (`pre-wrap`);
  - lleva `@page { size: A4 }`;
  - no tiene `<script`, `<button`, ni `http`;
  - la variante en inglés.
- [x] 6.5 Implementar `utils/diningClassListExport.ts` reutilizando `escapeHtml` y `slugOf` de `scheduleExport` hasta que pasen
- [x] 6.6 Añadir las claves de i18n de la lista de alumnos en `es.json` y `en.json` (botón de expandir con la clase, «Cargando…», el error y «Reintentar», «N asistentes», «Ningún alumno ha comido», «Alumno borrado», «Beca», «Añadido», tipo de comida, observaciones, «Exportar» y los textos del documento)

## 7. Frontend: «Clases del día» expandible (TDD)

- [x] 7.1 Escribir los tests que fallan de `components/DiningClassStudents.test.tsx`:
  - «Cargando…» con `role="status"`;
  - el error con «Reintentar» que vuelve a pedir;
  - «Ningún alumno ha comido» sin «Exportar»;
  - la lista con «Apellidos, Nombre», el tipo de comida, las observaciones, «Beca», «Añadido» y «Alumno borrado»;
  - «Exportar» descarga el fichero de esa clase.
- [x] 7.2 Implementar `components/DiningClassStudents.tsx` (la fila de la clase: botón de expandir de 44 px con `aria-expanded` y `aria-controls`, estado propio y panel) hasta que pasen, con lista apilada y texto partido para 360 px
- [x] 7.3 Escribir los tests que fallan en `pages/DiningReportPage.test.tsx`:
  - cada clase con lista tiene un botón «Ver alumnos de …» con `aria-expanded` y `aria-controls`;
  - una clase sin lista no lo tiene;
  - expandir pide los alumnos y plegar y volver a expandir no repite la petición;
  - se pueden abrir varias clases a la vez;
  - al cambiar de día todas se pliegan y se vuelve a pedir;
  - un error en una clase no oculta el resto del informe.
- [x] 7.4 Usar `DiningClassStudents` en cada clase de «Clases del día» de `DiningReportPage` con `key` de clase y día (al cambiar de día se vuelve a montar y se pliega), hasta que pasen

## 8. Revisar los tests existentes (MANDATORY)

- [x] 8.1 Revisar y actualizar, conservando lo que comprobaban:
  - los tests de `DiningReportPage` que miran «Clases del día»;
  - los de `diningReportExport`, por el `slugOf` común;
  - los de `diningCalendarsRoute`, por la ruta nueva;
  - el que compara `ERROR_CODES` con el contrato, que debe seguir igual.

## 9. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 9.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 9.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 9.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 9.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 9.5 Documentar el resultado en `reports/<fecha>-step-9-unit-test-and-db-verification.md` y marcar el paso solo con los tests en verde y el informe creado

## 10. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 10.1 Arrancar el backend local y preparar los datos: colegio, `ADMIN`, calendario y curso con dos clases. Guardar la lista de un día con asistentes (uno añadido y uno con beca, tipo de comida y observaciones), borrar después un alumno asistente y guardar otra clase con 0 asistentes.
- [x] 10.2 Comprobar con `curl` la operación nueva:
  - `200` con orden, datos, el borrado al final, `attendees` y `Cache-Control: no-store`;
  - `200` con `students` vacío en la lista de 0 asistentes;
  - `404` sin lista, con otro calendario y con un `classId` que no es UUID;
  - `400` con fecha inexistente;
  - `403` a un `MEMBER` real (por invitación);
  - `401` sin token.
- [x] 10.3 Comprobar en el log del backend que no aparecen nombres, tipo de comida ni observaciones
- [x] 10.4 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 10.5 Documentar los comandos y respuestas (sin contraseñas, tokens ni datos personales) en `reports/<fecha>-step-10-curl-manual-testing.md`

## 11. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Ampliar `cypress/e2e/diningReports.cy.ts` con tres recorridos del `ADMIN` en la pestaña «Día» de un día con listas:
  - expande una clase y ve sus alumnos en orden con «Beca» y «Añadido», la pliega y abre dos a la vez;
  - una clase con 0 asistentes dice «Ningún alumno ha comido» y una clase sin lista no tiene botón de expandir;
  - exporta una clase y el fichero descargado (`cy.readFile`) tiene el calendario, la clase, la fecha, el total y solo sus alumnos, sin `<script`.
  
  Un `MEMBER` sigue sin acceso al informe.
- [x] 11.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 11.3 Verificar y restaurar la base de datos de test
- [x] 11.4 Documentar el resultado en `reports/<fecha>-step-11-e2e-cypress.md`

## 12. Documentación (MANDATORY)

- [x] 12.1 Actualizar el estado de US-COMEDOR-6 en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea del comedor en la lista de capacidades de `CLAUDE.md`
- [x] 12.2 Aplicar la skill `update-docs`:
  - actualizar `backend/CLAUDE.md` y `frontend/CLAUDE.md` en la parte del informe del comedor (la lectura de los alumnos de una lista, su privacidad, la clase expandible y la exportación);
  - el modelo de datos y la arquitectura no cambian, y se deja constancia.
- [x] 12.3 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio, como piden los estándares fuera de la planificación
- [x] 12.4 Ejecutar `graphify update .` y verificar con `openspec validate us-comedor-alumnos-clase --strict` que el cambio es válido

## 13. Despliegue y comprobación en producción

- [x] 13.1 Abrir la PR con los grupos 0–12 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [x] 13.2 Comprobar en producción:
  - que `/comedor` sirve la SPA con la CSP y que el bundle contiene el cambio;
  - que la operación nueva responde `401` sin token;
  - que la persona usuaria, con un navegador real, expande como `ADMIN` una clase de «Clases del día» y exporta su lista.
- [x] 13.3 Documentar el resultado en `reports/<fecha>-step-13-production.md`
