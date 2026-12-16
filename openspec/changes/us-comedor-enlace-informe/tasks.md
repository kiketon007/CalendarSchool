## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Trabajar en la rama `feature/us-comedor-enlace-informe`, creada desde `docs/historias-comedor-4-8` (que lleva las historias US-COMEDOR-4 a 8, aún sin integrar en `main`) con los artefactos de este cambio y la corrección de US-COMEDOR-4 en `docs/User_Stories_MVP.md` (sin `.claude/settings.json.graphify-bak`); la PR contra `main` se abre cuando se integre la de las historias
- [x] 0.2 Verificar la rama actual y que el árbol de trabajo solo contiene esos ficheros y `.claude/settings.json`, que vuelve a Sonnet con esfuerzo medio al empezar la implementación

## 1. Frontend: i18n e icono

- [x] 1.1 Añadir `dining.report.linkNamed` a `es.json` («Recuentos y coste de {{name}}») y `en.json` («Counts and cost of {{name}}») y comprobar `locales.test.ts`
- [x] 1.2 Crear `components/icons/ChartColumnIcon.tsx` (Lucide `chart-column`, en línea, `aria-hidden`, `focusable="false"`, `IconProps`) siguiendo `CalendarDaysIcon`

## 2. Frontend: enlace en `DiningPage` (TDD)

- [x] 2.1 Escribir en `pages/DiningPage.test.tsx` los tests que fallan: el `ADMIN` con calendario vigente ve el enlace con nombre «Recuentos y coste de 2026-2027» y `href` `/comedor/calendarios/<id>/informe`, sin parámetros; el archivado no lo tiene; sin vigente no hay enlace y sigue «Crear calendario del comedor»; el `MEMBER` no lo ve; el icono no aporta nombre accesible; `axe` sin violaciones
- [x] 2.2 Implementar en `DiningPage.tsx` el grupo `d-flex flex-wrap gap-2` con «Ver calendario» y «Recuentos y coste» (`Link` `btn btn-outline-primary` con `ChartColumnIcon` de 16 px y `aria-label` de `dining.report.linkNamed`), hasta que pasen los tests
- [x] 2.3 Añadir `.cs-dining-action { min-height: 2.75rem; }` en `styles/_dining.scss` y aplicarla, con `d-inline-flex align-items-center justify-content-center`, a los dos enlaces del bloque del vigente; comprobar `theme.test.ts` y el tamaño del CSS compilado (límite 33,75 kB en gzip)
- [x] 2.4 Refactorizar si hace falta y actualizar el JSDoc de `DiningPage` (enlace al informe del vigente)

## 3. Revisar los tests existentes (MANDATORY)

- [x] 3.1 Revisar y actualizar, conservando lo que comprobaban, los tests de `DiningPage`, `App` (rutas del comedor), `RequireRole` y los E2E del comedor (`diningCalendar.cy.ts`, `diningReports.cy.ts`) que busquen «Ver calendario» o el bloque del vigente

## 4. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 4.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 4.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 4.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 4.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 4.5 Documentar el resultado en `reports/2026-12-16-step-4-unit-test-and-db-verification.md` y marcar el paso solo con los tests en verde y el informe creado

## 5. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 5.1 Sin endpoints nuevos ni cambiados: arrancar el backend local y comprobar con `curl` que el informe del calendario vigente (`GET /api/dining/calendars/<id>/report`) responde `200` a un `ADMIN`, `403` a un `MEMBER` real (por invitación) y `401` sin token (criterio 5)
- [x] 5.2 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 5.3 Documentar los comandos y respuestas (sin contraseñas ni tokens) en `reports/2026-12-16-step-5-curl-manual-testing.md`

## 6. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 6.1 Ampliar `cypress/e2e/diningReports.cy.ts`: el `ADMIN` pulsa «Recuentos y coste» en `/comedor` y llega al informe del vigente con la vista por defecto; el archivado no tiene el enlace; a 360 px los dos botones del vigente miden al menos 44 px (`getBoundingClientRect().height`) y la página no se desplaza en horizontal; el `MEMBER` no ve el enlace
- [x] 6.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 6.3 Verificar y restaurar la base de datos de test
- [x] 6.4 Documentar el resultado en `reports/2026-12-16-step-6-e2e-cypress.md`

## 7. Documentación (MANDATORY)

- [x] 7.1 Actualizar el estado de US-COMEDOR-4 en `docs/User_Stories_MVP.md` (tabla de módulos)
- [x] 7.2 Aplicar la skill `update-docs`: `frontend/CLAUDE.md` (comedor: enlace al informe del vigente en `/comedor`, `.cs-dining-action` y `ChartColumnIcon`); el resto (`api-spec.yml`, modelo de datos, `backend/CLAUDE.md`, arquitectura) no cambia y se deja constancia
- [x] 7.3 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio, como piden los estándares fuera de la planificación
- [x] 7.4 Ejecutar `graphify update .` y verificar con `openspec validate us-comedor-enlace-informe --strict` que el cambio es válido

## 8. Despliegue y comprobación en producción

- [ ] 8.1 Abrir la PR con los grupos 0–7 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [ ] 8.2 Comprobar en producción con `curl` que `/comedor` sirve la SPA con la CSP y que el bundle contiene el texto nuevo, y que la persona usuaria, con un navegador real, pulsa «Recuentos y coste» en `/comedor` como `ADMIN` en escritorio y en el móvil
- [ ] 8.3 Documentar el resultado en `reports/YYYY-MM-DD-step-8-production.md`
