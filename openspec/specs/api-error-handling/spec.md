# api-error-handling Specification

## Purpose
Define el formato de respuesta común de la API (`success`/`data`/`error`) y el comportamiento del manejo de errores transversal: rutas inexistentes, cuerpos rechazados por el parser, errores no controlados y timeout de petición, con códigos estables que el frontend traduce por i18n. También fija que las respuestas de `/api` no se cachean por defecto (`Cache-Control: no-store`) y que los fallos de conexión con la base de datos, incluido el error sin código de `pg` cuando el servidor corta la conexión, se responden como `503 DATABASE_UNAVAILABLE`. Origen: cambios `bootstrap-proyecto` (US00) y `cierre-sesion` (US03).
## Requirements
### Requirement: Formato de respuesta común de la API
Todas las respuestas de la API bajo `/api` MUST usar el formato común: éxito `{ "success": true, "data": { ... } }` y error `{ "success": false, "error": { "code": "...", "message": "...", "details": [ ... ] } }`, con `details` opcional. El `code` MUST ser un identificador en inglés y mayúsculas (`UPPER_SNAKE_CASE`) estable para que el frontend lo traduzca por i18n; el `message` MUST estar en castellano, dirigido a desarrolladores, y el frontend MUST NOT mostrarlo al usuario.

#### Scenario: Error con formato común
- **GIVEN** cualquier petición bajo `/api` que termina en error
- **WHEN** el backend responde
- **THEN** el cuerpo es JSON con `success: false` y un objeto `error` con `code` y `message`
- **AND** la cabecera `Content-Type` es `application/json`

### Requirement: Ruta desconocida bajo /api
Una petición a una ruta inexistente bajo `/api` MUST responder `404` con el código `NOT_FOUND` en JSON, nunca con la página HTML por defecto de Express.

#### Scenario: Ruta inexistente
- **WHEN** un cliente hace `GET /api/does-not-exist`
- **THEN** recibe `404` con `{ "success": false, "error": { "code": "NOT_FOUND", "message": "..." } }`

### Requirement: Cuerpo JSON mal formado
Una petición con un cuerpo JSON sintácticamente inválido MUST responder `400` con el código `INVALID_JSON`.

#### Scenario: JSON inválido
- **WHEN** un cliente envía una petición con `Content-Type: application/json` y el cuerpo `{"a":`
- **THEN** recibe `400` con el código `INVALID_JSON`

### Requirement: Cuerpo rechazado por su tamaño o su codificación
Una petición cuyo cuerpo supera el límite de tamaño del parser JSON (100 KB) MUST responder `413` con el código `PAYLOAD_TOO_LARGE`, y una cuyo `charset` o `Content-Encoding` no está soportado MUST responder `415` con el código `UNSUPPORTED_MEDIA_TYPE`. Son errores del cliente: MUST NOT tratarse como error no controlado (`500 INTERNAL_ERROR`) ni registrarse en el log con nivel `error`.

#### Scenario: Cuerpo demasiado grande
- **WHEN** un cliente envía una petición con `Content-Type: application/json` y un cuerpo de más de 100 KB
- **THEN** recibe `413` con `{ "success": false, "error": { "code": "PAYLOAD_TOO_LARGE", "message": "..." } }`
- **AND** el log no contiene ninguna entrada con nivel `error`

#### Scenario: Charset no soportado
- **WHEN** un cliente envía una petición con `Content-Type: application/json; charset=latin-9`
- **THEN** recibe `415` con el código `UNSUPPORTED_MEDIA_TYPE`
- **AND** el log no contiene ninguna entrada con nivel `error`

#### Scenario: Codificación de contenido no soportada
- **WHEN** un cliente envía una petición JSON con `Content-Encoding: compress-unknown`
- **THEN** recibe `415` con el código `UNSUPPORTED_MEDIA_TYPE`

### Requirement: Error no controlado
Un error no controlado durante el procesamiento de una petición MUST responder `500` con el código `INTERNAL_ERROR`, sin traza ni mensaje original en la respuesta; la traza MUST registrarse en el log.

#### Scenario: Excepción inesperada
- **GIVEN** un handler que lanza una excepción no controlada
- **WHEN** un cliente lo invoca
- **THEN** recibe `500` con el código `INTERNAL_ERROR`
- **AND** la respuesta no contiene la traza ni el mensaje de la excepción
- **AND** el log contiene la traza

