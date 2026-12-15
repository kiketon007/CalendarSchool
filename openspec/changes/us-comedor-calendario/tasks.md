## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-comedor-calendario` desde `main` actualizada, llevando los artefactos de este cambio y `docs/new_issues/US-COMEDOR_asistencia_diaria.md` (sin `.claude/settings.json.graphify-bak`)
- [x] 0.2 Verificar la rama actual y que el árbol de trabajo solo contiene esos ficheros y `.claude/settings.json`, que vuelve a Sonnet con esfuerzo medio al empezar la implementación

## 1. Contrato

- [x] 1.1 Documentar en `docs/api-spec.yml` las siete operaciones de `/api/dining/calendars` (diseño, decisión 4: Bearer, solo `ADMIN`, `no-store` y sus respuestas), los esquemas `DiningCalendarSummary`, `DiningCalendar`, `DiningPrice`, los cuatro cuerpos, el formato `date` de `IsoDate`, los códigos `DINING_CALENDAR_ALREADY_EXISTS`, `DINING_CALENDAR_ALREADY_ACTIVE` y `DINING_CALENDAR_ARCHIVED` en `ErrorCode` y la descripción ampliada de `OUT_OF_RANGE`
- [x] 1.2 Fijar en `api/schema.test.ts` las operaciones, los esquemas y los códigos nuevos (test que falla), regenerar los tipos (`npm run api:types -w frontend`) y comprobar que pasa

## 2. Backend: reloj y reglas puras del dominio

- [x] 2.1 Tests que fallan y luego implementación de `domain/time/` (`IsoDate`, `addDays`, `addYears` con el 29 de febrero, día de la semana ISO, comparación) y del puerto `Clock`
- [x] 2.2 Tests que fallan (incluida la medianoche UTC frente a Madrid y los dos cambios de hora) y luego implementación de `infrastructure/time/madridClock.ts`
- [x] 2.3 Tests que fallan y luego implementación de `domain/dining/`: tipos, errores (`DiningCalendarAlreadyExists`, `DiningCalendarAlreadyActive`, `DiningCalendarArchived`, `DiningCalendarNotFound`), el puerto `DiningCalendarRepository` y las reglas `periodErrors` (rango y 12 meses), `normalizeClosedDays`, `priceChangeDate` y `priceOn`

## 3. Modelo de datos

- [x] 3.1 Añadir a `backend/prisma/schema.prisma` `DiningCalendar`, `DiningClosedDay` y `DiningPrice` (`@db.Date`), generar la migración `add_dining_calendars` y escribir a mano los `CHECK` (`end_date >= start_date`, día laborable, precio de 0 a 9999) y el índice único parcial `dining_calendars_active_school_key`; aplicarla a la base de desarrollo
- [x] 3.2 Añadir las tres tablas a la lista de `resetDatabase()` y a la limpieza del E2E (`scripts/e2eData.mjs`), con el test que exige que coincidan
- [x] 3.3 Tests de integración de la base de datos: los `CHECK`, el índice parcial (un vigente; dos archivados del mismo colegio sí), el único de nombre también con un archivado y el borrado en cascada de días y precios

## 4. Backend: aplicación

- [x] 4.1 Crear `test-fixtures/dining-calendar-fields.json` (nombre, fechas, periodo, precio y días) y, con tests que fallan, los parsers de `application/dining/` (alta, edición con al menos un campo, días con como mucho 366 y precio) con los códigos y el orden de los errores
- [x] 4.2 Tests que fallan y luego implementación de `CreateDiningCalendar` (primer tramo desde el inicio, `409` de vigente y de nombre, evento sin nombre) y `ListDiningCalendars`/`GetDiningCalendar` (orden: vigente y archivados del más reciente)
- [x] 4.3 Tests que fallan y luego implementación de `UpdateDiningCalendar` (adelantar el inicio mueve el primer tramo; días fuera del periodo se borran; archivado → `409`) y `ReplaceDiningClosedDays` (fines de semana ignorados, repetidos una vez, fuera del periodo → `400` sin guardar)
- [x] 4.4 Tests que fallan con un `Clock` fijo y luego implementación de `ChangeDiningPrice` (mañana o el inicio, dos cambios el mismo día, periodo terminado → `NOT_ALLOWED`, evento sin importe) y `ArchiveDiningCalendar`

## 5. Backend: infraestructura

