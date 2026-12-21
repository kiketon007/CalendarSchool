## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-config-meals-color` desde `main` actualizada y comprobar que es la rama activa

## 1. Contrato

- [x] 1.1 `docs/api-spec.yml`:
  - `MealType.color` obligatorio con `$ref` a `SubjectColor` y una descripción que diga que es la paleta compartida con las asignaturas, única por colegio;
  - la operación `changeMealTypeColor` (`PATCH /api/meal-types/{id}`, solo `ADMIN`) con `ChangeMealTypeColorRequest` (`{ color }`) y las respuestas `200` (`MealTypeResponse`), `400`, `401`, `403`, `404` y `409`;
  - en `POST /api/meal-types`, el `409` documenta también `MEAL_TYPE_LIMIT_REACHED`.
- [x] 1.2 Añadir `MEAL_TYPE_COLOR_IN_USE` y `MEAL_TYPE_LIMIT_REACHED` al enum `ErrorCode` del contrato y a `ERROR_CODES` de `appError.ts` (`appError.test.ts` en verde)
- [x] 1.3 Regenerar los tipos del frontend (`npm run api:types -w frontend`) y comprobar `api:types:check`

## 2. Backend: dominio (TDD)

- [x] 2.1 Test y después `MealType.color: SubjectColor` (con el comentario de la paleta compartida) y `NewMealType.color`
- [x] 2.2 Test y después la función pura `firstFreeMealTypeColor(usedColors)`:
  - devuelve el primer color de `SUBJECT_COLORS` que no está en uso;
  - con un hueco devuelve el hueco (`indigo` si se usan `blue` y `purple`);
  - con los 12 en uso devuelve `null`.
- [x] 2.3 Errores de dominio `MealTypeColorInUse` y `MealTypeLimitReached`, con su mensaje en castellano
- [x] 2.4 Puerto `MealTypeRepository.updateColor(schoolId, id, color)`: devuelve `{ previous, mealType }` o `null` si no existe en el colegio, y lanza `MealTypeColorInUse`; `create` documenta que lanza también `MealTypeColorInUse`

## 3. Backend: aplicación (TDD)

- [x] 3.1 Tests de `CreateMealType` con dobles del repositorio y después el cambio:
  - asigna el primer color libre según `listBySchool`;
  - ignora un `color` en el cuerpo;
  - sin colores libres: `MealTypeAlreadyExists` si el nombre normalizado ya existe y `MealTypeLimitReached` si no, con el log `MEAL_TYPE_CREATION_REJECTED` y `reason: 'limit_reached'`;
  - con `MealTypeColorInUse` en `create` vuelve a leer y reintenta con el siguiente libre, como mucho 12 intentos, y termina en `MealTypeLimitReached` si se agotan los colores;
  - el log `MEAL_TYPE_CREATED` lleva el color.
- [x] 3.2 Tests de `parseChangeMealTypeColorRequest` y después la función:
  - `color` ausente o `null` da `REQUIRED`;
  - un número, una cadena fuera de la paleta o un cuerpo que no es un objeto dan `INVALID_FORMAT`;
  - ignora los demás campos.
- [x] 3.3 Tests del caso de uso `ChangeMealTypeColor` y después su implementación:
  - con un cuerpo no válido lanza `ValidationError` sin llamar al repositorio;
  - con `null` del repositorio lanza el error de no encontrado del proyecto;
  - `MealTypeColorInUse` se propaga y registra `MEAL_TYPE_COLOR_CHANGE_REJECTED` con `reason: 'color_in_use'`;
  - si va bien, registra `MEAL_TYPE_COLOR_CHANGED` con `school_id`, `actor_id`, `meal_type_id`, `previous_color` y `color`, y devuelve el tipo;
  - con el mismo color responde con el tipo sin error.

## 4. Backend: infraestructura (TDD)

- [x] 4.1 `schema.prisma`: `color SubjectColor` y `@@unique([schoolId, color])` en `MealType`
- [x] 4.2 Crear la migración con `prisma migrate dev --create-only` y editarla a mano en tres pasos (D5):
  - columna con nulos;
  - el bloque `DO` que lanza la excepción con el colegio si alguno tiene más de 12 tipos;
  - el relleno con `row_number()` por colegio ordenado por `name COLLATE "es-x-icu", id` y `enum_range`;
  - `SET NOT NULL` y el índice único `meal_types_school_id_color_key`.
  Aplicarla con `npm run db:migrate`.
- [x] 4.3 Test de integración de la migración sobre el esquema del worker, eligiendo cómo reutilizar su SQL sin duplicarlo (D5):
  - orden alfabético en castellano: «halal», «Sin gluten» y «Vegetariana» quedan `blue`, `indigo` y `purple`;
  - cada colegio empieza la paleta;
  - con 13 tipos en un colegio falla y no cambia nada.
