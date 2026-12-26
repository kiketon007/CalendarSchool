## Context

La aplicación no habla hoy con ninguna API de Google salvo reCAPTCHA (desde el backend, con `fetch`). US-CONFIG-DRIVE pide que el `ADMIN` conecte la cuenta de Google del colegio y elija una carpeta; US-COMEDOR-20 usará esa conexión para crear y reescribir una hoja de cálculo. Restricciones del proyecto que pesan aquí:

- `createApp()` no lee `process.env`; los secretos de producción viven en SSM bajo `/calendarschool/prod/` y la Lambda los lee todos por ruta al arrancar.
- La CSP del frontend es estricta (`frontend/content-security-policy.json`) y cualquier origen nuevo exige probarlo en un navegador real.
- CloudFront reenvía `/api/*` al backend; el frontend y la API comparten origen (`APP_ORIGIN`).
- Los E2E corren sin red externa contra un backend real: como el captcha, Google tiene que poder simularse.
- La identidad sale siempre de la base de datos (`requireAuthentication`), nunca de un token del cliente.

## Goals / Non-Goals

**Goals:** conectar, ver, cambiar la carpeta y desconectar la cuenta de Google de un colegio, con el permiso más pequeño posible (`drive.file`) y sin que el token de Google llegue nunca al navegador; dejar listo el puerto que usará US-COMEDOR-20 para obtener un access token.

**Non-Goals:** exportar nada; varias cuentas; cuentas de servicio; leer el Drive.

## Decisions

### D1. OAuth 2.0 «servidor web» en el backend, con el token de renovación cifrado
El backend construye la URL de autorización, recibe el retorno (`GET /api/google-drive/oauth/callback`) e intercambia el código por los tokens con el secreto del cliente. Solo se guarda el **token de renovación**, cifrado; los access tokens (1 h) se piden cuando hacen falta y no se guardan.
- *Alternativa descartada:* flujo en el navegador (Google Identity Services, token implícito). Exigiría scripts de Google en la CSP, no da token de renovación para exportar más tarde y pondría el token en el navegador.
- *Alternativa descartada:* cuenta de servicio. Google no deja a una cuenta de servicio crear ficheros en «Mi unidad» de un usuario (no tiene cuota); solo funcionaría con unidades compartidas de Workspace. Lo decidió la persona usuaria.

### D2. El selector de carpeta va dentro de la autorización (`trigger_onepick=true`)
Con `drive.file` la aplicación solo puede usar los ficheros que crea o que el usuario le elige; para escribir en una carpeta, el usuario tiene que elegirla con el selector de Google. La guía de Google documenta un selector **en la propia pantalla de autorización**: la URL lleva `scope=…/drive.file` (solo ese, sin combinar), `prompt=consent`, `trigger_onepick=true`, `allow_folder_selection=true` y `mimetypes=application/vnd.google-apps.folder`, y el retorno trae `picked_file_ids` junto al `code`. Así:
- no hay script de Google en la página ni cambios de CSP;
- conectar y elegir carpeta son **un solo paso**, y «Cambiar carpeta» repite el flujo (y renueva el token);
- el email no se puede pedir con `openid email` (el selector no admite otros permisos): se lee con `GET drive/v3/about?fields=user(emailAddress)`, que funciona con cualquier permiso de Drive.

**Riesgo:** Google lo documenta para apps de escritorio y móviles («la URL acepta todos los parámetros estándar» y «el selector no impone restricciones al `redirect_uri`»), no expresamente para un cliente «Aplicación web». Por eso el grupo 1 de `tasks.md` lo comprueba **antes de programar** con un cliente real. Si no funciona, el plan B es el selector web (`gapi` + `google.picker`): el backend entregaría al `ADMIN` un access token de 1 h solo con `drive.file` para abrirlo, y habría que ampliar la CSP (`script-src https://apis.google.com`, `frame-src https://docs.google.com`, `connect-src https://www.googleapis.com`) y la clave de API del navegador. En ese caso se actualizan estos artefactos antes de seguir (§7).

