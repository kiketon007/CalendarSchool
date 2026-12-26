# school-google-drive Specification

## Purpose
TBD - created by archiving change us-config-drive-conexion-google. Update Purpose after archive.
## Requirements
### Requirement: Contrato de la conexión con Google Drive en OpenAPI
`docs/api-spec.yml` MUST describir:
- `GET /api/google-drive` (`ADMIN`): `200` con `{ connection: GoogleDriveConnection }`, donde `GoogleDriveConnection` es `{ status: NOT_CONFIGURED | DISCONNECTED | CONNECTED | INVALID, accountEmail: string | null, folder: { id, name } | null, connectedAt: date-time | null }`;
- `POST /api/google-drive/authorization` (`ADMIN`, sin cuerpo): `200` con `{ authorizationUrl: string }`, o `409 GOOGLE_DRIVE_NOT_CONFIGURED`;
- `DELETE /api/google-drive` (`ADMIN`): `204`;
- `GET /api/google-drive/oauth/callback` (público, parámetros `state`, `code`, `error`, `picked_file_ids`): `303` a `/configuracion?googleDrive=<connected|noFolder|cancelled|expired|failed>`.

`GOOGLE_DRIVE_NOT_CONFIGURED` MUST añadirse al enum `ErrorCode` y a `ERROR_CODES` a la vez. Las respuestas MUST ser `no-store`. Ninguna respuesta MUST llevar tokens de Google.

#### Scenario: Tipos generados al día
- **WHEN** se ejecuta `npm run api:types:check -w frontend`
- **THEN** pasa con los esquemas nuevos

### Requirement: Tablas de la conexión
La base de datos MUST tener:
- `google_drive_connections`: `school_id` (clave primaria y ajena a `schools`, `ON DELETE CASCADE`), `account_email`, `refresh_token_ciphertext` (`bytea`), `folder_id` y `folder_name` (nulos), `spreadsheet_id` (nulo), `invalid_at` (nulo), `connected_by_id` (ajena a `users`, `ON DELETE SET NULL`), `connected_at` y `updated_at`;
- `google_oauth_states`: `id`, `state_hash` (único), `school_id` (ajena, cascada), `user_id` (ajena, cascada), `expires_at`, `used_at` (nulo) y `created_at`.

El token de renovación MUST guardarse solo cifrado y el `state` solo como SHA-256.

#### Scenario: Una conexión por colegio
- **WHEN** se inserta una segunda fila de `google_drive_connections` con el mismo `school_id`
- **THEN** la base de datos la rechaza por la clave primaria

#### Scenario: Borrar el colegio
- **WHEN** se borra un colegio con conexión y estados
- **THEN** sus filas de las dos tablas desaparecen

### Requirement: Empezar la autorización
`POST /api/google-drive/authorization` MUST exigir sesión y rol `ADMIN` (`403` a un `MEMBER`). Si el despliegue no tiene pasarela de Google, MUST responder `409 GOOGLE_DRIVE_NOT_CONFIGURED`. Si la tiene, MUST guardar un `state` aleatorio de 32 bytes (su SHA-256, el colegio, el usuario y una caducidad de 10 minutos) y devolver la URL de autorización de Google con `client_id`, `redirect_uri` `${APP_ORIGIN}/api/google-drive/oauth/callback`, `response_type=code`, `scope=https://www.googleapis.com/auth/drive.file` (solo ese permiso), `access_type=offline`, `prompt=consent`, `trigger_onepick=true`, `allow_folder_selection=true`, `mimetypes=application/vnd.google-apps.folder` y el `state`.

#### Scenario: URL de autorización
- **GIVEN** un `ADMIN` y la pasarela real configurada
- **WHEN** llama a `POST /api/google-drive/authorization`
- **THEN** recibe `200` con una URL de `accounts.google.com` que lleva el permiso `drive.file`, `trigger_onepick=true` y un `state` cuyo SHA-256 está guardado con su colegio y su usuario

#### Scenario: Sin configuración
- **GIVEN** producción sin las variables de Google
- **WHEN** un `ADMIN` llama a `POST /api/google-drive/authorization`
- **THEN** recibe `409 GOOGLE_DRIVE_NOT_CONFIGURED` y no se guarda ningún `state`

#### Scenario: Un miembro
- **WHEN** un `MEMBER` llama a `POST /api/google-drive/authorization`
- **THEN** recibe `403 FORBIDDEN`

