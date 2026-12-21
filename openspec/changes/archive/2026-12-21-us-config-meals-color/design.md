## Context

- `meal_types` (US-CONFIG-MEALS):
  - columnas `id`, `school_id`, `name`, `normalized_name`, `created_at` y `updated_at`;
  - un único índice, `@@unique([schoolId, normalizedName])`, cuyo nombre usa `violatedUniqueIndex` para traducir `P2002` a `MealTypeAlreadyExists`;
  - el repositorio solo tiene `create` y `listBySchool`, y el orden lo da la aplicación con `Intl.Collator('es')`.
- La paleta ya existe para las asignaturas:
  - en el backend, `SUBJECT_COLORS` (`domain/subject/subject.ts`), en el orden en que se proponen;
  - en la base de datos y en el contrato, el enum `SubjectColor`;
  - en el frontend, `SUBJECT_COLOR_STYLES` (fondo, texto y borde, con un test de contraste AA), `SubjectColorSwatch`, `defaultSubjectColor()` y las claves `subjects.colors.*`;
  - en las asignaturas los colores pueden repetirse; en los tipos de comida, no.
- `/configuracion` → `MealTypesSection`: lista, alta en línea, `ListSection` y `role="status"`/`role="alert"`. El patrón de modal con foco devuelto está en `EditUserModal` (US-USERS-MODAL).
- Decisiones de la exploración del 2026-12-21, aceptadas:
  1. reutilizar el enum `SubjectColor`;
  2. migrar en tres pasos con ICU `es-x-icu`;
  3. un bloque `DO` que cancela la migración si un colegio tiene más de 12 tipos;
  4. «Cambiar color» en un modal;
  5. un componente nuevo de selector, sin tocar `SubjectForm`;
  6. `PATCH` idempotente;
  7. el alta asigna el primer color libre y el índice único garantiza el máximo.

## Goals / Non-Goals

**Goals:**
- Cada tipo de comida tiene un color de la paleta, obligatorio y único por colegio, garantizado por la base de datos.
- El alta asigna el color sin que lo elija el administrador y respeta el máximo de 12 también con altas simultáneas.
- El administrador cambia el color desde «Configuración» con `PATCH /api/meal-types/{id}`.
- La migración da color a los tipos existentes sin dejar ninguno repetido.

**Non-Goals:**
- Pintar el color en pasar lista o en los informes (US-COMEDOR-9, 11, 12 y 13).
- Abrir `GET /api/meal-types` a los `MEMBER` (US-CONFIG-MEALS_c).
- Renombrar o borrar tipos, intercambiar dos colores en un paso, ampliar la paleta.
- Renombrar `SubjectColor` ni unificar el selector con `SubjectForm`.

## Decisions

### D1. `meal_types.color` reutiliza el enum `SubjectColor`

La columna es `color SubjectColor NOT NULL`, en Prisma `color SubjectColor`. En el contrato, `MealType.color` referencia `#/components/schemas/SubjectColor`. En el dominio, `MealType.color: SubjectColor` y la lista de colores es `SUBJECT_COLORS`, importados de `domain/subject/subject.ts`.

- **Por qué:** es la misma paleta, con el mismo orden y los mismos estilos. Ampliarla (otra migración) cambiaría las dos a la vez, y el frontend reutiliza estilos, muestra y nombres sin duplicar nada.
- **Alternativas descartadas:**
  - Un enum nuevo `MealTypeColor` con los mismos valores: dos listas que hay que mantener iguales a mano.
  - Renombrar a `PaletteColor` en todo: un refactor de asignaturas, horarios y exportaciones que no pide la historia.
- **Coste:** el nombre «Subject» en un tipo de comida. Un comentario en `MealType` y en el contrato explica que es la paleta compartida.

### D2. Unicidad del color por colegio con un índice único

`@@unique([schoolId, color])`, con el nombre `meal_types_school_id_color_key`, se añade como `MEAL_TYPE_COLOR_UNIQUE_INDEX` en `uniqueViolation.ts`. El repositorio traduce su `P2002` a un error de dominio nuevo, `MealTypeColorInUse`.

- **Por qué:** igual que el nombre, la garantía la da la base de datos y no una consulta previa. Dos cambios o dos altas simultáneas que eligen el mismo color dan una fila y un error. Como la paleta tiene 12 colores, el índice impide además que un colegio pase de 12 tipos, sin un `COUNT` previo que pueda fallar en una carrera.
- **Alternativa descartada:** un `CHECK` o un disparador que cuente los tipos del colegio. Es SQL escrito a mano y no evita por sí solo los colores repetidos.

### D3. El alta elige el primer color libre en la aplicación y reintenta si choca

`CreateMealType` sigue estos pasos:

1. Valida el nombre, como hoy.
2. Lee los tipos del colegio con `listBySchool`.
3. Calcula el color con una función pura del dominio, `firstFreeMealTypeColor(usedColors): SubjectColor | null` (primer color de `SUBJECT_COLORS` que no está en uso).
4. Si es `null`:
   - si el nombre normalizado ya existe entre los listados, lanza `MealTypeAlreadyExists` (el duplicado manda sobre el máximo);
   - si no, lanza `MealTypeLimitReached` (`409 MEAL_TYPE_LIMIT_REACHED`) y registra `MEAL_TYPE_CREATION_REJECTED` con `reason: 'limit_reached'`.
