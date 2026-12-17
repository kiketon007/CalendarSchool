## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear desde `main` la rama `feature/us-comedor-exportar-dia` con los artefactos de este cambio y la corrección de US-COMEDOR-5 en `docs/User_Stories_MVP.md` (sin `.claude/settings.json.graphify-bak`)
- [x] 0.2 Verificar la rama actual, que el árbol de trabajo solo contiene esos ficheros y `.claude/settings.json`, y que este vuelve a Sonnet con esfuerzo medio al empezar la implementación

## 1. Frontend: exportación de un día (TDD)

- [x] 1.1 Escribir en `utils/diningReportExport.test.ts` los tests que fallan: el documento de un día de comedor (`from` = `to`, con «1º A» 10 y «1º B» 8) no contiene `<caption>Clases</caption>` y conserva título, 18 asistentes, 117,00 €, avisos, «Días de comedor» y «Clases del día» con estado, asistentes y coste; un día `NO_LIST` y uno `PENDING` se exportan sin «Clases»; un día sin comedor (`days: []`, `from` = `to`) lleva cifras a cero y «No hay días de comedor en este periodo.» sin `<caption>` de días, de «Clases del día» ni de «Clases»; un rango de varios días conserva «Días de comedor» y «Clases»
- [x] 1.2 Implementar en `diningReportFile` las tres formas del cuerpo según `report.from === report.to` y `report.days.length` (texto `dining.report.tables.noDays` escapado), sin cambiar su firma, hasta que pasen los tests
- [x] 1.3 Refactorizar si hace falta y actualizar el JSDoc de `diningReportFile` (documento de un día y de un día sin comedor)

## 2. Revisar los tests existentes (MANDATORY)

- [x] 2.1 Revisar y actualizar, conservando lo que comprobaban, los tests de `diningReportExport` (en especial «carries the figures of the screen» y «shows the breakdown by class for a report of one day»), los de `DiningReportPage` que exportan y el E2E `diningReports.cy.ts`

## 3. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 3.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 3.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 3.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 3.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 3.5 Documentar el resultado en `reports/2026-12-16-step-3-unit-test-and-db-verification.md` y marcar el paso solo con los tests en verde y el informe creado

## 4. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 4.1 Sin endpoints nuevos ni cambiados: arrancar el backend local y comprobar con `curl` que el informe de un día (`GET /api/dining/calendars/<id>/report?from=D&to=D`) responde `200` a un `ADMIN` con `classes` en el día, que el de un sábado responde `200` con `days` vacío (los datos de los que parte el documento sin comedor), `403` a un `MEMBER` real (por invitación) y `401` sin token
- [x] 4.2 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 4.3 Documentar los comandos y respuestas (sin contraseñas ni tokens) en `reports/2026-12-16-step-4-curl-manual-testing.md`

## 5. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 5.1 Ampliar `cypress/e2e/diningReports.cy.ts`: el `ADMIN` exporta la pestaña «Día» de un día con listas y el fichero descargado (`cy.readFile`) contiene «Clases del día» y no `<caption>Clases</caption>`; exporta un sábado y el fichero contiene «No hay días de comedor en este periodo.» sin tablas; la exportación de «Calendario» sigue con «Clases»
- [x] 5.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 5.3 Verificar y restaurar la base de datos de test
- [x] 5.4 Documentar el resultado en `reports/2026-12-16-step-5-e2e-cypress.md`

## 6. Documentación (MANDATORY)

- [x] 6.1 Actualizar el estado de US-COMEDOR-5 en `docs/User_Stories_MVP.md` (tabla de módulos)
- [x] 6.2 Aplicar la skill `update-docs`: `frontend/CLAUDE.md` (informe del comedor: el documento de un día sin «Clases» y el de un día sin comedor); el resto (`api-spec.yml`, modelo de datos, `backend/CLAUDE.md`, arquitectura) no cambia y se deja constancia
- [x] 6.3 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio, como piden los estándares fuera de la planificación
- [x] 6.4 Ejecutar `graphify update .` y verificar con `openspec validate us-comedor-exportar-dia --strict` que el cambio es válido

## 7. Despliegue y comprobación en producción

- [x] 7.1 Abrir la PR con los grupos 0–6 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [x] 7.2 Comprobar en producción que `/comedor` sirve la SPA con la CSP y que el bundle contiene el cambio, y que la persona usuaria, con un navegador real, exporta como `ADMIN` la pestaña «Día» y comprueba que el documento no repite «Clases»
- [x] 7.3 Documentar el resultado en `reports/2026-12-16-step-7-production.md`
