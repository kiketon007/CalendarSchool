# dining-attendance Specification

## Purpose
Define las listas de asistencia diaria del comedor (US-COMEDOR-2): el estado de un día frente al calendario vigente, el estado de hoy sin exponer el calendario, el panel y el guardado por cambios de la lista de una clase, los permisos por rol y por día (un `MEMBER` solo el día en curso, un `ADMIN` también días pasados), los alumnos sin comedor añadidos, el historial que se conserva y el registro de autoría, la sección «Pasar lista» y el panel de `/comedor`, el aviso de cambios sin guardar y su E2E. Origen: cambio `us-comedor-asistencia`.
## Requirements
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

### Requirement: Estado de un día para pasar lista
El dominio MUST calcular el estado de una fecha D frente al calendario vigente del colegio y a hoy en hora de Madrid (puerto `Clock`), en este orden: `NO_ACTIVE_CALENDAR` si el colegio no tiene calendario vigente; `OUTSIDE_PERIOD` si D queda fuera de su periodo; `FUTURE` si D es posterior a hoy; `WEEKEND` si D es sábado o domingo; `CLOSED` si D está marcado sin comedor; y `OPEN` en otro caso. Solo un día `OPEN` admite lista. Los días de un calendario archivado no son de ningún calendario vigente, así que nunca están `OPEN`.

#### Scenario: Estados
- **GIVEN** un calendario vigente del 1 de septiembre de 2026 al 30 de junio de 2027 con el 12 de octubre sin comedor y hoy es martes 10 de noviembre de 2026
- **WHEN** se calcula el estado del 10 de noviembre, el 11 de noviembre, el sábado 7 de noviembre, el 12 de octubre y el 15 de julio de 2027
- **THEN** son `OPEN`, `FUTURE`, `WEEKEND`, `CLOSED` y `OUTSIDE_PERIOD`

#### Scenario: Calendario archivado
- **GIVEN** que el único calendario del colegio, «2025-2026», está archivado
- **WHEN** se calcula el estado de cualquiera de sus días
- **THEN** es `NO_ACTIVE_CALENDAR`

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

### Requirement: Panel de asistencia de una clase
`GET /api/dining/attendance/classes/{classId}/days/{date}` MUST responder `200` con `{ attendance }`: `date`, `status` (el estado del día), `class` (`id`, `name`) y `course` (`id`, `name`), `listSaved` (si la lista existe) y `savedAt` (su `updated_at`, o `null`), `students` y `addableStudents`. Si el día no está `OPEN`, `students` y `addableStudents` MUST ir vacíos. Si está `OPEN`:
- `students` MUST contener los alumnos que hoy están en la clase con `cafeteria = true` más los que ya tienen fila en la lista de ese día (aunque hoy estén en otra clase o sin comedor), sin los alumnos borrados; cada uno con `id`, `firstName`, `lastName`, `mealType` (el tipo de comida de su ficha, `{ id, name, color }`, o `null` si no tiene; también si no tiene comedor), `attended` (falso si no tiene fila) y `added`, ordenados por apellidos y nombre con la comparación del castellano. MUST NOT incluir la beca (`scholarship`), `foodType` ni `observations` (US-COMEDOR-9).
- `addableStudents` MUST contener los alumnos que hoy están en la clase con `cafeteria = false` y no están en `students`, con `id`, `firstName`, `lastName` y `mealType` (igual que en `students`), en el mismo orden.

El tipo de comida MUST ser el actual del catálogo (su nombre y su color de hoy) y leerse en las mismas consultas del panel, sin una por alumno. Un alumno con comedor y sin clase MUST NOT aparecer en ningún panel.

#### Scenario: Doce de veinticinco
- **GIVEN** que hoy es día de comedor y «1º A» tiene 25 alumnos, 12 con comedor, de los que 3 tienen beca y 2 tienen el tipo «Sin gluten»
- **WHEN** se abre el panel de hoy
- **THEN** `students` son esos 12 por orden alfabético, ninguno con `attended`, 2 con `mealType` «Sin gluten» y su color, el resto con `mealType: null`, ninguno con `scholarship`, y `addableStudents` son los otros 13

#### Scenario: Alumno sin comedor con tipo de comida
- **GIVEN** que Pablo no tiene comedor y conserva el tipo «Vegetariana»
- **WHEN** se abre el panel de su clase un día de comedor
- **THEN** Pablo está en `addableStudents` con `mealType` «Vegetariana»
- **AND** si se añade y se guarda, aparece en `students` con `added: true` y el mismo `mealType`

