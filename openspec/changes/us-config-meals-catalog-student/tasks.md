## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-config-meals-catalog-student` desde `main` actualizada (con la historia ajustada en `docs/User_Stories_MVP.md`) y comprobar que es la rama activa

## 1. Contrato y tabla compartida

- [x] 1.1 `docs/api-spec.yml`:
  - `CreateStudentRequest` y `UpdateStudentRequest` sustituyen `foodType` por `mealTypeId` (nulo o UUID, dato sensible; con `cafeteria: false` se ignora y en la edición se conserva el guardado);
  - `Student` sustituye `foodType` por `mealType` (nulo o el esquema nuevo `StudentMealType` `{ id, name, color: SubjectColor }`);
  - las descripciones de `createStudent` y `updateStudent` documentan `400` con `mealTypeId: NOT_FOUND`;
  - `StudentSummary` sigue sin datos sensibles;
  - `GET /api/meal-types` pasa a los dos roles y quita el `403`;
  - la descripción de la lista de clase del comedor dice que `foodType` es el nombre del tipo del catálogo.
- [x] 1.2 Regenerar los tipos del frontend (`npm run api:types -w frontend`), comprobar `api:types:check` y actualizar `api/schema.test.ts` (sin `foodType` en los esquemas de alumno, con `mealTypeId` y `mealType`)
- [x] 1.3 `test-fixtures/student-fields.json`: la entrada `foodType` pasa a `mealTypeId`, con válidos (un UUID, `null` o ausente) e inválidos (`"Vegetariana"`, `""`, `5`, un UUID mal formado → `INVALID_FORMAT`); actualizar `_comment` y la sección `comedor`

## 2. Backend: dominio (TDD)

- [x] 2.1 Test y después `Student.mealType: StudentMealType | null` (`{ id, name, color }`) en lugar de `foodType`, y `NewStudent`/`StudentChanges` con `mealTypeId: string | null`, con los comentarios de dato sensible
- [x] 2.2 Documentar en el puerto `StudentRepository` que `create` y `update` lanzan `MealTypeNotFound` (reutilizado de `domain/mealType`) si, con comedor, el tipo no es del colegio

## 3. Backend: aplicación (TDD)

- [x] 3.1 Tests de `parseCreateStudentRequest` y `parseUpdateStudentRequest` con la tabla compartida y después el cambio: `mealTypeId` UUID o nulo, el orden de los errores `…, scholarship, mealTypeId, observations` y `foodType` ignorado
- [x] 3.2 Tests de `missingReferenceOf` y después el cambio: `MealTypeNotFound` → `{ field: 'mealTypeId', reason: 'meal_type_not_found' }`
- [x] 3.3 Tests de `CreateStudent` y después el cambio:
  - pasa `mealTypeId` al repositorio;
  - `MealTypeNotFound` → `ValidationError` con `mealTypeId: NOT_FOUND` y `STUDENT_CREATION_REJECTED` con `reason: 'meal_type_not_found'`, sin el id del tipo;
  - ningún log lleva el tipo.
- [x] 3.4 Tests de `UpdateStudent` y después el cambio:
  - `changedFields` compara `mealType?.id` con el nombre `mealTypeId`;
  - `MealTypeNotFound` → `400` y `STUDENT_UPDATE_REJECTED` con `reason: 'meal_type_not_found'`;
  - los logs no llevan el id ni el nombre del tipo.
- [x] 3.5 Revisar `getStudent` y `getDiningClassList` (y sus tests) para la nueva forma de `Student` y el nombre del tipo en `foodType`

## 4. Backend: infraestructura (TDD)

- [x] 4.1 `schema.prisma`:
  - `Student.mealTypeId` (`meal_type_id`, UUID nulo) con la relación `mealType` `onDelete: Restrict` e índice;
  - la inversa `students` en `MealType`;
  - se quita `foodType`.
