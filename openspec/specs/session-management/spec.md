# session-management Specification

## Purpose
Define la sesión del usuario: el refresh token opaco, persistente y revocable que viaja en la cookie `refresh_token` (solo se guarda su hash SHA-256), el access token JWT de 15 minutos que emite `POST /api/auth/refresh` y que lleva el id de su sesión (`sid`) para que la autenticación de los endpoints protegidos compruebe en cada petición que sigue vigente, la protección frente a CSRF y a la fijación de sesión, y el contexto de sesión del frontend (solo en memoria, con `logout()` y el aviso de cierre entre pestañas). El registro y el inicio de sesión (US02) crean la sesión sin guardar IP ni user agent, y el cierre de sesión (US03) la revoca. Origen: cambios `us01-c-sesion-tras-registro` (US01_c), `inicio-sesion` (US02) y `cierre-sesion` (US03).
## Requirements
### Requirement: Refresh token persistente y revocable
El sistema MUST generar cada refresh token como una cadena aleatoria criptográficamente segura de al menos 256 bits y MUST guardar en la tabla `refresh_tokens` solo su hash SHA-256 (`tokenHash`, único), nunca el token en claro. Cada registro MUST tener identificador UUIDv7, `userId` (FK a `users`), `expiresAt` (24 horas después de la creación), `revokedAt` (nulo mientras sea válido) y `createdAt`. El registro MUST NOT guardar la IP ni el user agent del cliente: ninguna funcionalidad los usa, y guardarlos obligaría a conservar datos personales mientras exista la cuenta, sin purga. La IP y el user agent de una sesión solo quedan en los logs de actividad, que se conservan 30 días. Un token MUST considerarse utilizable solo si existe, `revokedAt` es nulo y `expiresAt` es posterior al instante actual.

#### Scenario: Solo se guarda el hash
- **WHEN** se crea una sesión
- **THEN** la fila de `refresh_tokens` contiene el SHA-256 del token en `tokenHash`, 64 caracteres hexadecimales
- **AND** el token en claro no aparece en ninguna columna ni en los logs

#### Scenario: Tokens distintos para sesiones distintas
- **WHEN** se crean dos sesiones
- **THEN** sus refresh tokens y sus `tokenHash` son distintos

#### Scenario: Vigencia de 24 horas
- **WHEN** se crea una sesión en el instante T
- **THEN** `expiresAt` es T más 24 horas

#### Scenario: Token revocado o caducado
- **GIVEN** un refresh token con `revokedAt` informado, o con `expiresAt` anterior al instante actual
- **WHEN** se evalúa si es utilizable
- **THEN** no lo es

#### Scenario: Borrado en cascada del usuario
- **WHEN** se elimina un usuario en la base de datos
- **THEN** se eliminan sus refresh tokens

#### Scenario: La tabla no guarda datos del cliente
- **WHEN** se inspecciona la estructura de la tabla `refresh_tokens`
- **THEN** no tiene columnas para la IP ni para el user agent

#### Scenario: Una sesión no deja la IP ni el user agent en la base de datos
- **WHEN** se crea una sesión desde una petición con una IP y un user agent conocidos, en el registro y en el inicio de sesión
- **THEN** ningún valor de ninguna columna de `refresh_tokens` contiene esa IP ni ese user agent

### Requirement: Access token JWT de corta duración
El sistema MUST emitir access tokens JWT firmados con HS256 con el secreto `JWT_SECRET`, con `sub` (id del usuario), `schoolId`, `role`, `sid` (id de la sesión en `refresh_tokens` desde la que se emite), `iat` y `exp`, y un TTL de 15 minutos. La verificación MUST rechazar tokens con firma incorrecta, caducados, firmados con otro algoritmo, malformados o sin `sid`. El `sid` permite que la autenticación de los endpoints protegidos compruebe en cada petición que la sesión sigue sin revocar ni caducar.

#### Scenario: Contenido del token
- **WHEN** se emite un access token para un usuario administrador de un colegio desde una sesión
- **THEN** su carga contiene `sub` con el id del usuario, `schoolId` con el del colegio, `role` igual a `ADMIN` y `sid` con el id de la sesión
- **AND** `exp` es `iat` más 900 segundos