#### Scenario: Color cambiado en el catálogo
- **GIVEN** que Marcos tiene «Sin gluten» y el `ADMIN` cambia su color a naranja
- **WHEN** se abre el panel
- **THEN** Marcos tiene `mealType.color: "orange"`

#### Scenario: Clase sin alumnos de comedor
- **GIVEN** una clase sin ningún alumno con comedor
- **WHEN** se abre su panel de un día de comedor
- **THEN** la respuesta es `200` con `students` vacío

#### Scenario: Día sin comedor
- **WHEN** se abre el panel de un sábado
- **THEN** la respuesta es `200` con `status: "WEEKEND"` y `students` vacío

### Requirement: Guardar la lista del día
`PUT /api/dining/attendance/classes/{classId}/days/{date}` con `{ changes?: [{ studentId, attended, mealTypeId? }], removals?: [studentId] }` MUST:
- crear la lista de la clase y el día si no existe, también sin ningún cambio (lista con 0 asistentes);
- aplicar cada cambio como una fila por alumno, creándola o actualizándola, sin tocar a los alumnos que no vienen en el cuerpo;
- responder `200` con el panel (`{ attendance }`) y `Cache-Control: no-store`.

El cliente MUST enviar solo los alumnos que el usuario ha cambiado, de modo que dos guardados simultáneos de alumnos distintos se suman (US-COMEDOR-2, criterio 3). Reglas del cuerpo, cada error en `400 VALIDATION_ERROR` sin guardar nada:
- `changes` y `removals`: listas de como mucho 200 elementos (`OUT_OF_RANGE`); `studentId` con formato UUID (`INVALID_FORMAT`); `attended` booleano obligatorio (`REQUIRED`, `INVALID_FORMAT`); un alumno repetido en el cuerpo da `DUPLICATE`.
- `changes[<i>].mealTypeId` es opcional. Si viene, MUST ser un UUID; si es `null` o no es un UUID, `INVALID_FORMAT`.
- Cada `changes[<i>].studentId` MUST ser un alumno del colegio que hoy está en la clase (con o sin comedor) o que ya tiene fila en la lista; si no, `NOT_FOUND`.
- Una fila nueva MUST guardar `added: true` si el alumno no tiene comedor; una fila existente conserva su `added`.
- Un `changes[<i>].mealTypeId` solo se admite si la fila del alumno queda `added: true` tras el guardado, nueva o ya existente. Si no (por ejemplo, un alumno con comedor), el error es `NOT_ALLOWED` en `changes[<i>].mealTypeId`. Además, MUST ser un tipo de comida del colegio; si no existe o es de otro colegio, `NOT_FOUND` en `changes[<i>].mealTypeId`.
- Un `mealTypeId` admitido MUST guardarse como tipo de comida en la ficha del alumno (US-COMEDOR-19), en la misma transacción que la lista, sin cambiar su `cafeteria`. El panel de la respuesta lo muestra ya con el tipo nuevo.
- Cada `removals[<i>]` MUST ser un alumno con fila `added: true` en la lista, que se borra; si no, `NOT_ALLOWED`.

El estado del día MUST comprobarse dentro de la transacción, con el calendario vigente bloqueado en modo compartido, y si no está `OPEN` MUST responder `409 DINING_DAY_NOT_OPEN` sin guardar nada. `DINING_ATTENDANCE_SAVED` MUST añadir el recuento `meal_types_changed`, sin identificadores ni nombres de tipos ni de alumnos.

#### Scenario: Guardar diez de doce
- **GIVEN** el panel de hoy de «1º A» con 12 alumnos y sin lista
- **WHEN** se guardan 10 cambios con `attended: true`
- **THEN** la lista queda creada con 10 asistentes y `listSaved: true`

#### Scenario: Lista sin asistentes
- **WHEN** se guarda la lista de hoy sin cambios
- **THEN** la lista queda creada con 0 asistentes y el panel dice `listSaved: true`

#### Scenario: Volver a guardar
- **GIVEN** la lista de hoy con Ana como asistente
- **WHEN** se guarda `{ changes: [{ studentId: <Ana>, attended: false }] }`
- **THEN** Ana deja de ser asistente y la lista tiene una sola fila de Ana