- [x] 4.4 `MEAL_TYPE_COLOR_UNIQUE_INDEX` en `uniqueViolation.ts` y tests de integración de `PrismaMealTypeRepository`:
  - `create` guarda y devuelve el color;
  - un color repetido en el mismo colegio lanza `MealTypeColorInUse` y en otro colegio se acepta;
  - el nombre repetido sigue lanzando `MealTypeAlreadyExists`;
  - `listBySchool` devuelve el color.
- [x] 4.5 Tests de integración de `updateColor` y después su implementación:
  - cambia el color y devuelve el anterior;
  - el mismo color funciona sin error;
  - un color de otro tipo del colegio lanza `MealTypeColorInUse` sin cambiar nada;
  - un tipo de otro colegio o inexistente devuelve `null`;
  - dos cambios simultáneos al mismo color dejan uno solo.

## 5. Backend: presentación (TDD)

- [x] 5.1 Traducir `MealTypeColorInUse` a `409 MEAL_TYPE_COLOR_IN_USE` y `MealTypeLimitReached` a `409 MEAL_TYPE_LIMIT_REACHED` en el manejador de errores de dominio, con sus tests
- [x] 5.2 Tests de la ruta y después `router.patch('/:id', requireRole('ADMIN', logger), …)` en `mealTypesRouter.ts`:
  - `200` con el tipo y su color;
  - `400` con `fields.color`;
  - `404` con un `id` no UUID, inexistente o de otro colegio;
  - `409` por color en uso;
  - `403` a un `MEMBER` y `401` sin sesión.
- [x] 5.3 Registrar `ChangeMealTypeColor` en la raíz de composición
- [x] 5.4 Tests de integración HTTP de extremo a extremo de `/api/meal-types`:
  - alta con el color por defecto y con un hueco;
  - el máximo de 12 (`409 MEAL_TYPE_LIMIT_REACHED`) y el duplicado con los 12 en uso (`409 MEAL_TYPE_ALREADY_EXISTS`);
  - dos altas simultáneas con dos colores libres (los dos `201`) y con uno (`201` y `409`);
  - el `PATCH` en todos sus códigos;
  - el `GET` con el color.

## 6. Frontend: textos y servicio (TDD)

- [x] 6.1 Claves de i18n en `es.json` y `en.json` (test de `locales` en verde):
  - el botón y su nombre accesible;
  - el título del modal, la leyenda y «En uso: {tipo}»;
  - «No quedan colores libres…»;
  - «Guardar» y «Cancelar»;
  - los errores de color en uso, de no encontrado y genérico;
  - el aviso del cambio y el aviso del máximo.
- [x] 6.2 Tests de `mealTypesService` y después el cambio:
  - `isMealType` exige un `color` de la paleta;
  - `create` interpreta `409 MEAL_TYPE_LIMIT_REACHED` como `limitReached`;
  - `changeColor(fetch, id, color)` nuevo, con los resultados `changed`, `colorInUse`, `notFound`, `validationError`, `forbidden`, `unauthenticated` y `unavailable`.
- [x] 6.3 Los tests construyen sus tipos de comida con color (`testSupport/mealTypeFixtures.ts` solo trae nombres y no cambia); `SettingsPage.test.tsx` y `schema.test.ts` incluyen el color

## 7. Frontend: color en «Configuración» (TDD)

- [x] 7.1 Tests de `MealTypesSection` y después el cambio de la fila:
  - nombre, muestra decorativa, nombre del color y botón «Cambiar color de {tipo}»;
  - sin botones de editar el nombre ni de borrar;
  - el tipo añadido aparece con su color.
- [x] 7.2 Tests y después el máximo:
  - con 12 tipos, el campo y «Añadir» están deshabilitados con el aviso enlazado por `aria-describedby`;
  - al añadir el duodécimo se deshabilitan;
  - `limitReached` muestra la alerta, conserva lo escrito y vuelve a pedir la lista.
- [x] 7.3 Tests y después `MealTypeColorFieldset`:
  - 12 opciones en el orden de la paleta, con la muestra decorativa y el nombre;
  - el color actual seleccionado;
  - los usados por otros tipos deshabilitados con «En uso: {tipo}» enlazado;
  - el aviso de que no quedan libres.
- [x] 7.4 Tests y después `MealTypeColorModal`:
  - el título «Color de {tipo}» y el foco en la opción seleccionada al abrir;
  - «Guardar» envía el `PATCH`, con guarda síncrona y el botón deshabilitado;
  - con el `200` se cierra, se actualiza la fila sin `GET`, se anuncia en `role="status"` y el foco vuelve al botón de la fila;
  - «Guardar» sin cambiar el color cierra sin petición;
  - «Cancelar», la cruz y Escape cierran sin petición y devuelven el foco;
  - `colorInUse` y `notFound` muestran su alerta, vuelven a pedir la lista y actualizan los colores en uso con el modal abierto;
  - `unavailable` muestra la alerta y conserva la elección;
  - `forbidden` renueva la sesión y lleva a `/onboarding`;
  - no se cierra mientras guarda.
