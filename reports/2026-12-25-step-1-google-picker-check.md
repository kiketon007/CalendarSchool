# Paso 1: comprobación del selector de carpeta en la autorización de Google (us-config-drive-conexion-google)

Fecha: 2026-12-25. Rama: `feature/us-config-drive-conexion-google`. Decisión que se comprueba: `design.md` D2 (el selector de carpeta va dentro de la autorización OAuth, sin Google Picker en JavaScript ni cambios de CSP).

## Preparación

- La persona usuaria creó en Google Cloud un proyecto con la Drive API, la pantalla de consentimiento en modo «Prueba» y un cliente OAuth «Aplicación web» con el `redirect_uri` `http://localhost:3011/api/google-drive/oauth/callback`. El id y el secreto están solo en `backend/.env` local; no aparecieron en la conversación ni en el repositorio.
- Script de comprobación en el scratchpad de la sesión (no versionado): genera la URL de autorización y levanta un servidor mínimo en :3011 que recibe el retorno. Solo registra nombres de parámetros, códigos de estado y booleanos: ni el código, ni los tokens, ni el email completo, ni el id ni el nombre de la carpeta.

URL de autorización (parámetros de D2): `scope=drive.file`, `response_type=code`, `access_type=offline`, `prompt=consent`, `trigger_onepick=true`, `allow_folder_selection=true`, `mimetypes=application/vnd.google-apps.folder` y un `state` aleatorio de 32 bytes.

Los dos primeros intentos caducaron sin retorno porque la persona usuaria no estaba disponible. El tercero se completó en un navegador real.

## Resultado

| Comprobación | Resultado |
| --- | --- |
| Google muestra el selector de carpeta dentro del consentimiento | Sí |
| Parámetros del retorno | `state`, `iss`, `picked_file_ids`, `code`, `scope` |
| El `state` coincide | Sí |
| `picked_file_ids` | 1 elemento |
| Intercambio del código (`oauth2.googleapis.com/token`) | HTTP 200, con `refresh_token`; scope concedido: solo `drive.file` |
| `drive/v3/about?fields=user(emailAddress)` | HTTP 200, email leído (enmascarado en el log) |
| `drive/v3/files/{id}` de la carpeta elegida | HTTP 200, `mimeType` `application/vnd.google-apps.folder` |
| Crear una hoja de cálculo dentro de la carpeta (lo necesita US-COMEDOR-20) | HTTP 200 |
| Borrar la hoja de prueba | HTTP 204 |
| Revocar el token de renovación | HTTP 200 |

## Conclusión

D2 queda confirmada: con un cliente «Aplicación web» y solo `drive.file`, la autorización devuelve la carpeta elegida y permite leerla y crear ficheros en ella. No hace falta el plan B (Google Picker en JavaScript con más CSP), así que la tarea 1.4 no aplica y los artefactos no cambian.

Un detalle para la implementación: el retorno trae también `iss` y `scope`. El retorno debe ignorarlos sin tratarlos como error.
