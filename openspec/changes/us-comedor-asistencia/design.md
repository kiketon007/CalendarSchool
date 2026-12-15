## Context

US-COMEDOR-1 dejó en producción el calendario del comedor (`dining_calendars`, `dining_closed_days`, `dining_prices`), el puerto `Clock` con Europe/Madrid y `/comedor` con el calendario para el `ADMIN` y un texto para el `MEMBER`. Las rutas `/api/dining/calendars` son solo para `ADMIN` (`requireRole` a nivel de router) y cada escritura del repositorio bloquea el calendario (`SELECT … FOR UPDATE` filtrando por colegio).

Los alumnos guardan `cafeteria`, `scholarship` y `food_type`, con dos `CHECK` a mano: `students_cafeteria_check` (sin comedor, ni beca ni tipo de comida) y `students_scholarship_check` (con comedor, la beca tiene respuesta). La regla compartida `test-fixtures/student-fields.json` devuelve `NOT_ALLOWED` si llega beca o tipo de comida sin comedor, y el formulario los descarta con «No».

Las clases (`classes`) se borran en cascada con su curso; `GET /api/courses` devuelve los cursos con sus clases a los dos roles. La SPA usa `BrowserRouter` (no un router de datos), así que hoy no puede bloquear la navegación.

Restricciones: contrato primero; TDD; datos de menores (sin nombres en logs); «hoy» siempre del `Clock`; aislamiento por colegio desde la identidad.

## Goals / Non-Goals

**Goals:**
- Pasar y corregir la lista diaria de una clase con permisos por rol y por día, sin perder marcas por la concurrencia.
- Conservar el historial frente a cambios de clase, bajas del comedor y borrados de alumnos, que US-COMEDOR-3 necesitará para contar y calcular el coste.
- Aplicar al calendario las tres reglas que dependen de las listas.
- Que el `MEMBER` sepa si hoy hay comedor sin ver el calendario.

**Non-Goals:**
- Recuentos, coste e informes (US-COMEDOR-3); exponer quién pasó lista; pasar lista de varias clases a la vez; modo sin conexión; historial de versiones de una lista (solo el último autor por fila).

## Decisions

### 1. Modelo: una lista por clase y día y una fila por alumno, sin claves ajenas a alumnos ni a clases

`dining_attendance_lists` (`id`, `school_id`, `calendar_id`, `class_id`, `date`, `created_by/at`, `updated_by/at`; único `school_id, class_id, date`; `CHECK` de día laborable) y `dining_attendances` (`list_id`, `student_id`, `attended`, `added`, `updated_by/at`; PK `list_id, student_id`). Índice (`calendar_id`, `date`) para las reglas del calendario.

- **La lista existe aunque esté vacía:** distingue «0 asistentes» de «sin pasar» (criterio 2) y es la fila que se bloquea y que sella autor y hora.
- **`student_id` y `class_id` sin clave ajena:** el borrado de un alumno no debe tocar sus asistencias (criterio 14) y el borrado de un curso (que borra sus clases en cascada) no debe borrar listas ya pasadas, que cuentan en el coste. Un `ON DELETE SET NULL` perdería el identificador y una cascada perdería el historial. El precio es que la integridad la garantiza la aplicación: solo se escriben filas de alumnos y clases que existen en el colegio en ese momento.
- **`attended` como booleano en lugar de guardar solo asistentes:** un alumno añadido y desmarcado debe seguir en la lista (criterio 9), y desmarcar a alguien debe ser una escritura de su fila, no un borrado que se confunda con «nunca estuvo».
- **`added` se fija al crear la fila** (el alumno no tenía comedor entonces) y no cambia: si después se da de alta en el comedor, su fila de ese día sigue siendo «añadido».
- **`calendar_id`** ata cada lista al calendario en cuyo periodo cae; las reglas del calendario (criterios 20–22) consultan por él.

Alternativas descartadas: una tabla única sin lista (no distingue la lista vacía ni tiene dónde sellar el autor de la lista); un JSON de asistentes por lista (rompe el guardado por alumno y la concurrencia).

### 2. Estado del día en el dominio

Función pura `diningDayStatus(calendar | null, date, today)` en `domain/dining/` con el orden de la spec: `NO_ACTIVE_CALENDAR`, `OUTSIDE_PERIOD`, `FUTURE`, `WEEKEND`, `CLOSED`, `OPEN`. La usan `GET /api/dining/today` (con `date = today`, nunca `FUTURE`), el panel y el guardado. Un único enum `DiningDayStatus` en el contrato, para que el frontend traduzca el motivo.

`GET /api/dining/today` devuelve también `date`: el frontend usa la fecha del servidor como «hoy» de la asistencia (máximo del campo «Día», fecha por defecto), para que el navegador y el `Clock` no discrepen.

### 3. Contrato

