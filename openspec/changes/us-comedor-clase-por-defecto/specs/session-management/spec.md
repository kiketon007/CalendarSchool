## MODIFIED Requirements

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
