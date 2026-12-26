# Paso 12: despliegue y comprobación en producción (us-config-drive-conexion-google)

Fecha: 2026-12-25.

## 12.1 Despliegue automático

Tras integrar la PR #239, el CI de `main` (run `51850647938`) ejecutó el job «Desplegar en producción» (22:20–22:22) con todos los pasos en verde: migraciones de la base de datos (incluida `google_drive_connection`), CDK, publicación del frontend en S3, invalidación de CloudFront y smoke test.

## 12.2 Sin configuración de Google

No se comprobó en producción con los parámetros ausentes: la persona usuaria los creó antes de que llegara el despliegue con el código nuevo. El comportamiento «no disponible» sin las tres variables queda cubierto por los tests de configuración, de la pasarela (`none` en producción) y de la sección. Sí se comprobó que `GET /api/google-drive` sin token responde `401` en producción.

## 12.3 Configuración y conexión real

| Paso                                                                                                                                | Resultado                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `redirect_uri` de producción añadido al cliente OAuth y pantalla de consentimiento publicada                                        | Hecho por la persona usuaria                                          |
| Parámetros SSM `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` y `GOOGLE_TOKEN_ENCRYPTION_KEY` (`SecureString`, 22:04–22:07) | Creados; `get-parameters-by-path` lista los ocho nombres, sin valores |
| Despliegue posterior a los parámetros (22:20)                                                                                       | La Lambda los lee en frío                                             |
| Conectar una cuenta real con carpeta en `/configuracion`                                                                            | Correcto                                                              |
| Desconectar                                                                                                                         | Correcto                                                              |

## Incidencias del procedimiento

- `aws: Your session has expired`: se resolvió con `aws login`.
- `Parameter name must be a fully qualified name`: Git Bash en Windows convertía `/calendarschool/prod/…` en una ruta de Windows. Se resolvió con `export MSYS_NO_PATHCONV=1`; queda anotado en `docs/despliegue/PUESTA_EN_MARCHA.md`.
- El secreto de cliente de desarrollo se mostró en la conversación al seleccionarlo en el editor: se recomendó crear uno nuevo en Google Cloud, desactivar el anterior y repetir `put GOOGLE_OAUTH_CLIENT_SECRET`.
