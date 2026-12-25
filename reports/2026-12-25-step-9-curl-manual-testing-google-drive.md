# Paso 9: pruebas manuales con curl (us-config-drive-conexion-google)

Fecha: 2026-12-25. Rama: `feature/us-config-drive-conexion-google`.

Backend en :3011 contra `calendarschool_test` (esquema `public` migrado con `db:migrate`), con la configuración de Google tomada de `backend/.env` (no se imprime). Cada escenario con un colegio nuevo.

## 9.2 Pasarela falsa

| Escenario | Resultado |
| --- | --- |
| `GET /api/google-drive` sin conexión | `200` `DISCONNECTED` |
| `POST /authorization` | `200` con `authorizationUrl` |
| Retorno con código válido y carpeta | `303` a `?googleDrive=connected`; `GET` → `CONNECTED` |
| Repetir el mismo retorno | `303` a `?googleDrive=expired` (el `state` ya está consumido) |
| Retorno sin carpeta | `303` a `?googleDrive=noFolder` |
| Retorno con `error=access_denied` | `303` a `?googleDrive=cancelled` |
| `fake-invalid-grant` / `fake-unavailable` | `303` a `?googleDrive=failed` |
| `fake-revoked` | `GET` → `INVALID` |
| `DELETE` dos veces | `204` las dos |
| `MEMBER` | `403` |
| Sin token | `401` |

El log no contiene correo, carpeta, código ni tokens.

## 9.3 Cliente de Google real

| Paso | Resultado |
| --- | --- |
| Primer intento: el enlace se abrió pasados los 10 minutos | `?googleDrive=expired`; log `expired_state`; nada guardado (comportamiento previsto) |
| Segundo intento: consentimiento, cuenta y carpeta elegidos en el navegador | `?googleDrive=connected` |
| `GET /api/google-drive` | `200` `CONNECTED` con el correo de la cuenta, la carpeta (`id` y nombre) y la fecha |
| `DELETE /api/google-drive` | `204` (el permiso se revoca en Google) |
| `GET` tras desconectar | `200` `DISCONNECTED` |

El log solo contiene los eventos `GOOGLE_DRIVE_CONNECTED` (con `has_folder`), `GOOGLE_DRIVE_DISCONNECTED` y `GOOGLE_DRIVE_CONNECTION_REJECTED`; búsqueda de `refresh_token`, `access_token`, `ya29`, `1//` y correos: 0 coincidencias.

## 9.4 Limpieza

Backend de :3011 parado y puerto libre. El :3000 pertenece al backend de desarrollo del usuario y no se ha tocado. La base de desarrollo `calendarschool` no tiene aplicada la migración.
