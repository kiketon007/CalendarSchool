## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-comedor-10-informes` desde `main` actualizada, llevando los cambios sin confirmar (la historia y este cambio), y comprobar que es la rama activa
- [x] 0.2 Ajustar US-COMEDOR-10 en `docs/User_Stories_MVP.md` con las decisiones de la exploración:
  - el documento exportado, en singular («Informe del comedor · {calendario}»);
  - en inglés, «{calendario} reports» y «Canteen report · {calendario}».

## 1. Contrato

- [x] 1.1 `docs/api-spec.yml`: el `summary` de `getDiningReport` pasa a «Informe del comedor de un calendario» (la `description` no cambia)
- [x] 1.2 Regenerar los tipos del frontend (`npm run api:types -w frontend`) y comprobar `api:types:check`

## 2. Frontend: tests que fallan (TDD)

- [x] 2.1 `DiningPage.test.tsx`: el enlace del vigente se busca como «Informes de 2026-2027» (y `/Informes/u` en los casos sin enlace) y, en inglés, «2026-2027 reports»; ejecutarlo y ver que falla
- [x] 2.2 `DiningReportPage.test.tsx`:
  - el `h1` es «Informes»;
  - el fichero exportado contiene «Informe del comedor · 2026-2027».
  Ejecutarlo y ver que falla.
- [x] 2.3 `diningReportExport.test.ts`:
  - «Informe del comedor · 2026-2027» en castellano y «Canteen report · 2026-2027» en inglés;
  - ningún documento contiene «Recuentos y coste».
  Ejecutarlo y ver que falla.
- [x] 2.4 Si `DiningCalendarPage.test.tsx` no comprueba el enlace del detalle, añadir que dice «Informes» y lleva al informe; ver que falla

## 3. Frontend: textos

- [x] 3.1 `i18n/es.json`: `dining.report.title` y `link` «Informes», `linkNamed` «Informes de {{name}}», `export.docTitle` «Informe del comedor · {{calendar}}»
- [x] 3.2 `i18n/en.json`: `title` y `link` «Reports», `linkNamed` «{{name}} reports», `export.docTitle` «Canteen report · {{calendar}}»
- [x] 3.3 Comentarios de `pages/DiningPage.tsx` y `components/icons/ChartColumnIcon.tsx` que nombran el enlace; ejecutar los tests del grupo 2 y ver que pasan

## 4. Revisar tests existentes (MANDATORY)

- [x] 4.1 Buscar «Recuentos y coste», «Counts and cost» y «counts and cost» en `frontend/src` y `frontend/cypress` y actualizar lo que quede; comprobar que `diningReports.cy.ts` sigue leyendo `report.link` de i18n

## 5. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [x] 5.1 Capturar el estado de la base de desarrollo (recuentos de las tablas del comedor)
- [x] 5.2 Ejecutar los tests afectados y después `npm test` desde la raíz, `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 5.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/<fecha>-step-5-unit-test-and-db-verification-comedor-10.md`

## 6. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 6.1 Arrancar el backend local y preparar un colegio con un calendario del comedor
- [x] 6.2 Comprobar con `curl` que el informe no cambia:
  - `GET /api/dining/calendars/{id}/report` como `ADMIN` → `200` con la misma forma;
  - sin token → `401`;
  - como `MEMBER` → `403`.
- [x] 6.3 Borrar los datos, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 6.4 Documentar en `reports/<fecha>-step-6-curl-manual-testing-comedor-10.md` (sin contraseñas, tokens ni datos personales)

## 7. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 7.1 Ampliar `cypress/e2e/diningReports.cy.ts`:
  - el título de la página es «Informes»;
  - el enlace del vigente en `/comedor` y el del detalle dicen «Informes»;
  - el HTML descargado lleva «Informe del comedor · {calendario}»;
  - «Recuentos y coste» no aparece en `/comedor`, en el detalle, en el informe ni en el HTML;
  - una dirección guardada con `?vista=mes&mes=…` abre la misma vista.
- [x] 7.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 7.3 Verificar y restaurar la base de datos de test y documentar en `reports/<fecha>-step-7-e2e-cypress-comedor-10.md`

## 8. Documentación (MANDATORY)

- [x] 8.1 Actualizar el estado de US-COMEDOR-10 en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea del comedor de `CLAUDE.md` («Informes» en lugar de recuentos y coste donde nombra la sección)
- [x] 8.2 Aplicar la skill `update-docs`: `frontend/CLAUDE.md` (el enlace «Informes» de `DiningCalendarPage` y `DiningPage`)
- [x] 8.3 Comprobar que `.claude/settings.json` sigue en Sonnet con esfuerzo medio, ejecutar `graphify update .` y `openspec validate us-comedor-10-informes --strict`

## 9. Despliegue y comprobación en producción

- [ ] 9.1 Abrir la PR con los grupos 0–8 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [ ] 9.2 Comprobar en producción:
  - el bundle contiene «Informes de {{name}}» y «{{name}} reports», y no «Recuentos y coste»;
  - la persona usuaria, con un navegador real, ve «Informes» en la pastilla del vigente de `/comedor` y en el título del informe (recargando una pestaña que estuviera abierta).
- [ ] 9.3 Documentar el resultado en `reports/<fecha>-step-9-production-comedor-10.md`
