## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear desde `main` la rama `feature/us-comedor-meses-calendario` con los artefactos de este cambio y la corrección de US-COMEDOR-7 en `docs/User_Stories_MVP.md` (sin `.claude/settings.json.graphify-bak`)
- [x] 0.2 Verificar la rama actual, que el árbol de trabajo solo contiene esos ficheros y `.claude/settings.json`, y que este vuelve a Sonnet con esfuerzo medio al empezar la implementación

## 1. Frontend: agrupación por meses (TDD)

- [x] 1.1 Escribir en `utils/diningReportMonths.test.ts` los tests que fallan de `groupDaysByMonth(days, today)`:
  - un mes por `AAAA-MM` con días, en orden;
  - días, asistentes y coste sumados (un `NO_LIST` no suma coste);
  - los recuentos de sin lista, incompletos y pendientes;
  - `allPending` en un mes futuro;
  - `current` en el mes que contiene hoy;
  - sin días, ningún mes;
  - los meses sin días no salen;
  - la suma de los meses del informe de ejemplo coincide con `report.totals`.
- [x] 1.2 Implementar `groupDaysByMonth` en `utils/diningReportMonths.ts` hasta que pasen
- [x] 1.3 Escribir los tests que fallan de `monthNotes(month, t)`: «Pendiente» si todos están pendientes, los recuentos no nulos unidos («3 sin lista · 1 incompleto · 4 pendientes»), «Completo» sin avisos, y «hasta hoy» en el mes en curso (no en uno todo pendiente); en `es` y en `en`
- [x] 1.4 Implementar `monthNotes` hasta que pasen y añadir sus claves de i18n (`dining.report.months.*`) en `es.json` y `en.json`
- [x] 1.5 Escribir los tests que fallan de `monthLabel(key, locale)` y de su versión con mayúscula inicial en `utils/diningReportRanges.test.ts` («septiembre de 2026» y «Septiembre de 2026»; «September 2026» en `en`), y moverla desde `DiningReportPage` a `utils/diningReportRanges.ts` hasta que pasen, sin cambiar el selector de «Mes»

## 2. Frontend: exportación por meses (TDD)

- [x] 2.1 Escribir en `utils/diningReportExport.test.ts` los tests que fallan:
  - con `{ byMonth: true }` el documento lleva la tabla de meses (mes con mayúscula, días, asistentes, coste y avisos) y no ninguna fila de día ni la tabla «Días de comedor»;
  - conserva el título, las tarjetas, los avisos, «Calendario archivado» y `<caption>Clases</caption>`;
  - sin la opción, «Mes» sigue igual;
  - las tres formas de US-COMEDOR-5 no cambian.
- [x] 2.2 Implementar la opción `byMonth` en `diningReportFile` con `groupDaysByMonth` y `monthNotes`, sin cambiar las llamadas existentes, hasta que pasen, y actualizar su JSDoc

## 3. Frontend: pantalla de la pestaña «Calendario» (TDD)

- [x] 3.1 Escribir los tests que fallan de `components/DiningReportMonths.test.tsx`:
  - en ancho, una tabla con una fila por mes y todos plegados;
  - el botón «Ver los días de octubre de 2026» con `aria-expanded` y `aria-controls`;
  - expandir muestra sus días con estado, asistentes, precio y coste, y plegar los oculta;
  - varios meses abiertos a la vez;
  - los avisos como texto;
  - en estrecho, tarjetas;
  - sin violaciones de `axe`.
- [x] 3.2 Implementar `components/DiningReportMonths.tsx` (un `<tbody>` por mes en ancho con sus días en una tabla anidada, tarjetas en estrecho, `Set` local de meses abiertos, los días de un mes plegado sin pintar; la insignia de estado de un día pasa a `components/DiningDayStatus.tsx`) hasta que pasen
- [x] 3.3 Escribir los tests que fallan en `pages/DiningReportPage.test.tsx`:
  - «Calendario» muestra los meses y no la tabla de días;
  - «Mes» sigue con la tabla de días sin agrupar;
  - al cambiar a «Mes» y volver, todo plegado;
  - «Exportar a HTML» en «Calendario» descarga el documento por meses y en «Mes» el de días;
  - no hay peticiones nuevas.
- [x] 3.4 Usar `DiningReportMonths` en «Calendario» y pasar `{ byMonth: true }` a `diningReportFile` solo en esa pestaña, hasta que pasen

## 4. Revisar los tests existentes (MANDATORY)

- [x] 4.1 Revisar y actualizar, conservando lo que comprobaban:
  - los tests de `DiningReportPage` que miran la tabla de días de «Calendario» o su exportación;
  - los de `diningReportExport` del calendario completo;
  - los E2E de `diningReports.cy.ts` que leen las celdas de días en «Calendario» o su documento.

## 5. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 5.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 5.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 5.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 5.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 5.5 Documentar el resultado en `reports/<fecha>-step-5-unit-test-and-db-verification.md` y marcar el paso solo con los tests en verde y el informe creado

## 6. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 6.1 Sin endpoints nuevos ni cambiados: arrancar el backend local y comprobar con `curl` que el informe del calendario completo (`GET /api/dining/calendars/<id>/report` sin rango) responde `200` a un `ADMIN` con los días de varios meses y sus estados (los datos de los que parte la agrupación), `403` a un `MEMBER` real (por invitación) y `401` sin token
- [x] 6.2 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 6.3 Documentar los comandos y respuestas (sin contraseñas ni tokens) en `reports/<fecha>-step-6-curl-manual-testing.md`

## 7. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 7.1 Ampliar `cypress/e2e/diningReports.cy.ts` con tres recorridos del `ADMIN` y adaptar los que leían los días de «Calendario»:
  - en «Calendario» ve los meses plegados con sus avisos, expande uno y otro y ve sus días, y pliega;
  - exporta «Calendario» y el fichero (`cy.readFile`) lleva la tabla de meses y «Clases» y ninguna fila de día;
  - a 360 px los meses son tarjetas sin desplazamiento horizontal.
  
  «Mes» sigue con sus días.
- [x] 7.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 7.3 Verificar y restaurar la base de datos de test
- [x] 7.4 Documentar el resultado en `reports/<fecha>-step-7-e2e-cypress.md`

## 8. Documentación (MANDATORY)

- [x] 8.1 Actualizar el estado de US-COMEDOR-7 en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea del comedor en la lista de capacidades de `CLAUDE.md`
- [x] 8.2 Aplicar la skill `update-docs`: `frontend/CLAUDE.md` (informe del comedor: la pestaña «Calendario» por meses y su documento); el resto (`api-spec.yml`, modelo de datos, `backend/CLAUDE.md`, arquitectura) no cambia y se deja constancia
- [x] 8.3 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio, como piden los estándares fuera de la planificación
- [x] 8.4 Ejecutar `graphify update .` y verificar con `openspec validate us-comedor-meses-calendario --strict` que el cambio es válido

## 9. Despliegue y comprobación en producción

- [ ] 9.1 Abrir la PR con los grupos 0–8 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [ ] 9.2 Comprobar en producción que `/comedor` sirve la SPA con la CSP y que el bundle contiene el cambio, y que la persona usuaria, con un navegador real, abre como `ADMIN` la pestaña «Calendario», expande un mes y exporta el documento por meses
- [ ] 9.3 Documentar el resultado en `reports/<fecha>-step-9-production.md`
