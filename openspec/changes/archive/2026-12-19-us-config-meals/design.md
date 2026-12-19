## Context

- Hoy `students.food_type` es un texto libre de hasta 255 caracteres y dato sensible: nunca va al listado ni al log. No hay ningún catálogo de tipos de comida ni ninguna tabla de configuración del colegio. `MODELO_DATOS.md` deja `settings` como «pendiente de decisión».
- Asignaturas y cursos ya resuelven el mismo problema de nombres únicos por colegio:
  - `cleanName` (NFC, recorte y espacios colapsados) y `normalizeName` (además, minúsculas con `toLocaleLowerCase('es')`, conservando tildes y signos) viven en `domain/course/courseNames.ts`;
  - `Subject` guarda `name` y `normalizedName` con `@@unique([schoolId, normalizedName])`;
  - el orden en castellano lo da `Intl.Collator('es', …)` en el backend (`courseOrdering.ts`, informes del comedor).
- La autorización por rol es `requireRole('ADMIN', logger)` por ruta (patrón de `calendarsRouter.ts`), detrás de `requireAuthentication`. En el frontend, `RequireRole role="ADMIN"` y `ADMIN_LINKS` en `components/navigation.ts`.
- Decisiones de la exploración (2026-12-19), ya escritas en la historia:
  - el `GET` y el `POST` quedan solo para `ADMIN`;
  - el nombre se limpia al guardar (extremos y espacios interiores) y la unicidad no distingue mayúsculas pero sí tildes;
  - el orden lo da el backend con las reglas del castellano;
  - hay tarjeta «Configuración» en `/onboarding` solo para `ADMIN`;
  - tras «Añadir», el foco se queda en «Nombre».

## Goals / Non-Goals

**Goals:**
- Catálogo `meal_types` por colegio con alta y consulta solo para `ADMIN`.
- Unicidad garantizada por la base de datos, también ante dos altas simultáneas.
- Pantalla `/configuracion` organizada en secciones, con la de tipos de comida.
- Entrada en la barra lateral y tarjeta en la bienvenida, solo para `ADMIN`.

**Non-Goals:**
- Editar, renombrar o borrar tipos.
- Enlazar el catálogo con `students.food_type`.
- Abrir el `GET` a `MEMBER`.
- Una tabla genérica de configuración clave-valor.

## Decisions

### D1. Tabla `meal_types` con nombre y nombre normalizado

`meal_types` tiene estas columnas:
- `id` UUIDv7 de la aplicación;
- `school_id` FK a `schools`;
- `name` `VARCHAR(100)`, limpio, tal como se muestra;
- `normalized_name` `VARCHAR(100)`, en minúsculas;
- `created_at` y `updated_at`.

La unicidad es `@@unique([schoolId, normalizedName])` y hay un índice por `school_id` (el de la unicidad ya lo cubre como prefijo).

- **Por qué:** es exactamente el patrón de `subjects`. Prisma lo declara sin SQL escrito a mano, `P2002` sobre ese índice se traduce a `MealTypeAlreadyExists` y la carrera de dos altas iguales la resuelve la base de datos.
- **Alternativas descartadas:**
  - Un índice único funcional `UNIQUE (school_id, lower(name))`: Prisma no lo declara, habría que mantenerlo a mano en la migración y `lower()` depende de la intercalación de la base.
  - `citext`: exige una extensión en Supabase para un solo campo.
  - Una tabla genérica `settings`: no la pide ninguna historia y perdería las restricciones de tipo.

### D2. Reutilizar `cleanName` y `normalizeName`

Las reglas decididas coinciden con las de cursos y asignaturas:
- recortar los extremos;
- colapsar los espacios interiores;
- no distinguir mayúsculas;
- distinguir las tildes.

El dominio de tipos de comida importa esas dos funciones en vez de duplicarlas. Para que no parezcan «de cursos», se mueven a un módulo neutro, `domain/text/names.ts`, y `courseNames.ts` las reexporta para no tocar a quien ya las importa.

- **Alternativa descartada:** una copia propia, que haría posible que las reglas de nombres divergieran sin que nadie lo note.

### D3. Validación del nombre

El nombre se valida ya limpio:
- es obligatorio;
- tiene de 1 a 100 caracteres, contados en puntos de código;
- no admite caracteres de control (`\p{Cc}`).

