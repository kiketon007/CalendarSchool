## Why

US-COMEDOR-2 (`docs/User_Stories_MVP.md`, módulo «Gestión del comedor») es la segunda historia del módulo de comedor del PRD (§3.7): con el calendario del comedor ya en producción (US-COMEDOR-1), el colegio sabe qué días hay comedor pero no puede registrar quién come cada día, que es el dato del que dependen los recuentos y el coste (US-COMEDOR-3). La persona usuaria decidió el 2026-12-15 implementarla en un solo cambio con sus 22 criterios, incluidas las tres reglas del calendario que dependen de las listas (criterios 20 a 22).

## What Changes

- **Lista de asistencia por clase y día:** un usuario (`ADMIN` o `MEMBER`) abre el panel de una clase en un día de comedor del calendario vigente y ve, por orden alfabético, los alumnos de la clase con `cafeteria = true` (la beca señalada con color e icono o texto, sin `food_type` ni `observations`). Marca asistentes (también «Marcar a todos») y guarda; una lista guardada sin marcas cuenta como pasada con 0 asistentes.
- **Guardado por alumno:** cada guardado envía solo los alumnos que el usuario ha cambiado, de modo que dos personas que pasan lista a la vez no se pisan.
- **Qué días se puede pasar lista:** solo los días de comedor del calendario vigente hasta hoy, en hora de Madrid. Un `MEMBER` solo el día en curso; un `ADMIN` también corrige o crea la lista de un día pasado. Los días futuros, los fines de semana, los días sin comedor, los de fuera del periodo y los días sin calendario vigente (también los de un calendario archivado) se rechazan, y el panel dice el motivo.
- **Estado del día para todos:** una operación nueva dice si hoy hay comedor y, si no, el motivo, sin devolver el calendario, sus días ni ningún precio, para que el `MEMBER` lo sepa sin acceder al calendario.
- **Añadir y quitar alumnos sin comedor:** se puede añadir a la lista del día un alumno de la misma clase con `cafeteria = false`; consta como «añadido», cuenta ese día y su ficha no cambia. Se puede quitar si fue un error.
- **Historial que se conserva:** cada lista guarda la clase del día y cada asistencia el identificador del alumno, sin nombre: un cambio de clase, la baja del comedor o el borrado del alumno no alteran las asistencias ya registradas. Queda registrado quién guardó cada lista y cada asistencia y cuándo.
- **BREAKING (comportamiento de los alumnos):** con `cafeteria = false`, `scholarship` y `foodType` dejan de borrarse y de rechazarse (`NOT_ALLOWED`): se conservan los guardados y los del cuerpo se ignoran. Se elimina el `CHECK` `students_cafeteria_check`.
- **Reglas del calendario que dependen de las listas:** no se puede marcar sin comedor un día que ya tiene lista (`400` con los días afectados), no se puede mover el fin del periodo antes de la última lista ni el inicio después de la primera, y archivar un calendario con días de comedor pasados sin ninguna lista exige confirmar esos días.
- **Frontend:** `/comedor` muestra a los dos roles el estado de hoy y una sección «Pasar lista» con la elección de la clase (el `ADMIN` sigue viendo además su calendario); el panel en `/comedor/asistencia/:classId` (un `ADMIN` elige también el día). Avisos al salir con cambios sin guardar y guarda contra el doble envío; funciona a 360 px.
- **Dos códigos de error nuevos:** `DINING_DAY_NOT_OPEN` (el día no admite lista) y `DINING_CALENDAR_DAYS_WITHOUT_LIST` (archivar sin confirmar los días sin lista), ambos `409`.
- **Modelo de datos:** migración `add_dining_attendance` con dos tablas (`dining_attendance_lists` y `dining_attendances`) y la retirada de `students_cafeteria_check`.

**Fuera de alcance:** recuentos, costes e informes (US-COMEDOR-3); consultar el registro de quién pasó lista (la historia lo deja por decidir: se guarda, pero no se expone); pasar lista de varias clases a la vez; marcar ausencias justificadas o menús; notificaciones; un modo sin conexión; etapas; otro día que el de Madrid; y cualquier informe por alumno.

## Capabilities

### New Capabilities

- `dining-attendance`: listas de asistencia del comedor (modelo, estado del día, panel de una clase, guardado por alumno, permisos por rol y por día, alumnos añadidos, conservación del historial, registro de autoría, eventos, la sección «Pasar lista» y el panel de `/comedor`, accesibilidad, avisos de cambios sin guardar y E2E).

### Modified Capabilities

- `dining-calendar`: la página `/comedor` deja de ser solo para el `ADMIN` (el `MEMBER` ve el estado de hoy y «Pasar lista»); marcar días, mover el periodo y archivar respetan las listas; la consulta del calendario incluye los días de comedor pasados sin lista y el diálogo de archivar los muestra.
- `school-students`: con `cafeteria = false` se conservan la beca y el tipo de comida (sin `NOT_ALLOWED` ni `students_cafeteria_check`), y borrar un alumno conserva sus asistencias.
- `api-error-handling`: los conflictos `DINING_DAY_NOT_OPEN` y `DINING_CALENDAR_DAYS_WITHOUT_LIST`, y el ejemplo de `NOT_ALLOWED` deja de ser la beca sin comedor.

## Impact

- **Contrato:** `docs/api-spec.yml` (operaciones `GET /api/dining/today`, `GET` y `PUT /api/dining/attendance/classes/{classId}/days/{date}`; `daysWithoutList` en `DiningCalendar`; cuerpo opcional de `POST /api/dining/calendars/{id}/archive`; reglas nuevas de `scholarship` y `foodType`; dos códigos nuevos). Tipos del frontend regenerados.
- **Modelo de datos:** migración `add_dining_attendance` (dos tablas sin clave ajena a `students` ni a `classes`, para conservar el historial) y retirada de un `CHECK` de `students`. `test-fixtures/student-fields.json` cambia sus casos de `NOT_ALLOWED`.
- **Backend:** dominio `dining` (estado del día, reglas de la lista), casos de uso de asistencia, `PrismaDiningAttendanceRepository`, `diningAttendanceRouter` y `diningTodayRouter` (los dos roles), cambios en `ReplaceDiningClosedDays`, `UpdateDiningCalendar`, `ArchiveDiningCalendar`, `GetDiningCalendar` y en las reglas de los alumnos; `appError.ts` y `errorHandler`.
- **Frontend:** `diningAttendanceService`, `DiningPage` (estado de hoy y «Pasar lista»), `DiningAttendancePage`, el aviso de cambios sin guardar, el diálogo de archivar con los días sin lista, `DiningCalendarPage` (errores de días con lista y de periodo), las páginas de alumnos (la beca se conserva), rutas, i18n y E2E.
- **Documentación:** PRD (§3.7), `docs/User_Stories_MVP.md` (estado de la historia), `MODELO_DATOS.md` y su diagrama, `backend/CLAUDE.md`, `frontend/CLAUDE.md`, estándares, `README.md`, `CLAUDE.md` de la raíz y la arquitectura.