#### Scenario: Token emitido al renovar la sesión
- **WHEN** `POST /api/auth/refresh` emite un access token
- **THEN** su `sid` es el id de la fila de `refresh_tokens` de la cookie

#### Scenario: Token válido
- **WHEN** se verifica un access token emitido hace un minuto
- **THEN** la verificación devuelve el usuario, el colegio, el rol y la sesión

#### Scenario: Token caducado
- **WHEN** se verifica un access token con más de 15 minutos de antigüedad
- **THEN** la verificación lo rechaza

#### Scenario: Firma o algoritmo no válidos
- **WHEN** se verifica un token firmado con otro secreto, con algoritmo `none` o con el cuerpo modificado
- **THEN** la verificación lo rechaza

#### Scenario: Token sin sesión
- **WHEN** se verifica un token bien firmado que no lleva `sid`
- **THEN** la verificación lo rechaza

### Requirement: Cookie de sesión segura
La respuesta de un registro correcto MUST fijar el refresh token en una cookie llamada `refresh_token` con `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/auth` y `Max-Age` de 86400 segundos. Esa respuesta y la respuesta correcta (`200`) de `POST /api/auth/refresh`, que contienen o fijan credenciales, MUST llevar `Cache-Control: no-store`; las respuestas de error no llevan credenciales y no lo necesitan. El refresh token MUST NOT aparecer nunca en el cuerpo de una respuesta.

#### Scenario: Atributos de la cookie
- **WHEN** el servidor inicia una sesión
- **THEN** la cabecera `Set-Cookie` de `refresh_token` incluye `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/auth` y `Max-Age=86400`

#### Scenario: Token fuera del cuerpo
- **WHEN** el servidor inicia una sesión
- **THEN** el cuerpo de la respuesta no contiene el refresh token ni su hash

#### Scenario: Respuesta no cacheable
- **WHEN** el servidor responde a un registro correcto o a un refresh correcto
- **THEN** la respuesta incluye `Cache-Control: no-store`

### Requirement: Renovación del access token con POST /api/auth/refresh
`POST /api/auth/refresh` MUST ser un endpoint público (sin access token) que lee la cookie `refresh_token` y, si el token es utilizable y el usuario está `ACTIVE`, responde `200` con el formato de éxito común y `data` con `session` (`accessToken` y `expiresIn` en segundos), el usuario (`id`, `email`, `firstName`, `lastName`, `role` y `defaultClassId`, el `id` de su clase por defecto o `null`) y su colegio (`id`, `name`). Es la única operación que emite access tokens. MUST NOT rotar el refresh token ni ampliar su caducidad. Si falta la cookie, el token no existe, está revocado o caducado, o el usuario no está `ACTIVE`, MUST responder `401` con `INVALID_SESSION`, sin indicar la causa, y borrar la cookie. Las respuestas `5xx` y las comunes a toda la API siguen el formato de error común. El endpoint MUST documentarse en `docs/api-spec.yml`.

#### Scenario: Renovación correcta
- **GIVEN** un usuario registrado, con su cookie `refresh_token` vigente
- **WHEN** se envía `POST /api/auth/refresh` con esa cookie y un `Origin` permitido
- **THEN** responde `200` con un `accessToken` nuevo, `expiresIn` igual a 900, los datos del usuario (con `defaultClassId`) y el nombre de su colegio
- **AND** el refresh token sigue siendo el mismo y su `expiresAt` no cambia

#### Scenario: Sin cookie
- **WHEN** se envía `POST /api/auth/refresh` sin la cookie
- **THEN** responde `401` con `INVALID_SESSION` en el formato de error común

#### Scenario: Token desconocido
- **WHEN** la cookie contiene un valor que no corresponde a ningún refresh token
- **THEN** responde `401` con `INVALID_SESSION`
- **AND** la respuesta borra la cookie (`Max-Age=0`)

#### Scenario: Token revocado
- **GIVEN** un refresh token con `revokedAt` informado
- **WHEN** se envía `POST /api/auth/refresh` con su cookie
- **THEN** responde `401` con `INVALID_SESSION`, indistinguible de un token desconocido

