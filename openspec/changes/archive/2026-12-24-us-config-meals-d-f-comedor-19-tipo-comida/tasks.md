## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Comprobar que la rama activa es `feature/us-config-meals-d-f-comedor-19`, creada desde `main` actualizada, con las historias y este cambio sin confirmar
- [x] 0.2 Comprobar en `docs/User_Stories_MVP.md`:
  - US-CONFIG-MEALS_d, _e, _f y US-COMEDOR-19 en su versión validada (la 19 con la pregunta del predeterminado);
  - la fila del módulo con su estado.

## 1. Contrato

- [x] 1.1 `docs/api-spec.yml`:
  - `MealType.isDefault` (booleano, obligatorio);
  - `ChangeMealTypeColorRequest` pasa a llamarse `UpdateMealTypeRequest`, con `color` e `isDefault` opcionales y la descripción de «al menos uno» y del predeterminado único;
  - `SaveDiningAttendanceRequest.changes[].mealTypeId` (UUID, opcional, solo para los alumnos añadidos);
  - la descripción de `mealTypeId` en `CreateStudentRequest` y `UpdateStudentRequest`: obligatorio con comedor, validado y guardado sin comedor, y, ausente en una edición sin comedor, conserva el guardado.
- [x] 1.2 Regenerar los tipos (`npm run api:types -w frontend`) y comprobar `api:types:check`

## 2. Backend: alumnos (TDD)

- [x] 2.1 `test-fixtures/student-fields.json`:
  - en las combinaciones de «comedor», con comedor y `mealTypeId` `null` o ausente → `REQUIRED`;
  - sin comedor y `mealTypeId: "abc"` → `INVALID_FORMAT`;
  - sin comedor y con UUID → válido;
  - en el comentario, que los casos de `mealTypeId` también se prueban sin comedor.
- [x] 2.2 `createStudentRequest.test.ts` y `updateStudentRequest.test.ts`. Casos que fallan:
  - `mealTypeId` analizado sin comedor (UUID, `null`, ausente → `undefined` en la edición y `null` en el alta);
  - `REQUIRED` con comedor;
  - el orden de los errores.

  Ver que fallan.
- [x] 2.3 Implementar en `createStudentRequest.ts` y `updateStudentRequest.ts` (D1), con `StudentChanges.mealTypeId: string | null | undefined` en `domain/student/student.ts`. Ver que pasan.
- [x] 2.4 `prismaStudentRepository.int.test.ts`. Casos que fallan:
  - alta sin comedor con tipo;
  - edición sin comedor con tipo, con `null` y con ausente (conserva);
  - tipo de otro colegio sin comedor → `MealTypeNotFound`.
- [x] 2.5 `prismaStudentRepository.ts` y el JSDoc de `studentRepository.ts` (D2). Ver que pasan.
- [x] 2.6 `students.int.test.ts` (HTTP real):
  - con comedor y sin tipo → `400 REQUIRED`;
  - sin comedor con tipo → `201`/`200` con `mealType`;
  - tipo ajeno sin comedor → `400 NOT_FOUND`;
  - baja del comedor que conserva;
  - alumno antiguo de comedor sin tipo que se lee y se lista;
  - ni el log ni los eventos contienen el tipo.

## 3. Backend: tipo de comida predeterminado (TDD)

- [x] 3.1 Migración `meal_type_default` (`prisma migrate dev --create-only`, revisando el SQL):
  - columna `is_default BOOLEAN NOT NULL DEFAULT false`;
  - índice único parcial `meal_types_school_default_key (school_id) WHERE is_default`.

  Además, `schema.prisma` con el campo y un comentario sobre el índice parcial, y `npm run db:migrate`.
- [x] 3.2 `mealTypeDefaultMigration.int.test.ts`: el índice impide dos predeterminados en un colegio y los permite en colegios distintos. Los tipos existentes quedan con `false`.
- [x] 3.3 `updateMealTypeRequest.test.ts`. Casos que fallan:
  - `{}` → `color REQUIRED`;
  - `color` inválido;
  - `isDefault` no booleano o `null` → `INVALID_FORMAT`;
  - los dos campos juntos;
  - solo `isDefault`.
