## Context

Situación actual del tipo de comida del alumno, `students.meal_type_id` (US-CONFIG-MEALS_c):
- Solo se lee con comedor: `createStudentRequest` solo analiza `mealTypeId` si `cafeteria === true`.
- Sin comedor, el repositorio guarda `null` en el alta y conserva el valor guardado en la edición (`...(changes.cafeteria ? { scholarship, mealTypeId } : {})` en `prismaStudentRepository`).
- El formulario oculta el campo con «No» y lo vacía, y al volver a «Sí» recupera los valores cargados (`savedExtras`).
- No hay `CHECK` sobre el tipo: `students_cafeteria_check` se retiró en `add_dining_attendance`.

El catálogo `meal_types` tiene `name`, `normalized_name` y `color`, con un índice único `(school_id, color)`. `PATCH /api/meal-types/{id}` solo cambia el color (`ChangeMealTypeColor`).

Pasar lista guarda con `PUT …/days/{date}` y `{ changes: [{ studentId, attended }], removals }`. `planAttendanceSave` (dominio puro) decide las filas, y `prismaDiningAttendanceRepository.save` las escribe en una transacción con el calendario bloqueado. El panel ya devuelve `mealType` de `students` y de `addableStudents` (US-COMEDOR-9). La pantalla (`DiningAttendancePage`) guarda en `edits.additions` los alumnos añadidos.

## Goals / Non-Goals

**Goals:**
- El tipo de comida es un dato del alumno con o sin comedor, y obligatorio con comedor (validado en el backend y en el frontend).
- Un predeterminado por colegio, gestionado desde «Configuración» y propuesto en el formulario y en pasar lista.
- Revisar o asignar el tipo al añadir un alumno sin comedor, guardándolo en su ficha de forma atómica con la lista.

**Non-Goals:**
- Migrar o completar los alumnos de comedor sin tipo.
- Cambiar el tipo de los alumnos con comedor desde pasar lista.
- Borrar o renombrar tipos.
- Cambiar los informes.

## Decisions

### D1. `mealTypeId` en la petición del alumno: tres estados

`createStudentRequest` analiza `mealTypeId` siempre:
- un UUID → `string`;
- `null` → `null`;
- otro valor → `INVALID_FORMAT`;
- ausente → `undefined`.

Con `cafeteria: true`, `null` o ausente → `REQUIRED`, en el orden actual de los errores (tras `scholarship`). `NewStudent.mealTypeId` sigue siendo `string | null`: en el alta, ausente equivale a `null`. `StudentChanges.mealTypeId` pasa a `string | null | undefined`, donde `undefined` (solo posible sin comedor) significa «conservar».

- **Alternativa descartada:** aplicar la sustitución completa del `PUT` (ausente = `null`) también sin comedor. Rompería el escenario vigente «Baja del comedor» y el criterio 7 de US-CONFIG-MEALS_d, y no aporta nada, porque el frontend siempre envía el campo.
- **Validación compartida:** `test-fixtures/student-fields.json`. Se cambian las combinaciones de «comedor»: con comedor y sin tipo → `REQUIRED`; sin comedor y con `"abc"` → `INVALID_FORMAT`. Además, los casos de `mealTypeId` también se prueban sin comedor. Backend (`createStudentRequest.test.ts`) y frontend (`studentValidation.test.ts`) recorren la tabla.

### D2. Repositorio del alumno

- `create`: `assertMealTypeOfSchool` siempre que `mealTypeId !== null`, y guarda `mealTypeId` tal cual.
- `update`: comprueba el tipo si es un `string`, escribe `mealTypeId` si no es `undefined`, y la beca solo con comedor, como ahora.
- `updateStudent` ya registra `mealTypeId` en `changed_fields` comparando el antes y el después, así que no cambia.

### D3. Predeterminado en el modelo

Migración `meal_type_default`:
- `ALTER TABLE meal_types ADD COLUMN is_default BOOLEAN NOT NULL DEFAULT false`;
- `CREATE UNIQUE INDEX meal_types_school_default_key ON meal_types (school_id) WHERE is_default`, un índice parcial escrito a mano porque Prisma no los genera; en `schema.prisma` se documenta con un comentario.

Sin datos que migrar.

### D4. `PATCH /api/meal-types/{id}`: un caso de uso para los dos campos