#### Scenario: Token caducado
- **GIVEN** un refresh token con más de 24 horas
- **WHEN** se envía `POST /api/auth/refresh` con su cookie
- **THEN** responde `401` con `INVALID_SESSION`

#### Scenario: Usuario no activo
- **GIVEN** un refresh token vigente cuyo usuario tiene estado `SUSPENDED` o `DELETED`
- **WHEN** se envía `POST /api/auth/refresh` con su cookie
- **THEN** responde `401` con `INVALID_SESSION`

#### Scenario: Base de datos no disponible
- **WHEN** la base de datos no responde mientras se procesa un refresh
- **THEN** responde `503` con `DATABASE_UNAVAILABLE`, sin detalles técnicos, y no borra la cookie

#### Scenario: Eventos de log
- **WHEN** un refresh tiene éxito o falla
- **THEN** se registra `SESSION_REFRESHED` o `SESSION_REFRESH_FAILED`, este último con `reason` (`MISSING`, `UNKNOWN`, `REVOKED`, `EXPIRED` o `USER_INACTIVE`), IP y user agent
- **AND** ningún log contiene el token

#### Scenario: Un visitante sin sesión no genera avisos
- **GIVEN** un visitante anónimo que abre cualquier página, con lo que la aplicación intenta una renovación sin cookie
- **WHEN** el refresh falla con `reason` `MISSING`
- **THEN** `SESSION_REFRESH_FAILED` se registra con nivel `info`, porque es el caso normal de quien aún no ha iniciado sesión
- **AND** los demás motivos (`UNKNOWN`, `REVOKED`, `EXPIRED` y `USER_INACTIVE`), que indican un token que existió o se falsificó, se registran con nivel `warn`

#### Scenario: Códigos de error sincronizados
- **WHEN** se ejecutan los tests del backend
- **THEN** `INVALID_SESSION` y `ORIGIN_NOT_ALLOWED` figuran en el enum `ErrorCode` del contrato y en `ERROR_CODES`, y `appError.test.ts` pasa

#### Scenario: Clase por defecto en la sesión
- **GIVEN** un usuario con la clase «A» por defecto y otro sin clase
- **WHEN** cada uno renueva su sesión
- **THEN** el primero recibe `defaultClassId` con el `id` de «A» y el segundo `defaultClassId: null`
- **AND** el access token no lleva la clase

### Requirement: Protección frente a CSRF y fijación de sesión
`POST /api/auth/refresh` MUST rechazar con `403` y `ORIGIN_NOT_ALLOWED` toda petición cuya cabecera `Origin` falte o no coincida con `APP_ORIGIN`, sin consultar la base de datos. El identificador de sesión MUST generarlo siempre el servidor tras el alta, y MUST NOT aceptarse uno aportado por el cliente. El servidor MUST NOT habilitar CORS para otros orígenes.

#### Scenario: Origen permitido
- **WHEN** se envía `POST /api/auth/refresh` con `Origin` igual a `APP_ORIGIN` y una cookie válida
- **THEN** responde `200`

#### Scenario: Origen ajeno
- **WHEN** se envía `POST /api/auth/refresh` con `Origin: https://malicioso.example` y una cookie válida
- **THEN** responde `403` con `ORIGIN_NOT_ALLOWED`
- **AND** no se consulta la base de datos

#### Scenario: Origen ausente
- **WHEN** se envía `POST /api/auth/refresh` sin cabecera `Origin`
- **THEN** responde `403` con `ORIGIN_NOT_ALLOWED`

#### Scenario: Sin CORS para otros orígenes
- **WHEN** se envía una petición con `Origin: https://malicioso.example` a cualquier endpoint
- **THEN** la respuesta no incluye `Access-Control-Allow-Origin`
- **AND** una petición `OPTIONS` de preflight desde ese origen no obtiene permisos

#### Scenario: Cookie aportada por el cliente en el registro
- **WHEN** se envía `POST /api/auth/register` con una cookie `refresh_token` cualquiera
- **THEN** la sesión creada usa un token generado por el servidor y la cookie enviada se ignora
- **AND** el token enviado por el cliente no existe en `refresh_tokens`