| Operación | Roles | Respuestas |
|---|---|---|
| `GET /api/dining/today` | los dos | `200 { today: { date, status } }` |
| `GET /api/dining/attendance/classes/{classId}/days/{date}` | los dos (`MEMBER` solo hoy) | `200 { attendance }`, `400` fecha, `403`, `404` |
| `PUT` mismo camino, `{ changes?, removals? }` | los dos (`MEMBER` solo hoy) | `200 { attendance }`, `400`, `403`, `404`, `409 DINING_DAY_NOT_OPEN` |
| `GET /api/dining/calendars/{id}` | `ADMIN` | añade `daysWithoutList` |
| `POST /api/dining/calendars/{id}/archive`, `{ confirmDaysWithoutList? }` | `ADMIN` | añade `409 DINING_CALENDAR_DAYS_WITHOUT_LIST` |

- **El panel de un día que no admite lista responde `200` con su `status`**, no un error: el criterio 5 pide indicar el motivo al abrir, y así el frontend pinta el motivo con la misma traducción que `/today`. Solo el guardado responde `409`.
- **`PUT` con cambios, no con el estado final:** el criterio 3 exige que dos guardados simultáneos de alumnos distintos se sumen. Con el estado final, el segundo guardado desmarcaría a quien marcó el primero. El cliente calcula la diferencia entre lo cargado y lo marcado. Es la excepción a «estado final con `PUT`» de los estándares, y se documenta allí.
- **`MEMBER` y otra fecha → `403` antes de validar el cuerpo**, igual que `requireRole`: no revela nada del día y cubre el cambio de día con el panel abierto (criterio 8), que el frontend explica con su propio mensaje porque sabe qué fecha abrió.
- **Las tres reglas del calendario reutilizan `NOT_ALLOWED`** (`closedDays[<i>]`, `startDate`, `endDate`), que pasa a cubrir «no se admite por el estado de los datos»: el formato por campo ya da al cliente las posiciones de los días afectados sin un esquema de error nuevo.
- **Archivar con confirmación explícita:** el frontend ve `daysWithoutList` en el calendario y manda `confirmDaysWithoutList: true`. Si entre la lectura y el archivado aparecen días nuevos sin lista (un día que acaba), el servidor recalcula bajo el bloqueo; como la confirmación es un booleano y no la lista de días, se acepta: la persona ya confirmó que archiva con días sin lista. El `409` solo salta si no confirmó.
- **`daysWithoutList` cuenta días en los que ninguna clase tiene lista**, no clase a clase: es el aviso de «se olvidaron de pasar lista ese día», barato de calcular (días de comedor hasta ayer menos fechas con alguna lista) y legible en un diálogo. El detalle por clase es materia de los recuentos (US-COMEDOR-3).

### 4. Concurrencia y bloqueos

Guardar la lista es una transacción:
1. `SELECT … FROM dining_calendars WHERE school_id = $1 AND archived_at IS NULL FOR SHARE`: bloquea el calendario vigente en modo compartido. Dos guardados no se esperan entre sí, pero esperan a cualquier escritura del calendario (que toma `FOR UPDATE`), y viceversa.
2. Recalcular el estado del día con los días sin comedor leídos dentro de la transacción; si no está `OPEN`, `DiningDayNotOpen`.
3. `INSERT … ON CONFLICT (school_id, class_id, date) DO UPDATE SET updated_by, updated_at` sobre la lista (crea o sella) y lectura de su `id` y de sus filas.
4. Validar los `studentId` contra los alumnos de la clase (y las filas de la lista) dentro de la transacción y escribir cada fila con `INSERT … ON CONFLICT (list_id, student_id) DO UPDATE` (conservando `added`), y borrar los quitados.

Así, marcar sin comedor un día (criterio 20), mover el periodo (21) o archivar (22) bajo `FOR UPDATE` no pueden cruzarse con una lista que se crea a la vez: o la lista entra antes y la regla la ve, o la regla confirma antes y el guardado ve el día cerrado. Dos guardados de la misma lista se serializan en la fila de la lista (paso 3) y escriben filas de alumnos distintas.

### 5. Capas del backend

- **Dominio** (`domain/dining/`): `DiningDayStatus` y `diningDayStatus`; tipos `DiningAttendancePanel`, `AttendanceChange`; errores `DiningDayNotOpen`, `DiningCalendarDaysWithoutList`; reglas puras `planAttendanceSave` (valida cambios y quitados frente a los alumnos de la clase y las filas existentes, con los códigos de campo) y `daysWithoutList(calendar, listDates, today)`; puerto `DiningAttendanceRepository`.
- **Aplicación** (`application/dining/`): `GetDiningToday`, `GetDiningAttendance`, `SaveDiningAttendance` (con el parser `saveAttendanceRequest` y la regla del `MEMBER`), y cambios en `ReplaceDiningClosedDays`, `UpdateDiningCalendar`, `ArchiveDiningCalendar` (cuerpo `archiveRequest`) y `GetDiningCalendar`. Las reglas que dependen de listas se vuelven a comprobar en el repositorio bajo el bloqueo; el caso de uso solo valida el cuerpo.
- **Infraestructura:** `PrismaDiningAttendanceRepository` (transacción del punto 4, `$queryRaw` para el `FOR SHARE` y los `ON CONFLICT`); `PrismaDiningCalendarRepository` consulta las listas del calendario dentro de sus transacciones (`firstListDate`, `lastListDate`, fechas con lista) y lanza errores de validación con las posiciones.
- **Presentación:** `diningTodayRouter` (`/api/dining/today`) y `diningAttendanceRouter` (`/api/dining/attendance`), solo con `requireAuthentication`; parseo de `classId` (no UUID → `404`) y `date` (`400`); la regla del `MEMBER` es del caso de uso, que recibe el rol de la identidad.
- **Alumnos:** `studentFields`/parsers ignoran `scholarship` y `foodType` sin comedor; `PrismaStudentRepository.update` los conserva cuando `cafeteria` es falso (no los escribe); la migración retira `students_cafeteria_check`.

