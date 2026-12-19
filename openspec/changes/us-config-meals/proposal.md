## Why

El tipo de comida de cada alumno es hoy un texto libre, así que cada persona lo escribe a su manera («Sin gluten», «sin glúten», «celiaco»…). US-CONFIG-MEALS (`docs/User_Stories_MVP.md`, módulo «Administración y mejoras de navegación», validada por el responsable de producto el 2026-12-18 y precisada en la exploración del 2026-12-19; PRD §3.7, gestión del comedor) pide un primer paso: una pantalla «Configuración» donde el administrador da de alta el catálogo de tipos de comida del colegio, para usarlo después en la ficha del alumno.

## What Changes

- **API nueva:** `GET /api/meal-types` (los del colegio, ordenados) y `POST /api/meal-types` (alta), los dos solo para `ADMIN` (`403` a un `MEMBER`, `401` sin sesión) y aislados por colegio. Un código de error nuevo, `MEAL_TYPE_ALREADY_EXISTS` (`409`), en el contrato y en `ERROR_CODES`.
- **Reglas del nombre:**
  - al guardar se limpia: sin espacios en los extremos y los espacios seguidos del interior quedan en uno;
  - de 1 a 100 caracteres tras limpiarlo;
  - único por colegio sin distinguir mayúsculas, distinguiendo las tildes («Vegetaríana» es otro nombre);
  - el listado se ordena según las reglas del castellano en el backend, igual en todos los entornos.
- **Modelo de datos:** tabla nueva `meal_types` por colegio, con la unicidad del nombre normalizado garantizada por la base de datos.
- **Pantalla `/configuracion`** (solo `ADMIN`, con `RequireRole`): `PageHeader` «Configuración» y una sección «Tipos de comida» con el listado, el vacío «Todavía no hay tipos de comida» y un formulario «Nombre» + «Añadir». Tras el alta, el tipo aparece en su sitio, el campo se vacía y conserva el foco, y un `role="status"` lo confirma. La pantalla se organiza en secciones para añadir otras opciones después.
- **Navegación:** «Configuración» en el grupo «Administración» de la barra lateral, debajo de «Usuarios», y una tarjeta «Configuración» junto a «Usuarios» en el bloque «Administración» de `/onboarding`; las dos solo para `ADMIN`.

Fuera de alcance:
- editar, renombrar o borrar tipos de comida;
- usar el catálogo en la ficha del alumno: «Tipo de comida» sigue siendo el texto libre de hoy;
- abrir el `GET` a los `MEMBER` (lo hará la historia que use el catálogo en la ficha);
- otras opciones de configuración del colegio.

## Capabilities

### New Capabilities

- `school-meal-types`: catálogo de tipos de comida de cada colegio (consulta y alta solo para `ADMIN`, reglas del nombre, unicidad, orden y aislamiento) y la pantalla «Configuración» que lo gestiona.

### Modified Capabilities

- `app-shell`: el grupo «Administración» de la barra lateral añade «Configuración» (`/configuracion`) debajo de «Usuarios».
- `welcome-screen`: el bloque «Administración» del administrador añade la tarjeta «Configuración» junto a «Usuarios».

## Impact

- **Backend:** módulo nuevo de tipos de comida en dominio, aplicación, infraestructura (repositorio Prisma) y HTTP (rutas, validación y autorización `ADMIN`); `appError.ts` con el código nuevo; raíz de composición.
- **Contrato:** `docs/api-spec.yml` (los dos endpoints, el esquema `MealType` y el código de error) y los tipos generados del frontend.
- **Modelo de datos:** migración de `meal_types` (con el índice único escrito a mano), `docs/Modelo_de_Datos/MODELO_DATOS.md` y el diagrama.
- **Frontend:** página `/configuracion`, servicio de tipos de comida, validación del nombre, `components/navigation.ts`, `pages/OnboardingPage.tsx`, rutas en `App.tsx` e i18n (`es.json` y `en.json`).
- **Tests:** unitarios e integración del backend, unitarios del frontend y un E2E nuevo; la tabla compartida `test-fixtures/meal-type-fields.json`. Las listas de limpieza (`resetDatabase()` y `scripts/e2eData.mjs`) no cambian: la tabla nueva se vacía como las demás.
- **Documentación:** `CLAUDE.md` (capacidades), `backend/CLAUDE.md`, `frontend/CLAUDE.md` y el estado de la historia.
- Sin cambios de infraestructura.