- [x] 3.4 `updateMealTypeRequest.ts`, que sustituye a `changeMealTypeColorRequest.ts`. Ver que pasan.
- [x] 3.5 `updateMealType.test.ts`, que sustituye a `changeMealTypeColor.test.ts`. Casos que fallan:
  - delega en `update` con los campos pedidos;
  - `404` si devuelve `null`;
  - `409` color en uso, con el log de rechazo;
  - logs `MEAL_TYPE_COLOR_CHANGED` y `MEAL_TYPE_DEFAULT_CHANGED` (con `previous_default_id`) sin datos de alumnos.
- [x] 3.6 Dominio: `MealType.isDefault` y el puerto `update(schoolId, id, { color?, isDefault? })` (D4). Caso de uso `UpdateMealType`. Ver que pasan.
- [x] 3.7 `prismaMealTypeRepository.int.test.ts`. Casos que fallan:
  - `create` con `isDefault: false`;
  - `listBySchool` con `isDefault`;
  - `update` marca, cambia (el anterior a `false`) y quita;
  - es idempotente;
  - con color en uso no cambia nada;
  - dos marcados simultáneos dejan uno;
  - otro colegio → `null`.
- [x] 3.8 `PrismaMealTypeRepository.update` con el bloqueo `FOR UPDATE` de los tipos del colegio. Ver que pasan.
- [x] 3.9 `mealTypesRoute.test.ts` y `mealTypesRouter.ts`:
  - `PATCH` con `isDefault` → `200`;
  - `MEMBER` → `403`;
  - cableado en `composeApp.ts`, `app.ts` y `test/support/appDoubles.ts` con `UpdateMealType`.
- [x] 3.10 `mealTypes.int.test.ts` (HTTP real):
  - marcar, cambiar y quitar;
  - `GET` con `isDefault` para los dos roles;
  - el alta ignora `isDefault`;
  - los alumnos no cambian de tipo.

## 4. Backend: pasar lista con el tipo (TDD)

- [x] 4.1 `saveAttendanceRequest.test.ts`: `changes[i].mealTypeId` opcional, con UUID válido y con `null`/`"abc"` → `INVALID_FORMAT`. Ver que falla.
- [x] 4.2 `saveAttendanceRequest.ts` y `AttendanceChange.mealTypeId?`. Ver que pasan.
- [x] 4.3 `attendancePlan.test.ts`. Casos que fallan:
  - `mealTypeUpdates` para una fila nueva añadida y para una existente añadida;
  - `NOT_ALLOWED` en `changes[i].mealTypeId` para un alumno con comedor o una fila no añadida.
- [x] 4.4 `attendancePlan.ts`. Ver que pasan.
- [x] 4.5 `prismaDiningAttendanceRepository.int.test.ts`. Casos que fallan:
  - el tipo se guarda en la ficha, en la misma transacción, y el panel lo devuelve;
  - un tipo ajeno → `DiningAttendanceRejected` `NOT_FOUND` sin escribir;
  - un día no abierto no cambia la ficha;
  - `cafeteria` no cambia.
- [x] 4.6 `prismaDiningAttendanceRepository.save` (D7). Ver que pasan.
- [x] 4.7 `diningAttendanceUseCases.test.ts` y `saveDiningAttendance.ts`: `meal_types_changed` en `DINING_ATTENDANCE_SAVED`, sin ids ni nombres
- [x] 4.8 `diningAttendance.int.test.ts` (HTTP real):
  - añadir con un tipo → `200`, con el tipo en el panel y en `GET /api/students/{id}`;
  - tipo para un alumno con comedor → `400 NOT_ALLOWED`;
  - tipo ajeno → `400 NOT_FOUND`;
  - el log sin datos personales.

## 5. Frontend: tests que fallan (TDD)

- [x] 5.1 `studentValidation.test.ts` (recorre `student-fields.json`):
  - con «Sí», `mealTypeId` vacío → `REQUIRED`;
  - con «No», vacío válido;
  - `toStudentRequest` envía `mealTypeId` también con «No».