### Requirement: Contexto de sesión en el frontend
El frontend MUST guardar el access token y el usuario solo en memoria (nunca en `localStorage`, `sessionStorage` ni cookies accesibles por JavaScript). Al cargar la aplicación MUST intentar una única renovación con `POST /api/auth/refresh` y exponer el estado de la sesión (`loading`, `authenticated` o `anonymous`). Un `401` MUST dejar la sesión como `anonymous` sin mostrar ningún error. Las peticiones MUST enviar las cookies del mismo origen. El contexto MUST exponer `logout()`, que cierra la sesión con `POST /api/auth/logout`, y MUST pasar a `anonymous` cuando otra pestaña avisa de un cierre de sesión. Una respuesta de renovación que llegue después de un cierre de sesión MUST ignorarse.

#### Scenario: Sesión recuperada tras recargar
- **GIVEN** un usuario con sesión iniciada que recarga la página
- **WHEN** la aplicación se monta y `refresh` responde `200`
- **THEN** el estado pasa de `loading` a `authenticated` con los datos del usuario y de su colegio

#### Scenario: Sin sesión
- **WHEN** la aplicación se monta y `refresh` responde `401`
- **THEN** el estado es `anonymous` y no se muestra ningún mensaje de error

#### Scenario: Una sola renovación en el arranque
- **WHEN** la aplicación se monta en modo estricto de React
- **THEN** se realiza una única petición `POST /api/auth/refresh`

#### Scenario: El token no se persiste
- **WHEN** hay una sesión iniciada
- **THEN** `localStorage` y `sessionStorage` no contienen el access token

#### Scenario: Cierre de sesión desde el contexto
- **GIVEN** una sesión `authenticated`
- **WHEN** se llama a `logout()` y el backend responde `204`
- **THEN** el estado pasa a `anonymous` y el access token deja de estar en memoria

#### Scenario: Renovación superada por un cierre de sesión
- **GIVEN** una renovación de sesión en curso
- **WHEN** se cierra la sesión antes de que responda y después responde `200`
- **THEN** el estado sigue siendo `anonymous`

#### Scenario: Cierre de sesión en otra pestaña
- **GIVEN** una sesión `authenticated`
- **WHEN** llega por `calendarschool:session` el aviso de cierre de sesión de otra pestaña
- **THEN** el estado pasa a `anonymous` sin ninguna petición al backend

### Requirement: Peticiones autenticadas desde el frontend
El frontend MUST hacer las peticiones a los endpoints protegidos con un cliente que añade `Authorization: Bearer <access token>` con el token de la sesión en memoria. Ante un `401` con `INVALID_SESSION`, el cliente MUST renovar la sesión una sola vez con `refresh()` del contexto y, si la renovación da una sesión `authenticated`, repetir la petición una única vez con el token nuevo. Si la renovación no da una sesión, la sesión queda `anonymous` y la petición se resuelve como no autenticada, sin más reintentos. Varias peticiones que reciben `401` a la vez MUST compartir una única renovación. Cualquier otra respuesta MUST devolverse tal cual al servicio que hizo la petición. El cliente MUST NOT persistir el token.

#### Scenario: Token caducado con la sesión viva
- **GIVEN** una sesión `authenticated` cuyo access token ha caducado
- **WHEN** se hace una petición protegida, la API responde `401 INVALID_SESSION` y la renovación responde `200`
- **THEN** la petición se repite con el token nuevo y su respuesta llega al servicio

#### Scenario: Sesión perdida
- **WHEN** una petición protegida recibe `401 INVALID_SESSION` y la renovación responde `401`
- **THEN** la sesión pasa a `anonymous`, la petición no se repite y el servicio la recibe como no autenticada

#### Scenario: Un solo reintento
- **WHEN** la petición repetida tras renovar vuelve a recibir `401`
- **THEN** no se renueva ni se repite otra vez

#### Scenario: Renovación compartida
- **WHEN** dos peticiones protegidas reciben `401 INVALID_SESSION` a la vez
- **THEN** se hace una única petición `POST /api/auth/refresh` y las dos se repiten con el token nuevo

#### Scenario: Otras respuestas
- **WHEN** una petición protegida recibe `403` o `503`
- **THEN** el cliente no renueva la sesión y devuelve la respuesta al servicio