Se admiten letras con tilde, dígitos, signos de puntuación y paréntesis («Menú sin frutos secos (alergia)»).

La regla está en `application/mealTypes/createMealTypeRequest.ts` y en `frontend/src/validation/mealTypeValidation.ts`, y las dos recorren la tabla `test-fixtures/meal-type-fields.json` (patrón de `course-fields.json`). Los errores de campo usan los códigos que ya existen en `FieldErrorCode`, dentro de un `400 VALIDATION_ERROR`:
- `REQUIRED`: vacío o solo espacios;
- `INVALID_LENGTH`: más de 100 caracteres (es el código de longitud de los nombres; `TOO_LONG` es para duraciones);
- `INVALID_CHARACTERS`: caracteres de control.

- **Por qué no la lista cerrada de caracteres de las asignaturas:** un tipo de comida describe una dieta o una alergia y necesita paréntesis y otros signos. React escapa al pintar y el nombre no va a HTML exportado en esta historia.

### D4. Orden en el backend con `Intl.Collator`

`ListMealTypes` ordena con `new Intl.Collator('es', { sensitivity: 'base', numeric: true })` sobre `name` y desempata por `id`. El repositorio no hace `ORDER BY name`.

- **Por qué:** la intercalación de PostgreSQL puede diferir entre Docker (`en_US.utf8`) y Supabase; con `Collator` el orden es el mismo en todas partes (la «ñ» tras la «n», «Á» junto a «A») y es lo que ya hacen cursos y comedor.
- **Rendimiento:** un catálogo tiene decenas de filas; ordenar en memoria es despreciable. No se pagina.

### D5. Capas del backend

- **`domain/mealType/`**:
  - `mealType.ts` (tipo `MealType { id, schoolId, name, createdAt }`);
  - `mealTypeRepository.ts` (puerto con `listBySchool(schoolId)` y `create({ id, schoolId, name, normalizedName })`; `create` lanza `MealTypeAlreadyExists`);
  - `mealTypeErrors.ts`.
- **`application/mealTypes/`**:
  - `createMealTypeRequest.ts` (valida y limpia);
  - `createMealType.ts` (genera el id con el `IdGenerator`, normaliza, llama al repositorio y registra `meal_type.created` con `mealTypeId` y `name`; el rechazo por duplicado, `meal_type.duplicate_rejected` en `warn` con `schoolId`);
  - `listMealTypes.ts` (lee y ordena, D4).
- **`infrastructure/prisma/prismaMealTypeRepository.ts`**: traduce `P2002` del índice de unicidad a `MealTypeAlreadyExists`.
- **`presentation/mealTypes/mealTypesRouter.ts`**: `GET /` y `POST /` con `requireRole('ADMIN', logger)` en los dos. El `schoolId` sale siempre del token, nunca del cuerpo ni de la ruta: así se garantiza el aislamiento por colegio. Se monta en `createApp()` bajo `/api/meal-types`, con `requireAuthentication` y la comprobación de origen como el resto de rutas autenticadas.
- **`appError.ts`**: `MEAL_TYPE_ALREADY_EXISTS` → `409`, a la vez en el enum `ErrorCode` del contrato (lo comprueba `appError.test.ts`).
- **Log:** los nombres de tipo de comida no son datos personales y pueden ir al log con su id (requisito no funcional de la historia). El log no lleva nunca datos de alumnos.

### D6. Contrato

En `docs/api-spec.yml`:
- `GET /api/meal-types` responde `200` con `{ success, data: { mealTypes: MealType[] } }` ordenado (el objeto con nombre es la convención del contrato: `subjects`, `courses`…), o `401`, `403` y `503` de `components.responses`.
- `POST /api/meal-types` recibe `{ name }` y responde `201` con `{ success, data: { mealType: MealType } }`, o `400` (`VALIDATION_ERROR` con `fields.name`), `401`, `403`, `409` (`MEAL_TYPE_ALREADY_EXISTS`) y `503`.
- `MealType` es `{ id, name, createdAt }`, sin `schoolId` ni `normalizedName`.

Después se regenera `frontend/src/api/generated/schema.ts`.

### D7. Frontend