- [x] 5.2 `StudentForm.test.tsx`:
  - el selector es visible con «No» y sin responder;
  - pasar a «No» conserva el tipo;
  - error «Elige el tipo de comida» con foco y sin envío;
  - el predeterminado al elegir «Sí» (alta, edición sin tipo, no pisa lo elegido, tipos cargando, sin predeterminado);
  - con el catálogo vacío y «Sí», no se puede guardar;
  - con fallo de carga y sin tipo, error;
  - `400 mealTypeId REQUIRED` del servidor marcado;
  - abrir la edición de un alumno de comedor sin tipo no cambia nada;
  - `axe`.
- [x] 5.3 `mealTypesService.test.ts`: `changeColor` con `{ color }` y `setDefault` con `{ isDefault }`; `isMealType` exige `isDefault`
- [x] 5.4 `MealTypesSection.test.tsx` y `MealTypeColorModal.test.tsx`:
  - «Predeterminado» en su fila;
  - el botón con su nombre accesible;
  - marcar, cambiar y quitar sin un nuevo `GET`, con el `role="status"` y el foco en el botón;
  - doble pulsación;
  - error;
  - `404` que vuelve a pedir;
  - `403`;
  - el modal de color sigue enviando `{ color }`;
  - `axe`.
- [x] 5.5 `diningAttendanceService.test.ts`: `save` envía `mealTypeId` en el cambio cuando viene
- [x] 5.6 `DiningAttendancePage.test.tsx` y `AddedStudentMealType.test.tsx`:
  - la pregunta con el predeterminado; «Mantener»; «Cambiar» con el desplegable y el chip que cambia;
  - sin tipo, el desplegable con el predeterminado elegido y «Sin tipo de comida»;
  - otro tipo o colegio sin predeterminado, sin pregunta;
  - el `PUT` con `mealTypeId` solo si cambia;
  - quitar descarta la elección;
  - tras guardar no se vuelve a preguntar;
  - fallo de carga con «Reintentar»;
  - `GET /api/meal-types` solo al añadir el primero;
  - nombres accesibles, 44 px y `axe`.

## 6. Frontend: implementación

- [x] 6.1 `validation/studentValidation.ts` y `components/StudentForm.tsx` (D5). Ver que pasan 5.1 y 5.2.
- [x] 6.2 `services/mealTypesService.ts` (`setDefault`, `isDefault`), `testSupport/mealTypeFixtures.ts`, `MealTypeColorModal` y `components/MealTypesSection.tsx` (D6). Ver que pasan 5.3 y 5.4.
- [x] 6.3 `services/diningAttendanceService.ts`, `components/AddedStudentMealType.tsx` y `pages/DiningAttendancePage.tsx` (D8). Ver que pasan 5.5 y 5.6.
- [x] 6.4 `i18n/es.json` y `en.json`, con las mismas claves en los dos:
  - `students.form` (error obligatorio);
  - `settings.mealTypes` (predeterminado: etiqueta, botones, avisos y error);
  - `dining.attendance.panel` (pregunta, «Cambiar», «Mantener», desplegable y error de carga).

## 7. Revisar tests existentes (MANDATORY)

- [x] 7.1 Revisar los tests que dependen de lo que se toca y actualizar los que hagan falta:
  - backend: los de alumnos (petición, caso de uso, repositorio y HTTP), los de tipos de comida (los que usaban `changeMealTypeColor`), los de asistencia, `appDoubles` y las fixtures de tipos de comida;
  - frontend: `StudentForm`, las páginas de alta y de edición, `MealTypesSection`, `useMealTypes`, `DiningAttendancePage` y las fixtures;
  - Cypress: `students.cy.ts`, `settings.cy.ts`, `diningAttendance.cy.ts` y `diningReports.cy.ts` (los alumnos de comedor que crean ahora necesitan tipo).

