## Context

- `students.food_type` es hoy un `VARCHAR(255)` libre y sensible. Desde US-COMEDOR-2 no hay `CHECK` que lo ligue a `cafeteria`: un alumno sin comedor conserva su beca y su tipo para cuando vuelva, y la edición con `cafeteria: false` ignora los dos campos del cuerpo (`prismaStudentRepository.update`, `...(changes.cafeteria ? { scholarship, foodType } : {})`).
- El catálogo `meal_types` (US-CONFIG-MEALS y `_b`) tiene `normalized_name` único por colegio (`cleanName` + `toLocaleLowerCase('es')`), `color` único por colegio y como mucho 12 tipos. No se pueden renombrar ni borrar. `GET /api/meal-types` es solo para `ADMIN`.
- El alta y la edición de alumnos validan el cuerpo con la tabla compartida `test-fixtures/student-fields.json` y después, dentro de la transacción del repositorio, comprueban el curso (`FOR SHARE`) y la clase. Si fallan, lanzan `CourseNotFound` o `ClassNotFound`, que `missingReferenceOf` traduce a `400 NOT_FOUND` en su campo y a un evento `*_REJECTED` con `reason`.
- La lista de alumnos de una clase y día del informe del comedor (US-COMEDOR-6, `prismaDiningClassListRepository`) lee `foodType` de la ficha y el frontend lo exporta a HTML.
- Decisiones de la persona usuaria en la exploración del 2026-12-21:
  - (A) con `cafeteria: false` el tipo se conserva y el del cuerpo se ignora sin error;
  - (B) la migración se cancela si alguna observación supera los 5000 caracteres;
  - (C) los endpoints del comedor mantienen `foodType` (texto).

## Goals / Non-Goals

**Goals:**

- Sustituir el texto libre por una referencia al catálogo en la base de datos, el contrato, el backend y el formulario, para los dos roles.
- Migrar los textos existentes sin perder información sensible ni convertirla en nombres del catálogo.
- No cambiar el contrato de los endpoints del comedor.

**Non-Goals:**

- Pintar el tipo o su color en pasar lista o en los informes (US-COMEDOR-9, 11, 12 y 13).
- Borrar o renombrar tipos.
- Filtrar el listado de alumnos por tipo.

## Decisions

### 1. Modelo: `students.meal_type_id` con clave ajena `ON DELETE RESTRICT`

- **Columna:** `meal_type_id UUID NULL REFERENCES meal_types(id) ON DELETE RESTRICT`, con índice. En Prisma, `mealTypeId String? @map("meal_type_id") @db.Uuid` y la relación `mealType MealType? @relation(..., onDelete: Restrict)`, con la inversa `students Student[]` en `MealType`.
- **Por qué `RESTRICT`:** hoy no hay borrado de tipos. `RESTRICT` impide perder la relación por un borrado directo y obliga a la historia que lo añada a decidir qué hacer con los alumnos. `SET NULL` perdería datos en silencio.
- **Alternativa descartada: clave ajena compuesta `(school_id, meal_type_id)` → `meal_types(school_id, id)`.** Garantizaría en la base de datos que el tipo es del colegio del alumno, pero exige un índice único extra en `meal_types` y no tiene precedente: `course_id` y `class_id` se validan en la aplicación. Se sigue el patrón existente.
- **Sin `CHECK` con `cafeteria`:** se mantiene la regla de US-COMEDOR-2 (decisión A).

### 2. Pertenencia al colegio: dentro de la transacción, como el curso y la clase

- **Cómo:** `PrismaStudentRepository.create` y `update` reciben `mealTypeId` y, solo si `cafeteria` es cierto y el id no es nulo, comprueban `SELECT id FROM meal_types WHERE id = $1 AND school_id = $2` después del curso y la clase.
- **Error:** si no existe, lanzan `MealTypeNotFound`, que se reutiliza del dominio `mealType` porque ya significa «el tipo no existe en el colegio». `missingReferenceOf` lo traduce a `{ field: 'mealTypeId', reason: 'meal_type_not_found' }`.
- **Sin bloqueo `FOR SHARE`:** los tipos no se pueden borrar y la clave ajena `RESTRICT` ya impediría un borrado simultáneo.
- **Con `cafeteria: false`:** el repositorio no comprueba el id y conserva el guardado (edición) o lo deja nulo (alta). Así, un id de otro colegio con «No» se ignora sin error.
- **Alternativa descartada: validar en el caso de uso con `MealTypeRepository.listBySchool`.** Fuera de la transacción y con una dependencia más, cuando el patrón existente ya resuelve las referencias en el repositorio.

### 3. Contrato: `mealTypeId` al escribir y `mealType { id, name, color }` al leer

