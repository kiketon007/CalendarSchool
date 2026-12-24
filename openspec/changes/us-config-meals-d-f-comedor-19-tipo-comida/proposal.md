## Why

Con el catálogo de tipos de comida ya en uso (US-CONFIG-MEALS a US-COMEDOR-18), el colegio pide cerrar cuatro huecos del dato «tipo de comida» del alumno:
- poder registrarlo aunque el alumno no tenga comedor;
- tener un tipo predeterminado que se proponga al dar de alta en el comedor;
- no permitir alumnos de comedor sin tipo;
- poder revisar o asignar el tipo al añadir a la lista a un alumno sin comedor.

US-CONFIG-MEALS_d, _e, _f y US-COMEDOR-19 (`docs/User_Stories_MVP.md`, validadas el 2026-12-24) los recogen, dentro de la sección «Gestión de comedor» del PRD (`docs/PRD_CalendarSchool.md`). Las cuatro tocan el mismo dato (`students.meal_type_id`) y el mismo catálogo, y dependen unas de otras: la _f necesita la _e para que el campo obligatorio no sea una molestia, y la 19 usa el predeterminado de la _e y el tipo sin comedor de la _d. Por eso van en un solo cambio, como US-COMEDOR-14 a 18.

## What Changes

- **US-CONFIG-MEALS_d, alumnos:** el tipo de comida se puede elegir y guardar con «¿Come en el comedor?: No».
  - El servidor deja de ignorar `mealTypeId` sin comedor: lo valida (`INVALID_FORMAT`, `NOT_FOUND`) y lo guarda, y `null` lo quita.
  - En una edición sin comedor, un `mealTypeId` ausente conserva el guardado.
  - La beca no cambia: sin comedor se sigue ignorando.
  - El formulario muestra «Tipo de comida» siempre, y pasar a «No» ya no lo descarta.
- **US-CONFIG-MEALS_e, «Configuración»:** el `ADMIN` marca o desmarca un tipo como predeterminado, como mucho uno por colegio.
  - Contrato: `MealType` lleva `isDefault`, y `PATCH /api/meal-types/{id}` acepta `isDefault` además de `color`.
  - El formulario del alumno propone el predeterminado al pasar a «Sí» si el campo está vacío.
- **US-CONFIG-MEALS_f, alumnos:** con comedor, el tipo es obligatorio. El servidor responde `mealTypeId: REQUIRED` y el formulario muestra «Elige el tipo de comida».
  - **BREAKING** para clientes que crean alumnos de comedor sin tipo (solo el frontend del proyecto).
  - Sin migración: los alumnos existentes sin tipo se quedan así hasta que se editen.
- **US-COMEDOR-19, pasar lista:** al añadir a un alumno sin comedor, si tiene el tipo predeterminado, la fila pregunta «¿Quieres cambiarlo?» («Cambiar» o «Mantener»). Si no tiene tipo, ofrece el desplegable con el predeterminado elegido.
  - El tipo elegido se guarda en la ficha con «Guardar la lista»: `changes[i].mealTypeId`, en la misma transacción que la lista.

**Fuera de alcance:**
- Asignar el predeterminado a los alumnos que ya existen, o migrarlos.
- Borrar o renombrar tipos de comida.
- Cambiar el tipo de un alumno con comedor desde pasar lista.
- Preguntar de nuevo al reabrir una lista ya guardada.
- El informe del comedor y sus exportaciones, que siguen leyendo el tipo de la ficha.
- Que la beca se pueda registrar sin comedor.

## Capabilities

### New Capabilities

_Ninguna._

### Modified Capabilities

- `school-students`:
  - reglas del tipo de comida con y sin comedor (siempre validado, obligatorio con comedor);
  - el alta y la edición por la API;
  - el desplegable siempre visible, con el predeterminado y el error de obligatorio;
  - las páginas de alta y de edición.
- `school-meal-types`:
  - `isDefault` en la consulta;
  - `PATCH` con `color` o `isDefault`;
  - la pantalla «Configuración» con «Predeterminado» y su botón.
  - Requisitos nuevos: el predeterminado por la API, el control en la pantalla y su E2E.
- `dining-attendance`:
  - guardar la lista acepta `mealTypeId` en los cambios de los alumnos añadidos (contrato y reglas).
  - Requisitos nuevos: la revisión del tipo al añadir un alumno en el panel y su E2E.

## Impact

- **Contrato (`docs/api-spec.yml`):**
  - `CreateStudentRequest` y `UpdateStudentRequest`: descripción de `mealTypeId`, obligatorio con comedor.
  - `MealType`: `isDefault`.
  - `UpdateMealTypeRequest`: `color` y `isDefault` opcionales, al menos uno.
  - `SaveDiningAttendanceRequest`: `changes[].mealTypeId` opcional.
  - Hay que regenerar `frontend/src/api/generated/schema.ts`.
- **Modelo de datos:** columna `meal_types.is_default` (`BOOLEAN NOT NULL DEFAULT false`) con índice único parcial `(school_id) WHERE is_default`.
  - Una migración nueva; hay que actualizar `MODELO_DATOS.md` y el diagrama.
  - Sin cambios en `students`.
- **Backend:**
  - alumnos: `createStudentRequest`, `updateStudentRequest`, `studentRepository` y `prismaStudentRepository`;
  - tipos de comida: dominio, repositorio, petición y caso de uso del `PATCH`, router y log `MEAL_TYPE_DEFAULT_CHANGED`;
  - comedor: `attendancePlan`, `saveDiningAttendance` y su petición, y `prismaDiningAttendanceRepository`;
  - `test-fixtures/student-fields.json` (combinaciones de comedor) y sus tests.
- **Frontend:**
  - alumnos: `StudentForm` y `studentValidation`;
  - tipos de comida: `mealTypesService`, `useMealTypes` y `MealTypesSection`;
  - comedor: `DiningAttendancePage` y `diningAttendanceService`;
  - i18n y tests;
  - Cypress: `students`, `configuration` y `diningAttendance`.
- **Seguridad y privacidad:** el tipo de comida de un alumno es un dato sensible. Ningún log ni evento contendrá la relación entre un alumno y su tipo: `DINING_ATTENDANCE_SAVED` solo añade un recuento.