#### Scenario: Dos usuarios a la vez
- **GIVEN** dos usuarios con el panel de hoy de «1º A» abierto
- **WHEN** el primero guarda a Ana como asistente y el segundo, a la vez, a Luis
- **THEN** Ana y Luis constan como asistentes en una sola lista

#### Scenario: Alumno de otra clase
- **WHEN** se guarda un cambio de un alumno que está en «1º B» y no tiene fila en la lista de «1º A»
- **THEN** la respuesta es `400` con `NOT_FOUND` en `changes[0].studentId` y no se guarda nada

#### Scenario: Día que no admite lista
- **WHEN** se guarda la lista de un sábado, de un día sin comedor, de mañana o de un colegio sin calendario vigente
- **THEN** la respuesta es `409 DINING_DAY_NOT_OPEN` y no se crea ninguna lista

#### Scenario: Añadir con un tipo de comida
- **GIVEN** Pablo, sin comedor y con «Normal», en «1º A»
- **WHEN** se guarda `{ changes: [{ studentId: <Pablo>, attended: true, mealTypeId: <Vegetariana> }] }`
- **THEN** Pablo aparece en `students` con `added: true` y `mealType` «Vegetariana», y su ficha tiene «Vegetariana» con `cafeteria: false`

#### Scenario: Tipo para un alumno con comedor
- **GIVEN** Ana, con comedor, en «1º A»
- **WHEN** se guarda un cambio de Ana con un `mealTypeId`
- **THEN** la respuesta es `400` con `NOT_ALLOWED` en `changes[0].mealTypeId` y no se guarda nada

#### Scenario: Tipo de otro colegio
- **WHEN** se añade a Pablo con el `mealTypeId` de un tipo de otro colegio
- **THEN** la respuesta es `400` con `NOT_FOUND` en `changes[0].mealTypeId`, no se crea la fila y su ficha no cambia

#### Scenario: El tipo no se guarda si falla la lista
- **WHEN** se añade a Pablo con un `mealTypeId` válido un día que no está `OPEN`
- **THEN** la respuesta es `409 DINING_DAY_NOT_OPEN` y la ficha de Pablo conserva su tipo

### Requirement: Alumnos añadidos a la lista
Se MUST poder añadir a la lista de un día un alumno de la misma clase sin comedor (`addableStudents`), que consta con `added: true`, cuenta como asistente si `attended` es cierto y no cambia su ficha (`cafeteria` sigue siendo `false`). No se puede añadir dos veces (la fila es única) y se puede quitar con `removals` (US-COMEDOR-2, criterio 9).

#### Scenario: Añadir y marcar
- **GIVEN** «1º A» con Pablo sin comedor
- **WHEN** se guarda `{ changes: [{ studentId: <Pablo>, attended: true }] }`
- **THEN** Pablo aparece en `students` con `added: true` y `attended: true`, ya no en `addableStudents`, y su ficha sigue con `cafeteria: false`

#### Scenario: Quitar un añadido
- **GIVEN** Pablo añadido a la lista de hoy
- **WHEN** se guarda `{ removals: [<Pablo>] }`
- **THEN** Pablo vuelve a `addableStudents` y su fila desaparece

#### Scenario: Quitar a un alumno de comedor
- **WHEN** se guarda `removals` con un alumno de comedor de la lista
- **THEN** la respuesta es `400` con `NOT_ALLOWED` en `removals[0]`

### Requirement: Quién puede pasar lista y qué días
Las tres operaciones de la asistencia MUST exigir sesión y admitir los dos roles. Un `MEMBER` MUST poder leer y guardar solo la lista del día de hoy en hora de Madrid: para otra fecha MUST responder `403 FORBIDDEN` antes de validar el cuerpo, también si abrió el panel antes de medianoche y guarda después (US-COMEDOR-2, criterios 8 y 10). Un `ADMIN` MUST poder leer cualquier día y guardar la de hoy o la de un día pasado `OPEN` del calendario vigente, como corrección o creación tardía; con el panel de un día pasado ve, además de los alumnos con comedor de ahora, los que tienen asistencia registrada ese día. Nadie MUST poder guardar la lista de un día futuro ni de un calendario archivado (`409 DINING_DAY_NOT_OPEN`).

#### Scenario: Miembro después de medianoche
- **GIVEN** un `MEMBER` que abrió el panel del lunes a las 23:58 y son las 00:02 del martes en Madrid
- **WHEN** guarda la lista del lunes
- **THEN** la respuesta es `403` y no se guarda nada
- **AND** un `ADMIN` con el mismo cuerpo recibe `200`

