## Why

US-COMEDOR-6 (`docs/User_Stories_MVP.md`, módulo «Gestión del comedor»; PRD §3.7): «Clases del día», en la pestaña «Día» del informe (US-COMEDOR-3), solo da el número de asistentes de cada clase. El administrador no puede comprobar quién ha comido ni entregar la lista nominal de una clase. La exploración del 2026-12-17 fijó con la persona usuaria cuatro decisiones, ya escritas en la historia:

- los alumnos borrados van al final de la lista;
- el documento exportado lleva el nombre del calendario;
- este cambio no toca la política de privacidad ni el PRD;
- todo va en un solo cambio.

## What Changes

- **Operación nueva de solo lectura, solo para `ADMIN`:** `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students`.
  - Devuelve los alumnos que constan como asistentes (`attended`) en la lista de esa clase y ese día del calendario, con la clase y el curso guardados en la lista.
  - De cada alumno da los apellidos, el nombre, el tipo de comida, las observaciones y la beca tal como están hoy en su ficha, y la marca `added` del día.
  - Un alumno cuya ficha ya no existe sale como borrado, sin datos personales.
  - Orden: apellidos y nombre con la comparación del castellano, y los borrados al final.
  - Errores:
    - `401` sin sesión y `403` a un `MEMBER`.
    - `404` si el calendario, la clase o la lista de ese día no son del colegio o no existen, sin revelar cuál.
    - `400` con una fecha que no existe.
- **«Clases del día» se puede expandir:** cada clase con lista tiene un botón con `aria-expanded` y `aria-controls`, y su nombre incluye la clase.
  - Los alumnos se piden al expandir, una sola vez por clase mientras no cambie el día.
  - Mientras cargan se ve «Cargando…» con `role="status"`; si falla, un aviso con «Reintentar» que no afecta al resto.
  - Se pueden abrir varias clases a la vez, y todas se pliegan al cambiar de día.
  - Una clase sin lista no se expande; una lista con 0 asistentes dice «Ningún alumno ha comido».
  - De cada alumno se ve «Apellidos, Nombre», el tipo de comida, las observaciones, la marca «Beca» y la marca «Añadido», con texto. Un alumno borrado se ve como «Alumno borrado».
- **«Exportar» dentro de una clase expandida con asistentes:**
  - Descarga un HTML autónomo para A4, solo de esa clase.
  - Lleva el nombre del calendario, el curso y la clase del día, la fecha, el total y la tabla de alumnos en el mismo orden.
  - No lleva scripts ni recursos externos, y todo el texto va escapado.
  - Las observaciones largas se parten en varias líneas.
  - El fichero se llama `lista-comedor-<curso-clase>-<fecha>.html`.
- **Privacidad:** los nombres, el tipo de comida, las observaciones y la beca nunca van al log, y la respuesta lleva `no-store`.

**Fuera de alcance:**
- Cambios en la política de privacidad y en el PRD.
- Mostrar los alumnos en «Mes» o «Calendario».
- Mostrar a los que no comieron.
- Guardar una copia de los datos del alumno en el registro de asistencia, y cualquier migración.
- Cambios en el panel de pasar lista (US-COMEDOR-2), que sigue sin tipo de comida ni observaciones.
- Las historias US-COMEDOR-7 y US-COMEDOR-8.

## Capabilities

### New Capabilities

<!-- Ninguna. -->

### Modified Capabilities

- `dining-reports`: tres requisitos nuevos.
  - Los alumnos de una clase en un día del informe: la API, su acceso, el orden, los borrados y el rendimiento.
  - Expandir una clase en «Clases del día»: la pantalla, la carga, los errores, la accesibilidad y el diseño a 360 px.
  - Exportar la lista de una clase a HTML A4.

## Impact

- **Contrato (primero):** `docs/api-spec.yml` recibe la operación nueva y sus esquemas. Se regeneran los tipos del frontend (`frontend/src/api/generated/schema.ts`). No hay códigos de error nuevos: se usan `NOT_FOUND`, `FORBIDDEN`, `INVALID_SESSION` y `VALIDATION_ERROR`.
- **Backend:**
  - un puerto de lectura y su adaptador de Prisma, con una sola consulta sobre `dining_attendance_lists`, `dining_attendances` y `students`;
  - un caso de uso;
  - una ruta en `diningCalendarsRouter`, que ya exige `ADMIN`;
  - la composición en `composeApp.ts`.
- **Modelo de datos:** sin migraciones. El índice único (`school_id`, `class_id`, `date`) de las listas y la clave primaria de las asistencias bastan.
- **Frontend:**
  - el servicio de informes;
  - un componente para los alumnos de una clase expandida;
  - «Clases del día» en `DiningReportPage`;
  - una función pura de exportación de la lista de una clase, que reutiliza `escapeHtml` y `slugOf`;
  - claves de i18n en `es.json` y `en.json`.
- **Tests:** unitarios y de integración en el backend, unitarios en el frontend, y la ampliación de `cypress/e2e/diningReports.cy.ts`.
- **Documentación:**
  - `backend/CLAUDE.md` y `frontend/CLAUDE.md`, en la parte del comedor;
  - la lista de capacidades de `CLAUDE.md`;
  - el estado de la historia en `docs/User_Stories_MVP.md`.
- **Infraestructura:** sin cambios.
