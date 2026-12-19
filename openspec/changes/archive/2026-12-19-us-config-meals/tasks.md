## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear desde `main` la rama `feature/us-config-meals` con los artefactos de este cambio y la precisión de US-CONFIG-MEALS en `docs/User_Stories_MVP.md`
- [x] 0.2 Verificar la rama actual, que el árbol de trabajo solo contiene esos ficheros y pasar `.claude/settings.json` a Sonnet con esfuerzo medio al empezar la implementación

## 1. Contrato y tabla compartida

- [x] 1.1 Añadir a `docs/api-spec.yml` `GET` y `POST /api/meal-types` (solo `ADMIN`, con los errores comunes de `components.responses`), el esquema `MealType` (`id`, `name`, `createdAt`), el cuerpo `CreateMealTypeRequest` y `MEAL_TYPE_ALREADY_EXISTS` en el enum `ErrorCode`
- [x] 1.2 Regenerar los tipos (`npm run api:types -w frontend`) y fijarlos en `api/schema.test.ts` con `expectTypeOf`
- [x] 1.3 Crear `test-fixtures/meal-type-fields.json` con los casos del nombre:
  - vacío, solo espacios y ausente → `REQUIRED`;
  - 100 caracteres → válido; 101 → `INVALID_LENGTH`;
  - con espacios sobrantes → válido y limpio;
  - tabulador o salto de línea interior → válido, colapsado;
  - `U+0007` → `INVALID_CHARACTERS`;
  - «Halal», «Menú sin frutos secos (alergia)» → válidos.

## 2. Backend: dominio (TDD)

- [x] 2.1 Mover `cleanName` y `normalizeName` a `domain/text/names.ts` con sus tests y reexportarlas desde `domain/course/courseNames.ts` sin cambiar a quien ya las importa
- [x] 2.2 Crear `domain/mealType/` (`mealType.ts`, `mealTypeRepository.ts` con `listBySchool` y `create`, y `mealTypeErrors.ts` con `MealTypeAlreadyExists`)

## 3. Backend: aplicación (TDD)

- [x] 3.1 Escribir los tests que fallan de `application/mealTypes/createMealTypeRequest.ts` recorriendo `meal-type-fields.json` (limpia y valida `name`; otros campos del cuerpo se ignoran) e implementarlo
- [x] 3.2 Escribir los tests que fallan de `createMealType.ts`:
  - genera el id, guarda el nombre limpio y el normalizado y devuelve el tipo;
  - un duplicado propaga `MealTypeAlreadyExists` y registra `meal_type.duplicate_rejected` en `warn`;
  - el alta registra `meal_type.created` con el id y el nombre.

  Implementarlo hasta que pasen.
- [x] 3.3 Escribir los tests que fallan de `listMealTypes.ts`:
  - orden con `Intl.Collator('es', { sensitivity: 'base', numeric: true })`: «halal», «Sin gluten», «Vegetariana» y «Árabe», «Normal», «Ñoquis»;
  - desempate por `id`.

  Implementarlo hasta que pasen.

## 4. Backend: infraestructura (TDD)

- [x] 4.1 Añadir el modelo `MealType` a `schema.prisma` (`@@unique([schoolId, normalizedName])`, relación con `School`) y crear la migración con `prisma migrate dev --name meal_types`, revisando el SQL
- [x] 4.2 Escribir los tests de integración que fallan de `prismaMealTypeRepository.ts`:
  - crea y lista solo los del colegio;
  - el mismo nombre normalizado en el mismo colegio lanza `MealTypeAlreadyExists` (`P2002`);
  - en otro colegio se permite;
  - dos `create` simultáneos dejan una fila.

  Implementarlo hasta que pasen.

## 5. Backend: presentación (TDD)