#### Scenario: Corregir un día pasado
- **GIVEN** que el 3 de noviembre fue día de comedor y no se pasó lista en «1º A»
- **WHEN** un `ADMIN` guarda la lista del 3 de noviembre
- **THEN** la lista queda creada para ese día

#### Scenario: Miembro y día pasado
- **WHEN** un `MEMBER` abre el panel del 3 de noviembre
- **THEN** la respuesta es `403`

### Requirement: Sesión y aislamiento de la asistencia
Sin sesión válida, las operaciones MUST responder `401`. El colegio MUST salir de la identidad: una clase de otro colegio, inexistente o con un `classId` que no es UUID MUST responder `404 NOT_FOUND` sin revelar si existe y sin modificar nada. Una `date` que no es una fecha real `AAAA-MM-DD` MUST responder `400` con `INVALID_FORMAT` en `date`.

#### Scenario: Clase de otro colegio
- **GIVEN** una clase de otro colegio
- **WHEN** un `ADMIN` abre o guarda su panel
- **THEN** la respuesta es `404` y nada cambia

#### Scenario: Fecha no válida
- **WHEN** se pide el panel con la fecha `2026-02-30`
- **THEN** la respuesta es `400` con `INVALID_FORMAT` en `date`

### Requirement: Historial de asistencia que se conserva
Cada lista MUST guardar la clase del día en que se pasó y cada fila el identificador del alumno, de modo que un cambio de clase, la baja del comedor o el borrado del alumno no cambian las asistencias ya registradas ni en qué clase cuentan (US-COMEDOR-2, criterios 12 a 14). Borrar un alumno MUST NOT borrar sus filas; los paneles MUST NOT mostrarlo, pero sus filas siguen contando.

#### Scenario: Cambio de clase
- **GIVEN** que Ana asistió el lunes desde «1º A» y el martes pasa a «1º B»
- **WHEN** se consulta la lista del lunes de «1º A»
- **THEN** Ana sigue en ella como asistente, y la del martes de «1º B» la muestra si tiene comedor

#### Scenario: Baja del comedor
- **GIVEN** que Ana asistió el lunes y el martes se le quita el comedor
- **WHEN** se abre el panel del martes de su clase
- **THEN** Ana no aparece en `students` sino en `addableStudents`, y su asistencia del lunes sigue igual

### Requirement: Registro de quién pasa lista
Cada guardado MUST registrar quién y cuándo: `created_by` y `created_at` al crear la lista, `updated_by` y `updated_at` de la lista en cada guardado, y `updated_by` y `updated_at` de cada fila escrita (US-COMEDOR-2, criterio 17). La API MUST NOT exponer quién guardó, salvo `savedAt`: quién puede consultarlo queda para otra historia.

#### Scenario: Corrección de otro usuario
- **GIVEN** la lista de hoy creada por un `MEMBER`
- **WHEN** un `ADMIN` cambia una asistencia
- **THEN** la lista conserva `created_by` del `MEMBER`, tiene `updated_by` del `ADMIN` y solo la fila cambiada tiene `updated_by` del `ADMIN`

### Requirement: Eventos de la asistencia sin datos personales
Un guardado MUST registrar `DINING_ATTENDANCE_SAVED` con `school_id`, `actor_id`, `class_id`, `date`, `list_created`, `changed` (número de cambios) y `removed` (número de quitados). Ningún evento ni log MUST contener nombres, apellidos, tipo de comida ni observaciones de los alumnos (US-COMEDOR-2, criterio 19).

#### Scenario: Evento del guardado
- **WHEN** un usuario guarda 10 cambios en una lista nueva
- **THEN** se registra `DINING_ATTENDANCE_SAVED` con `list_created: true`, `changed: 10` y `removed: 0`, sin ningún nombre

### Requirement: Contrato de la asistencia en OpenAPI
`docs/api-spec.yml` MUST documentar `GET /api/dining/today` (`getDiningToday`), `GET /api/dining/attendance/classes/{classId}/days/{date}` (`getDiningAttendance`) y `PUT` del mismo camino (`saveDiningAttendance`), con seguridad Bearer, `Cache-Control: no-store` y los esquemas `DiningDayStatus` (enum de los seis estados), `DiningToday`, `DiningAttendance`, `DiningAttendanceStudent`, `DiningAddableStudent` y `SaveDiningAttendanceRequest`. `GET` MUST declarar `200`, `400`, `401`, `403`, `404`, `500` y `503`; `PUT`, además `409`. Los tipos del frontend MUST regenerarse desde el contrato.

