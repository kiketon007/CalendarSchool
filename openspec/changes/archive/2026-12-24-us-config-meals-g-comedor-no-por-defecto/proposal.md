## Why

Al dar de alta un alumno, «¿Come en el comedor?» empieza sin ninguna opción marcada, así que hay que elegir «Sí» o «No» en cada alta aunque la mayoría de los alumnos no coma en el comedor. US-CONFIG-MEALS_g (`docs/User_Stories_MVP.md`, sección «Gestión de comedor» del PRD, `docs/PRD_CalendarSchool.md`) pide que el alta empiece en «No» y que «Sí» sea siempre una decisión consciente.

## What Changes

- **US-CONFIG-MEALS_g, alta de alumnos:** el formulario de `/alumnos/nuevo` empieza con «No» marcado en «¿Come en el comedor?».
  - Sin beca visible y sin tipo de comida propuesto (el predeterminado solo se propone al elegir «Sí»).
  - Guardar sin tocarlo envía `cafeteria: false`; ya no existe el error «Elige una opción» en el alta.
- La edición, la API y el resto de reglas (beca, tipo obligatorio con «Sí», tipo conservado al volver a «No») no cambian.

**Fuera de alcance:**
- Cambiar el contrato: `cafeteria` sigue siendo obligatorio en `POST /api/students` y un cliente que lo omita recibe `400` `REQUIRED`.
- Cambiar la edición de un alumno: muestra siempre el valor guardado.
- Cambiar el valor de los alumnos que ya existen.

## Capabilities

### New Capabilities

_Ninguna._

### Modified Capabilities

- `school-students`:
  - la página de creación empieza con «No» en el comedor;
  - un requisito nuevo con el comportamiento y su E2E.

## Impact

- **Frontend:** `CreateStudentPage` (`EMPTY_VALUES.cafeteria`), sus tests, `StudentForm.test.tsx` si parte del valor vacío, i18n sin cambios; Cypress `students.cy.ts` (las altas ya no necesitan marcar «No»).
- **Backend, contrato y modelo de datos:** sin cambios; ni `docs/api-spec.yml` ni `schema.ts`.
- **Seguridad y privacidad:** sin impacto.
