## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Trabajar en la rama `feature/us-comedor-asistencia`, creada desde `chore/archivar-us-comedor-calendario` (que lleva el archivado de US-COMEDOR-1) con los artefactos de este cambio; sin `.claude/settings.json.graphify-bak` ni el cambio accidental de `docs/User_Stories_MVP.md` (línea 128)
- [x] 0.2 Verificar la rama actual y que el árbol de trabajo solo contiene esos ficheros y `.claude/settings.json`, que vuelve a Sonnet con esfuerzo medio al empezar la implementación

## 1. Contrato

- [x] 1.1 Documentar en `docs/api-spec.yml` `GET /api/dining/today`, `GET` y `PUT /api/dining/attendance/classes/{classId}/days/{date}` (diseño, decisión 3), los esquemas `DiningDayStatus`, `DiningToday`, `DiningAttendance`, `DiningAttendanceStudent`, `DiningAddableStudent` y `SaveDiningAttendanceRequest`, `daysWithoutList` en `DiningCalendar`, el cuerpo opcional de `archive`, los `400` de días y periodo con `NOT_ALLOWED`, las reglas nuevas de `scholarship` y `foodType` en los alumnos, los códigos `DINING_DAY_NOT_OPEN` y `DINING_CALENDAR_DAYS_WITHOUT_LIST` y la descripción ampliada de `NOT_ALLOWED`
- [x] 1.2 Fijar en `api/schema.test.ts` las operaciones, los esquemas y los códigos nuevos (test que falla), regenerar los tipos (`npm run api:types -w frontend`) y comprobar que pasa

## 2. Backend: dominio

- [x] 2.1 Tests que fallan y luego implementación de `DiningDayStatus` y `diningDayStatus` (los seis estados en su orden, calendario archivado y sin calendario)
- [x] 2.2 Tests que fallan y luego implementación de `daysWithoutList` (días de comedor hasta ayer sin ninguna lista, sin fines de semana ni días cerrados, recortado al periodo)
- [x] 2.3 Tests que fallan y luego implementación de los tipos del panel, los errores `DiningDayNotOpen` y `DiningCalendarDaysWithoutList`, la regla `planAttendanceSave` (cambios y quitados frente a los alumnos de la clase y las filas: `NOT_FOUND`, `DUPLICATE`, `NOT_ALLOWED`, `added` de las filas nuevas) y el puerto `DiningAttendanceRepository`

## 3. Modelo de datos

- [x] 3.1 Añadir a `schema.prisma` `DiningAttendanceList` y `DiningAttendance`, generar la migración `add_dining_attendance`, escribir a mano el `CHECK` de día laborable y `ALTER TABLE students DROP CONSTRAINT students_cafeteria_check`, y aplicarla a la base de desarrollo
- [x] 3.2 Añadir las dos tablas a `resetDatabase()` y a la limpieza del E2E (`scripts/e2eData.mjs`), con el test que exige que coincidan
- [x] 3.3 Tests de integración de la base de datos: único por clase y día, PK por alumno, `CHECK` de fin de semana, cascada de la lista a sus filas, filas que sobreviven al borrado del alumno y de la clase, y alumno sin comedor con beca aceptado mientras `students_scholarship_check` sigue vigente

## 4. Backend: alumnos

- [x] 4.1 Cambiar primero `test-fixtures/student-fields.json` (sin `NOT_ALLOWED` de beca ni tipo de comida sin comedor) y, con tests que fallan, los parsers de alta y edición de `application/students/`
- [x] 4.2 Tests de integración que fallan y luego cambio de `PrismaStudentRepository.update` para conservar beca y tipo de comida con `cafeteria: false`; test de que borrar un alumno conserva sus filas de asistencia

## 5. Backend: aplicación

- [x] 5.1 Tests que fallan y luego implementación de `GetDiningToday` y `GetDiningAttendance` (estado del día, `MEMBER` con otra fecha → `Forbidden`, alumnos y añadibles, orden por apellidos y nombre, sin borrados)
- [x] 5.2 Tests que fallan y luego implementación del parser `saveAttendanceRequest` (listas de hasta 200, formatos, repetidos) y de `SaveDiningAttendance` (`MEMBER` solo hoy antes de validar el cuerpo, evento `DINING_ATTENDANCE_SAVED` sin nombres)
- [x] 5.3 Tests que fallan y luego cambios en `ReplaceDiningClosedDays` (`NOT_ALLOWED` por posición en días con lista), `UpdateDiningCalendar` (`NOT_ALLOWED` en `startDate`/`endDate` frente a la primera y la última lista), `GetDiningCalendar` (`daysWithoutList`) y `ArchiveDiningCalendar` (parser del cuerpo y `409` sin confirmar)

## 6. Backend: infraestructura