### Requirement: Retorno de Google
`GET /api/google-drive/oauth/callback` MUST, en este orden:
1. consumir el `state` en una sola operación atómica (sin usar y sin caducar); si no vale, redirigir con `expired`;
2. comprobar que su usuario sigue siendo `ADMIN` activo de su colegio; si no, `expired`;
3. con `error=access_denied`, redirigir con `cancelled` sin cambiar nada;
4. intercambiar el `code` por el token de renovación; si falla, `failed`;
5. leer el email de la cuenta con el Drive;
6. leer el primer `picked_file_ids`: si es una carpeta accesible, guardar su id y su nombre; si no viene o no es una carpeta, guardar la conexión sin carpeta;
7. guardar o sustituir la conexión del colegio (cifrando el token, `invalid_at` y `spreadsheet_id` a nulo) y redirigir con `connected`, o con `noFolder` si no hay carpeta.

La respuesta MUST ser siempre un `303` a `${APP_ORIGIN}/configuracion?googleDrive=<resultado>`, sin ningún dato de la cuenta en la URL. Google no disponible MUST dar `failed` sin guardar nada.

#### Scenario: Conectar con carpeta
- **GIVEN** un `state` válido de un `ADMIN` y un código que Google acepta, con una carpeta elegida
- **WHEN** Google redirige al retorno
- **THEN** la conexión del colegio queda con el email, la carpeta y el token cifrado, y la respuesta es `303` a `/configuracion?googleDrive=connected`

#### Scenario: Volver a usar el mismo state
- **WHEN** se repite la misma petición de retorno
- **THEN** la respuesta es `303` con `expired` y la conexión no cambia

#### Scenario: Cancelar en Google
- **WHEN** Google redirige con `error=access_denied`
- **THEN** la respuesta es `303` con `cancelled` y la conexión anterior, si existía, no cambia

#### Scenario: Sin carpeta
- **WHEN** Google redirige sin `picked_file_ids`, o con un fichero que no es una carpeta
- **THEN** la conexión se guarda sin carpeta y la respuesta es `303` con `noFolder`

#### Scenario: El usuario ya no es administrador
- **GIVEN** que el usuario que empezó la autorización pasó a `MEMBER` antes de volver
- **WHEN** Google redirige al retorno
- **THEN** la respuesta es `303` con `expired` y no se guarda nada

### Requirement: Consultar la conexión
`GET /api/google-drive` MUST exigir `ADMIN` y devolver el estado:
- `NOT_CONFIGURED` sin pasarela;
- `DISCONNECTED` sin conexión;
- `INVALID` si la conexión está marcada como no válida;
- `CONNECTED` en otro caso, con el email, la carpeta (o `null`) y la fecha.

Con una conexión que no está marcada, MUST pedir a Google un access token: si Google responde que el permiso ya no vale (`invalid_grant`) o el token no se puede descifrar, MUST marcarla como no válida y responder `INVALID`; si Google no responde, MUST responder lo guardado. Cada colegio MUST ver solo su conexión.

#### Scenario: Conectada
- **GIVEN** un colegio con la cuenta conectada y una carpeta
- **WHEN** su `ADMIN` llama a `GET /api/google-drive`
- **THEN** recibe `CONNECTED` con `accountEmail`, `folder { id, name }` y `connectedAt`

#### Scenario: Permiso revocado en Google
- **GIVEN** que Google responde `invalid_grant` al renovar
- **WHEN** el `ADMIN` llama a `GET /api/google-drive`
- **THEN** recibe `INVALID` y la conexión queda marcada

#### Scenario: Otro colegio
- **GIVEN** el colegio A conectado
- **WHEN** el `ADMIN` del colegio B llama a `GET /api/google-drive`
- **THEN** recibe `DISCONNECTED`

### Requirement: Desconectar
`DELETE /api/google-drive` MUST exigir `ADMIN`, revocar el token en Google (si falla, seguir) y borrar la conexión del colegio, respondiendo `204` también si no había ninguna. Los ficheros del Drive MUST NOT tocarse.

#### Scenario: Desconectar
- **GIVEN** un colegio conectado
- **WHEN** su `ADMIN` llama a `DELETE /api/google-drive`
- **THEN** se pide a Google revocar el token, la fila desaparece y la respuesta es `204`

#### Scenario: Google no responde al revocar
- **WHEN** la revocación falla
- **THEN** la conexión se borra igualmente y la respuesta es `204`

### Requirement: Pasarela de Google por despliegue
El backend MUST usar la pasarela real con `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` y `GOOGLE_TOKEN_ENCRYPTION_KEY`, con un límite de 10 s por llamada a Google. Sin ellas y fuera de producción MUST usar una pasarela falsa sin red cuya URL de autorización vuelve al retorno propio con un código y una carpeta falsos; los códigos `fake-invalid-grant` y `fake-unavailable` MUST hacer fallar el intercambio (permiso no válido y Google no disponible) y el código `fake-revoked` MUST conectar y hacer que la siguiente renovación responda que el permiso ya no vale; la cancelación se simula con `error=access_denied` en el retorno, que no depende de la pasarela. Sin ellas en producción, no hay pasarela.

