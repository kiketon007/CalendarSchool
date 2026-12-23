## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-comedor-11-asistentes-tipo-comida` desde `main` actualizada, llevando los cambios sin confirmar (la historia y este cambio), y comprobar que es la rama activa
- [x] 0.2 Ajustar US-COMEDOR-11 en `docs/User_Stories_MVP.md` con las decisiones de la exploración:
  - sección propia entre los totales y las clases;
  - el añadido sin comedor cuenta con su tipo;
  - sin bloque en un día sin comedor y «Ningún asistente este día» también en un día pendiente;
  - `days[0].mealTypes` en la API.

## 1. Contrato

- [x] 1.1 `docs/api-spec.yml`:
  - esquema `DiningReportDayMealType` (`mealType`: `StudentMealType` o `null`, y `attendees` ≥ 0, `additionalProperties: false`);
  - `DiningReportDay.mealTypes`, requerido y nulable, con su descripción (solo en un rango de un día; `null` en los demás).
- [x] 1.2 Regenerar los tipos del frontend (`npm run api:types -w frontend`) y comprobar `api:types:check`

## 2. Backend: dominio (TDD)

- [x] 2.1 `diningReport.test.ts`: casos que fallan:
  - un rango de un día pone en su día las filas recibidas, sin las de 0, ordenadas por nombre en castellano (desempate por `id`) y con la nula al final;
  - `[]` sin filas;
  - `null` en un rango de más de un día;
  - un día sin comedor no tiene día ni `mealTypes`.
  Ejecutarlo y ver que falla.
- [x] 2.2 `diningReport.ts`: `ReportMealTypeCount`, `BuildDiningReportInput.mealTypes`, `DiningReportDay.mealTypes` y su orden; `diningReportRepository.ts`: `DiningReportData.mealTypes`. Ver que pasan los tests.

## 3. Backend: aplicación (TDD)

- [x] 3.1 `getDiningReport.test.ts`: el caso de uso pasa los recuentos del repositorio al informe del día y, en un mes, el día lleva `null` (dobles en memoria); ver que falla
- [x] 3.2 `GetDiningReport` pasa `data.mealTypes` a `buildDiningReport`; actualizar el doble `InMemoryDiningRepository` (`test/support`) si implementa `getData`. Ver que pasan.

## 4. Backend: infraestructura (TDD)

- [x] 4.1 `prismaDiningReportRepository.int.test.ts`: casos que fallan:
  - recuento por tipo de un día con alumnos de dos tipos y sin tipo;
  - un añadido sin comedor con su tipo conservado;
  - un alumno borrado en la fila nula;
  - un alumno de otro colegio con el mismo id no aporta su tipo;
  - la suma igual a los asistentes de las listas;
  - `null` en un rango de más de un día (sin lanzar la consulta).
  Ejecutarlo y ver que falla.
- [x] 4.2 `PrismaDiningReportRepository.getData`: la consulta agregada del `design.md`, solo con `from === to`, en el mismo `Promise.all`. Ver que pasan.

## 5. Backend: HTTP e integración (TDD)

- [x] 5.1 `diningCalendarsRoute.test.ts`: el `200` del informe de un día serializa `mealTypes`; ver que falla y que pasa sin tocar el router (o ajustarlo si hace falta)
- [x] 5.2 `diningReports.int.test.ts`:
  - flujo HTTP: un día con tipos, sin tipo, añadidos y borrados; la suma cuadra; un mes da `null`;
  - el log del informe no contiene los nombres de los tipos.

## 6. Frontend: tests que fallan (TDD)

- [x] 6.1 `diningReportsService.test.ts` y los dobles de informe de los tests: el día lleva `mealTypes` (`null` fuera de «Día»); ajustar fixtures para que compilen
- [x] 6.2 `DiningReportPage.test.tsx`:
  - «Día» muestra la sección «Por tipo de comida» entre los totales y las clases, con los chips en orden y la fila «Sin tipo de comida» sin chip;
  - «Ningún asistente este día» con `[]`;
  - sin sección en un día sin comedor, en «Mes» y en «Calendario»;
  - textos en inglés;
  - `axe` sin violaciones.
  Ejecutarlo y ver que falla.