- [x] 6.1 Tests de integración que fallan (`prismaDiningAttendanceRepository.int.test.ts`): panel con alumnos de comedor, filas existentes y añadibles; crear la lista vacía; cambios por alumno sin tocar los demás; `added` al crear y conservado después; quitados; `NOT_FOUND` de otra clase; `DiningDayNotOpen` bajo el bloqueo; autoría de lista y filas; otro colegio
- [x] 6.2 Implementar `PrismaDiningAttendanceRepository` según el diseño (decisión 4: `FOR SHARE` del calendario vigente, estado recalculado, `ON CONFLICT` de la lista y de las filas)
- [x] 6.3 Tests de integración que fallan y luego cambios en `PrismaDiningCalendarRepository`: días con lista, primera y última lista y `daysWithoutList` dentro de sus transacciones
- [x] 6.4 Tests de integración de concurrencia: dos guardados simultáneos de alumnos distintos (una lista con los dos) y una lista guardada a la vez que se marca su día sin comedor (o entra la lista y se rechaza el día, o se cierra el día y se rechaza la lista)

## 7. Backend: presentación y configuración

- [x] 7.1 Tests que fallan (`diningAttendanceRoute.test.ts`, `diningTodayRoute.test.ts`): cada operación con su éxito y `no-store`, los dos roles, `403` del `MEMBER` con otra fecha sin validar el cuerpo, `400`, `404` (también un id que no es UUID), `409`, `401` y `503`; las rutas del calendario con los `400` y el `409` nuevos; y `appError.test.ts` con los dos códigos
- [x] 7.2 Implementar `diningTodayRouter` y `diningAttendanceRouter`, los códigos en `ERROR_CODES` y `errorHandler`, y conectar los casos de uso y el repositorio en `createApp`, `composeApp.ts` y `test/support/appDoubles.ts`
- [x] 7.3 Tests que fallan y luego `BUSINESS_DATE_OVERRIDE` en `config.ts` (rechazada con `NODE_ENV=production`) y el `Clock` fijo en `composeApp`; fijarla en `scripts/e2e.mjs` al día laborable más reciente en Madrid
- [x] 7.4 Tests de integración por HTTP (`diningAttendance.int.test.ts`): recorrido `MEMBER` (estado de hoy, panel, guardar, volver a guardar), `ADMIN` en un día pasado, añadir y quitar, cambio de clase y borrado del alumno, reglas del calendario con listas, archivar con y sin confirmación, aislamiento entre colegios y log sin nombres

## 8. Frontend: servicio, utilidades y router

- [x] 8.1 Tests que fallan y luego implementación de `services/diningAttendanceService.ts` (estado de hoy, panel y guardado; un resultado por caso; forma validada; nunca lanza) y de los cambios en `diningCalendarsService` (`daysWithoutList`, cuerpo de archivar y su `409`)
- [x] 8.2 Tests que fallan y luego implementación de `utils/attendanceDiff.ts` (solo los cambiados respecto a lo cargado, añadidos y quitados)
- [x] 8.3 Pasar `main.tsx` a `createBrowserRouter` con una ruta comodín que pinta `<App />` y, con tests, implementar `components/UnsavedChangesGuard.tsx` (`useBlocker` con el diálogo y `beforeunload`; sin router de datos solo queda el aviso del navegador)
- [x] 8.4 Añadir a `es.json` y `en.json` los textos `dining.attendance.*`, los de los motivos del día y los nuevos del calendario (días con lista, periodo con listas, días sin lista al archivar)

## 9. Frontend: páginas y componentes

- [x] 9.1 Tests que fallan (`DiningAttendanceSection.test.tsx`): estado de hoy de cada motivo, clases agrupadas por curso, sin clases (con enlace a «Cursos» solo para `ADMIN`), carga única con `StrictMode` y «Reintentar»; implementar la sección e incluirla en `DiningPage` para los dos roles (actualizando `DiningPage.test.tsx`: el `MEMBER` no pide calendarios)
- [x] 9.2 Tests que fallan (`DiningAttendancePage.test.tsx`, a 1280 y 360 px): carga y `404`; día no `OPEN` con su motivo; lista guardada o sin pasar; casillas, beca accesible y añadidos; «Marcar a todos»; añadir y quitar; guardar solo los cambios, guarda contra el doble envío, éxito, `403`, `409` y fallo de red con las marcas; campo «Día» solo para `ADMIN`; aviso de cambios sin guardar; `axe`; implementar la página y la ruta en `App.tsx`
- [x] 9.3 Tests que fallan y luego cambios en `DiningCalendarPage` (días con lista listados y marcas conservadas, `NOT_ALLOWED` de periodo bajo su campo) y `ArchiveDiningCalendarModal` (días sin lista, máximo 10 y «y N más», `confirmDaysWithoutList` y el `409` que recarga)
- [x] 9.4 Tests que fallan y luego cambios en la edición de alumnos (precarga de la beca y el tipo de comida guardados al volver al comedor) y en el listado (la beca solo con comedor)