- [x] 5.1 Tests de integración que fallan (`prismaDiningCalendarRepository.int.test.ts`): crear con su primer tramo; traducir los dos índices únicos a sus errores; leer con días y tramos ordenados y fechas sin desplazarse un día; sustituir los días; `upsert` del tramo de mañana sin tocar los anteriores; adelantar el inicio; borrar los días fuera del periodo; archivar; `NotFound` y `Archived` para otro colegio o un archivado, sin escribir nada
- [x] 5.2 Implementar `PrismaDiningCalendarRepository` según el diseño (decisión 5: calendario `FOR UPDATE` filtrado por colegio y escritura en una transacción, conversión a `IsoDate` en el borde)
- [x] 5.3 Tests de integración de concurrencia: dos altas simultáneas (una vigente y un `DiningCalendarAlreadyActive`) y dos cambios de precio simultáneos (una sola fila de mañana)

## 6. Backend: presentación

- [x] 6.1 Tests que fallan (`diningCalendarsRoute.test.ts`): cada operación con su éxito y `no-store`, `403` para un `MEMBER` sin llamar al caso de uso, `400`, `404` (también un id que no es UUID), los tres `409`, `401` y `503`; y `appError.test.ts` con los tres códigos
- [x] 6.2 Implementar `diningCalendarsRouter`, los códigos en `ERROR_CODES` y `errorHandler`, y conectar el `Clock` y los casos de uso en `createApp`, `composeApp.ts`, `server.ts`, `lambda.ts` y `test/support/appDoubles.ts` (sin lógica en `server.ts` ni `lambda.ts`)
- [x] 6.3 Tests de integración por HTTP (`diningCalendars.int.test.ts`): el recorrido crear → marcar días → cambiar el precio → adelantar el inicio → archivar → crear el siguiente; `MEMBER` con `403` en todo sin cambios; aislamiento entre colegios; y eventos sin nombres ni importes

## 7. Frontend: servicio, utilidades y validación

- [x] 7.1 Tests que fallan y luego implementación de `services/diningCalendarsService.ts` (un resultado por caso y operación, forma validada, nunca lanza)
- [x] 7.2 Tests que fallan y luego implementación de `utils/madridDate.ts` (hoy en Madrid, periodo y nombre propuestos en julio, diciembre, enero y junio), `utils/diningMonths.ts` (meses del periodo y semanas de lunes a domingo, también cruzando de año) y `utils/euros.ts` (`parseEuros` con coma y punto, `formatEuros` en `es` y `en`)
- [x] 7.3 Tests que fallan y luego implementación de `validation/diningCalendarValidation.ts` recorriendo `test-fixtures/dining-calendar-fields.json`, con la traducción de los errores del servidor a los campos y las posiciones
- [x] 7.4 Añadir a `es.json` y `en.json` los textos `dining.*` y el enlace y la tarjeta de la navegación

## 8. Frontend: componentes, páginas y navegación

- [x] 8.1 Tests que fallan (`DiningMonthGrid.test.tsx`): semanas de lunes a domingo, botones solo en los días laborables del periodo con `aria-pressed` y la fecha completa como nombre, fines de semana como texto con icono, aviso de la pulsación y `axe`; implementar el componente
- [x] 8.2 Tests que fallan (`DiningPage.test.tsx`, a 1280 y 360 px): `ADMIN` con vigente, sin vigente y con archivados, carga única con `StrictMode`, «Reintentar», y `MEMBER` con el texto y ninguna petición; implementar la página
- [x] 8.3 Tests que fallan (`CreateDiningCalendarPage.test.tsx`, con la fecha fijada): periodo y nombre propuestos, precio con coma, errores por campo con el foco, `409` de nombre y de vigente, doble envío y navegación con `replace` y el aviso; implementar la página
- [x] 8.4 Tests que fallan (`DiningCalendarPage.test.tsx`): carga y `404`; marcar y desmarcar días y un rango (con sus errores de cliente), «Guardar los días» solo con cambios y con guarda; tramos de precio y nuevo precio con la fecha de aplicación; editar nombre y periodo; archivar con el diálogo y el foco; archivado sin controles; `409 DINING_CALENDAR_ARCHIVED` que recarga y avisa; `axe`; implementar la página y `ArchiveDiningCalendarModal`
- [x] 8.5 Añadir las rutas en `App.tsx` (las dos de calendario bajo `RequireRole role="ADMIN"`), «Comedor» al final de `WORKSPACE_LINKS` con su icono y su tarjeta al final de `HOME_SECTIONS`, con sus tests (`App`, `AppShell`, `OnboardingPage`, `homeSections`: los dos roles, `aria-current` en las subrutas y un `MEMBER` en `/comedor/calendarios/nuevo` que va a `/onboarding`)

