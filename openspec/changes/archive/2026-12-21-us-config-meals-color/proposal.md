## Why

El catálogo de tipos de comida (US-CONFIG-MEALS) solo tiene nombre, y las historias siguientes del comedor (US-COMEDOR-9, 11, 12 y 13) quieren reconocer de un vistazo el tipo de comida de cada alumno por su color. US-CONFIG-MEALS_b (`docs/User_Stories_MVP.md`, módulo «Comedor: tipos de comida e informes», validada por el responsable de producto el 2026-12-21 con colores que **no se repiten**; PRD §3.7, gestión del comedor) da a cada tipo un color de la paleta, asignado por defecto y modificable desde «Configuración». Va primero porque las demás historias del módulo lo pintan.

## What Changes

- **Color de cada tipo de comida:** una de las 12 claves de la paleta de las asignaturas (`SubjectColor`), obligatoria y **única por colegio**. En consecuencia, un colegio tiene como mucho 12 tipos de comida.
- **Alta (`POST /api/meal-types`):**
  - el servidor asigna el primer color de la paleta, en su orden, que no usa otro tipo del colegio, sin que lo elija el administrador;
  - con los 12 colores en uso responde `409 MEAL_TYPE_LIMIT_REACHED` sin crear nada.
- **Endpoint nuevo `PATCH /api/meal-types/{id}`** con `{ color }`, solo para `ADMIN`:
  - es idempotente: guardar el color que ya tiene responde `200`;
  - `409 MEAL_TYPE_COLOR_IN_USE` si otro tipo del colegio usa ese color;
  - `400` si el color falta o no es de la paleta;
  - `404` si el tipo no existe o es de otro colegio, `403` a un `MEMBER` y `401` sin sesión.
- **Respuestas:** `GET` y `POST /api/meal-types` devuelven el `color` de cada tipo. Hay dos códigos de error nuevos en el contrato y en `ERROR_CODES`.
- **Migración de datos:** los tipos que ya existen reciben color por orden alfabético en castellano dentro de su colegio. Si algún colegio tiene más de 12, la migración falla sin cambiar nada e indica el colegio.
- **Pantalla «Configuración» → «Tipos de comida»:**
  - cada fila muestra la muestra del color y su nombre en texto;
  - el botón «Cambiar color» abre un modal con los 12 colores; los que usa otro tipo están deshabilitados con «En uso: {tipo}», y si no queda ninguno libre se indica;
  - un `409` muestra el error y vuelve a pedir la lista;
  - con 12 tipos, el formulario de alta se deshabilita con el aviso del máximo.

Fuera de alcance:

- pintar el color en pasar lista o en los informes (US-COMEDOR-9, 11, 12 y 13). Aquí solo se garantiza que el color vive en el tipo y no en cada asistencia;
- usar el catálogo en la ficha del alumno y abrir `GET /api/meal-types` a los `MEMBER` (US-CONFIG-MEALS_c);
- renombrar o borrar tipos de comida, e intercambiar dos colores en un solo paso;
- ampliar la paleta, renombrar el enum `SubjectColor` a algo genérico o unificar el selector de colores con el de `SubjectForm`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `school-meal-types`:
  - el tipo de comida pasa a tener un color único por colegio, el alta lo asigna y limita el catálogo a 12 tipos, y se añade el cambio de color (API y pantalla);
  - la consulta devuelve el color;
  - la pantalla muestra el color de cada fila y deshabilita el alta al llegar al máximo.

## Impact

- **Backend:**
  - dominio de tipos de comida: el color y los errores de color en uso y de límite;
  - casos de uso `CreateMealType` (elige el color y, si choca con un alta simultánea, reintenta con los colores actualizados) y `ChangeMealTypeColor` (nuevo, con el evento `MEAL_TYPE_COLOR_CHANGED`);
  - repositorio Prisma (`updateColor` y traducción de la violación del índice), la ruta `PATCH`, `appError.ts` y la raíz de composición.
- **Contrato:** `docs/api-spec.yml` (el `color` en `MealType`, la operación `PATCH`, su cuerpo y los dos códigos de error) y los tipos generados del frontend.
- **Modelo de datos:** migración de `meal_types.color`, que reutiliza el enum `SubjectColor`, con relleno, comprobación del máximo e índice único `(school_id, color)`; `docs/Modelo_de_Datos/MODELO_DATOS.md` y su diagrama.
- **Frontend:**
  - `MealTypesSection` y un componente nuevo de selector de colores para tipos de comida;
  - el servicio de tipos de comida;
  - reutiliza `SUBJECT_COLOR_STYLES`, `SubjectColorSwatch` y las claves `subjects.colors.*`;
  - i18n en `es.json` y `en.json`.
- **Tests:** unitarios e integración del backend (incluida la migración y el índice), unitarios del frontend y el E2E de configuración.
- **Documentación:** `CLAUDE.md` (Configuración), `backend/CLAUDE.md` y `frontend/CLAUDE.md` si cambian sus notas, y el estado de la historia.
- Sin cambios de infraestructura.