## 10. Revisar los tests existentes (MANDATORY)

- [x] 10.1 Revisar y actualizar, conservando lo que comprobaban, los tests de alumnos (parsers, casos de uso, repositorio, rutas, formulario y E2E de `students.cy.ts` con la beca sin comedor), del calendario del comedor (`diningUseCases`, repositorio, rutas, páginas y `diningCalendar.cy.ts`, que ahora ve «Pasar lista» en `/comedor`), `appError`, `errorHandler`, `api/schema.test.ts`, `config`, `createApp`/`composeApp` y los que montan `main.tsx` o dependen del router

## 11. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 11.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`, ahora también las dos tablas de asistencia)
- [x] 11.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 11.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 11.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 11.5 Documentar el resultado en `reports/YYYY-MM-DD-step-11-unit-test-and-db-verification.md` y marcar el paso solo con los tests en verde y el informe creado

## 12. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 12.1 Arrancar el backend local con `BUSINESS_DATE_OVERRIDE` en un día laborable y comprobar con `curl`: estado de hoy de los dos roles (sin datos del calendario); panel y guardado de un `MEMBER` real (creado con una invitación) hoy, `403` con otra fecha; `ADMIN` en un día pasado; lista vacía, volver a guardar, añadir y quitar; `409 DINING_DAY_NOT_OPEN` en sábado, día cerrado y mañana; `400` del cuerpo y de la fecha; `404` de otro colegio y de un id que no es UUID; `401` sin token; las reglas del calendario con listas y el archivado con y sin confirmación; la baja del comedor que conserva la beca; y que el log no contiene nombres
- [x] 12.2 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 12.3 Documentar los comandos y respuestas (sin contraseñas ni tokens) en `reports/YYYY-MM-DD-step-12-curl-manual-testing.md`

## 13. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 13.1 Añadir `cypress/e2e/diningAttendance.cy.ts` con los recorridos de la spec (estado de hoy y lista del `MEMBER`, lista vacía, añadir y quitar, aviso de cambios sin guardar, corrección del `ADMIN` en un día pasado, reglas del calendario con listas, archivar con días sin lista, baja del comedor que conserva la beca y el panel a 360 px), leyendo «hoy» de `GET /api/dining/today` y registrando cada `cy.intercept` una sola vez
- [x] 13.2 Ejecutar en modo headless `diningAttendance.cy.ts` y después `npm run test:e2e` completo
- [x] 13.3 Verificar y restaurar la base de datos de test
- [x] 13.4 Documentar el resultado en `reports/YYYY-MM-DD-step-13-e2e-cypress.md`

## 14. Documentación (MANDATORY)

- [x] 14.1 Actualizar la §3.7 de `docs/PRD_CalendarSchool.md` (asistencia implementada) y el estado de US-COMEDOR-2 en `docs/User_Stories_MVP.md`
- [x] 14.2 Aplicar la skill `update-docs`: `docs/backend-standards.md` (guardado por cambios como excepción al estado final, «hoy» fijo solo fuera de producción, tablas sin clave ajena para conservar historial), `docs/frontend-standards.md` (router de datos y aviso de cambios sin guardar), `docs/Modelo_de_Datos/MODELO_DATOS.md` y su diagrama (dos tablas y el `CHECK` retirado), `backend/CLAUDE.md`, `frontend/CLAUDE.md`, `README.md` (endpoints, modelo y número de tablas), el `CLAUDE.md` de la raíz (estado del repositorio) y la arquitectura (`ARQUITECTURA_COMPLETA.md`; `DIAGRAMA_C4.md` y el DSL solo si cambia algún contenedor)
- [x] 14.3 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio, como piden los estándares fuera de la planificación
- [x] 14.4 Ejecutar `graphify update .` y verificar con `openspec validate us-comedor-asistencia --strict` que el cambio es válido

## 15. Despliegue y comprobación en producción

- [ ] 15.1 Abrir la PR con los grupos 0–14 y, tras integrarla la persona usuaria, verificar el despliegue automático, que la migración `add_dining_attendance` se aplica y el smoke test
- [ ] 15.2 Comprobar en producción con `curl` que `/comedor/asistencia/<uuid>` sirve la SPA con la CSP, que el bundle contiene los textos nuevos y que `GET /api/dining/today` y `PUT /api/dining/attendance/…` sin token responden `401` (sin crear datos), y que la persona usuaria, con un navegador real, pasa lista como `MEMBER` y corrige un día como `ADMIN`, en escritorio y en el móvil
- [ ] 15.3 Documentar el resultado en `reports/YYYY-MM-DD-step-15-production.md`