## 8. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [x] 8.1 Capturar el estado de la base de desarrollo: recuentos de alumnos, tipos de comida, listas y asistencias del comedor.
- [x] 8.2 Ejecutar los tests afectados y después, desde la raíz:
  - `npm test`;
  - `npm run lint`;
  - `npm run typecheck --workspaces`;
  - `npm run build`;
  - `npm run api:types:check -w frontend`.
- [x] 8.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/<fecha>-step-8-unit-test-and-db-verification-tipo-comida.md`

## 9. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 9.1 Arrancar el backend local con la base de test, el captcha falso y `BUSINESS_DATE_OVERRIDE`, en un puerto distinto del 3000. Preparar un colegio con:
  - un `ADMIN` y un `MEMBER`;
  - dos tipos;
  - un calendario de comedor;
  - una clase con un alumno con comedor y dos sin comedor (uno con el tipo predeterminado y otro sin tipo).
- [x] 9.2 Comprobar con `curl`:
  - `PATCH /api/meal-types/{id}` con `isDefault` true/false y el cambio de predeterminado (`GET` lo refleja); `{}` → `400`; `MEMBER` → `403`;
  - alumnos: con comedor y sin tipo → `400 REQUIRED`; sin comedor con tipo → `201` y `200`; edición sin comedor y sin `mealTypeId` → conserva;
  - pasar lista: añadir con `mealTypeId` → `200` y la ficha cambiada; con comedor → `400 NOT_ALLOWED`; tipo ajeno → `400 NOT_FOUND`;
  - en el log, ningún nombre de alumno ni relación alumno–tipo.
- [x] 9.3 Parar el backend y comprobar que el puerto queda libre
- [x] 9.4 Documentar en `reports/<fecha>-step-9-curl-manual-testing-tipo-comida.md`, sin contraseñas, tokens ni datos personales

## 10. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 10.1 `settings.cy.ts`: marcar, cambiar y quitar el predeterminado, con recarga
- [x] 10.2 `students.cy.ts`:
  - el predeterminado propuesto en el alta con «Sí»;
  - un alumno sin comedor guardado con tipo;
  - el error de obligatorio.
- [x] 10.3 `diningAttendance.cy.ts`:
  - añadir un alumno con el predeterminado, «Cambiar» y guardar, con la fila y la ficha con el tipo nuevo;
  - añadir uno sin tipo con el predeterminado propuesto;
  - a 360 px, sin desplazamiento horizontal con la pregunta visible.
- [x] 10.4 Ejecutar en modo headless las tres specs y después `npm run test:e2e` completo
- [x] 10.5 Documentar en `reports/<fecha>-step-10-e2e-cypress-tipo-comida.md`

## 11. Documentación (MANDATORY)

- [x] 11.1 `docs/User_Stories_MVP.md` (estado en la tabla de módulos) y la línea de configuración y comedor de `CLAUDE.md`
- [x] 11.2 Aplicar la skill `update-docs`:
  - `docs/Modelo_de_Datos/MODELO_DATOS.md` y el diagrama: `meal_types.is_default` y su índice parcial, y la regla del tipo de comida del alumno;
  - `backend/CLAUDE.md`: el `PATCH` con dos campos y el bloqueo, y el tipo en el guardado de la lista;
  - `frontend/CLAUDE.md`: el predeterminado en el formulario y la revisión del tipo al añadir.
- [x] 11.3 Comprobar el modelo de `.claude/settings.json` (Sonnet para implementar), ejecutar `graphify update .` y `openspec validate us-config-meals-d-f-comedor-19-tipo-comida --strict`

## 12. Despliegue y comprobación en producción

- [x] 12.1 Abrir la PR con los grupos 0–11 y, tras integrarla la persona usuaria, verificar el despliegue automático (con la migración) y el smoke test
- [x] 12.2 Comprobar en producción:
  - el `index.html` servido referencia un bundle nuevo;
  - `PATCH /api/meal-types/{id}` sin token responde `401`;
  - la persona usuaria, con un navegador real, marca un predeterminado, da de alta un alumno de comedor y añade a la lista un alumno sin comedor con la pregunta.
- [x] 12.3 Documentar en `reports/2026-12-24-step-12-production-tipo-comida.md`