5. Llama a `create` con el color.
6. Si `create` lanza `MealTypeColorInUse` (otra alta simultánea cogió ese color), vuelve al paso 2. Hace como mucho `SUBJECT_COLORS.length` intentos: cada vuelta encuentra al menos un color más en uso, así que el bucle termina.
7. `MealTypeAlreadyExists` del índice del nombre se propaga tal cual, como hoy.

- **Por qué en la aplicación y no en un `INSERT … SELECT` con el primer color libre:** Prisma no expresa ese `INSERT` sin SQL a mano; la regla queda en una función pura que se prueba con tests unitarios, y el índice cubre la carrera.
- **Alternativa descartada:** un bloqueo por colegio (`SELECT … FOR UPDATE` sobre `schools`) dentro de una transacción. Serializa todas las altas para un caso raro que el índice ya resuelve.
- **Desviación de la exploración:** se habló de reintentar «una vez». El bucle acotado es igual de simple y cubre también tres altas simultáneas.

### D4. `PATCH /api/meal-types/{id}` y el caso de uso `ChangeMealTypeColor`

- **Router:** `router.patch('/:id', requireRole('ADMIN', logger), …)`, que reenvía `schoolId`, `actorId`, `id` y `body`.
- **Validación del cuerpo:** `parseChangeMealTypeColorRequest(body)` admite solo `color`, con `REQUIRED` o `INVALID_FORMAT` como el color de `createSubjectRequest.ts`, e ignora los demás campos.
- **Identificador:** un `id` que no es UUID se trata como inexistente (`404`, como las demás rutas con `:id`).
- **Repositorio:** `updateColor(schoolId, id, color): Promise<{ previous: SubjectColor; mealType: MealType } | null>`:
  - en una transacción, lee el tipo con `findFirst({ where: { id, schoolId } })` y, si no existe, devuelve `null` (el caso de uso lanza `NotFound`);
  - si existe, `update` del color, cuyo `P2002` sobre el índice de color se traduce a `MealTypeColorInUse`;
  - el color anterior sirve para el evento de log.
- **Idempotencia:** guardar el mismo color no choca con el índice, porque la fila es la misma. La respuesta es `200` con el tipo y el log registra el cambio con los dos colores iguales.
- **Log:**
  - `MEAL_TYPE_COLOR_CHANGED` con `school_id`, `actor_id`, `meal_type_id`, `previous_color` y `color`;
  - `MEAL_TYPE_COLOR_CHANGE_REJECTED` con `reason: 'color_in_use'`;
  - nunca datos de alumnos, que todavía no existen en esta relación.
- **Códigos de error:** `MEAL_TYPE_COLOR_IN_USE` y `MEAL_TYPE_LIMIT_REACHED` en el enum `ErrorCode` del contrato y en `ERROR_CODES` de `appError.ts`, con su traducción a `409` en el manejador de errores de dominio, junto a `MealTypeAlreadyExists`.
- **Por qué `PATCH` y no `PUT`:** solo cambia un campo, y el nombre no es editable.

### D5. Migración en tres pasos, con el relleno por orden alfabético en castellano

Prisma genera un `ADD COLUMN … NOT NULL` que falla con filas existentes, así que la migración se edita a mano:

1. `ALTER TABLE meal_types ADD COLUMN color "SubjectColor";` (admite nulos).
2. Comprobar el máximo:
   ```sql
   DO $$ DECLARE s uuid; BEGIN
     SELECT school_id INTO s FROM meal_types GROUP BY school_id HAVING count(*) > 12 LIMIT 1;
     IF s IS NOT NULL THEN RAISE EXCEPTION 'El colegio % tiene más de 12 tipos de comida', s; END IF;
   END $$;
   ```
3. Rellenar con `UPDATE … FROM (SELECT id, row_number() OVER (PARTITION BY school_id ORDER BY name COLLATE "es-x-icu", id) AS n FROM meal_types)`. A cada fila le corresponde `(enum_range(NULL::"SubjectColor"))[n]`, el color en el orden del enum, que es el de `SUBJECT_COLORS`.
4. `ALTER COLUMN color SET NOT NULL` y `CREATE UNIQUE INDEX "meal_types_school_id_color_key" ON meal_types (school_id, color);`.

Prisma aplica cada migración en una transacción, así que la excepción del paso 2 la cancela entera.

