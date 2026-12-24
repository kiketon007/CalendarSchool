## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-config-meals-g-comedor-no-por-defecto` desde `main` actualizada, llevando los cambios sin confirmar (la historia y este cambio), y comprobar que es la rama activa
- [x] 0.2 Actualizar en `docs/User_Stories_MVP.md` la tabla de módulos («US-CONFIG-MEALS_b a g», un criterio más) con la historia validada

## 1. Frontend: valor inicial en el alta (US-CONFIG-MEALS_g, TDD)

- [x] 1.1 `CreateStudentPage.test.tsx`, tests que fallan:
  - al abrir, «No» está marcada, no hay «Beca de comedor» y «Tipo de comida» está en «Sin tipo de comida» aunque haya predeterminado;
  - guardar sin tocar el comedor envía `cafeteria: false`;
  - elegir «Sí» muestra la beca y propone el predeterminado;
  - «Guardar» con todo vacío ya no muestra error de comedor.

  Ejecutarlo y ver que falla.
- [x] 1.2 `CreateStudentPage.tsx`: `EMPTY_VALUES.cafeteria` pasa a `'no'`. Ver que pasan 1.1 y que la edición (`EditStudentPage`) sigue mostrando lo guardado.
- [x] 1.3 `axe` sin violaciones con «No» marcada y a 360 px sin desplazamiento horizontal (tests existentes de accesibilidad del alta)

## 2. Revisar tests existentes (MANDATORY)

- [x] 2.1 Revisar y adaptar los tests que partían de «sin elegir» (`CreateStudentPage.test.tsx`, `StudentForm.test.tsx`, `studentValidation.test.ts`), sin tocar las reglas de validación de `cafeteria` (el valor vacío sigue siendo inválido)

## 3. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [x] 3.1 Capturar el estado de la base de desarrollo: recuentos de alumnos y tipos de comida.
- [x] 3.2 Ejecutar los tests afectados y después, desde la raíz:
  - `npm test`;
  - `npm run lint`;
  - `npm run typecheck --workspaces`;
  - `npm run build`;
  - `npm run api:types:check -w frontend`.
- [x] 3.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/2026-12-24-step-3-unit-test-and-db-verification-comedor-no.md`

## 4. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 4.1 Arrancar el backend local con la base de test en un puerto distinto del 3000 y preparar un colegio con un `ADMIN` y un curso
- [x] 4.2 Comprobar con `curl` que el contrato no cambia:
  - `POST /api/students` sin `cafeteria` → `400` con `cafeteria: REQUIRED`;
  - con `cafeteria: false` y sin tipo → `201`.
- [x] 4.3 Parar el backend y comprobar que el puerto queda libre
- [x] 4.4 Documentar en `reports/2026-12-24-step-4-curl-manual-testing-comedor-no.md`, sin contraseñas, tokens ni datos personales

## 5. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 5.1 `students.cy.ts`:
  - al abrir el alta, «No» está marcada;
  - un alumno creado sin tocar el comedor se ve «Sin comedor» y, al reabrirlo, conserva «No»;
  - quitar los clics sobrantes en «No» de los casos que ya la elegían y mantener el clic en «Sí» donde se necesita.
- [x] 5.2 Ejecutar en modo headless `students.cy.ts` y después `npm run test:e2e` completo
- [x] 5.3 Documentar en `reports/2026-12-24-step-5-e2e-cypress-comedor-no.md`

## 6. Documentación (MANDATORY)

- [x] 6.1 `docs/User_Stories_MVP.md` (estado en la tabla de módulos) y la línea de configuración de `CLAUDE.md` («propone el predeterminado al elegir «Sí»» y el alta empieza en «No»)
- [x] 6.2 Aplicar la skill `update-docs`: `frontend/CLAUDE.md` (valor inicial del formulario de alta)
- [x] 6.3 Comprobar el modelo de `.claude/settings.json` (Sonnet para implementar), ejecutar `graphify update .` y `openspec validate us-config-meals-g-comedor-no-por-defecto --strict`

## 7. Despliegue y comprobación en producción

- [x] 7.1 Abrir la PR con los grupos 0–6 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [x] 7.2 Comprobar en producción:
  - el `index.html` servido referencia un bundle nuevo;
  - la persona usuaria, con un navegador real, abre «Nuevo alumno» y ve «No» marcada.
- [x] 7.3 Documentar en `reports/2026-12-24-step-7-production-comedor-no.md`