#### Scenario: Contrato al día
- **WHEN** se ejecuta `npm run api:types:check -w frontend`
- **THEN** los tipos generados coinciden con el contrato y contienen las tres operaciones

### Requirement: Sección «Pasar lista»
`/comedor` MUST mostrar a los dos roles una sección «Pasar lista» que pide una vez (también con `StrictMode`) el estado de hoy y los cursos con sus clases (`GET /api/courses`), con «Reintentar» si falla. MUST decir «Hoy, {fecha}, hay comedor» o «Hoy no hay comedor: {motivo}» (fin de semana; día sin comedor; fuera del periodo del calendario; no hay calendario del comedor vigente), y un día de comedor, «Hoy han comido {n} alumnos» con el total de `attendees`. MUST ofrecer un desplegable «Clase» con las clases agrupadas por curso y el botón «Pasar lista», que lleva a `/comedor/asistencia/:classId`. Al cargar, si el usuario de la sesión tiene clase por defecto (`defaultClassId`) y está entre las clases cargadas, el desplegable MUST mostrarla ya elegida, para los dos roles y aunque hoy no haya comedor; si no tiene, o la clase ya no está, MUST mostrar «Elige una clase». La sección MUST NOT pasar lista ni navegar por sí sola, y una clase elegida a mano MUST NOT guardarse: al volver a abrir `/comedor` se preselecciona otra vez la clase por defecto. Sin clases MUST decir que no hay clases y, al `ADMIN`, enlazar a «Cursos».

#### Scenario: Miembro un día de comedor
- **GIVEN** un `MEMBER`, hoy es día de comedor y llevan 18 asistentes
- **WHEN** abre `/comedor`, elige «1º Primaria · A» y pulsa «Pasar lista»
- **THEN** ve «Hoy, … hay comedor», «Hoy han comido 18 alumnos» y llega a `/comedor/asistencia/<id de A>`

#### Scenario: Fin de semana
- **GIVEN** que hoy es sábado
- **WHEN** un usuario abre `/comedor`
- **THEN** ve «Hoy no hay comedor: es fin de semana» y ningún total

#### Scenario: Clase por defecto preseleccionada
- **GIVEN** un `MEMBER` con «1º Primaria · A» por defecto y hoy es día de comedor
- **WHEN** abre `/comedor`
- **THEN** el desplegable «Clase» tiene «A» elegida en el grupo «1º Primaria» y sigue en `/comedor`
- **AND** al pulsar «Pasar lista» llega a `/comedor/asistencia/<id de A>`

#### Scenario: Otra clase elegida a mano
- **GIVEN** un usuario con «A» por defecto que elige «B» y pasa lista
- **WHEN** vuelve a abrir `/comedor`
- **THEN** el desplegable tiene «A» elegida

#### Scenario: Sin clase por defecto
- **GIVEN** un usuario sin clase por defecto
- **WHEN** abre `/comedor`
- **THEN** el desplegable muestra «Elige una clase»

#### Scenario: Clase borrada con la sesión abierta
- **GIVEN** una sesión cuyo `defaultClassId` es de una clase que ya se ha borrado
- **WHEN** el usuario abre `/comedor`
- **THEN** el desplegable muestra «Elige una clase», sin error

#### Scenario: Administrador con clase por defecto
- **GIVEN** un `ADMIN` con «A» por defecto
- **WHEN** abre `/comedor`
- **THEN** ve «A» elegida, igual que un `MEMBER`

#### Scenario: Día sin comedor
- **GIVEN** un `MEMBER` con «A» por defecto y hoy es sábado
- **WHEN** abre `/comedor`
- **THEN** «A» está elegida y «Pasar lista» sigue deshabilitado como cualquier día sin comedor

