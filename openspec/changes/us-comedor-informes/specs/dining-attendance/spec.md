## MODIFIED Requirements

### Requirement: Modelo de las listas de asistencia
La migración `add_dining_attendance` MUST crear dos tablas:
- `dining_attendance_lists`: `id` (UUIDv7), `school_id` (FK → `schools`), `calendar_id` (FK → `dining_calendars`), `class_id` (UUID **sin** clave ajena: guarda la clase del día aunque se borre), `date` (`DATE`), `created_by` y `updated_by` (FK → `users`), `created_at` y `updated_at`. Índice único (`school_id`, `class_id`, `date`): una lista por clase y día. `CHECK` que impide un sábado o un domingo.
- `dining_attendances`: `list_id` (FK → `dining_attendance_lists`, borrado en cascada), `student_id` (UUID **sin** clave ajena: se conserva si se borra el alumno), `attended` (`BOOLEAN`), `added` (`BOOLEAN`: el alumno no tenía comedor cuando entró en la lista), `updated_by` (FK → `users`) y `updated_at`, con clave primaria (`list_id`, `student_id`).

La migración `add_dining_list_names` MUST añadir a `dining_attendance_lists` `class_name` (`VARCHAR(10)`) y `course_name` (`VARCHAR(100)`), `NOT NULL`, rellenando las listas existentes con el nombre actual de su clase y de su curso, o con «(borrada)» en el nombre de la clase y «(clase borrada)» en el del curso si la clase ya no existe (US-COMEDOR-3, criterio 13).

Ninguna de las dos tablas MUST guardar nombres ni apellidos de alumnos. Una lista existe en cuanto se guarda, aunque no tenga ninguna asistencia: «lista con 0 asistentes» es distinto de «no se ha pasado lista».

#### Scenario: Una lista por clase y día
- **GIVEN** la lista de «1º A» del 10 de noviembre
- **WHEN** se inserta otra de «1º A» para el mismo día
- **THEN** la base de datos la rechaza por el índice único

#### Scenario: Un alumno una vez por lista
- **WHEN** se inserta dos veces el mismo alumno en la misma lista
- **THEN** la base de datos rechaza la segunda por la clave primaria

#### Scenario: Listas anteriores a la migración
- **GIVEN** una lista de «1º Primaria · A» guardada antes de `add_dining_list_names` y otra de una clase ya borrada
- **WHEN** se aplica la migración
- **THEN** la primera tiene `course_name` «1º Primaria» y `class_name` «A», y la segunda `class_name` «(borrada)» y `course_name` «(clase borrada)»

### Requirement: Estado de hoy
`GET /api/dining/today` MUST responder `200` con `{ today: { date, status, attendees } }` y `Cache-Control: no-store`, donde `date` es hoy en hora de Madrid, `status` su estado (`OPEN`, `WEEKEND`, `CLOSED`, `OUTSIDE_PERIOD` o `NO_ACTIVE_CALENDAR`) y `attendees` el número de asistentes de hoy en todas las listas del colegio (0 si no hay ninguna), para los dos roles. MUST NOT devolver el calendario, sus días marcados, ningún precio ni el desglose por clase (US-COMEDOR-2, criterio 15; US-COMEDOR-3, criterio 1).

#### Scenario: Miembro un día de comedor
- **GIVEN** un `MEMBER`, hoy es día de comedor y «1º A» lleva 10 asistentes y «1º B» 8
- **WHEN** pide `GET /api/dining/today`
- **THEN** recibe `200` con `{ today: { date: "<hoy>", status: "OPEN", attendees: 18 } }` y nada más

#### Scenario: Sin calendario vigente
- **GIVEN** un colegio sin calendario vigente
- **WHEN** se pide el estado de hoy
- **THEN** `status` es `NO_ACTIVE_CALENDAR` y `attendees` es 0

### Requirement: Sección «Pasar lista»
`/comedor` MUST mostrar a los dos roles una sección «Pasar lista» que pide una vez (también con `StrictMode`) el estado de hoy y los cursos con sus clases (`GET /api/courses`), con «Reintentar» si falla. MUST decir «Hoy, {fecha}, hay comedor» o «Hoy no hay comedor: {motivo}» (fin de semana; día sin comedor; fuera del periodo del calendario; no hay calendario del comedor vigente), y un día de comedor, «Hoy han comido {n} alumnos» con el total de `attendees`. MUST ofrecer un desplegable «Clase» con las clases agrupadas por curso y el botón «Pasar lista», que lleva a `/comedor/asistencia/:classId`. Sin clases MUST decir que no hay clases y, al `ADMIN`, enlazar a «Cursos».

#### Scenario: Miembro un día de comedor
- **GIVEN** un `MEMBER`, hoy es día de comedor y llevan 18 asistentes
- **WHEN** abre `/comedor`, elige «1º Primaria · A» y pulsa «Pasar lista»
- **THEN** ve «Hoy, … hay comedor», «Hoy han comido 18 alumnos» y llega a `/comedor/asistencia/<id de A>`

#### Scenario: Fin de semana
- **GIVEN** que hoy es sábado
- **WHEN** un usuario abre `/comedor`
- **THEN** ve «Hoy no hay comedor: es fin de semana» y ningún total

## ADDED Requirements

### Requirement: Nombre de la clase y del curso del día
Al crear una lista, el repositorio MUST guardar en `class_name` y `course_name` el nombre que la clase y su curso tienen en ese momento, dentro de la misma transacción. Los guardados posteriores de esa lista MUST NOT cambiarlos, aunque la clase o el curso se hayan renombrado. El panel de asistencia sigue mostrando el nombre actual de la clase; los nombres guardados son los del informe.

#### Scenario: Clase renombrada después de pasar lista
- **GIVEN** la lista del lunes de «1º Primaria · A»
- **WHEN** la clase se renombra a «A1» y un `ADMIN` corrige después la lista del lunes
- **THEN** la lista conserva `class_name` «A» y `course_name` «1º Primaria»
