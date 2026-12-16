## Why

US-COMEDOR-3 (`docs/User_Stories_MVP.md`, módulo «Gestión del comedor») cierra el módulo de comedor del PRD (§3.7): con el calendario (US-COMEDOR-1) y las listas diarias (US-COMEDOR-2) en producción, el colegio registra quién come cada día, pero no puede saber cuántos alumnos comen ni cuánto cuesta el servicio. La exploración del 2026-12-16 fijó las decisiones con la persona usuaria: guardar el nombre de la clase y del curso en cada lista, qué clases se esperan cada día, los estados de un día, la forma de la API, la exportación en el navegador y la página del informe dentro de cada calendario.

## What Changes

- **Informe de recuentos y coste por calendario:** solo el `ADMIN`, de un día, de un mes natural o del calendario completo, vigente o archivado. Da los asistentes y el coste por día y por clase, y los totales. El coste se suma en céntimos con el precio grabado de cada día; los alumnos con beca y los añadidos cuentan igual.
- **Estados de un día:** `PENDING` (hoy y los futuros; hoy suma lo que lleve, «hasta hoy»), `NO_LIST` (día pasado sin ninguna lista), `INCOMPLETE` (día pasado al que le falta la lista de alguna clase esperada) y `COMPLETE`. Los días sin comedor no aparecen. Se espera lista de las clases que ya existían ese día y de las que tienen lista ese día. El coste es «coste registrado» e indica los días pasados sin lista, con el mismo cálculo que `daysWithoutList` del calendario.
- **El nombre de la clase y del curso del día:** cada lista guarda `class_name` y `course_name` al crearse, para que el informe siga mostrando «1º A» aunque después se renombre la clase o se borre su curso.
- **Total de hoy para el `MEMBER`:** `GET /api/dining/today` añade `attendees` (asistentes de hoy en todas las clases), que la sección «Pasar lista» muestra a los dos roles. El `MEMBER` no tiene acceso al informe (`403`).
- **Exportar a HTML A4:** el documento se construye en el navegador con las mismas cifras de pantalla, sin menús ni botones, como la exportación de los horarios.
- **Frontend:** «Recuentos y coste» en cada calendario lleva a `/comedor/calendarios/:id/informe`, con pestañas Día, Mes y Calendario, tarjetas de totales, tablas de días y de clases (tarjetas a 360 px) y «Exportar a HTML».
- **Modelo de datos:** migración `add_dining_list_names`, que añade `class_name` y `course_name` a `dining_attendance_lists` y rellena las listas existentes.

**Fuera de alcance:** informe por alumno, filtros por alumno, exportar a PDF o Excel, precios distintos por alumno o por beca, gráficos, comparar calendarios, enviar el informe por correo y los recuentos de días futuros previstos.

## Capabilities

### New Capabilities

- `dining-reports`: informe de recuentos y coste del comedor (contrato, rangos, estados de los días, clases esperadas, coste con el precio de cada día, calendarios archivados, acceso solo `ADMIN`, rendimiento, la página del informe, su exportación a HTML A4, accesibilidad y E2E).

### Modified Capabilities

- `dining-attendance`: cada lista guarda el nombre de la clase y del curso del día en que se crea, y `GET /api/dining/today` y la sección «Pasar lista» dan el total de asistentes de hoy.

## Impact

- **Contrato:** `docs/api-spec.yml` (`GET /api/dining/calendars/{id}/report` y sus esquemas; `attendees` en `DiningToday`). Tipos del frontend regenerados.
- **Modelo de datos:** migración aditiva `add_dining_list_names` (dos columnas `NOT NULL` rellenadas con un `JOIN`).
- **Backend:** dominio del informe (estados y totales), caso de uso `GetDiningReport`, una consulta agregada en el repositorio, la ruta en `diningCalendarsRouter` (solo `ADMIN`), `GetDiningToday` con los asistentes de hoy y `PrismaDiningAttendanceRepository` guardando los nombres al crear la lista.
- **Frontend:** `diningReportsService`, `utils/diningReportExport.ts`, `DiningReportPage`, el enlace en `DiningCalendarPage`, el total de hoy en `DiningAttendanceSection`, rutas, i18n y E2E.
- **Documentación:** PRD (§3.7), `docs/User_Stories_MVP.md`, `MODELO_DATOS.md` y su diagrama, `backend/CLAUDE.md`, `frontend/CLAUDE.md`, `README.md`, el `CLAUDE.md` de la raíz y la arquitectura.
