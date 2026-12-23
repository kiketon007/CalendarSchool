## Why

Al pasar lista, cada alumno muestra su tipo de comida como un chip de su color y ya no muestra la beca (US-COMEDOR-9). En cambio, al desplegar los alumnos de una clase en la pestaña «Día» del informe (US-COMEDOR-6), el tipo sigue siendo texto plano y sigue saliendo la marca «Beca». El administrador lee así la misma lista de dos maneras distintas. US-COMEDOR-12 (`docs/User_Stories_MVP.md`) iguala la lista del informe y su documento exportado con la de pasar lista. Corresponde a la sección del comedor del PRD (`docs/PRD_CalendarSchool.md`, «Gestión de comedor»).

## What Changes

- **BREAKING (contrato)** `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students` cambia dos cosas en cada alumno:
  - sustituye `foodType` (texto) por `mealType`: `{ id, name, color }` (el esquema `StudentMealType` de pasar lista) o `null`;
  - deja de devolver `scholarship`, y el backend deja de leerla.

  Un alumno borrado sale con `mealType: null`. El único consumidor es el frontend, que se despliega a la vez.
- La lista desplegada de una clase en «Día»:
  - muestra el tipo de comida con `MealTypeChip` (su nombre sobre el fondo de su color) y nada si no tiene tipo;
  - pierde la marca «Beca»;
  - conserva igual lo demás: «Apellidos, Nombre», las observaciones, «Añadido», «Alumno borrado» al final y el orden.
- El documento exportado de una clase:
  - lleva el tipo sobre su color, también al imprimir;
  - no lleva la beca;
  - conserva la columna «Marcas», ahora solo con «Añadido».
- El HTML del chip de color de los documentos se extrae a un helper compartido, que usan el documento del informe del día (US-COMEDOR-11) y el de la lista de una clase.
- Se elimina la clave de i18n `dining.report.classList.scholarship`.

**Fuera de alcance:**
- Pasar lista (US-COMEDOR-9, ya hecho).
- La cuadrícula del mes (US-COMEDOR-13).
- El recuento «Por tipo de comida» (US-COMEDOR-11).
- El orden de la lista, los permisos, los códigos de error y el modelo de datos, que no cambian (sin migración).

## Capabilities

### New Capabilities

_Ninguna._

### Modified Capabilities

- `dining-reports`: la respuesta de los alumnos de una clase en un día, su lista desplegada en «Día» y su documento exportado llevan el tipo de comida con su color y sin beca.

## Impact

- **Backend:**
  - `domain/dining/diningClassList.ts`: `mealType` en lugar de `foodType`, y sin `scholarship`.
  - `PrismaDiningClassListRepository`: lee `mealType { id, name, color }` y ya no `scholarship`.
  - `GetDiningClassList` y el router, si hace falta.
- **Contrato:** `docs/api-spec.yml` (`DiningClassListStudent`). Se regeneran los tipos del frontend.
- **Frontend:**
  - `services/diningReportsService.ts`: la guarda exige `mealType` con `isStudentMealType`.
  - `components/DiningClassStudents.tsx`.
  - `utils/diningClassListExport.ts`.
  - el helper nuevo del chip en `utils/`, que también usa `utils/diningReportExport.ts`.
  - `i18n/es.json` y `en.json`.
  - sus tests y el E2E `diningReports.cy.ts`.
- **Datos:** sin migración. La consulta lee un dato personal menos (la beca).
- **Seguridad:** sigue siendo solo `ADMIN`, aislado por colegio y `no-store`. Ningún log lleva datos de alumnos.