- [x] 5.1 Añadir `MEAL_TYPE_ALREADY_EXISTS` → `409` a `ERROR_CODES` de `appError.ts` y comprobar que `appError.test.ts` pasa
- [x] 5.2 Escribir los tests que fallan de `presentation/mealTypes/mealTypesRouter.ts` (y de `app.test.ts` si aplica):
  - `GET` → `200` ordenado; `POST` → `201`, `400` con `fields.name`, `409`;
  - `MEMBER` → `403`; sin token → `401`;
  - el `schoolId` sale del token aunque el cuerpo traiga otro.

  Implementar el router y montarlo en `createApp()` bajo `/api/meal-types` hasta que pasen.
- [x] 5.3 Escribir los tests de integración de extremo a extremo de la API (`*.int.test.ts`) con dos colegios: aislamiento, duplicado sin mayúsculas ni espacios, tildes que distinguen, `403` de un `MEMBER` y que el log no lleva datos de alumnos

## 6. Frontend: textos y servicio (TDD)

- [x] 6.1 Añadir a `es.json` y `en.json` `header.settings`, `settings.*` (cabecera de la página), `mealTypes.*` (sección, total con plural, vacío, campo, botón, errores, aviso de alta, carga y error) y la tarjeta `onboarding.admin.settings.*`, y comprobar `locales.test.ts`
- [x] 6.2 Escribir los tests que fallan de `validation/mealTypeValidation.ts` recorriendo `meal-type-fields.json` e implementarlo
- [x] 6.3 Escribir los tests que fallan de `services/mealTypesService.ts`:
  - `list`: `loaded`, `forbidden`, `unauthenticated`, `unavailable`, y una forma inválida → `unavailable`;
  - `create`: `created`, `validationError`, `alreadyExists`, `forbidden`, `unauthenticated`, `unavailable`;
  - nunca lanza.

  Implementarlo hasta que pasen.

## 7. Frontend: pantalla «Configuración» (TDD)

- [x] 7.1 Escribir los tests que fallan de `components/MealTypesSection.tsx` para la carga:
  - una sola petición con `StrictMode`;
  - `role="status"` mientras carga;
  - error con «Reintentar»;
  - vacío «Todavía no hay tipos de comida»;
  - lista con el total en la cabecera y sin botones de editar ni borrar;
  - `403` → `refresh()` y `/onboarding`;
  - pasa `axe`.

  Implementarla hasta que pasen.
- [x] 7.2 Escribir los tests que fallan del alta:
  - validación en el navegador con el foco en el campo y sin petición;
  - `201` → en su sitio sin otro `GET`, total actualizado, campo vacío con el foco y `role="status"` con el nombre;
  - `409` → error del duplicado con foco y lo escrito conservado;
  - `400` y fallo genérico;
  - doble pulsación con una respuesta pendiente → una sola petición y botón deshabilitado;
  - `axe` con el error en el campo.

  Implementarlo hasta que pasen.
- [x] 7.3 Escribir los tests que fallan de `pages/SettingsPage.tsx` (`PageHeader` con `h1` «Configuración» y la sección «Tipos de comida») y de la ruta `/configuracion` en `App.tsx` bajo `RequireRole role="ADMIN"` (un `MEMBER` llega a `/onboarding` sin pedir nada); implementarlo hasta que pasen

## 8. Frontend: navegación y bienvenida (TDD)

- [x] 8.1 Escribir los tests que fallan de la barra lateral: un `ADMIN` ve «Configuración» bajo «Usuarios» con `aria-current` en `/configuracion`, y un `MEMBER` no. Añadir el icono de Lucide y la entrada a `ADMIN_LINKS` hasta que pasen
- [x] 8.2 Escribir los tests que fallan de `OnboardingPage`: un `ADMIN` ve la tarjeta «Configuración» tras «Usuarios» y llega a `/configuracion`, y un `MEMBER` no ve ninguna. Añadirla hasta que pasen

## 9. Revisar los tests existentes (MANDATORY)

- [x] 9.1 Revisar y actualizar, conservando lo que comprobaban:
  - los tests de `AppShell` y `navigation` que cuentan los enlaces de «Administración»;
  - los de `OnboardingPage` que esperan solo la tarjeta «Usuarios»;
  - los de `courseNames` tras mover las funciones;
  - la comprobación de que `PRESERVED_TABLES` coincide en los dos sitios, que no debe cambiar.