### Requirement: Panel de asistencia en la interfaz
`/comedor/asistencia/:classId` (los dos roles) MUST pedir el panel de hoy, o el de `?fecha=AAAA-MM-DD` si la trae, una vez (también con `StrictMode`), con «Reintentar» y la vista «no existe» ante un `404`. Un `ADMIN` MUST tener además un campo «Día» (como mucho hoy) que cambia `?fecha`; un `403` MUST decir «Solo puedes pasar lista del día de hoy». MUST mostrar el curso, la clase y la fecha y:
- si el día no está `OPEN`, el motivo («No se puede pasar lista: …», también «es un día futuro») y ninguna lista;
- si está `OPEN`, si la lista ya está guardada («Lista guardada a las {hora}») o «Todavía no se ha pasado lista»; una casilla por alumno con su nombre como etiqueta y, junto al nombre, si tiene tipo de comida, un chip con el nombre del tipo sobre el fondo de su color (sin chip ni texto vacío si no lo tiene); ningún alumno MUST mostrar la beca (ni fondo, ni icono, ni el texto «Beca»), que sigue en la ficha del alumno; los añadidos con el texto «Añadido» y un botón «Quitar», además de su chip; el recuento «{n} de {total} asistentes»; «Marcar a todos», que marca a todos los mostrados; «Añadir un alumno de la clase», con los `addableStudents` en un desplegable, que lo añade marcado y con su chip; y «Guardar la lista»;
- sin alumnos de comedor, «Esta clase no tiene alumnos que coman en el comedor», con la opción de añadir y de guardar la lista vacía.

Los dos roles MUST ver el tipo de comida de la misma forma. «Guardar la lista» MUST enviar solo los alumnos cambiados respecto a lo cargado y los quitados, estar deshabilitado mientras se envía (con una guarda síncrona contra el doble envío) y, con el `200`, sustituir el panel por la respuesta y avisar «Lista guardada». Un `409 DINING_DAY_NOT_OPEN` MUST volver a pedir el panel y explicar el motivo; un fallo de red o del servidor MUST mostrar un `role="alert"` y conservar las marcas.

#### Scenario: Marcar a todos y desmarcar uno
- **GIVEN** el panel de hoy con 12 alumnos sin marcar
- **WHEN** el usuario pulsa «Marcar a todos», desmarca a Luis y guarda
- **THEN** se envían 11 cambios con `attended: true` y el panel dice «11 de 12 asistentes» y «Lista guardada»

#### Scenario: Sin beca en la lista
- **GIVEN** que Lucía tiene beca de comedor
- **WHEN** se muestra el panel de su clase
- **THEN** Lucía sigue en la lista y su fila no tiene fondo de beca, ni icono, ni el texto «Beca»

#### Scenario: Tipo de comida con su color
- **GIVEN** que Marcos tiene el tipo «Sin gluten», de color naranja
- **WHEN** se muestra el panel
- **THEN** junto a su nombre aparece «Sin gluten» sobre el fondo naranja de la paleta

#### Scenario: Sin tipo de comida
- **GIVEN** un alumno sin tipo de comida
- **WHEN** se muestra el panel
- **THEN** su fila solo tiene la casilla con su nombre, sin chip

#### Scenario: Alumno añadido con tipo de comida
- **GIVEN** que Pablo, sin comedor y con «Vegetariana», está en «Añadir un alumno de la clase»
- **WHEN** el usuario lo añade
- **THEN** su fila muestra el chip «Vegetariana», «Añadido» y «Quitar», antes y después de guardar

#### Scenario: Tipo de comida accesible
- **GIVEN** que Marcos tiene «Sin gluten»
- **WHEN** un lector de pantalla llega a su casilla
- **THEN** anuncia «Marcos …» como etiqueta y «Sin gluten» como descripción (`aria-describedby`), y el tipo se distingue por su texto, no solo por el color

#### Scenario: Fallo al guardar
- **GIVEN** que el `PUT` falla por la red
- **WHEN** el usuario pulsa «Guardar la lista»
- **THEN** ve el aviso de error, las marcas siguen y el botón vuelve a estar disponible

### Requirement: Aviso de cambios sin guardar
Mientras el panel tenga cambios sin guardar, salir a otra página de la aplicación (por un enlace o con «Atrás») MUST pedir confirmación en un diálogo («Tienes cambios sin guardar en la lista. ¿Salir sin guardar?», con el foco inicial en «Seguir en la lista»), y recargar o cerrar la pestaña MUST activar el aviso del navegador. Sin cambios, o tras guardar, MUST NOT avisar.

#### Scenario: Salir con cambios
- **GIVEN** el panel con una marca sin guardar
- **WHEN** el usuario pulsa «Cursos» en la barra lateral
- **THEN** ve el diálogo; con «Seguir en la lista» sigue en el panel con la marca, y con «Salir sin guardar» llega a `/cursos`