- **`services/mealTypesService.ts`** (`list` y `create`, con `authorizedFetch`, valida la forma y nunca lanza). `list` devuelve `loaded`, `forbidden`, `unauthenticated` o `unavailable`. `create` devuelve `created`, `validationError` (con los campos), `alreadyExists`, `forbidden`, `unauthenticated` o `unavailable`.
- **`pages/SettingsPage.tsx`** (`/configuracion`, bajo `RequireRole role="ADMIN"`): `Container as="main" fluid="xxl"`, `PageHeader` con sobretítulo «Administración», `h1` «Configuración» y una descripción corta. Debajo, `components/MealTypesSection.tsx` en un `ListSection` con marco: título «Tipos de comida», contador «N tipos de comida» y, dentro, el formulario y la lista. La sección gestiona sus propios estados (carga una vez aunque `StrictMode` ejecute el efecto dos veces, error con «Reintentar», vacío y lista), para que otras secciones futuras no dependan de ella.
- **El formulario:**
  - un `Form.Control` «Nombre» (`#meal-type-name`, `maxLength` holgado y el límite real en la validación) y el botón «Añadir»;
  - valida al enviar;
  - guarda síncrona contra el doble envío (`isSubmittingRef`);
  - con `201`, inserta el tipo devuelto y reordena en el navegador con `Intl.Collator('es', …)` (el mismo criterio que D4) sin volver a pedir la lista, vacía el campo, **deja el foco en él** y anuncia «Tipo de comida «X» añadido» en un `role="status"`;
  - un `409` marca el campo con «Ya existe un tipo de comida con ese nombre»;
  - un `400` marca el campo con su error;
  - cualquier otro fallo muestra un `role="alert"` y conserva lo escrito;
  - un `403` sigue el camino de `/usuarios`: `refresh()` y `/onboarding` con `replace`.
- **Lista:** un `ul` de `li.cs-list-item` con el nombre como texto plano, sin botones (criterio 13).
- **Navegación:** `ADMIN_LINKS` añade `{ to: '/configuracion', labelKey: 'header.settings', Icon: SettingsIcon }` tras «Usuarios» (icono de Lucide en línea, como los demás). `OnboardingPage` añade la tarjeta «Configuración» (`FeatureCard` hacia `/configuracion`) tras «Usuarios» en el bloque «Administración», que ya solo pinta un `ADMIN`.
- **i18n:** claves `settings.*`, `mealTypes.*`, `header.settings` y `onboarding.admin.settings.*`.

## Risks / Trade-offs

- **[Conflicto con US-UI-MENU, que también toca `navigation.ts`]** → El cambio aquí es una línea en `ADMIN_LINKS`; quien se integre después resuelve un conflicto trivial. No se reordena nada de «Espacio de trabajo».
- **[El `GET` solo para `ADMIN` obligará a cambiar la autorización cuando la ficha del alumno use el catálogo]** → Decisión de producto. Abrirlo después es un cambio aditivo que no rompe a ningún cliente; queda escrito como fuera de alcance.
- **[Al enlazar alumnos y tipos, el catálogo pasará a revelar datos de salud de un alumno]** → Hoy el catálogo no se enlaza a nadie. `MODELO_DATOS.md` deja escrito que el nombre del tipo puede ir al log solo mientras no esté ligado a un alumno.
- **[`toLocaleLowerCase('es')` y NFC no unifican variantes Unicode exóticas]** → Mismo criterio aceptado en cursos y asignaturas. NFC cubre las tildes escritas de dos formas.
- **[Reordenar en el navegador tras el alta podría diferir del backend]** → Mismo `Collator` y opciones en los dos lados; el siguiente `GET` manda.

## Migration Plan

- Migración nueva `meal_types` creada con `prisma migrate dev --name meal_types`. Se revisa el SQL: tabla, FK a `schools`, unicidad (`school_id`, `normalized_name`) y ningún `CHECK` a mano.
- Es solo aditiva: no toca datos existentes. El despliegue la aplica antes de publicar el backend, como siempre.
- `resetDatabase()` y `scripts/e2eData.mjs` vacían todas las tablas salvo `_prisma_migrations` y `municipalities`, así que la tabla nueva se limpia sin tocarlos (se comprueba en los tests).
- Rollback: el workflow de despliegue con el commit anterior. La tabla vacía o con filas no molesta al código anterior, que no la conoce.

## Open Questions

Ninguna: las cinco decisiones de la exploración están cerradas.