## 10. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 10.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 10.2 Aplicar la migración a la base de desarrollo (`npm run db:migrate`), ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 10.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 10.4 Verificar que la base de datos coincide con la línea base (más la tabla `meal_types` vacía) y restaurarla si no
- [x] 10.5 Documentar el resultado en `reports/<fecha>-step-10-unit-test-and-db-verification-config-meals.md` y marcar el paso solo con los tests en verde y el informe creado

## 11. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Arrancar el backend local y preparar dos colegios: el A con un `ADMIN` y un `MEMBER`, y el B con un `ADMIN`
- [x] 11.2 Comprobar con `curl`:
  - `GET` vacío → `200 []`;
  - `POST` «Vegetariana», «  Sin   gluten », «halal» → `201` con los nombres limpios;
  - `GET` ordenado;
  - «vegetariana » y «VEGETARIANA» → `409 MEAL_TYPE_ALREADY_EXISTS`; «Vegetaríana» → `201`;
  - vacío, 101 caracteres y un carácter de control → `400` con su código;
  - `MEMBER` → `403` en `GET` y `POST`; sin token → `401`;
  - el colegio B no ve los del A y puede crear «Halal».
- [x] 11.3 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 11.4 Documentar los comandos y respuestas (sin contraseñas, tokens ni datos personales) en `reports/<fecha>-step-11-curl-manual-testing-config-meals.md`

## 12. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 12.1 Crear `cypress/e2e/settings.cy.ts`:
  - el administrador entra desde la barra lateral, ve el vacío, añade «Vegetariana» y «Halal» (orden y total), ve el duplicado rechazado con «vegetariana » y, tras recargar, la lista se conserva;
  - llega también desde la tarjeta de `/onboarding`;
  - un `MEMBER` (`createUser`) no ve la entrada ni la tarjeta y `/configuracion` lo lleva a `/onboarding`;
  - sin desplazamiento horizontal a 360 y 1280 px, también con un nombre de 100 caracteres.
- [x] 12.2 Revisar los E2E del marco (`shell.cy.ts`) y de la bienvenida que cuentan los enlaces o las tarjetas de «Administración»
- [x] 12.3 Ejecutar en modo headless las specs nuevas y tocadas y después `npm run test:e2e` completo
- [x] 12.4 Verificar y restaurar la base de datos de test
- [x] 12.5 Documentar el resultado en `reports/<fecha>-step-12-e2e-cypress-config-meals.md`

## 13. Documentación (MANDATORY)

- [x] 13.1 Actualizar `docs/Modelo_de_Datos/MODELO_DATOS.md` (tabla `meal_types`, unicidad y la nota de que el nombre puede ir al log solo mientras no se ligue a un alumno) y el diagrama `MODELO_DATOS_DIAGRAMA.md`
- [x] 13.2 Actualizar el estado de US-CONFIG-MEALS en `docs/User_Stories_MVP.md` (tabla de módulos) y la lista de capacidades de `CLAUDE.md`
- [x] 13.3 Aplicar la skill `update-docs`: `backend/CLAUDE.md` (módulo de tipos de comida y el módulo neutro de nombres) y `frontend/CLAUDE.md` (pantalla «Configuración», navegación y tarjeta de la bienvenida)
- [x] 13.4 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio
- [x] 13.5 Ejecutar `graphify update .` y verificar con `openspec validate us-config-meals --strict` que el cambio es válido

## 14. Despliegue y comprobación en producción

- [x] 14.1 Abrir la PR con los grupos 0–13 y, tras integrarla la persona usuaria, verificar el despliegue automático (con la migración `meal_types`) y el smoke test
- [x] 14.2 Comprobar en producción que `/configuracion` sirve la SPA con la CSP, que el bundle contiene el cambio y que `GET /api/meal-types` sin token responde `401`, y que la persona usuaria, con un navegador real, da de alta un tipo de comida
- [x] 14.3 Documentar el resultado en `reports/<fecha>-step-14-production-config-meals.md`