### Requirement: Accesibilidad, responsive e i18n de la asistencia
La sección y el panel MUST cumplir WCAG 2.1 AA (sin violaciones de `axe`), funcionar a 360 px sin desplazamiento horizontal con casillas de al menos 44 px de alto, también con nombres y tipos de comida largos, y tener todos sus textos en `es.json` y `en.json` (`dining.attendance.*`). El chip del tipo de comida MUST tener contraste AA entre su texto y su fondo, y ni el tipo de comida ni «Añadido» MUST depender solo del color. El recuento MUST anunciarse en un `role="status"`.

#### Scenario: Panel a 360 px
- **GIVEN** un viewport de 360 px, una clase con nombres largos y un alumno con un tipo de comida de 100 caracteres
- **WHEN** se abre el panel
- **THEN** la página no se desplaza en horizontal y cada casilla mide al menos 44 px de alto

### Requirement: Asistencia del comedor de extremo a extremo
Los tests E2E MUST cubrir: un `MEMBER` ve el estado de hoy en `/comedor`, pasa lista de una clase (marcar a todos, desmarcar uno, guardar) y al volver la ve guardada; la lista vacía; añadir y quitar un alumno sin comedor; el aviso de cambios sin guardar al salir; un `ADMIN` corrige la lista de un día pasado; marcar sin comedor un día con lista y acortar el periodo por debajo de una lista se rechazan; archivar con días sin lista exige confirmar; la baja del comedor conserva la beca; el panel muestra el chip del tipo de comida (también en un alumno añadido) y ninguna marca de beca, igual para un `MEMBER` que para un `ADMIN`; y el panel a 360 px.

#### Scenario: Recorrido del miembro
- **GIVEN** un calendario vigente con hoy como día de comedor y una clase con 3 alumnos de comedor
- **WHEN** un `MEMBER` pasa lista con «Marcar a todos», desmarca a uno y guarda
- **THEN** al recargar el panel ve «2 de 3 asistentes» y «Lista guardada»

#### Scenario: Tipo de comida en la lista
- **GIVEN** una clase con un alumno con beca y «Sin gluten», otro sin tipo y uno sin comedor con «Vegetariana»
- **WHEN** un `MEMBER` abre el panel y añade al tercero
- **THEN** ve los chips «Sin gluten» y «Vegetariana», ninguno en el segundo y ninguna marca «Beca»

### Requirement: Nombre de la clase y del curso del día
Al crear una lista, el repositorio MUST guardar en `class_name` y `course_name` el nombre que la clase y su curso tienen en ese momento, dentro de la misma transacción. Los guardados posteriores de esa lista MUST NOT cambiarlos, aunque la clase o el curso se hayan renombrado. El panel de asistencia sigue mostrando el nombre actual de la clase; los nombres guardados son los del informe.

#### Scenario: Clase renombrada después de pasar lista
- **GIVEN** la lista del lunes de «1º Primaria · A»
- **WHEN** la clase se renombra a «A1» y un `ADMIN` corrige después la lista del lunes
- **THEN** la lista conserva `class_name` «A» y `course_name` «1º Primaria»

### Requirement: Revisar el tipo de comida al añadir un alumno
En `/comedor/asistencia/:classId` (los dos roles, también un `ADMIN` en un día pasado), al añadir un alumno con «Añadir un alumno de la clase», el panel MUST pedir los tipos de comida (`GET /api/meal-types`, una sola vez por página) para conocer el predeterminado y ofrecer el desplegable (US-COMEDOR-19):
- **Tiene el tipo predeterminado:** si el `mealType` del alumno es el tipo con `isDefault: true`, su fila MUST mostrar, además de su chip, «{Nombre} tiene el tipo predeterminado «{tipo}». ¿Quieres cambiarlo?», con los botones «Cambiar» y «Mantener» (nombres accesibles «Cambiar el tipo de comida de {Nombre Apellidos}» y «Mantener el tipo de comida de {Nombre Apellidos}»), anunciada en un `role="status"`. «Mantener» MUST quitar la pregunta sin cambiar nada. «Cambiar» MUST sustituir la pregunta por un desplegable «Tipo de comida de {Nombre Apellidos}» con los tipos del colegio, en el orden del servidor y con el actual elegido, sin la opción «Sin tipo de comida».
- **No tiene tipo:** su fila MUST mostrar directamente el desplegable, con la opción «Sin tipo de comida» seguida de los tipos y el predeterminado elegido, si lo hay.
- **Tiene otro tipo, o el colegio no tiene predeterminado:** MUST NOT mostrarse ninguna pregunta ni desplegable, como hasta ahora (US-COMEDOR-9).