- [x] 4.2 Escribir a mano la migración `<fecha>_student_meal_type` (D7):
  - columna, clave ajena e índice;
  - enlace por `normalized_name` del mismo colegio;
  - bloque `DO` que cancela si alguna observación resultante superaría 5000 caracteres, con solo el número de alumnos en el mensaje;
  - añadir «Tipo de comida anterior: {texto}» a las observaciones;
  - `DROP COLUMN food_type`.
  Aplicarla con `npm run db:migrate` y comprobar con `prisma migrate diff` que no hay deriva.
- [x] 4.3 Test de integración `studentMealTypeMigration.int.test.ts`, que reutiliza el SQL de la migración como `mealTypeColorMigration.int.test.ts`:
  - «sin  gluten » enlaza con «Sin gluten»;
  - «Celiaco» frente a «Celíaco» no enlaza;
  - un tipo de otro colegio no enlaza;
  - los textos sin coincidencia pasan a observaciones, con y sin observaciones previas;
  - un alumno sin comedor también se migra;
  - un texto vacío o solo espacios no toca nada;
  - mayúsculas con «Ñ», «Á» y «Ü»;
  - con 4990 caracteres falla y no cambia nada;
  - la columna `food_type` desaparece.
- [x] 4.4 Tests de integración de `PrismaStudentRepository` y después el cambio:
  - `create` y `update` con comedor comprueban el tipo del colegio dentro de la transacción (tras curso y clase) y lanzan `MealTypeNotFound` con uno inexistente o de otro colegio sin escribir nada;
  - con `cafeteria: false` no comprueban y conservan el guardado (edición) o lo dejan nulo (alta);
  - `findById` y las respuestas devuelven `mealType` con el nombre y el color actuales;
  - `studentsSchema.int.test.ts` comprueba la clave ajena y el `RESTRICT`.
- [x] 4.5 Tests de integración de `PrismaDiningClassListRepository` y después el cambio: `foodType` es el nombre del tipo de la ficha o `null`; actualizar los tests de integración del comedor que escribían `foodType`

## 5. Backend: presentación (TDD)

- [x] 5.1 Tests de la ruta y después el cambio en `mealTypesRouter.ts`: el `GET` responde `200` a un `MEMBER`; `POST` y `PATCH` siguen respondiendo `403` a un `MEMBER`
- [x] 5.2 Revisar `studentsRoute.test.ts`, `diningAttendanceRoute.test.ts` y `diningCalendarsRoute.test.ts` (y `test/support/appDoubles.ts`) para la nueva forma del alumno
- [x] 5.3 Tests de integración HTTP:
  - en `students.int.test.ts`: alta y edición con un tipo del colegio (`201`/`200` con `mealType`), con uno de otro colegio o inexistente (`400 NOT_FOUND`), con un formato no válido (`400 INVALID_FORMAT`), con `cafeteria: false` (se ignora y se conserva), el cambio de color reflejado en la lectura y un `MEMBER` que elige un tipo;
  - en `mealTypes.int.test.ts`: el `GET` de un `MEMBER` responde `200`;
  - en `diningReports.int.test.ts`: `foodType` con el nombre del tipo.

## 6. Frontend: textos, servicios y validación (TDD)

- [ ] 6.1 Claves de i18n en `es.json` y `en.json` (test de `locales` en verde):
  - «Sin tipo de comida»;
  - la ayuda «No aparece en el listado.»;
  - la ayuda del catálogo vacío, con y sin enlace;
  - el aviso de fallo de carga y «Reintentar»;
  - «Ese tipo de comida ya no existe. Elige otro»;
  - retirar las claves del texto libre que ya no se usen.
- [ ] 6.2 Tests de `studentsService` y después el cambio:
  - la guarda de tipo de `Student` exige `mealType` nulo o `{ id, name, color }` de la paleta;
  - `create` y `update` envían `mealTypeId`;
  - el `400` con `mealTypeId: NOT_FOUND` se interpreta como el de `classId`.
- [ ] 6.3 Tests de `studentValidation` con la tabla compartida y después el cambio (`mealTypeId` UUID o vacío, en el orden del contrato)
- [ ] 6.4 Actualizar `testSupport/studentFixtures.ts` y `testSupport/dining.ts` y revisar `diningReportsService` y `diningClassListExport` (sin cambio de forma; solo datos de prueba)