## 9. Revisar los tests existentes (MANDATORY)

- [x] 9.1 Revisar y actualizar, conservando lo que comprobaban, los tests de `AppShell`, `App`, `OnboardingPage`, `homeSections`, `appError`, `errorHandler`, `api/schema.test.ts`, `createApp`/`composeApp` (la dependencia nueva) y los E2E que cuentan los enlaces de la barra lateral o las tarjetas de la bienvenida

## 10. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 10.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`, ahora también las tres tablas del comedor)
- [x] 10.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 10.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 10.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 10.5 Documentar el resultado en `reports/YYYY-MM-DD-step-10-unit-test-and-db-verification.md` y marcar el paso solo con los tests en verde y el informe creado

## 11. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Arrancar el backend local y comprobar con `curl`, como `ADMIN`: crear (`201`, `no-store`), listar, consultar, marcar días (con un fin de semana y un repetido en el cuerpo), cambiar el precio dos veces, adelantar el inicio, archivar y crear el siguiente; los `400` de nombre, periodo, precio y días; los tres `409`; `404` de otro colegio y de un id que no es UUID; `403` de un `MEMBER` real (creado con una invitación) en todas las operaciones; `401` sin token; y que el log no contiene nombres ni importes
- [x] 11.2 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 11.3 Documentar los comandos y respuestas (sin contraseñas ni tokens) en `reports/YYYY-MM-DD-step-11-curl-manual-testing.md`

## 12. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 12.1 Añadir `cypress/e2e/diningCalendar.cy.ts` con los recorridos de la spec (crear con la propuesta, marcar un rango y días sueltos, desmarcar, cambiar el precio, adelantar el inicio, `409` con uno vigente, archivar y crear el siguiente, archivado en solo lectura, `MEMBER` en `/comedor` y en `/comedor/calendarios/nuevo`, cuadrícula a 360 px sin desplazamiento horizontal), registrando cada `cy.intercept` una sola vez
- [x] 12.2 Ejecutar en modo headless `diningCalendar.cy.ts` y después `npm run test:e2e` completo
- [x] 12.3 Verificar y restaurar la base de datos de test
- [x] 12.4 Documentar el resultado en `reports/YYYY-MM-DD-step-12-e2e-cypress.md`

## 13. Documentación (MANDATORY)

- [x] 13.1 Reescribir la §3.7 de `docs/PRD_CalendarSchool.md` con las US-COMEDOR, ajustar el rol `MEMBER` (§2) y el glosario (calendario del comedor frente a calendario base)
- [x] 13.2 Pasar las tres fichas US-COMEDOR a `docs/User_Stories_MVP.md` (módulo «Comedor») y dejar `docs/new_issues/US-COMEDOR_asistencia_diaria.md` como un puntero a ellas
- [x] 13.3 Aplicar la skill `update-docs`: `docs/backend-standards.md` y `docs/frontend-standards.md` (puerto `Clock` y fechas de Madrid, `IsoDate` y `@db.Date`, importes en céntimos, estado final con `PUT`), `docs/Modelo_de_Datos/MODELO_DATOS.md` y su diagrama (tres tablas), `backend/CLAUDE.md`, `frontend/CLAUDE.md`, `README.md` (endpoints, modelo y número de tablas), el `CLAUDE.md` de la raíz (estado del repositorio) y la arquitectura (`ARQUITECTURA_COMPLETA.md`, `DIAGRAMA_C4.md` y el DSL)
- [x] 13.4 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio, como piden los estándares fuera de la planificación
- [x] 13.5 Ejecutar `graphify update .` y verificar con `openspec validate us-comedor-calendario --strict` que el cambio es válido

## 14. Despliegue y comprobación en producción

- [x] 14.1 Abrir la PR con los grupos 0–13 y, tras integrarla la persona usuaria, verificar el despliegue automático, que la migración `add_dining_calendars` se aplica y el smoke test
- [x] 14.2 Comprobar en producción con `curl` que `/comedor` sirve la SPA con la CSP, que el bundle contiene los textos nuevos y que `GET` y `POST /api/dining/calendars` sin token responden `401` (sin crear datos), y que la persona usuaria, con un navegador real, crea el calendario, marca días, cambia el precio y ve `/comedor` como `MEMBER`, en escritorio y en el móvil
- [x] 14.3 Documentar el resultado en `reports/YYYY-MM-DD-step-14-production.md`