- **Esquemas:** `CreateStudentRequest` y `UpdateStudentRequest` cambian `foodType` por `mealTypeId` (`anyOf: [null, string format uuid]`). `Student` cambia `foodType` por `mealType` (`anyOf: [null, StudentMealType]`), y el nuevo esquema `StudentMealType` tiene `{ id, name, color: SubjectColor }`.
- **Por qué:** escribir con id y leer con objeto es el patrón de `courseId`/`course` y `classId`/`class`. El nombre y el color evitan que el formulario y US-COMEDOR-9 tengan que cruzar con el catálogo.
- **Cambio incompatible asumido:** la SPA es el único cliente y se despliega junto con el backend.
- **Validación del formato:** `mealTypeId` sigue la regla de `classId` (`null` o ausente equivale a sin tipo; si no, UUID; `INVALID_FORMAT` en otro caso, también `""`).
- **Tabla compartida:** en `student-fields.json`, la entrada `foodType` pasa a `mealTypeId`, con ejemplos válidos (UUID, `null`) e inválidos (`"Vegetariana"`, `""`, `5`, un UUID mal formado).
- **Orden de los errores:** `…, scholarship, mealTypeId, observations`.

### 4. Lectura: un `include` del tipo en el repositorio

- **Lectura:** `FULL_FIELDS` sustituye `foodType` por `mealType: { select: { id, name, color } }`, y `toStudent` construye `mealType` o `null`. El listado (`SUMMARY_FIELDS`) no lo lee.
- **Comedor:** `prismaDiningClassListRepository` lee `student.mealType.name` y lo devuelve como `foodType`. El dominio `DiningClassStudent.foodType: string | null` no cambia, y el frontend del comedor (servicio, componente y exportación) tampoco, salvo los datos de prueba (decisión C).

### 5. Logs

- **`STUDENT_UPDATED`:** en `changedFields`, la entrada `foodType` pasa a `mealTypeId`, que compara los ids (`before.mealType?.id ?? null`). Solo se registra el nombre del campo.
- **Rechazos:** los nuevos `reason: meal_type_not_found` van sin el id del tipo, porque relacionaría a un alumno con un tipo cuando el id del alumno va en el evento de edición. En el alta no hay id de alumno, pero se omite igual por coherencia.

### 6. Abrir `GET /api/meal-types` a `MEMBER`

- **Router:** en `mealTypesRouter.ts`, el `GET` deja de usar `requireRole('ADMIN')`; `POST` y `PATCH` lo conservan.
- **Qué devuelve:** el caso de uso `ListMealTypes` no cambia (ya filtra por el colegio del token).
- **Sin endpoint aparte:** se descarta uno específico para el formulario porque duplicaría el mismo dato.

### 7. Migración `student_meal_type`, escrita a mano

Prisma ejecuta toda la migración en una transacción. Los pasos son:

1. `ALTER TABLE students ADD COLUMN meal_type_id UUID`, la clave ajena `RESTRICT` y el índice.
2. Una tabla temporal (o CTE) con `food_type` normalizado: `lower(regexp_replace(btrim(normalize(food_type, NFC)), '\s+', ' ', 'g'))`. Es el equivalente SQL de `normalizeName`. La diferencia `lower` / `toLocaleLowerCase('es')` no afecta a las letras del castellano; un test de integración lo fija con «Ñ», «Á» y «Ü».
3. Un `UPDATE` que enlaza los alumnos cuyo texto coincide con `meal_types.normalized_name` del mismo `school_id`.
4. Un bloque `DO` que cuenta los alumnos sin coincidencia y con texto no vacío cuyas observaciones resultantes (`observations || E'\n' || 'Tipo de comida anterior: ' || food_type`, o solo lo segundo si no había) superarían los 5000 caracteres. Si hay alguno, `RAISE EXCEPTION` solo con el número de alumnos y nunca con textos (decisión B).
5. Un `UPDATE` que añade «Tipo de comida anterior: {food_type}» a las observaciones de los alumnos sin coincidencia y con texto no vacío. Se usa el texto original, no el normalizado, para no perder matices.
6. `ALTER TABLE students DROP COLUMN food_type`.

- **Cómo se mide la longitud:** la longitud de las observaciones se mide con `char_length`, que cuenta caracteres igual que la validación del backend sobre la cadena en NFC. El test de integración usa caracteres BMP; el caso de pares sustitutos (emoji) se documenta como límite conocido, porque JavaScript cuenta unidades UTF-16.
- **Si falla:** la transacción se deshace y el despliegue se detiene (la migración corre en el despliegue antes de publicar la Lambda nueva). Antes de integrar, una consulta de solo lectura en producción cuenta los alumnos afectados.
- **Test de integración `studentMealTypeMigration.int.test.ts`,** como `mealTypeColorMigration.int.test.ts`: aplica el SQL sobre un esquema en el estado anterior y comprueba los escenarios de la spec.

