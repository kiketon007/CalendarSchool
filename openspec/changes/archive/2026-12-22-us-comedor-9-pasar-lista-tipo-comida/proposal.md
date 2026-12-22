## Why

Quien pasa lista en el comedor necesita saber qué servir a cada alumno, y la pantalla de asistencia le muestra la beca, que no le sirve para eso, y no le muestra el tipo de comida. Desde US-CONFIG-MEALS_c el tipo de comida del alumno es una referencia al catálogo del colegio con un color único (US-CONFIG-MEALS_b), así que ya se puede pintar. US-COMEDOR-9 (`docs/User_Stories_MVP.md`, módulo «Comedor: tipos de comida e informes», validada el 2026-12-21 y ajustada en la exploración del 2026-12-22; PRD §3.7, gestión del comedor) cambia la beca por el tipo de comida en la lista.

## What Changes

- **BREAKING (API interna):** el panel de asistencia (`GET` y `PUT /api/dining/attendance/classes/{classId}/days/{date}`) deja de devolver `scholarship` en `students` y añade `mealType` (`{ id, name, color }` o `null`, el esquema `StudentMealType` de la ficha) en `students` **y en `addableStudents`**, para que un alumno añadido a mano muestre su tipo. El tipo sale siempre que el alumno lo tenga, también sin comedor (se conserva sin comedor desde US-CONFIG-MEALS_c). El único cliente es la SPA: una pestaña abierta con el bundle anterior verá el panel como no disponible hasta recargar (decisión A1 de la exploración).
- La fila de cada alumno en `/comedor/asistencia/:classId` pierde el fondo, la insignia y el texto de la beca y gana, junto al nombre, un chip con el nombre del tipo sobre su color (la paleta de las asignaturas, ya con contraste AA), ligado a la casilla por `aria-describedby`. Sin tipo, solo el nombre.
- «Añadido», «Quitar», «Marcar a todos», el recuento y el guardado no cambian; casillas de 44 px y sin desplazamiento horizontal a 360 px con nombres y tipos largos.
- Se actualizan el contrato (`DiningAttendanceStudent`, `DiningAddableStudent`) y sus tipos generados, la spec `dining-attendance` (el escenario «Beca accesible» pasa a ser del tipo de comida), i18n y los E2E de pasar lista.

**Fuera de alcance:** la lista de alumnos de una clase del informe (US-COMEDOR-6) y su exportación siguen mostrando la beca y `foodType` como texto (los informes por tipo son US-COMEDOR-11 a 13); la ficha del alumno sigue teniendo la beca; ningún cambio en el guardado de la lista, en los eventos de log ni en el modelo de datos.

## Capabilities

### New Capabilities

(ninguna)

### Modified Capabilities

- `dining-attendance`: el panel de asistencia lleva el tipo de comida de cada alumno (también de los que se pueden añadir) y no la beca; la interfaz pinta el tipo como chip de color accesible en lugar de la marca de beca.

## Impact

- **Backend:** `domain/dining/diningAttendance.ts` (`AttendanceStudent` y `AddableStudent`), `PrismaDiningAttendanceRepository.getPanel` (el `select` de las dos lecturas de alumnos, sin consultas nuevas) y sus tests y los de la ruta y los casos de uso. Sin migración ni índices.
- **Frontend:** `services/diningAttendanceService.ts` (validación de la forma), `pages/DiningAttendancePage.tsx` (fila y alumno añadido), un chip reutilizable con `SUBJECT_COLOR_STYLES`, estilos de `.cs-attendance-row`, `testSupport/dining.ts`, `i18n/{es,en}.json` y `cypress/e2e` de pasar lista.
- **Contrato:** `docs/api-spec.yml` y `frontend/src/api/generated/schema.ts`.
- **Infraestructura:** ninguna.