`parseUpdateMealTypeRequest(body)` devuelve `{ color?: SubjectColor; isDefault?: boolean }`:
- sin ninguno de los dos → `color: REQUIRED`, que mantiene el contrato vigente de `{}`;
- `color` inválido → `INVALID_FORMAT`;
- `isDefault` no booleano → `isDefault: INVALID_FORMAT`.

`ChangeMealTypeColor` pasa a llamarse `UpdateMealType`, y el puerto cambia `updateColor` por `update(schoolId, id, { color?, isDefault? })`. Este devuelve `{ mealType, previousColor, previousDefaultId }`, o `null` si el tipo no existe.

Transacción de `PrismaMealTypeRepository.update`:
1. `SELECT … FROM meal_types WHERE school_id = $1 ORDER BY id FOR UPDATE` bloquea los tipos del colegio. Así se serializan dos cambios del predeterminado: sin el bloqueo, el `UPDATE … WHERE is_default` del segundo no vería el del primero (`READ COMMITTED`) y chocaría con el índice parcial.
2. Si `isDefault === true`: `UPDATE … SET is_default = false WHERE school_id AND is_default AND id <> $id`.
3. Actualiza el tipo con `color` y/o `is_default`. Un color en uso → `MealTypeColorInUse` (`P2002` del índice de color), que revierte todo.

Registro:
- `MEAL_TYPE_COLOR_CHANGED` si el color cambió de verdad o venía en el cuerpo (se mantiene el comportamiento actual: siempre que viene `color`);
- `MEAL_TYPE_DEFAULT_CHANGED` si venía `isDefault`.

`create` guarda `is_default = false`. `listBySchool` y `toMealType` devuelven `isDefault`.

- **Alternativa descartada:** `PUT /api/meal-types/default` con `{ mealTypeId | null }`. Es más explícita, pero añade una ruta y un esquema más, y la historia (requisito no funcional) ya proponía el `PATCH`.

### D5. Frontend: formulario del alumno

`chooseCafeteria`:
- con «No», solo descarta la beca, y el tipo se conserva;
- con «Sí», recupera la beca guardada (`savedExtras.scholarship`) y, si `mealTypeId === ''`, pone el `id` del predeterminado (`mealTypes.status === 'loaded'`).

Si los tipos están cargando, un `useEffect` aplica el predeterminado cuando llegan, solo si se cumplen todas estas condiciones:
- `cafeteria === 'yes'`;
- `mealTypeId === ''`;
- la marca `mealTypeTouched` es falsa. La marca se activa al cambiar el desplegable y evita pisar una elección explícita de «Sin tipo de comida».

El campo se muestra siempre. `validateStudent`: con «Sí», `mealTypeId` vacío → `REQUIRED`; con «No», no valida. `toStudentRequest` envía `mealTypeId` siempre (`''` → `null`). El cálculo de «sin cambios» de la edición ya no descarta el tipo con «No».

### D6. Frontend: «Configuración»

- `mealTypesService` conserva `changeColor` (el modal de color sigue enviando solo `{ color }`) y gana `setDefault(id, isDefault)`; las dos comparten el `PATCH` y su interpretación del resultado.
- `isMealType` exige `isDefault` booleano.
- `MealTypesSection` añade la etiqueta «Predeterminado» (`badge` con texto) y el botón, con una guarda síncrona por fila (`useRef<Set<string>>`).
- Tras el `200`, actualiza la lista localmente: el devuelto con su `isDefault`, y si es `true`, los demás a `false`.
- El foco se queda en el botón, porque el elemento es el mismo y solo cambia su texto.

### D7. Pasar lista: el tipo en el cambio

Dominio:
- `AttendanceChange` añade `mealTypeId?: string`.
- `planAttendanceSave` recibe ya, en `classStudents`, si el alumno tiene comedor, y en `rows`, la marca `added`. Devuelve `mealTypeUpdates: { studentId, mealTypeId }[]` y añade el error `NOT_ALLOWED` en `changes[i].mealTypeId` cuando la fila resultante no es `added`.
- La pertenencia del tipo al colegio se comprueba en el repositorio, dentro de la transacción, con una sola consulta `findMany({ where: { id: { in }, schoolId } })`. Si falta alguno, se lanza `DiningAttendanceRejected` con `NOT_FOUND` en la posición del cambio, sin escribir nada.
- Las actualizaciones de `students.meal_type_id` se hacen en la misma transacción, después de las filas. El panel se lee después, así que ya trae el tipo nuevo.