### 8. Frontend: `StudentForm` recibe el catálogo de su página

- **Quién pide los tipos:** `CreateStudentPage` y `EditStudentPage` piden los tipos con `mealTypesService.list` (que ya existe) una sola vez, como los cursos, y pasan a `StudentForm` el estado `{ status: 'loading' | 'loaded' | 'failed', mealTypes }` y un `onRetryMealTypes`.
- **Por qué en la página:** mantiene el patrón de los cursos y deja `StudentForm` sin efectos.
- **Valores del formulario:** `foodType: string` pasa a `mealTypeId: string` (`''` = «Sin tipo de comida»). En la edición, la precarga sale de `student.mealType?.id ?? ''`.
- **Tipo guardado que no está en la lista:** el formulario recibe también el `mealType` cargado del alumno para pintarlo como opción si no está en la lista (fallo de carga o desajuste).
- **Comparación para «Guardar» deshabilitado:** compara `mealTypeId`.
- **Rol:** el enlace a `/configuracion` del catálogo vacío usa el rol de la sesión (`useAuth`), como la navegación.
- **Validación en el frontend:** `studentValidation.ts` valida `mealTypeId` como UUID o vacío con la tabla compartida (en la práctica, el `select` solo produce valores válidos).
- **`400` con `mealTypeId: NOT_FOUND`:** marca el campo con su mensaje, vuelve a pedir los tipos y le da el foco, como el curso.
- **Fallo al cargar los tipos:** el `select` queda deshabilitado con la opción actual. Como el valor del formulario sigue siendo el `mealTypeId` cargado, el `PUT` lo envía sin cambios.

### 9. Seguridad y rendimiento

- **Seguridad:** el colegio sale siempre del token. El tipo se valida contra el colegio dentro de la transacción. `GET /api/meal-types` a `MEMBER` solo expone nombres y colores del catálogo, que no son sensibles; la relación alumno-tipo sigue solo en `GET /api/students/{id}` con `no-store`.
- **Rendimiento:** una consulta más por id dentro de la transacción del alta y de la edición, y un `JOIN` por clave primaria en la lectura y en la lista de clase del comedor. Es despreciable. No afecta al motor de horarios.

## Risks / Trade-offs

- [Algún alumno de producción con observaciones cerca de 5000 caracteres y un tipo que no coincide] → Consulta de solo lectura antes de integrar. Si sale alguno, no se integra hasta decidirlo con la persona usuaria; la migración se cancela entera si se integra igualmente.
- [Diferencias entre `lower()` de PostgreSQL y `toLocaleLowerCase('es')` en caracteres poco comunes] → El test de integración fija los caracteres del castellano. Un desajuste solo mandaría el texto a observaciones, sin perder datos.
- [Cambio incompatible del contrato de alumnos durante el despliegue (SPA vieja con backend nuevo durante segundos)] → La SPA vieja enviaría `foodType`, que se ignora, y el alumno se guardaría sin tipo. El riesgo es mínimo y es el mismo que en cambios anteriores; CloudFront invalida al desplegar.
- [Los E2E y los datos de prueba del comedor escriben `foodType` en la ficha] → Se actualizan las tareas `e2eData.mjs` y los fixtures para crear tipos y asignarlos.
- [`MealTypeNotFound` reutilizado en dos contextos (404 del `PATCH` y 400 del alumno)] → Cada caso de uso lo traduce en su capa; el `errorHandler` no lo ve desde alumnos porque `missingReferenceOf` lo convierte antes.

## Migration Plan

1. **Antes de integrar:** en producción, una consulta de solo lectura con el número de alumnos con `food_type` no vacío, cuántos coinciden con el catálogo y cuántos superarían los 5000 caracteres.
2. **Al integrar:** el despliegue automático aplica `student_meal_type` y publica el backend y la SPA.
3. **Comprobación:** smoke test; `GET /api/meal-types` con un `MEMBER` responde `200` (con curl, si se dispone de un miembro, o se cubre con integración); `PUT` y `POST` de alumnos sin token responden `401`.
4. **Rollback:** la migración no es reversible automáticamente porque borra `food_type`. Una vuelta atrás exigiría una migración nueva que recree la columna con el nombre del tipo, y los textos movidos a observaciones se quedarían allí. Por eso la consulta previa y los tests de la migración son obligatorios.

## Open Questions

Ninguna: las decisiones A, B y C están validadas.