- [x] 7.5 Tests de accesibilidad con `axe`: la lista con colores, el formulario deshabilitado y el modal abierto (con colores en uso y con un error), y una fila con un nombre de 100 caracteres sin espacios

## 8. Revisar los tests existentes (MANDATORY)

- [x] 8.1 Revisar y actualizar, conservando lo que comprobaban:
  - los tests de `CreateMealType`, `listMealTypes`, `mealTypesRoute` y el repositorio que construyen `MealType` sin color;
  - las fixtures y los tests de `MealTypesSection` y de la página de configuración;
  - `subjectColors.test.ts` (sigue igual, porque la paleta no cambia);
  - la comprobación de `ERROR_CODES` frente al contrato.

## 9. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 9.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 9.2 Aplicar la migración a la base de desarrollo, ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 9.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 9.4 Verificar que la base de datos coincide con la línea base (más la migración nueva en `_prisma_migrations`) y restaurarla si no
- [x] 9.5 Documentar el resultado en `reports/<fecha>-step-9-unit-test-and-db-verification-config-meals-color.md` y marcar el paso solo con los tests en verde y el informe creado

## 10. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 10.1 Arrancar el backend local y preparar dos colegios: el A con un `ADMIN` y un `MEMBER`, y el B con un `ADMIN`
- [x] 10.2 Comprobar con `curl`:
  - `POST` «Halal», «Sin gluten» y «Vegetariana» → `blue`, `indigo` y `purple`;
  - `GET` con los colores;
  - `PATCH` de «Vegetariana» a `orange` → `200`, y al mismo color → `200`;
  - `PATCH` a `indigo` → `409 MEAL_TYPE_COLOR_IN_USE`;
  - `magenta` y `{}` → `400` con `fields.color`;
  - un `id` del colegio B, uno inexistente y uno no UUID → `404`;
  - `MEMBER` → `403`; sin token → `401`;
  - completar 12 tipos y el decimotercero → `409 MEAL_TYPE_LIMIT_REACHED`, y un nombre repetido → `409 MEAL_TYPE_ALREADY_EXISTS`;
  - el colegio B empieza en `blue`.
- [x] 10.3 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 10.4 Documentar los comandos y respuestas (sin contraseñas, tokens ni datos personales) en `reports/<fecha>-step-10-curl-manual-testing-config-meals-color.md`

## 11. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Ampliar `cypress/e2e/settings.cy.ts`:
  - los tipos añadidos muestran sus colores por defecto («Azul» e «Índigo»);
  - «Cambiar color» de «Halal» muestra deshabilitado el de «Vegetariana» con «En uso: Vegetariana»;
  - guardar otro color lo anuncia y lo conserva tras recargar;
  - Escape cierra sin cambiar;
  - sin desplazamiento horizontal a 360 px con el modal abierto.
- [x] 11.2 Ejecutar en modo headless la spec tocada y después `npm run test:e2e` completo
- [x] 11.3 Verificar y restaurar la base de datos de test
- [x] 11.4 Documentar el resultado en `reports/<fecha>-step-11-e2e-cypress-config-meals-color.md`

## 12. Documentación (MANDATORY)

- [x] 12.1 Actualizar `docs/Modelo_de_Datos/MODELO_DATOS.md`:
  - la columna `meal_types.color`, el índice único `(school_id, color)` y el máximo de 12;
  - `SubjectColor`, usado también por `meal_types.color`;
  - la migración nueva.
  Actualizar también el diagrama `MODELO_DATOS_DIAGRAMA.md`.
- [x] 12.2 Actualizar el estado de US-CONFIG-MEALS_b en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea de «Configuración» de `CLAUDE.md`
- [x] 12.3 Aplicar la skill `update-docs`: `backend/CLAUDE.md` (color de los tipos de comida, índice y reintento del alta) y `frontend/CLAUDE.md` (modal «Cambiar color» y reutilización de la paleta de asignaturas)
- [x] 12.4 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio
- [x] 12.5 Ejecutar `graphify update .` y verificar con `openspec validate us-config-meals-color --strict` que el cambio es válido

## 13. Despliegue y comprobación en producción

- [ ] 13.1 Antes de integrar, comprobar en producción (consulta de solo lectura) que ningún colegio tiene más de 12 tipos de comida
- [ ] 13.2 Abrir la PR con los grupos 0–12 y, tras integrarla la persona usuaria, verificar el despliegue automático (con la migración) y el smoke test
- [ ] 13.3 Comprobar en producción que `/configuracion` sirve la SPA con la CSP, que el bundle contiene el cambio y que `PATCH /api/meal-types/{id}` sin token responde `401`; la persona usuaria, con un navegador real, ve los colores y cambia uno
- [ ] 13.4 Documentar el resultado en `reports/<fecha>-step-13-production-config-meals-color.md`