### D3. `state` de un solo uso en base de datos
`POST /api/google-drive/authorization` genera un token aleatorio de 32 bytes (`SecretTokenGenerator`, el de los enlaces de acceso), guarda su SHA-256 en `google_oauth_states (id, state_hash UNIQUE, school_id, user_id, expires_at, used_at, created_at)` con 10 minutos de vida y lo manda en la URL. El retorno lo consume con un `UPDATE … SET used_at = now() WHERE state_hash = … AND used_at IS NULL AND expires_at > now() RETURNING school_id, user_id`: un retorno repetido, caducado o inventado no hace nada. Después comprueba que ese usuario **sigue siendo `ADMIN` activo** de ese colegio. El retorno es público (es una navegación del navegador sin `Bearer`); la identidad sale del `state`.
- *Alternativa descartada:* cookie firmada con el `state`. Añadiría una segunda cookie y su ruta; la tabla reutiliza el patrón de `access_links` y se limpia sola (`expires_at`).

### D4. Una fila por colegio en `google_drive_connections`
`school_id` (PK y FK `ON DELETE CASCADE`), `account_email`, `refresh_token_ciphertext` (`bytea`: IV de 12 bytes + texto cifrado + etiqueta de 16), `folder_id` y `folder_name` (nulos si no se eligió carpeta), `spreadsheet_id` (nulo; lo usará US-COMEDOR-20), `invalid_at` (nulo mientras el token valga), `connected_by_id` (FK a `users`, `SET NULL`), `connected_at` y `updated_at`. Conectar hace `upsert` (una reconexión sustituye todo y pone `invalid_at` a nulo); cambiar de carpeta pone `spreadsheet_id` a nulo. No hay bloqueos nuevos: un `upsert` por clave primaria; dos conexiones a la vez dejan la última.

### D5. Cifrado AES-256-GCM con una clave de despliegue
`TokenCipher` (puerto en `application/googleDrive`, adaptador `AesGcmTokenCipher` en `infrastructure/crypto`) cifra con `node:crypto` (`aes-256-gcm`, IV aleatorio de 12 bytes) usando `GOOGLE_TOKEN_ENCRYPTION_KEY` (32 bytes en base64). Descifrar con una clave distinta o un texto manipulado falla y se trata como conexión no válida (no `500`). La clave vive en SSM; rotarla invalida las conexiones y obliga a reconectar (aceptado y documentado).
- *Alternativa descartada:* KMS. Más infraestructura y latencia por petición para un único secreto por colegio.

### D6. Pasarela de Google detrás de un puerto, con un doble falso
`GoogleDriveGateway` (`application/googleDrive`) expone `authorizationUrl(state)`, `exchangeCode(code)` → `{ refreshToken, accessToken }` (el intercambio ya devuelve los dos), `accessToken(refreshToken)`, `accountEmail(accessToken)`, `folder(accessToken, id)` → `{ id, name, isFolder } | null` y `revoke(refreshToken)`. Errores: `GoogleGrantInvalid` (`invalid_grant`: token revocado o caducado) y `GoogleUnavailable` (red, 5xx o más de 10 s). El adaptador real (`HttpGoogleDriveGateway`) usa `fetch` con `AbortSignal.timeout(10_000)` contra `accounts.google.com/o/oauth2/v2/auth`, `oauth2.googleapis.com/token`, `oauth2.googleapis.com/revoke` y `www.googleapis.com/drive/v3`; **sin `googleapis`** (decenas de MB en la Lambda para seis llamadas). `createGoogleDriveGateway(config)` elige:
- con las tres variables: la real;
- sin ellas y `NODE_ENV` distinto de `production`: `FakeGoogleDriveGateway`, cuya URL de autorización apunta directamente al retorno propio con un código y una carpeta falsos (`code=fake-code&picked_file_ids=fake-folder`), así el E2E recorre el flujo entero sin red; los códigos `fake-invalid-grant` y `fake-unavailable` hacen fallar el intercambio y `fake-revoked` conecta pero hace que la renovación siguiente responda `invalid_grant` (la cancelación es `error=access_denied` en el retorno, sin pasarela);
- sin ellas en producción: ninguna; la sección dice «no disponible» y `POST /authorization` responde `409 GOOGLE_DRIVE_NOT_CONFIGURED`.

**Destino de la navegación (surgido en el E2E).** La URL de la pasarela falsa es `http://` y del propio origen (vuelve directa al retorno), así que el frontend admite `https` o el origen de la aplicación y rechaza el resto (`javascript:`, `http` ajeno).

### D7. Estado de la conexión al leer
`GET /api/google-drive` devuelve `{ connection: { status, accountEmail, folder, connectedAt } }` con `status`:
- `NOT_CONFIGURED`: no hay pasarela (producción sin variables);
- `DISCONNECTED`: no hay fila;
- `INVALID`: `invalid_at` no es nulo;
- `CONNECTED`: en otro caso (con `folder` `null` si no se eligió carpeta).