### 6. «Hoy» fijo para el E2E

El E2E necesita un día de comedor «hoy» aunque se ejecute en fin de semana. `config.ts` acepta `BUSINESS_DATE_OVERRIDE=AAAA-MM-DD` solo si `NODE_ENV` no es `production` (en producción la configuración falla al arrancar) y `composeApp` crea entonces un `Clock` fijo en ese día. `scripts/e2e.mjs` lo fija en el día laborable más reciente hasta hoy en Madrid (hoy mismo de lunes a viernes) y los E2E leen la fecha de `GET /api/dining/today`, nunca la del navegador, para todo lo que depende del día de la asistencia.

Alternativa descartada: `cy.clock` en el navegador, que no cambia el reloj del backend.

### 7. Frontend

- **Rutas:** `/comedor/asistencia/:classId` con `?fecha=` (los dos roles; el `MEMBER` que llega con otra fecha recibe el `403` y su mensaje). `DiningPage` gana la sección `DiningAttendanceSection` para los dos roles.
- **Servicio** `diningAttendanceService` (nunca lanza, un resultado por caso) y utilidad `attendanceDiff(loaded, marked, removed)` que produce el cuerpo del `PUT`.
- **Router de datos para el aviso de salida:** `main.tsx` pasa de `BrowserRouter` a `createBrowserRouter` con una sola ruta comodín que pinta `<App />` (las `<Routes>` de `App` no cambian), para poder usar `useBlocker`. Un hook `useUnsavedChangesPrompt(dirty)` combina `useBlocker` (enlaces y «Atrás», con el diálogo de la spec) y `beforeunload`. Los tests de componentes que no lo usan siguen con `MemoryRouter`; los del panel usan `createMemoryRouter`.
- **Alumnos:** `StudentForm` sigue sin enviar beca ni tipo de comida con «No», pero la edición precarga los guardados aunque el alumno no tenga comedor; el listado muestra la beca solo con comedor.
- **Calendario:** `DiningCalendarPage` traduce `NOT_ALLOWED` de días y de periodo, y `ArchiveDiningCalendarModal` lista `daysWithoutList`.

## Risks / Trade-offs

- [Integridad sin claves ajenas a alumnos y clases] → solo `PrismaDiningAttendanceRepository` escribe filas, siempre tras comprobar en la transacción que el alumno es de la clase del colegio; tests de integración de esas comprobaciones.
- [`BUSINESS_DATE_OVERRIDE` usado por error en producción] → la configuración rechaza la variable con `NODE_ENV=production` (test de `config`), y no se añade a la Lambda ni a SSM.
- [El E2E de fin de semana con el «hoy» del viernes y el periodo propuesto con la fecha del navegador] → el E2E del calendario no depende del día de la asistencia; el de la asistencia crea su calendario por la API con un periodo que contiene la fecha de `/today`.
- [Pasar a `createBrowserRouter`] → cambio de una línea en `main.tsx` sin lógica; el E2E completo comprueba que todas las rutas siguen igual.
- [`FOR SHARE` en cada guardado de lista] → bloqueo compartido de una sola fila; no bloquea a otros guardados y la escritura del calendario es rara.
- [Paneles de días pasados con alumnos borrados] → no se muestran (no hay nombre), pero sus filas siguen; el `ADMIN` no puede corregirlas. Aceptado: el criterio 14 solo pide conservarlas.
- [`daysWithoutList` largo en un calendario con muchos días sin lista] → el diálogo muestra como mucho 10 fechas y «y N más».

## Migration Plan

1. Migración aditiva `add_dining_attendance` (dos tablas, `CHECK` e índices) que además ejecuta `ALTER TABLE students DROP CONSTRAINT students_cafeteria_check`. No borra datos; los alumnos actuales cumplen la regla nueva.
2. Despliegue normal: `deploy.yml` aplica la migración antes de publicar la Lambda.
3. Vuelta atrás: la migración inversa borra las dos tablas y vuelve a crear el `CHECK` solo si ningún alumno sin comedor conserva beca o tipo de comida (si no, hay que limpiarlos antes). No se prevé.

## Open Questions

- Quién puede consultar el registro de autoría (criterio 17): queda para una historia futura; el modelo ya lo guarda.