- [x] 6.3 `diningReportExport.test.ts`:
  - el documento de un día lleva la tabla «Por tipo de comida» antes de «Días de comedor», con el color de cada tipo y el nombre escapado;
  - «Ningún asistente este día» sin filas;
  - sin tabla en «Mes», «Calendario» y un día sin comedor.
  Ejecutarlo y ver que falla.

## 7. Frontend: implementación

- [x] 7.1 `i18n/es.json` y `en.json`: `dining.report.mealTypes.title`, `.none`, `.empty` y la cabecera de la columna del tipo
- [x] 7.2 `DiningReportPage.tsx` (`ReportBody`): la sección con `MealTypeChip` y la cifra como texto; ver que pasan los tests de 6.2
- [x] 7.3 `utils/diningReportExport.ts`: la tabla con `SUBJECT_COLOR_STYLES` en línea; ver que pasan los tests de 6.3

## 8. Revisar tests existentes (MANDATORY)

- [x] 8.1 Revisar los tests del informe en backend y frontend (fixtures de `DiningReportDay`, `DiningReportMonths.test.tsx`, `DiningCalendarPage.test.tsx`) y actualizar lo que dependa de la forma del día

## 9. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [x] 9.1 Capturar el estado de la base de desarrollo (recuentos de las tablas del comedor, alumnos y tipos de comida)
- [x] 9.2 Ejecutar los tests afectados y después, desde la raíz:
  - `npm test`;
  - `npm run lint`;
  - `npm run typecheck --workspaces`;
  - `npm run build`;
  - `npm run api:types:check -w frontend`.
- [x] 9.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/<fecha>-step-9-unit-test-and-db-verification-comedor-11.md`

## 10. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 10.1 Arrancar el backend local con el captcha falso y la base de test, y preparar un colegio con un calendario, dos tipos de comida y alumnos con y sin tipo que pasan lista un día
- [x] 10.2 Comprobar con `curl`:
  - `GET /api/dining/calendars/{id}/report?from=D&to=D` como `ADMIN` → `200` con `mealTypes` en orden, la fila nula al final y la suma igual a `attendees`;
  - un mes → `mealTypes: null`;
  - sin token → `401`;
  - como `MEMBER` → `403`;
  - en el log, ningún nombre de tipo.
- [x] 10.3 Parar el backend y comprobar que el puerto 3000 (o el usado) queda libre
- [x] 10.4 Documentar en `reports/<fecha>-step-10-curl-manual-testing-comedor-11.md` (sin contraseñas, tokens ni datos personales)

## 11. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Ampliar `cypress/e2e/diningReports.cy.ts`:
  - dos tipos de comida, alumnos con y sin tipo que asisten un día;
  - «Día» muestra la sección con las cifras y los colores, que suman los asistentes;
  - el HTML exportado lleva la tabla;
  - «Mes» no muestra la sección;
  - a 360 px no hay desplazamiento horizontal (`axe` con los 12 colores ya lo cubren los tests de componente de 6.2).
- [x] 11.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 11.3 Verificar la base de datos de test y documentar en `reports/<fecha>-step-11-e2e-cypress-comedor-11.md`

## 12. Documentación (MANDATORY)

- [x] 12.1 Actualizar el estado de US-COMEDOR-11 en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea del comedor de `CLAUDE.md`
- [x] 12.2 Aplicar la skill `update-docs`:
  - `backend/CLAUDE.md` (viñeta del informe: el recuento por tipo de un día);
  - `frontend/CLAUDE.md` (la sección «Por tipo de comida»);
  - `docs/Modelo_de_Datos/MODELO_DATOS.md` solo si procede (no hay cambios de tablas).
- [x] 12.3 Comprobar el modelo de `.claude/settings.json`, ejecutar `graphify update .` y `openspec validate us-comedor-11-asistentes-tipo-comida --strict`

## 13. Despliegue y comprobación en producción

- [x] 13.1 Abrir la PR con los grupos 0–12 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [x] 13.2 Comprobar en producción:
  - el bundle contiene «Por tipo de comida» y «Ningún asistente este día»;
  - la persona usuaria, con un navegador real, ve la sección en «Día» del informe con los colores de sus tipos.
- [x] 13.3 Documentar el resultado en `reports/<fecha>-step-13-production-comedor-11.md`