## 7. Frontend: formulario del alumno (TDD)

- [ ] 7.1 Tests de `StudentForm` y después el desplegable «Tipo de comida»:
  - «Sin tipo de comida» y los tipos en el orden recibido;
  - el actual elegido;
  - oculto con «No»;
  - «No» y vuelta a «Sí» recupera el guardado;
  - «Sin tipo de comida» se envía como `null`;
  - la ayuda «No aparece en el listado.» ligada por `aria-describedby`.
- [ ] 7.2 Tests y después el catálogo vacío: solo «Sin tipo de comida» y la ayuda, con enlace a `/configuracion` para el `ADMIN` y sin enlace para el `MEMBER`
- [ ] 7.3 Tests y después el fallo de carga:
  - aviso con «Reintentar»;
  - desplegable deshabilitado mostrando el tipo actual (o «Sin tipo de comida»);
  - el envío lleva el `mealTypeId` actual;
  - «Reintentar» vuelve a pedir y habilita el desplegable.
  Añadir también el tipo guardado que no aparece en la lista.
- [ ] 7.4 Tests de `CreateStudentPage` y después el cambio: pide los tipos una sola vez (también con `StrictMode`), empieza en «Sin tipo de comida», envía `mealTypeId` y, con un `400` `mealTypeId: NOT_FOUND`, vuelve a pedir los tipos, marca el campo y le da el foco
- [ ] 7.5 Tests de `EditStudentPage` y después el cambio:
  - precarga `student.mealType`;
  - «Guardar» deshabilitado sin cambios del tipo;
  - un `PUT` con el tipo cambiado o quitado;
  - el mismo tratamiento del `400`;
  - fallo de carga de los tipos sin bloquear el guardado.
- [ ] 7.6 Tests de accesibilidad con `axe`: el formulario con el desplegable, con el catálogo vacío, con el fallo de carga y con el error del campo, a 1280 px y a 360 px

## 8. Revisar los tests existentes (MANDATORY)

- [ ] 8.1 Revisar y actualizar, conservando lo que comprobaban, todos los tests que usan `foodType` en alumnos:
  - backend: casos de uso, rutas, repositorios, integración de alumnos y del comedor;
  - frontend: `StudentForm`, páginas, servicios, validación, comedor y exportación;
  - `scripts/e2eData.mjs` si crea alumnos con tipo;
  - la lista de tablas que conservan `resetDatabase()` y la limpieza del E2E.

## 9. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [ ] 9.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [ ] 9.2 Aplicar la migración a la base de desarrollo, ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [ ] 9.3 Ejecutar `npm run lint` **completo** desde la raíz (los tres workspaces, incluidas las specs de Cypress, y `prettier --check`), `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [ ] 9.4 Verificar que la base de datos coincide con la línea base (más la migración nueva en `_prisma_migrations`) y restaurarla si no
- [ ] 9.5 Documentar el resultado en `reports/<fecha>-step-9-unit-test-and-db-verification-config-meals-catalog-student.md` y marcar el paso solo con los tests en verde y el informe creado

## 10. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [ ] 10.1 Arrancar el backend local y preparar dos colegios: el A con un `ADMIN` (y un `MEMBER` si se puede sin el flujo de invitación) y el B con un `ADMIN`; tipos «Vegetariana» y «Sin gluten» en A y «Halal» en B; un curso con clase en A
- [ ] 10.2 Comprobar con `curl`:
  - `POST /api/students` con el tipo «Vegetariana» → `201` con `mealType` y su color;
  - `GET /api/students/{id}` con `mealType` y `no-store`;
  - `PUT` a «Sin gluten» → `200`; `PUT` con `mealTypeId: null` → `mealType: null`;
  - `PUT` con `cafeteria: false` y el tipo de B → `200`, conservando el guardado;
  - `POST` con comedor y el tipo de B, y con un UUID inexistente → `400 NOT_FOUND` en `mealTypeId`;
  - `mealTypeId: "Vegetariana"` → `400 INVALID_FORMAT`;
  - `foodType` en el cuerpo se ignora;
  - `PATCH` del color de «Sin gluten» y la lectura del alumno lo refleja;
  - `GET /api/meal-types` sin token → `401` (y con `MEMBER` → `200` si se preparó);
  - el log no contiene ids ni nombres de tipos junto a alumnos.
