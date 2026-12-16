## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Trabajar en la rama `feature/us-comedor-informes`, creada desde `main` actualizada con los artefactos de este cambio (sin `.claude/settings.json.graphify-bak`)
- [x] 0.2 Verificar la rama actual y que el árbol de trabajo solo contiene esos ficheros y `.claude/settings.json`, que vuelve a Sonnet con esfuerzo medio al empezar la implementación

## 1. Contrato

- [x] 1.1 Documentar en `docs/api-spec.yml` `GET /api/dining/calendars/{id}/report` (diseño, decisión 5: `from` y `to`, solo `ADMIN`, `no-store`, `200`, `400`, `401`, `403`, `404`, `500` y `503`) con los esquemas `DiningReport`, `DiningReportDay`, `DiningReportDayClass`, `DiningReportClass`, `DiningReportTotals` y `DiningReportDayStatus`, y `attendees` en `DiningToday`
- [x] 1.2 Fijar en `api/schema.test.ts` la operación y los esquemas nuevos (test que falla), regenerar los tipos (`npm run api:types -w frontend`) y comprobar que pasa

## 2. Backend: dominio

- [x] 2.1 Tests que fallan y luego implementación de `buildDiningReport` (días de comedor del rango, estados `PENDING`/`NO_LIST`/`INCOMPLETE`/`COMPLETE`, clases esperadas por fecha de creación y por lista, nombres guardados frente a actuales, coste con `priceOn` en céntimos, sumas por clase, totales y desglose por clase de un solo día) y de los tipos y el puerto `DiningReportRepository`

## 3. Modelo de datos

- [x] 3.1 Añadir `className` y `courseName` a `DiningAttendanceList` en `schema.prisma`, generar la migración `add_dining_list_names` y escribir a mano el relleno (`UPDATE … FROM classes JOIN courses`, «(clase borrada)» y `SET NOT NULL`); aplicarla a la base de desarrollo
- [x] 3.2 Tests de integración de la migración y del esquema: columnas `NOT NULL` y relleno de una lista con clase y de otra huérfana

## 4. Backend: aplicación

- [x] 4.1 Tests que fallan y luego implementación del parser del rango (`REQUIRED`, `INVALID_FORMAT`, `INVALID_RANGE`, `OUT_OF_RANGE` frente al periodo) y del caso de uso `GetDiningReport` (sin rango, el periodo completo; calendario de otro colegio → `DiningCalendarNotFound`)
- [x] 4.2 Tests que fallan y luego `attendees` en `GetDiningToday`

## 5. Backend: infraestructura

- [x] 5.1 Tests de integración que fallan y luego `PrismaDiningAttendanceRepository` guardando `class_name` y `course_name` al crear la lista y sin cambiarlos en los guardados siguientes; y el total de asistentes de hoy del colegio
- [x] 5.2 Tests de integración que fallan (`prismaDiningReportRepository.int.test.ts`): agregación por lista con 0 asistentes, alumnos añadidos y borrados, clases esperadas por `created_at` en Madrid (una creada a las 23:30 UTC), nombres guardados tras renombrar o borrar el curso, calendario archivado y otro colegio; implementar `PrismaDiningReportRepository`
- [x] 5.3 Test de integración de rendimiento: 1.000 alumnos en 40 clases y 180 días con todas sus listas (generados con `generate_series`) responden en menos de 1 segundo

## 6. Backend: presentación

- [x] 6.1 Tests que fallan (`diningCalendarsRoute.test.ts`): el informe con su éxito y `no-store`, `403` de un `MEMBER` sin llamar al caso de uso, `400` del rango, `404` (también un id que no es UUID), `401` y `503`; y `diningAttendanceRoute.test.ts` con `attendees`
- [x] 6.2 Implementar la ruta en `diningCalendarsRouter` y conectar el caso de uso y el repositorio en `createApp`, `composeApp.ts` y `test/support/appDoubles.ts`
- [x] 6.3 Tests de integración por HTTP (`diningReports.int.test.ts`): día, mes y calendario con listas de dos clases y dos precios, días sin lista e incompletos, corrección de un día pasado, alumno borrado, cambio de clase, clase renombrada, calendario archivado, `MEMBER` con `403`, aislamiento entre colegios y el total de hoy del `MEMBER`

## 7. Frontend: servicio, utilidades e i18n

- [x] 7.1 Tests que fallan y luego implementación de `services/diningReportsService.ts` (un resultado por caso, forma validada, nunca lanza) y de `attendees` en `diningAttendanceService`
- [x] 7.2 Tests que fallan y luego implementación de `utils/diningReportRanges.ts` (meses del periodo, rango de un mes recortado al periodo, día y mes por defecto)
- [x] 7.3 Tests que fallan y luego implementación de `utils/diningReportExport.ts` (HTML A4 con las mismas cifras, texto escapado, sin botones ni recursos externos, nombre del fichero)
- [x] 7.4 Añadir a `es.json` y `en.json` los textos `dining.report.*`, el enlace «Recuentos y coste» y el total de hoy de la sección «Pasar lista»