- **Por qué ICU:** el orden alfabético en castellano lo pide la historia, y la intercalación por defecto de la base (`en_US.utf8` o `C`) pone «Árabe» y «Ñoquis» donde no tocan. `es-x-icu` existe en la imagen `postgres:17` y en Supabase, que se compilan con ICU.
- **Diferencias con `Intl.Collator('es')`:** son posibles en casos raros (signos de puntuación, mayúsculas iguales), pero solo afectan al color de partida de los tipos ya existentes, que el administrador puede cambiar. Es un relleno único, no una regla que se mantenga.
- **Alternativa descartada:** rellenar desde un script de Node con `Intl.Collator`. Otro paso de despliegue fuera de `prisma migrate deploy`, que es lo único que ejecuta el pipeline.
- **Prueba:** un test de integración aplica el SQL de relleno sobre filas preparadas en el esquema del worker. Para ello el relleno vive también como función SQL reutilizable o el test ejecuta el fichero `migration.sql` con las sentencias de relleno extraídas; se decide al implementarlo, prefiriendo lo que no duplique el SQL. Comprueba el orden alfabético, el reparto por colegio y el fallo con 13 tipos.

### D6. Frontend: la fila con su color y el modal `MealTypeColorModal`

- **Servicio** `mealTypesService`:
  - `isMealType` exige un `color` de la paleta;
  - `interpretCreate` añade el resultado `limitReached`;
  - `changeColor(fetch, id, color)` nuevo, con los resultados `changed`, `colorInUse`, `notFound`, `validationError`, `forbidden`, `unauthenticated` y `unavailable`.
- **Fila de `MealTypesSection`:** nombre (`text-break`), `SubjectColorSwatch` decorativa, nombre del color (`subjects.colors.*`) y el botón «Cambiar color», con el nombre accesible `mealTypes.color.change` y el tipo. Cada fila tiene una `key` estable (el `id`), para que el botón no se vuelva a montar al cambiar el color.
- **Modal `MealTypeColorModal`**, siguiendo el patrón de `EditUserModal`:
  - recibe el tipo, la lista cargada (para saber qué colores usa cada uno) y `onChanged`;
  - pinta un `MealTypeColorFieldset`: `fieldset`/`legend` con los 12 colores como radios, deshabilitados si los usa otro tipo, con «En uso: {tipo}» enlazado por `aria-describedby`, y el aviso de que no quedan libres cuando no hay ninguno;
  - react-bootstrap `Modal` como `EditUserModal`: atrapa el foco, bloquea el cierre mientras guarda (`backdrop="static"` y `keyboard={false}`) y devuelve el foco al botón que lo abrió con su `restoreFocus` por defecto. Un test comprueba el foco al cerrar tras cancelar y tras guardar. Si el botón se vuelve a montar al actualizar la fila y el foco se pierde, se devuelve a mano con su referencia.
- **Máximo:** `MEAL_TYPE_LIMIT = SUBJECT_COLORS.length` en el frontend. Con la lista en 12, el campo y el botón se deshabilitan con el aviso enlazado. Un `409 limitReached` muestra la alerta y vuelve a pedir la lista; un `409 colorInUse` o un `404` en el modal también la piden y el modal recalcula los colores en uso.
- **Alternativa descartada:** desplegar el selector dentro de la fila. A 360 px los 12 colores con nombre no caben sin romper la lista, y el modal ya resuelve foco, Escape y cancelar.

### D7. Sin cambios de permisos ni de otras pantallas

`GET` sigue solo para `ADMIN`. Ninguna otra pantalla lee `color` todavía, y los tipos generados del frontend cambian solo en `MealType` y en la operación nueva.

## Risks / Trade-offs

- **[Un colegio de producción con más de 12 tipos hace fallar el despliegue]** → Antes de desplegar, se cuentan los tipos por colegio en producción (paso de verificación de producción). La migración no cambia nada si falla, y el mensaje dice qué colegio es.
- **[La colación `es-x-icu` no existe en algún entorno]** → La migración fallaría entera, sin daños. CI la aplica en `postgres:17`, que la trae, y Supabase la incluye. Si faltara, se sustituye por `ORDER BY lower(name), id`, porque solo decide el color de partida.
- **[Con 12 tipos no se pueden intercambiar dos colores]** → Es consecuencia aceptada de la historia (criterio 9) y se explica en el modal. Liberar un color exigiría borrar un tipo, que no existe todavía.
- **[El enum `SubjectColor` liga los tipos de comida a las asignaturas]** → Si un día las paletas tuvieran que divergir, se crea un enum propio con una migración de tipo de columna. Hoy compartirla es justo lo deseado.
- **[Bucle de reintentos del alta]** → Está acotado a 12 intentos y cada uno lee la lista. En la práctica, un colegio tiene uno o dos administradores.

## Migration Plan

1. Antes de desplegar, contar los tipos de comida por colegio en producción. Si alguno pasa de 12, resolverlo con el colegio antes de continuar.
2. `prisma migrate deploy`, que ejecuta el pipeline, aplica la migración en una transacción.
3. El backend nuevo devuelve `color` y acepta `PATCH`. El frontend antiguo ignora el campo nuevo, así que el orden de despliegue de las dos capas no importa.
4. Vuelta atrás: revertir el código no necesita deshacer la columna, porque el backend antiguo no la lee. Para eliminarla, una migración inversa (`DROP INDEX` y `DROP COLUMN`).

## Open Questions

Ninguna: las decisiones de la exploración están aceptadas. Al implementar el test de la migración (D5) se elige cómo reutilizar su SQL sin duplicarlo.