#### Scenario: Recorrido con la pasarela falsa
- **GIVEN** el backend del E2E sin variables de Google
- **WHEN** un `ADMIN` pide la autorización y el navegador sigue la URL
- **THEN** vuelve a `/configuracion?googleDrive=connected` con una cuenta y una carpeta falsas

### Requirement: Eventos de log de la conexión
El backend MUST registrar `GOOGLE_DRIVE_CONNECTED` (`school_id`, `actor_id`, `has_folder`), `GOOGLE_DRIVE_CONNECTION_REJECTED` (`reason`: `cancelled`, `expired_state`, `not_admin`, `exchange_failed` o `google_unavailable`), `GOOGLE_DRIVE_DISCONNECTED` y `GOOGLE_DRIVE_CONNECTION_INVALIDATED`. Ningún evento ni error MUST contener el email de la cuenta, la carpeta, el código, el `state` ni tokens.

#### Scenario: Sin datos sensibles en el log
- **WHEN** se conecta, se consulta y se desconecta una cuenta
- **THEN** el log no contiene el email, el id ni el nombre de la carpeta ni ningún token

### Requirement: Sección «Google Drive» en «Configuración»
`/configuracion` (solo `ADMIN`) MUST mostrar, tras «Tipos de comida», la sección «Google Drive» (`h2`), que pide `GET /api/google-drive` una vez (también con `StrictMode`), con «Reintentar» si falla, y muestra según el estado:
- `NOT_CONFIGURED`: «Google Drive no está disponible en este entorno», sin botones;
- `DISCONNECTED`: «No conectado» y «Conectar con Google»;
- `CONNECTED`: «Conectado como {email}», la fecha, «Carpeta de destino: {nombre}» con un enlace a `https://drive.google.com/drive/folders/{id}` en otra pestaña (o «Elige una carpeta de destino para poder exportar» sin carpeta), «Cambiar carpeta» y «Desconectar»;
- `INVALID`: «La conexión con Google ya no es válida. Vuelve a conectar la cuenta», «Conectar con Google» y «Desconectar».

«Conectar con Google» y «Cambiar carpeta» MUST pedir `POST /api/google-drive/authorization` (con guarda contra la doble pulsación) y navegar a la URL devuelta en la misma pestaña, y solo si es `https` o una dirección del propio origen de la aplicación (la que devuelve la pasarela falsa fuera de producción; nunca un esquema como `javascript:`), pues cualquier otra se trata como un fallo; un `409` MUST mostrar el texto de no disponible. «Desconectar» MUST abrir un diálogo de confirmación (patrón de `ConfirmSuspendModal`, foco inicial en «Cancelar») que, al confirmar, envía el `DELETE` y deja la sección en «No conectado». Al volver de Google, la página MUST leer `?googleDrive=`, anunciar el resultado en un `role="status"` («Cuenta de Google conectada», «Conectada sin carpeta: elige una carpeta de destino», «No se ha conectado la cuenta de Google», «El enlace de conexión ha caducado. Vuelve a intentarlo» o «No se pudo conectar con Google. Inténtalo de nuevo») y quitar el parámetro con `replace`. Los botones MUST medir al menos 44 px, la página no se desplaza en horizontal a 360 px, los textos salen de i18n y no hay violaciones de `axe`.

#### Scenario: Conectar
- **GIVEN** la sección en «No conectado»
- **WHEN** el `ADMIN` pulsa «Conectar con Google»
- **THEN** se pide la autorización una vez y el navegador va a la URL devuelta

#### Scenario: Volver conectado
- **WHEN** se abre `/configuracion?googleDrive=connected`
- **THEN** se anuncia «Cuenta de Google conectada», la dirección queda en `/configuracion` y la sección muestra la cuenta y la carpeta

#### Scenario: Desconectar con confirmación
- **GIVEN** la sección conectada
- **WHEN** el `ADMIN` pulsa «Desconectar» y confirma
- **THEN** se envía el `DELETE` y la sección pasa a «No conectado»

#### Scenario: No disponible
- **GIVEN** `GET /api/google-drive` con `NOT_CONFIGURED`
- **THEN** la sección dice que no está disponible y no ofrece botones

### Requirement: Conexión con Google Drive de extremo a extremo
El E2E MUST cubrir con Cypress, contra el build servido con `vite preview` y el backend con la pasarela falsa: conectar desde «Configuración» y volver con la cuenta y la carpeta; cambiar la carpeta; desconectar con confirmación; un `MEMBER` que no ve la sección; y la sección a 360 px sin desplazamiento horizontal.

#### Scenario: Recorrido completo
- **WHEN** se ejecuta la spec de la configuración
- **THEN** la sección pasa por «No conectado», conectada con carpeta y otra vez «No conectado»