## 8. Frontend: páginas y componentes

- [x] 8.1 Tests que fallan (`DiningReportPage.test.tsx`, a 1280 y 360 px): las tres pestañas con su estado en la URL, una petición por cambio (también con `StrictMode`), «Reintentar» y `404`, tarjetas de totales con el coste registrado y los días sin lista, «Cifras hasta hoy», clases sin lista y día incompleto, tablas de días y de clases (tarjetas a 360 px), «Exportar a HTML» y `axe`; implementar la página y su ruta en `App.tsx` bajo `RequireRole role="ADMIN"`
- [x] 8.2 Tests que fallan y luego el enlace «Recuentos y coste» en `DiningCalendarPage` (vigente y archivado) y el total de hoy en `DiningAttendanceSection`

## 9. Revisar los tests existentes (MANDATORY)

- [x] 9.1 Revisar y actualizar, conservando lo que comprobaban, los tests de la asistencia (repositorio, casos de uso, rutas, `GetDiningToday`, `DiningAttendanceSection`, `DiningPage`), del calendario (`DiningCalendarPage`), `App`, `api/schema.test.ts`, `createApp`/`composeApp` y los E2E del comedor

## 10. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 10.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 10.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 10.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 10.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 10.5 Documentar el resultado en `reports/YYYY-MM-DD-step-10-unit-test-and-db-verification.md` y marcar el paso solo con los tests en verde y el informe creado

## 11. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Arrancar el backend local y comprobar con `curl`: el informe de un día, de un mes y del calendario con listas de dos clases y dos precios (asistentes, coste en céntimos, estados, clases sin lista, nombres guardados tras renombrar una clase), un calendario archivado, los `400` del rango, `403` de un `MEMBER` real (por invitación) que sí ve `attendees` en `/today`, `404` de otro colegio y de un id que no es UUID, `401` sin token, y el tiempo de respuesta del calendario completo
- [x] 11.2 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 11.3 Documentar los comandos y respuestas (sin contraseñas ni tokens) en `reports/YYYY-MM-DD-step-11-curl-manual-testing.md`

## 12. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 12.1 Añadir `cypress/e2e/diningReports.cy.ts` con los recorridos de la spec (día con una clase sin lista, mes con un día sin lista y coste registrado, calendario completo, exportar a HTML, `MEMBER` con el total de hoy y sin acceso al informe, 360 px sin desplazamiento horizontal), leyendo «hoy» de `GET /api/dining/today`
- [x] 12.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 12.3 Verificar y restaurar la base de datos de test
- [x] 12.4 Documentar el resultado en `reports/YYYY-MM-DD-step-12-e2e-cypress.md`

## 13. Documentación (MANDATORY)

- [x] 13.1 Actualizar la §3.7 de `docs/PRD_CalendarSchool.md` (recuentos e informe implementados) y el estado de US-COMEDOR-3 en `docs/User_Stories_MVP.md`
- [x] 13.2 Aplicar la skill `update-docs`: `docs/backend-standards.md` (nombres guardados en el registro del día, agregar en la base de datos para los informes), `docs/frontend-standards.md` (exportaciones en el navegador, estado de la vista en la URL), `docs/Modelo_de_Datos/MODELO_DATOS.md` y su diagrama (dos columnas), `backend/CLAUDE.md`, `frontend/CLAUDE.md`, `README.md` (endpoints), el `CLAUDE.md` de la raíz (estado del repositorio) y la arquitectura (`ARQUITECTURA_COMPLETA.md`; `DIAGRAMA_C4.md` y el DSL solo si cambia algún contenedor)
- [x] 13.3 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio, como piden los estándares fuera de la planificación
- [x] 13.4 Ejecutar `graphify update .` y verificar con `openspec validate us-comedor-informes --strict` que el cambio es válido

## 14. Despliegue y comprobación en producción

- [x] 14.1 Abrir la PR con los grupos 0–13 y, tras integrarla la persona usuaria, verificar el despliegue automático, que la migración `add_dining_list_names` se aplica y el smoke test
- [x] 14.2 Comprobar en producción con `curl` que `/comedor/calendarios/<uuid>/informe` sirve la SPA con la CSP, que el bundle contiene los textos nuevos y que `GET /api/dining/calendars/<uuid>/report` sin token responde `401`, y que la persona usuaria, con un navegador real, consulta el informe de un día, un mes y el calendario, lo exporta como `ADMIN` y ve el total de hoy como `MEMBER`, en escritorio y en el móvil
- [x] 14.3 Documentar el resultado en `reports/YYYY-MM-DD-step-14-production.md`
