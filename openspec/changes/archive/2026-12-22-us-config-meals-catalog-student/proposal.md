## Why

El «Tipo de comida» de la ficha del alumno es hoy un texto libre: cada usuario lo escribe a su manera («sin gluten », «Sin Gluten», «celiaco»…), así que el comedor no puede contar ni colorear a los alumnos por tipo. El catálogo de tipos de comida del colegio, con su color único, ya existe (US-CONFIG-MEALS y US-CONFIG-MEALS_b). US-CONFIG-MEALS_c (`docs/User_Stories_MVP.md`, módulo «Comedor: tipos de comida e informes», validada el 2026-12-21 y ajustada en la exploración del mismo día; PRD §3.7, gestión del comedor) sustituye el texto por un selector del catálogo. Va antes que US-COMEDOR-9, 11, 12 y 13, que cuentan y pintan los alumnos por tipo.

## What Changes

- **Ficha del alumno:** el tipo de comida pasa de texto libre a una referencia opcional a un tipo del catálogo del colegio.
- **BREAKING (contrato de alumnos):**
  - `CreateStudentRequest` y `UpdateStudentRequest` sustituyen `foodType` (texto) por `mealTypeId` (UUID o `null`);
  - `Student` (lectura y respuestas de alta y edición) sustituye `foodType` por `mealType: { id, name, color } | null`;
  - un `mealTypeId` con formato no UUID responde `400` con `INVALID_FORMAT`; uno inexistente o de otro colegio, con comedor, responde `400` con `NOT_FOUND` en `mealTypeId` (como `classId`), sin códigos de error nuevos.
- **Sin comedor no cambia la regla:** con `cafeteria: false`, el `mealTypeId` del cuerpo se ignora sin error; un alta lo deja vacío y una edición conserva el guardado, igual que la beca (US-COMEDOR-2).
- **`GET /api/meal-types` se abre a los `MEMBER`**, que también editan alumnos. Dar de alta y cambiar el color siguen siendo solo del `ADMIN`.
- **Endpoints del comedor sin cambio de contrato:** la lista de alumnos de una clase y día (US-COMEDOR-6) y su exportación siguen devolviendo `foodType` como texto, ahora con el nombre del tipo del catálogo.
- **Migración de datos** de los textos que ya existen:
  - un texto que coincide con un tipo del catálogo del mismo colegio, con la comparación de los duplicados (sin espacios sobrantes ni mayúsculas; las tildes distinguen), queda enlazado a ese tipo;
  - uno que no coincide queda sin tipo y se añade al final de las observaciones como «Tipo de comida anterior: {texto}»;
  - si con ello alguna observación supera los 5000 caracteres, la migración se cancela entera;
  - se aplica también a los alumnos sin comedor que conservan su tipo; al terminar desaparece la columna de texto.
- **Formulario del alumno (alta y edición):**
  - «Tipo de comida» es un desplegable con «Sin tipo de comida» y los tipos del colegio en orden alfabético castellano; en el alta empieza en «Sin tipo de comida»;
  - con el catálogo vacío, un texto de ayuda dice que los tipos los da de alta un administrador en «Configuración», con enlace solo para el `ADMIN`;
  - si los tipos no cargan, un aviso con «Reintentar», el desplegable deshabilitado con el tipo actual y el resto del formulario se puede guardar sin cambiar el tipo.

Fuera de alcance:

- pintar el tipo de comida o su color en pasar lista o en los informes, y cambiar `foodType` por `mealType` en los endpoints del comedor (US-COMEDOR-9, 11, 12 y 13);
- renombrar o borrar tipos de comida;
- filtrar el listado de alumnos por tipo de comida o mostrarlo en él (sigue siendo un dato sensible que el listado no trae).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `school-students`: el tipo de comida del alumno pasa a ser una referencia al catálogo (contrato, tabla, reglas de los campos, comedor, alta, lectura, edición, eventos de log, formulario de alta y de edición), con la migración de los textos existentes.
- `school-meal-types`: la consulta pasa a estar disponible para los dos roles y se retira el requisito «Los tipos de comida no cambian la ficha del alumno».
- `dining-reports`: la lista de alumnos de una clase y día devuelve en `foodType` el nombre del tipo del catálogo.

## Impact

- **Backend:**
  - dominio y casos de uso de alumnos (`createStudent`, `updateStudent`, `getStudent` y sus peticiones): validan el tipo contra el catálogo del colegio y devuelven su nombre y color;
  - repositorio Prisma de alumnos y el de la lista de clase del comedor;
  - el router de tipos de comida deja de exigir `ADMIN` en el `GET`.
- **Contrato:** `docs/api-spec.yml` (esquemas de alumno y descripción de la lista de clase del comedor y de `GET /api/meal-types`) y los tipos generados del frontend.
- **Modelo de datos:** migración escrita a mano con `students.meal_type_id` (clave ajena a `meal_types`, `ON DELETE RESTRICT`), la migración de los textos y la retirada de `food_type`; `docs/Modelo_de_Datos/MODELO_DATOS.md` y su diagrama.
- **Frontend:** `StudentForm`, las páginas de alta y edición de alumnos, el servicio de alumnos y su validación, el servicio de tipos de comida (ya existe) y los servicios y utilidades del comedor que leen `foodType`; i18n en `es.json` y `en.json`.
- **Tabla compartida:** `test-fixtures/student-fields.json` (`foodType` → `mealTypeId`).
- **Tests:** unitarios e integración del backend (incluida la migración), unitarios del frontend y los E2E de alumnos, del comedor y de configuración.
- **Documentación:** `CLAUDE.md` (Configuración), `backend/CLAUDE.md` y `frontend/CLAUDE.md` si cambian sus notas, y el estado de la historia.
- **Producción:** antes de integrar, una consulta de solo lectura comprueba que ninguna observación superaría los 5000 caracteres.
- Sin cambios de infraestructura.