- [ ] 10.3 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [ ] 10.4 Documentar los comandos y respuestas (sin contraseñas, tokens ni datos personales) en `reports/<fecha>-step-10-curl-manual-testing-config-meals-catalog-student.md`

## 11. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [ ] 11.1 Ampliar `cypress/e2e/students.cy.ts`:
  - un `ADMIN` da de alta tipos por API, crea un alumno eligiendo «Sin gluten» y al editarlo aparece elegido;
  - lo cambia a «Sin tipo de comida»;
  - pasar a «No» y volver a «Sí» recupera el tipo;
  - catálogo vacío con enlace a `/configuracion`;
  - un `MEMBER` (tarea `createUser`) ve el mismo desplegable y la ayuda sin enlace;
  - fallo de `GET /api/meal-types` simulado: aviso, «Reintentar» y guardado sin cambiar el tipo;
  - 360 px sin desplazamiento horizontal.
- [ ] 11.2 Actualizar `cypress/e2e/diningReports.cy.ts` (y cualquier otra spec que escriba `foodType`) para asignar tipos del catálogo y comprobar su nombre en la lista de la clase y en la exportación
- [ ] 11.3 Ejecutar en modo headless las specs tocadas y después `npm run test:e2e` completo
- [ ] 11.4 Verificar y restaurar la base de datos de test
- [ ] 11.5 Documentar el resultado en `reports/<fecha>-step-11-e2e-cypress-config-meals-catalog-student.md`

## 12. Documentación (MANDATORY)

- [ ] 12.1 Actualizar `docs/Modelo_de_Datos/MODELO_DATOS.md`:
  - `students.meal_type_id` con su clave ajena `RESTRICT` y la desaparición de `food_type`;
  - la relación entre `meal_types` y `students`;
  - la migración nueva y su tratamiento de los textos.
  Actualizar también el diagrama `MODELO_DATOS_DIAGRAMA.md`.
- [ ] 12.2 Actualizar el estado de US-CONFIG-MEALS_c en `docs/User_Stories_MVP.md` (tabla de módulos) y las líneas de «Configuración» y de la estructura académica (alumnos) de `CLAUDE.md`
- [ ] 12.3 Aplicar la skill `update-docs`: `backend/CLAUDE.md` (tipo de comida del alumno como referencia y su validación en la transacción) y `frontend/CLAUDE.md` (el desplegable del tipo de comida y su carga en las páginas de alumnos)
- [x] 12.4 Volver a poner `.claude/settings.json` en Sonnet con esfuerzo medio (hecho al empezar: no se llegó a versionar el cambio a Opus)
- [ ] 12.5 Ejecutar `graphify update .` y verificar con `openspec validate us-config-meals-catalog-student --strict` que el cambio es válido

## 13. Despliegue y comprobación en producción

- [ ] 13.1 **Antes de abrir la PR**, comprobar en producción con una consulta de solo lectura:
  - cuántos alumnos tienen `food_type` no vacío;
  - cuántos enlazarían con el catálogo;
  - cuántos superarían los 5000 caracteres de observaciones.
  Si alguno los supera, detenerse y decidirlo con la persona usuaria. Si el agente no tiene acceso de lectura a producción, dar la consulta a la persona usuaria y esperar el resultado antes de integrar.
- [ ] 13.2 Abrir la PR con los grupos 0–12 y, tras integrarla la persona usuaria, verificar el despliegue automático (con la migración) y el smoke test
- [ ] 13.3 Comprobar en producción:
  - `/alumnos/nuevo` sirve la SPA con la CSP;
  - el bundle contiene el cambio;
  - `GET /api/meal-types` y `POST /api/students` sin token responden `401`;
  - la persona usuaria, con un navegador real, elige un tipo en la ficha de un alumno y lo ve elegido al volver.
- [ ] 13.4 Documentar el resultado en `reports/<fecha>-step-13-production-config-meals-catalog-student.md`