La petición (`parseSaveAttendanceRequest`) valida el formato del UUID. El log `DINING_ATTENDANCE_SAVED` añade `meal_types_changed: mealTypeUpdates.length`.

- **Alternativa descartada:** un endpoint aparte (`PATCH /api/students/{id}/meal-type`) llamado al añadir. No sería atómico con la lista (criterio 10 de la historia) y daría a `MEMBER` una vía de edición nueva fuera de la ficha.

### D8. Pasar lista: la pantalla

`DiningAttendancePage` usa `useMealTypes()`, el mismo hook que el formulario, que ya es para los dos roles. Lo pide solo cuando se añade el primer alumno (carga perezosa), para no penalizar el caso habitual.

Estado nuevo en `edits`: `mealTypeChoices: Record<studentId, { prompt: 'ask' | 'choose' | 'none'; mealTypeId: string }>`, que se crea al añadir:
- tipo == predeterminado → `ask`;
- sin tipo → `choose`, con el predeterminado o `''`;
- en otro caso no se crea.

«Mantener» → `none`, y «Cambiar» → `choose`. El chip de la fila usa el tipo elegido. `buildChanges` añade `mealTypeId` cuando `choice.mealTypeId !== '' && choice.mealTypeId !== student.mealType?.id`. Quitar al alumno borra su entrada, y tras el `200` se vacía `edits`, así que no se vuelve a preguntar.

El componente de la fila se extrae a `AddedStudentMealType.tsx` para mantener la página manejable. Si el predeterminado aún no ha cargado al añadir, la decisión se toma cuando llega, porque `prompt` se calcula de forma derivada para las entradas sin decisión del usuario.

### D9. Contrato

- `MealType.isDefault`: booleano, obligatorio.
- `ChangeMealTypeColorRequest` pasa a llamarse `UpdateMealTypeRequest`: `color` e `isDefault` opcionales, con una descripción de «al menos uno», sin `minProperties`, para mantener el error `REQUIRED` del backend.
- `SaveDiningAttendanceRequest.changes[].mealTypeId`: `string`, `format: uuid`, opcional.
- Descripción de `mealTypeId` en los dos esquemas del alumno.
- Se regenera `schema.ts`.

## Risks / Trade-offs

- **Alumnos de comedor antiguos sin tipo:** no se pueden guardar sin elegir uno (cualquier edición, aunque sea del nombre). → Es lo que pide US-CONFIG-MEALS_f. El error es claro y el predeterminado no se aplica solo al abrir la edición, para no cambiar datos sin querer.
- **Colegio sin tipos:** no puede dar de alta alumnos con comedor. → La ayuda del catálogo vacío lo explica, con enlace para el `ADMIN`.
- **Cliente antiguo en una pestaña abierta:** el frontend desplegado antes podría enviar alumnos de comedor sin tipo y recibir `400 mealTypeId REQUIRED`. → El formulario lo muestra en el campo, porque ya trata los `400` por campo. Al recargar, todo vuelve a estar al día.
- **El bloqueo `FOR UPDATE` de los tipos del colegio en cada `PATCH`:** como mucho 12 filas y una operación de administración poco frecuente, así que es despreciable.
- **Un `MEMBER` puede cambiar el tipo de la ficha de un alumno desde pasar lista:** ya puede editar alumnos (US-CONFIG-MEALS_c), así que no amplía permisos. El servidor lo limita a los alumnos añadidos.

## Migration Plan

1. Migración `meal_type_default`: columna con `DEFAULT false` e índice parcial. No bloquea y no hay datos que migrar. La pipeline la aplica en el despliegue.
2. Despliegue normal del backend y el frontend juntos (la misma PR).
3. Rollback: revertir la PR. La columna sobrante es inocua, y la migración inversa (`DROP INDEX`, `DROP COLUMN`) solo hace falta si se abandona la funcionalidad.

## Open Questions

_Ninguna:_ las decisiones de la historia (sin migración de alumnos y el tipo guardado en la ficha) están validadas por el responsable de producto.