### Requirement: Timeout de petición
Una petición que supere los 10 segundos MUST responder `503` con el código `REQUEST_TIMEOUT`. Si el handler original intenta responder después, el sistema MUST NOT enviar una segunda respuesta ni fallar por cabeceras ya enviadas.

#### Scenario: Petición lenta
- **GIVEN** un handler que tarda más de 10 segundos
- **WHEN** un cliente lo invoca
- **THEN** recibe `503` con el código `REQUEST_TIMEOUT` a los 10 segundos

#### Scenario: Respuesta tardía del handler
- **GIVEN** una petición que ya recibió `503` con `REQUEST_TIMEOUT`
- **WHEN** el handler original termina e intenta responder
- **THEN** no se envía una segunda respuesta y el proceso no registra un error de cabeceras ya enviadas

### Requirement: Contrato documentado en OpenAPI
`docs/api-spec.yml` MUST definir el formato de error como componente reutilizable `ErrorResponse` con los códigos `NOT_FOUND`, `INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `INTERNAL_ERROR`, `REQUEST_TIMEOUT`, `DATABASE_UNAVAILABLE`, `VALIDATION_ERROR`, `EMAIL_ALREADY_REGISTERED`, `CAPTCHA_CHALLENGE_REQUIRED`, `CAPTCHA_FAILED` y `TOO_MANY_REQUESTS`, y documentar `GET /api/health` con sus respuestas `200` y `503`. La lista de códigos del backend MUST coincidir con la del contrato.

#### Scenario: Especificación válida
- **WHEN** se valida `docs/api-spec.yml` como OpenAPI 3
- **THEN** es válida, incluye `/api/health` con respuestas `200` y `503`, y la respuesta `503` referencia `ErrorResponse`

#### Scenario: Códigos del backend alineados con el contrato
- **GIVEN** el enum `ErrorCode` de `docs/api-spec.yml`
- **WHEN** se compara con el tipo `ErrorCode` del backend
- **THEN** ambos contienen exactamente los mismos códigos

### Requirement: Errores de validación por campo
Los errores de validación de la entrada MUST responder `400` con el código `VALIDATION_ERROR` y un elemento en `details` por cada campo inválido, con la forma `{ "field": "<nombre del campo>", "code": "<código de campo>" }`. Los códigos de campo MUST ser genéricos y reutilizables entre historias: `REQUIRED`, `INVALID_LENGTH`, `INVALID_FORMAT`, `INVALID_CHARACTERS`, `WEAK_PASSWORD`, `DUPLICATE` (un elemento repetido de una lista), `NOT_FOUND` (un campo que apunta a algo que no existe en el colegio), `NOT_ALLOWED` (un campo que no se admite por el valor de otro campo o por el estado de los datos guardados), `INVALID_RANGE` (el final de un intervalo no es posterior a su inicio), `TOO_LONG` (un intervalo que supera la duración máxima), `OVERLAP` (un intervalo que empieza antes de que acabe el anterior) y `OUT_OF_RANGE` (un número o una fecha fuera de su intervalo permitido). El frontend MUST traducir la pareja campo-código mediante i18n y mostrar el mensaje bajo el campo correspondiente. El contrato MUST definirlo como respuesta reutilizable `ValidationError` en `components.responses`.

#### Scenario: Error de validación documentado
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consulta la respuesta reutilizable `ValidationError`
- **THEN** su cuerpo usa el formato de error común con el código `VALIDATION_ERROR` y `details` como lista de objetos `{ field, code }`
- **AND** `code` solo admite `REQUIRED`, `INVALID_LENGTH`, `INVALID_FORMAT`, `INVALID_CHARACTERS`, `WEAK_PASSWORD`, `DUPLICATE`, `NOT_FOUND`, `NOT_ALLOWED`, `INVALID_RANGE`, `TOO_LONG`, `OVERLAP` y `OUT_OF_RANGE`

#### Scenario: Campo no admitido por el estado de los datos
- **GIVEN** un calendario del comedor cuyo 14 de octubre ya tiene lista de asistencia
- **WHEN** se guardan sus días sin comedor con el 14 de octubre
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `{ "field": "closedDays[<i>]", "code": "NOT_ALLOWED" }`

#### Scenario: Intervalos de tiempo
- **GIVEN** un calendario con un periodo que acaba antes de empezar, otro de 100 minutos y otro que empieza antes de que acabe el anterior
- **WHEN** se envía
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `INVALID_RANGE`, `TOO_LONG` y `OVERLAP` en el campo de cada periodo

#### Scenario: Número fuera de su intervalo
- **GIVEN** una asignatura con un curso de 0 sesiones semanales y otro de 6
- **WHEN** se envía
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `OUT_OF_RANGE` en `courses[<i>].sessionsPerWeek` de cada uno

#### Scenario: Fecha fuera de su intervalo
- **GIVEN** un calendario del comedor que acaba el 2027-06-30
- **WHEN** se guardan sus días sin comedor con el 2027-07-15
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `OUT_OF_RANGE` en `closedDays[<i>]`

### Requirement: Demasiadas peticiones
Cuando un cliente supera un límite de peticiones, la API MUST responder `429` con el código `TOO_MANY_REQUESTS` y la cabecera `Retry-After` con los segundos que faltan para poder reintentar. El contrato MUST definirlo como respuesta reutilizable `TooManyRequests` en `components.responses`.

#### Scenario: Límite superado documentado
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consulta la respuesta reutilizable `TooManyRequests`
- **THEN** su cuerpo usa el formato de error común con el código `TOO_MANY_REQUESTS`
- **AND** declara la cabecera `Retry-After` como un número entero de segundos

### Requirement: Respuestas de la API sin caché por defecto
Todas las respuestas bajo `/api`, de éxito o de error (incluidas las de `notFoundHandler` y `errorHandler`), MUST llevar `Cache-Control: no-store`, fijado por un middleware común de `createApp`, para que el navegador no guarde datos de la sesión que se puedan ver tras cerrarla. Una ruta MAY sustituirlo por su propia política solo si sus datos son públicos: `GET /api/municipalities` mantiene `public` con `max-age` de un día.

#### Scenario: Respuesta de éxito sin caché
- **WHEN** se llama a `GET /api/health`
- **THEN** la respuesta incluye `Cache-Control: no-store`

#### Scenario: Respuesta de error sin caché
- **WHEN** se llama a una ruta inexistente bajo `/api` o una petición termina en error
- **THEN** la respuesta incluye `Cache-Control: no-store`

#### Scenario: Ruta con caché propia
- **WHEN** se llama a `GET /api/municipalities` con éxito
- **THEN** la respuesta incluye `Cache-Control` con `public` y `max-age` de al menos 86400 segundos, y no `no-store`

### Requirement: Fallos de conexión con la base de datos traducidos a 503
Los repositorios de Prisma MUST traducir cualquier fallo de conexión con la base de datos a `DatabaseUnavailable`, que la API responde como `503 DATABASE_UNAVAILABLE` sin detalles técnicos, y MUST conservar la causa original para el log. Se consideran fallos de conexión los códigos de red `ECONNREFUSED`, `ETIMEDOUT` y `ENOTFOUND`, los códigos de Prisma `P1000`, `P1001`, `P1002`, `P1008` y `P1017`, y el error sin código que lanza el pool de `pg` cuando el servidor corta la conexión durante la consulta (`Connection terminated unexpectedly`) o por el tiempo de conexión del cliente (`Connection terminated due to connection timeout`). Cualquier otro error MUST propagarse sin traducir.

#### Scenario: Conexión cortada por el servidor durante la consulta
- **GIVEN** un servidor que acepta la conexión y la cierra tras recibir el mensaje de arranque, como el proxy de puertos de Docker con el contenedor de PostgreSQL parado
- **WHEN** un repositorio ejecuta una consulta
- **THEN** lanza `DatabaseUnavailable` con la causa original
- **AND** la petición HTTP correspondiente responde `503 DATABASE_UNAVAILABLE`, no `500 INTERNAL_ERROR`

#### Scenario: Errores que no son de conexión
- **WHEN** una consulta falla por una violación de unicidad u otro error que no es de conexión
- **THEN** el error se propaga sin traducir

### Requirement: Acceso prohibido
Cuando una petición autenticada no tiene el rol que exige la operación, la API MUST responder `403` con el formato de error común y el código `FORBIDDEN`. El contrato MUST definirlo como respuesta reutilizable `Forbidden` en `components.responses`, y el `401` de los endpoints protegidos como respuesta reutilizable `Unauthorized`, con el código `INVALID_SESSION` y la cabecera `WWW-Authenticate`. El código `FORBIDDEN` MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend.

#### Scenario: Respuestas documentadas
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consultan las respuestas reutilizables `Forbidden` y `Unauthorized`
- **THEN** sus cuerpos usan el formato de error común con los códigos `FORBIDDEN` e `INVALID_SESSION`
- **AND** `Unauthorized` declara la cabecera `WWW-Authenticate` con el valor `Bearer`

#### Scenario: Códigos alineados
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `FORBIDDEN`

### Requirement: Conflictos de la gestión de usuarios
Cuando una operación de gestión de usuarios choca con el estado del colegio o del usuario, la API MUST responder `409` con el formato de error común y uno de estos códigos: `LAST_ADMIN_REQUIRED` (la operación dejaría el colegio sin ningún `ADMIN` activo), `CANNOT_SUSPEND_SELF` (el usuario intenta darse de baja a sí mismo) o `USER_NOT_ACTIVE` (la operación exige un usuario `ACTIVE`). Los tres códigos MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentar en cada operación qué códigos `409` puede devolver. El mensaje de error MUST ir en castellano y dirigido a desarrolladores; el frontend traduce por `code`.

#### Scenario: Códigos alineados
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `LAST_ADMIN_REQUIRED`, `CANNOT_SUSPEND_SELF` y `USER_NOT_ACTIVE`

#### Scenario: Formato de un conflicto
- **GIVEN** que el único `ADMIN` activo de un colegio intenta pasarse a `MEMBER`
- **WHEN** la API rechaza la operación
- **THEN** responde `409` con `success: false` y `error.code` igual a `LAST_ADMIN_REQUIRED`

#### Scenario: Conflictos documentados
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consulta la respuesta `409` de `PUT /api/users/{id}/role`
- **THEN** su descripción enumera `LAST_ADMIN_REQUIRED` y `USER_NOT_ACTIVE`, y la de `POST /api/users/{id}/suspend` enumera `LAST_ADMIN_REQUIRED` y `CANNOT_SUSPEND_SELF`

### Requirement: Enlace de acceso no válido
Cuando una operación pública con un enlace de acceso recibe un token que no corresponde a un enlace pendiente del propósito esperado (caducado, usado, revocado, inexistente, de otro propósito o ausente), la API MUST responder `410` con el formato de error común y el código `ACCESS_LINK_INVALID`, sin indicar cuál de los casos es. El código MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend. El mensaje de error MUST ir en castellano y dirigido a desarrolladores; el frontend traduce por `code`.

#### Scenario: Código alineado
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `ACCESS_LINK_INVALID`

#### Scenario: Formato de un enlace no válido
- **GIVEN** una invitación revocada
- **WHEN** se acepta con su token
- **THEN** la respuesta es `410` con `success: false` y `error.code` igual a `ACCESS_LINK_INVALID`

### Requirement: Curso que ya existe en el colegio
Cuando se intenta crear un curso, o cambiar el nombre de uno, con un nombre que ya usa otro curso del mismo colegio (comparado sin mayúsculas ni espacios sobrantes), la API MUST responder `409` con el formato de error común y el código `COURSE_ALREADY_EXISTS`. El código MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentarlo en las respuestas `409` de `POST /api/courses` y de `PUT /api/courses/{id}`. La traducción de la violación del índice único a este error MUST hacerla el repositorio por el nombre del índice, y solo `errorHandler` MUST convertirla en la respuesta HTTP. El mensaje de error MUST ir en castellano y dirigido a desarrolladores; el frontend traduce por `code`.

#### Scenario: Código alineado
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `COURSE_ALREADY_EXISTS`

#### Scenario: Formato del conflicto
- **GIVEN** un colegio con el curso «1º Primaria»
- **WHEN** se crea «1º primaria»
- **THEN** la respuesta es `409` con `success: false` y `error.code` igual a `COURSE_ALREADY_EXISTS`

#### Scenario: Conflicto al editar
- **GIVEN** un colegio con los cursos «1º Primaria» y «2º Primaria»
- **WHEN** se cambia el nombre de «2º Primaria» a «1º primaria»
- **THEN** la respuesta es `409` con `error.code` igual a `COURSE_ALREADY_EXISTS`

#### Scenario: Conflicto documentado
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consultan las respuestas `409` de `POST /api/courses` y de `PUT /api/courses/{id}`
- **THEN** ambas indican `COURSE_ALREADY_EXISTS`, y la de `PUT` también `COURSE_CHANGED`

### Requirement: Curso cambiado por otra persona
Cuando la edición de un curso incluye una clase que ya no pertenece a ese curso (otra persona la quitó mientras se editaba, o es de otro curso), la API MUST responder `409` con el formato de error común y el código `COURSE_CHANGED`, sin guardar ningún cambio. El código MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentarlo en la respuesta `409` de `PUT /api/courses/{id}`. La detección MUST hacerla el repositorio dentro de la transacción, y solo `errorHandler` MUST convertirla en la respuesta HTTP. El mensaje de error MUST ir en castellano y dirigido a desarrolladores; el frontend traduce por `code`.

#### Scenario: Código alineado
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `COURSE_CHANGED`

#### Scenario: Formato del conflicto
- **GIVEN** un curso cuya clase «B» se ha quitado
- **WHEN** se edita enviando el `id` antiguo de «B»
- **THEN** la respuesta es `409` con `success: false` y `error.code` igual a `COURSE_CHANGED`

### Requirement: Clase que ya tiene tutor
Cuando se intenta asignar a un profesor una clase que ya tiene tutor, la API MUST responder `409` con el formato de error común y el código `CLASS_ALREADY_HAS_TUTOR`, sin cambiar nada. El código MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentarlo en la respuesta `409` de `POST /api/professors`. La detección MUST hacerla el repositorio con la asignación condicionada dentro de la transacción, y solo `errorHandler` MUST convertirla en la respuesta HTTP. El mensaje de error MUST ir en castellano y dirigido a desarrolladores; el frontend traduce por `code`.

#### Scenario: Código alineado
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `CLASS_ALREADY_HAS_TUTOR`

#### Scenario: Formato del conflicto
- **GIVEN** una clase con tutor
- **WHEN** se crea un profesor con el `classId` de esa clase
- **THEN** la respuesta es `409` con `success: false` y `error.code` igual a `CLASS_ALREADY_HAS_TUTOR`

#### Scenario: Conflicto documentado
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consulta la respuesta `409` de `POST /api/professors`
- **THEN** su descripción indica `CLASS_ALREADY_HAS_TUTOR`

### Requirement: Profesor que ya es tutor de otra clase
Cuando una edición de un curso intenta asignar como tutor a un profesor que ya tutoriza una clase que esa misma edición no libera (de otro curso, o porque otra petición se la asignó a la vez), la API MUST responder `409` con el formato de error común y el código `PROFESSOR_ALREADY_TUTOR`, sin guardar ningún cambio de la edición. El código MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentarlo en la respuesta `409` de `PUT /api/courses/{id}`. La detección MUST hacerla el dominio (el plan de la edición) o el repositorio (la violación del índice único `classes_tutor_id_key`) dentro de la transacción, y solo `errorHandler` MUST convertirla en la respuesta HTTP. El mensaje de error MUST ir en castellano y dirigido a desarrolladores; el frontend traduce por `code`.

#### Scenario: Código alineado
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `PROFESSOR_ALREADY_TUTOR`

#### Scenario: Formato del conflicto
- **GIVEN** que Ana García tutoriza una clase de «2º Primaria»
- **WHEN** se edita «1º Primaria» con `tutorId` de Ana García en una de sus clases
- **THEN** la respuesta es `409` con `success: false` y `error.code` igual a `PROFESSOR_ALREADY_TUTOR`, y ninguno de los dos cursos cambia

#### Scenario: Conflicto documentado
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consulta la respuesta `409` de `PUT /api/courses/{id}`
- **THEN** su descripción indica `COURSE_ALREADY_EXISTS`, `COURSE_CHANGED` y `PROFESSOR_ALREADY_TUTOR`

### Requirement: Calendario que ya existe en el colegio
Cuando se intenta crear un calendario con un nombre que ya usa otro calendario del mismo colegio (comparado sin mayúsculas ni espacios sobrantes), la API MUST responder `409` con el formato de error común y el código `CALENDAR_ALREADY_EXISTS`. El código MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentarlo en la respuesta `409` de `POST /api/calendars`. La traducción de la violación del índice único a este error MUST hacerla el repositorio por el nombre del índice, y solo `errorHandler` MUST convertirla en la respuesta HTTP.

#### Scenario: Código alineado
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `CALENDAR_ALREADY_EXISTS`

#### Scenario: Formato del conflicto
- **GIVEN** un colegio con el calendario «Primaria»
- **WHEN** se crea «primaria »
- **THEN** la respuesta es `409` con `success: false` y `error.code` igual a `CALENDAR_ALREADY_EXISTS`

### Requirement: Asignatura que ya existe en el colegio
Cuando se intenta crear una asignatura con un nombre que ya usa otra asignatura del mismo colegio (comparado sin mayúsculas ni espacios sobrantes), la API MUST responder `409` con el formato de error común y el código `SUBJECT_ALREADY_EXISTS`; cuando el nombre es libre pero el código ya lo usa otra asignatura del colegio (comparado sin mayúsculas), MUST responder `409` con `SUBJECT_CODE_ALREADY_EXISTS`. Los dos códigos MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentarlos en la respuesta `409` de `POST /api/subjects`. La traducción de cada violación de índice único a su error MUST hacerla el repositorio por el nombre del índice, y solo `errorHandler` MUST convertirla en la respuesta HTTP.

#### Scenario: Códigos alineados
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `SUBJECT_ALREADY_EXISTS` y `SUBJECT_CODE_ALREADY_EXISTS`

#### Scenario: Nombre repetido
- **GIVEN** un colegio con la asignatura «Inglés»
- **WHEN** se crea «inglés »
- **THEN** la respuesta es `409` con `success: false` y `error.code` igual a `SUBJECT_ALREADY_EXISTS`

#### Scenario: Código repetido
- **GIVEN** un colegio con la asignatura «Inglés» de código «ING»
- **WHEN** se crea «Inglés 2» con el código «ing»
- **THEN** la respuesta es `409` con `error.code` igual a `SUBJECT_CODE_ALREADY_EXISTS`

### Requirement: Conflictos del calendario del comedor
La API MUST responder `409` con el formato de error común y:
- `DINING_CALENDAR_ALREADY_EXISTS` cuando se crea o se renombra un calendario del comedor con un nombre que ya usa otro calendario del comedor del mismo colegio, vigente o archivado (comparado sin mayúsculas ni espacios sobrantes);
- `DINING_CALENDAR_ALREADY_ACTIVE` cuando se crea un calendario del comedor y el colegio ya tiene uno vigente;
- `DINING_CALENDAR_ARCHIVED` cuando se intenta modificar o archivar un calendario del comedor archivado.

Los tres códigos MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentarlos en las respuestas `409` de sus operaciones. La traducción de las violaciones de los índices únicos a los dos primeros MUST hacerla el repositorio por el nombre del índice, y solo `errorHandler` MUST convertir los errores en la respuesta HTTP.

#### Scenario: Códigos alineados
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `DINING_CALENDAR_ALREADY_EXISTS`, `DINING_CALENDAR_ALREADY_ACTIVE` y `DINING_CALENDAR_ARCHIVED`

#### Scenario: Ya hay uno vigente
- **GIVEN** un colegio con un calendario del comedor vigente
- **WHEN** se crea otro
- **THEN** la respuesta es `409` con `success: false` y `error.code` igual a `DINING_CALENDAR_ALREADY_ACTIVE`

### Requirement: Conflictos de la asistencia del comedor
La API MUST responder `409` con el formato de error común y:
- `DINING_DAY_NOT_OPEN` cuando se guarda una lista de asistencia de un día que no la admite: futuro, fin de semana, sin comedor, fuera del periodo del calendario vigente o sin calendario vigente;
- `DINING_CALENDAR_DAYS_WITHOUT_LIST` cuando se archiva un calendario del comedor con días de comedor pasados sin ninguna lista sin confirmarlo en el cuerpo.

Los dos códigos MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentarlos en las respuestas `409` de `PUT /api/dining/attendance/classes/{classId}/days/{date}` y de `POST /api/dining/calendars/{id}/archive`. Solo `errorHandler` MUST convertir los errores en la respuesta HTTP.

#### Scenario: Códigos alineados
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `DINING_DAY_NOT_OPEN` y `DINING_CALENDAR_DAYS_WITHOUT_LIST`

#### Scenario: Lista de un sábado
- **GIVEN** un calendario del comedor vigente
- **WHEN** se guarda la lista de una clase de un sábado del periodo
- **THEN** la respuesta es `409` con `success: false` y `error.code` igual a `DINING_DAY_NOT_OPEN`

