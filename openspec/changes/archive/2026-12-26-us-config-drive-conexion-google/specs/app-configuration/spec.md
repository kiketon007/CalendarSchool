## ADDED Requirements

### Requirement: Configuración de Google Drive
En el backend, `loadConfig` MUST aceptar `GOOGLE_OAUTH_CLIENT_ID` y `GOOGLE_OAUTH_CLIENT_SECRET` como cadenas no vacías y `GOOGLE_TOKEN_ENCRYPTION_KEY` como 32 bytes codificados en base64, **las tres o ninguna**. No son obligatorias en producción: sin ellas, la conexión con Google Drive no está disponible. Un valor inválido, o solo alguna de las tres, MUST impedir el arranque con un `ConfigError` que nombra las variables sin mostrar sus valores. Ningún valor MUST aparecer en los logs. `backend/.env.example` MUST documentarlas comentadas, y `docs/despliegue/PUESTA_EN_MARCHA.md` MUST explicar cómo crear el cliente OAuth «Aplicación web» (con el `redirect_uri` `${APP_ORIGIN}/api/google-drive/oauth/callback`), publicar la pantalla de consentimiento y guardar las tres en SSM con `read -rs`.

#### Scenario: Las tres
- **GIVEN** las tres variables válidas
- **WHEN** se llama a `loadConfig`
- **THEN** la configuración lleva `googleDrive` con el cliente y la clave

#### Scenario: Ninguna
- **WHEN** se llama a `loadConfig` sin ninguna, también con `NODE_ENV=production`
- **THEN** la configuración lleva `googleDrive` indefinido y arranca

#### Scenario: Solo alguna
- **GIVEN** solo `GOOGLE_OAUTH_CLIENT_ID`
- **WHEN** se llama a `loadConfig`
- **THEN** lanza `ConfigError` que nombra `GOOGLE_OAUTH_CLIENT_SECRET` y `GOOGLE_TOKEN_ENCRYPTION_KEY`, sin mostrar ningún valor

#### Scenario: Clave de longitud incorrecta
- **GIVEN** `GOOGLE_TOKEN_ENCRYPTION_KEY` que no son 32 bytes en base64
- **WHEN** se llama a `loadConfig`
- **THEN** lanza `ConfigError` que nombra `GOOGLE_TOKEN_ENCRYPTION_KEY`
