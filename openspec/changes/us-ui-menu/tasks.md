## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear desde `main` la rama `feature/us-ui-menu` con los artefactos de este cambio
- [x] 0.2 Verificar la rama actual, que el árbol de trabajo solo contiene esos ficheros y que `.claude/settings.json` está en Sonnet con esfuerzo medio al empezar la implementación

## 1. Frontend: menú lateral (TDD)

- [x] 1.1 Escribir los tests que fallan de `components/AppShell.test.tsx`, a 1280 px y a 360 px (panel abierto):
  - «Espacio de trabajo» tiene 8 enlaces en este orden: Comedor (`/comedor`), Cursos, Profesores, Alumnos, Calendarios, Asignaturas, Reglas y Horarios;
  - no hay ningún enlace «Inicio» ni hacia `/onboarding` salvo la marca;
  - en `/onboarding` ningún enlace lleva `aria-current`, tampoco la marca;
  - «Comedor» es el único con `aria-current="page"` en `/comedor`, `/comedor/asistencia/<classId>` y `/comedor/calendarios/<id>`;
  - «Administración» (Usuarios y Configuración) sigue igual para el `ADMIN` y ausente para el `MEMBER`;
  - elegir un enlace en el panel móvil lo cierra, y pasa `axe`.
- [x] 1.2 Implementar en `components/navigation.ts` el nuevo orden sin «Inicio», quitar el campo `end` de `NavItem` y `end={end}` de `components/AppShell.tsx`, hasta que pasen
- [x] 1.3 Comprobar con una búsqueda en `frontend/src` que `HouseIcon` y `shell.home` ya no se usan; borrar `components/icons/HouseIcon.tsx` y la clave `shell.home` de `es.json` y `en.json` (`locales.test.ts` en verde)

## 2. Frontend: portada (TDD)

- [x] 2.1 Escribir los tests que fallan de `pages/homeSections.test.ts`:
  - el orden es `/comedor`, `/horarios`, `/cursos`, `/profesores`, `/alumnos`, `/calendarios`, `/asignaturas` y `/reglas` («dining first»);
  - los destinos coinciden con todos los de `WORKSPACE_LINKS`, sin filtrar ninguno;
  - el nombre (`es` y `en`) y el icono de cada tarjeta son los de su enlace;
  - los tonos rotan lavanda, melocotón, menta y amarillo por posición.
- [x] 2.2 Escribir el test que falla de `pages/OnboardingPage.test.tsx`: la primera tarjeta es «Comedor», hacia `/comedor`
- [x] 2.3 Implementar el nuevo orden en `pages/homeSections.ts` (con los tonos por posición y el comentario actualizado) hasta que pasen

## 3. Revisar los tests existentes (MANDATORY)

- [x] 3.1 Revisar y actualizar, conservando lo que comprobaban:
  - los de `AppShell.test.tsx` que fijan «Inicio» (lista de nueve enlaces, `aria-current` en `/onboarding`);
  - los de `homeSections.test.ts` y `OnboardingPage.test.tsx` que fijan «Horarios primero»;
  - `App.test.tsx` y cualquier otro test que busque `es.shell.home` o el número de enlaces del menú.

## 4. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 4.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 4.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 4.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 4.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 4.5 Documentar el resultado en `reports/<fecha>-step-4-unit-test-and-db-verification-ui-menu.md` y marcar el paso solo con los tests en verde y el informe creado

## 5. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

No hay endpoints nuevos ni cambios de backend: se comprueba con `curl` que las rutas del menú siguen sirviéndose y que la sesión que decide «Administración» no cambia.

- [x] 5.1 Construir el frontend y servirlo con `vite preview` junto al backend local; comprobar con `curl` que `/onboarding` y `/comedor` devuelven `200` con la SPA y la cabecera `Content-Security-Policy`
- [x] 5.2 Con un `ADMIN` y un `MEMBER` de un colegio nuevo, comprobar que `POST /api/auth/refresh` devuelve el rol de cada uno (el que decide si se pinta «Administración»)
- [x] 5.3 Borrar los datos creados, comprobar la línea base, parar los servidores y comprobar que los puertos 3000 y 4173 quedan libres
- [x] 5.4 Documentar los comandos y respuestas (sin contraseñas, tokens ni datos personales) en `reports/<fecha>-step-5-curl-manual-testing-ui-menu.md`

## 6. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 6.1 `cypress/e2e/shell.cy.ts`: a 1280 px y en el panel de 360 px, los 8 enlaces de «Espacio de trabajo» con «Comedor» el primero y sin «Inicio»; «Comedor» activo en una subruta (`/comedor/asistencia/<classId>`)
- [x] 6.2 `cypress/e2e/onboarding.cy.ts`: la primera tarjeta es «Comedor»; en `/onboarding` ningún enlace de la barra lleva `aria-current`; la vuelta a la portada desde una sección se hace con la marca
- [x] 6.3 Buscar en `cypress/` otros usos de `es.shell.home` o de «Inicio» como enlace del menú y actualizarlos
- [x] 6.4 Ejecutar en modo headless las specs tocadas y después `npm run test:e2e` completo
- [x] 6.5 Verificar y restaurar la base de datos de test
- [x] 6.6 Documentar el resultado en `reports/<fecha>-step-6-e2e-cypress-ui-menu.md`

## 7. Documentación (MANDATORY)

- [x] 7.1 Actualizar en `docs/User_Stories_MVP.md` el texto de US-UI-SHELL y US-UI-HOME que habla de «Inicio» y de «Horarios primero», y el estado de US-UI-MENU en la tabla de módulos
- [x] 7.2 Aplicar la skill `update-docs`: actualizar `frontend/CLAUDE.md` (US-UI-SHELL: «Espacio de trabajo» con Comedor primero, sin Inicio ni `end`; US-UI-HOME: Comedor primero y la lista atada sin excepción)
- [x] 7.3 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio
- [ ] 7.4 Ejecutar `graphify update .` y verificar con `openspec validate us-ui-menu --strict` que el cambio es válido

## 8. Despliegue y comprobación en producción

- [ ] 8.1 Abrir la PR con los grupos 0–7 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [ ] 8.2 Comprobar en producción que `/comedor` sirve la SPA con la CSP y que el bundle contiene el cambio (no contiene la clave `shell.home`), y que la persona usuaria, con un navegador real, ve «Comedor» primero y sin «Inicio»
- [ ] 8.3 Documentar el resultado en `reports/<fecha>-step-8-production-ui-menu.md`