Para que una revocación hecha desde Google se vea al abrir la sección (criterio 10), el `GET` pide un access token (una llamada a Google, solo `ADMIN`): con `GoogleGrantInvalid` marca `invalid_at` y responde `INVALID`; con `GoogleUnavailable` responde lo guardado (no se puede saber). La carpeta se muestra con su nombre guardado y un enlace `https://drive.google.com/drive/folders/{id}` que construye el frontend.

### D8. Retorno: siempre una redirección a `/configuracion`
`GET /api/google-drive/oauth/callback` nunca responde JSON: termina con `303` a `${APP_ORIGIN}/configuracion?googleDrive=<resultado>` con `connected`, `noFolder` (conectada sin carpeta válida), `cancelled` (`error=access_denied`), `expired` (`state` usado, caducado, inválido o usuario que ya no es `ADMIN`) o `failed` (intercambio o Google fallan). Orden: consumir el `state` → `error` de Google → intercambiar el código → email → carpeta (`files.get`; si no es carpeta o no hay `picked_file_ids`, se guarda sin carpeta) → `upsert`. La página lee el parámetro, muestra el aviso y lo quita con `replace`. Ningún dato sensible viaja en la URL de vuelta.

### D9. Desconectar
`DELETE /api/google-drive` revoca el token en Google (si Google falla o ya no vale, se sigue: lo importante es no guardarlo) y borra la fila; `204`, también si no había conexión (idempotente). Los ficheros de Drive no se tocan.

### D10. Capas y eventos
- `domain/googleDrive/`: `GoogleDriveConnection`, `connectionStatus` (pura) y los errores.
- `application/googleDrive/`: `GetGoogleDriveConnection`, `StartGoogleDriveAuthorization`, `CompleteGoogleDriveAuthorization`, `DisconnectGoogleDrive`, los puertos `GoogleDriveGateway`, `TokenCipher`, `GoogleDriveConnectionRepository` y `GoogleOAuthStateRepository`, y el uso futuro `googleAccessTokenFor(schoolId)` para US-COMEDOR-20.
- `infrastructure/`: los dos repositorios Prisma, `HttpGoogleDriveGateway`, `FakeGoogleDriveGateway` y `AesGcmTokenCipher`.
- `presentation/googleDrive/googleDriveRouter.ts`: el retorno público se monta **antes** que las rutas con sesión, como los enlaces públicos.
- Eventos: `GOOGLE_DRIVE_CONNECTED` (`school_id`, `actor_id`, `has_folder`), `GOOGLE_DRIVE_CONNECTION_REJECTED` (`reason`: `cancelled`, `expired_state`, `not_admin`, `exchange_failed`, `google_unavailable`), `GOOGLE_DRIVE_DISCONNECTED` y `GOOGLE_DRIVE_CONNECTION_INVALIDATED`; nunca el email, la carpeta, el código ni tokens (un test busca esos textos en el log).

## Risks / Trade-offs

- [El selector en la autorización no funciona con un cliente web] → comprobación real en el grupo 1 antes de programar; plan B documentado en D2.
- [La pantalla de consentimiento de Google en modo «Prueba» solo admite usuarios de prueba y los tokens caducan a los 7 días] → la persona usuaria la publica; `drive.file` es un permiso no sensible y solo exige la verificación básica. Documentado en `PUESTA_EN_MARCHA.md`.
- [Rotar `GOOGLE_TOKEN_ENCRYPTION_KEY` invalida todas las conexiones] → se muestran como `INVALID` y se reconectan; documentado.
- [El `GET` llama a Google cada vez que se abre «Configuración»] → solo `ADMIN`, 10 s de límite y, si Google no responde, se muestra lo guardado.
- [Google devuelve el token de renovación solo con `prompt=consent`] → la URL lo lleva siempre (también lo exige el selector).
- [Un administrador pierde el rol entre empezar y volver] → el retorno comprueba el rol actual (`expired`).

## Migration Plan

1. Migración aditiva (dos tablas, sin tocar las existentes); sin datos que migrar.
2. Desplegar sin las variables: la sección dice «no disponible»; nada cambia para el resto.
3. La persona usuaria crea el cliente OAuth, los tres parámetros en SSM y publica la pantalla de consentimiento; un nuevo despliegue (o un arranque en frío) los carga.
4. Vuelta atrás: borrar los parámetros de SSM deja la sección en «no disponible»; las tablas pueden quedarse.

## Open Questions

- Ninguna de producto. La viabilidad de D2 se resuelve en el grupo 1 de `tasks.md`.