En los dos primeros casos:
- El chip de la fila MUST reflejar el tipo elegido en el desplegable, y ninguno con «Sin tipo de comida».
- Al «Guardar la lista», el cambio del alumno añadido MUST llevar `mealTypeId` solo si el tipo elegido es distinto del de su ficha.
- La pregunta no bloquea: guardar sin responder envía al alumno sin `mealTypeId`.
- Quitar al alumno antes de guardar MUST descartar su elección.

La pregunta y el desplegable MUST aparecer solo para los alumnos añadidos en esta sesión de la página: tras guardar (el panel se sustituye por la respuesta) o al reabrir una lista guardada, no se muestran. Si los tipos no cargan, la fila MUST mostrar «No se pudieron cargar los tipos de comida.» con «Reintentar», el alumno queda añadido con su tipo actual y se puede guardar. Los botones y el desplegable MUST medir al menos 44 px de alto y, a 360 px, la página MUST NOT desplazarse en horizontal, también con nombres y tipos largos. Los textos MUST salir de i18n, sin violaciones de `axe`.

#### Scenario: Pregunta por el predeterminado
- **GIVEN** «Normal» predeterminado y Pablo, sin comedor y con «Normal», en «Añadir un alumno de la clase»
- **WHEN** el usuario lo añade
- **THEN** su fila muestra el chip «Normal», «Añadido», «Quitar» y la pregunta con «Cambiar» y «Mantener»

#### Scenario: Mantener
- **GIVEN** la pregunta de Pablo visible
- **WHEN** el usuario pulsa «Mantener» y guarda
- **THEN** la pregunta desaparece y el `PUT` lleva el cambio de Pablo sin `mealTypeId`

#### Scenario: Cambiar
- **GIVEN** la pregunta de Pablo visible
- **WHEN** el usuario pulsa «Cambiar», elige «Vegetariana» y guarda
- **THEN** el chip pasa a «Vegetariana», el `PUT` lleva `mealTypeId` de «Vegetariana» y, tras el `200`, Pablo sigue con el chip «Vegetariana» y sin pregunta

#### Scenario: Sin tipo, con el predeterminado propuesto
- **GIVEN** «Normal» predeterminado y Luis, sin comedor y sin tipo
- **WHEN** el usuario lo añade y guarda sin tocar el desplegable
- **THEN** el desplegable mostraba «Normal» y el `PUT` lleva el `mealTypeId` de «Normal»

#### Scenario: Sin tipo y sin elegir ninguno
- **GIVEN** Luis, sin comedor y sin tipo
- **WHEN** el usuario lo añade, elige «Sin tipo de comida» y guarda
- **THEN** el `PUT` lleva el cambio de Luis sin `mealTypeId` y su fila no tiene chip

#### Scenario: Otro tipo, sin pregunta
- **GIVEN** «Normal» predeterminado y Lucía, sin comedor y con «Sin gluten»
- **WHEN** el usuario la añade
- **THEN** su fila muestra el chip «Sin gluten» sin pregunta ni desplegable

#### Scenario: Quitar antes de guardar
- **GIVEN** que el usuario cambió el tipo de Pablo a «Vegetariana»
- **WHEN** pulsa «Quitar» y guarda
- **THEN** el `PUT` no lleva ningún cambio de Pablo

#### Scenario: Tipos que no cargan
- **GIVEN** que `GET /api/meal-types` responde `503`
- **WHEN** el usuario añade a Luis, sin tipo
- **THEN** su fila muestra el aviso con «Reintentar» y, al guardar, el `PUT` lleva a Luis sin `mealTypeId`

### Requirement: Tipo de comida al añadir de extremo a extremo
El E2E de la asistencia MUST cubrir con Cypress, contra el build servido con `vite preview` y un backend real:
- con «Normal» predeterminado, se añade un alumno sin comedor con «Normal», se pulsa «Cambiar», se elige «Vegetariana», se guarda, y la fila y la ficha del alumno (`/alumnos/{id}/editar`) muestran «Vegetariana» con «¿Come en el comedor?: No»;
- se añade un alumno sin tipo y se guarda con el predeterminado propuesto;
- la ausencia de desplazamiento horizontal a 360 px con la pregunta visible.

#### Scenario: Recorrido del tipo al añadir
- **WHEN** se ejecuta la spec de la asistencia
- **THEN** el tipo cambiado o asignado al añadir queda en la lista y en la ficha del alumno

