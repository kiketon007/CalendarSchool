## Why

El colegio quiere que el informe del día del comedor llegue a una hoja de cálculo de Google Drive con un botón (US-COMEDOR-20). Antes, la aplicación necesita poder escribir en el Drive del colegio: un administrador conecta la cuenta de Google del colegio y elige la carpeta de destino en «Configuración». Es US-CONFIG-DRIVE (`docs/User_Stories_MVP.md`, validada el 2026-12-24). La integración con Google Drive **no está en el PRD** (`docs/PRD_CalendarSchool.md`); la ha validado el responsable de producto como extensión de «Gestión de comedor».

Las dos historias se separan en dos cambios: este (la conexión) es la base y no exporta nada. US-COMEDOR-20 irá en un cambio posterior.

## What Changes

- **«Configuración» gana la sección «Google Drive»** (solo `ADMIN`):
  - estado de la conexión: no disponible en este entorno, no conectada, conectada (con el email de la cuenta, la carpeta y la fecha) o no válida;
  - «Conectar con Google»: OAuth 2.0 con el permiso `drive.file` y el selector de Google Drive **en la misma pantalla de Google**, para elegir la carpeta;
  - «Cambiar carpeta» (vuelve a abrir ese flujo) y «Desconectar» (con confirmación: revoca en Google y borra lo guardado).
- **Backend, módulo nuevo `googleDrive`:**
  - `GET /api/google-drive`, `POST /api/google-drive/authorization`, `DELETE /api/google-drive` (solo `ADMIN`) y `GET /api/google-drive/oauth/callback` (público, protegido por un `state` de un solo uso);
  - el token de renovación de Google se guarda **cifrado** (AES-256-GCM) y nunca sale del backend;
  - código de error nuevo `GOOGLE_DRIVE_NOT_CONFIGURED`.
- **Configuración:** `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` y `GOOGLE_TOKEN_ENCRYPTION_KEY`, las tres o ninguna, en SSM en producción. Sin ellas, la sección dice que no está disponible. En desarrollo y en el E2E, una pasarela falsa de Google sin red, como el captcha.

**Fuera de alcance:**
- Exportar el informe del comedor (US-COMEDOR-20) y guardar la hoja que se crea; la tabla deja la columna preparada pero nadie la escribe.
- Conectar más de una cuenta por colegio, o cuentas por usuario.
- Leer, listar o borrar ficheros del Drive.
- Cuentas de servicio y unidades compartidas como requisito (una carpeta de una unidad compartida sirve si el selector la ofrece).

## Capabilities

### New Capabilities

- `school-google-drive`: la conexión del colegio con Google Drive (contrato, tablas, flujo OAuth, cifrado, estados, desconexión, pantalla en «Configuración», eventos de log y E2E).

### Modified Capabilities

- `app-configuration`: requisito nuevo «Configuración de Google Drive» con las tres variables.

## Impact

- **Contrato (`docs/api-spec.yml`):** cuatro operaciones nuevas, esquemas `GoogleDriveConnection` y `GoogleDriveAuthorization`, `GOOGLE_DRIVE_NOT_CONFIGURED` en `ErrorCode`; regenerar `frontend/src/api/generated/schema.ts`.
- **Modelo de datos:** tablas `google_drive_connections` (una por colegio) y `google_oauth_states`; una migración, `MODELO_DATOS.md` y el diagrama.
- **Backend:** dominio, aplicación, infraestructura (Prisma, pasarela HTTP de Google con `fetch`, sin dependencias nuevas, cifrado con `node:crypto`), presentación, `config.ts`, `composeApp`, `appError.ts`, `.env.example`.
- **Frontend:** `services/googleDriveService.ts`, `components/GoogleDriveSection.tsx` y su diálogo de desconexión en `SettingsPage`, i18n y tests. **Sin cambios de CSP:** la autorización y el selector son una navegación a Google, no un script.
- **Infraestructura:** ninguna en CDK (la Lambda ya lee todos los parámetros de la ruta de SSM). La persona usuaria registra el cliente OAuth «Aplicación web» en Google Cloud y crea los tres parámetros en SSM; se documenta en `docs/despliegue/PUESTA_EN_MARCHA.md`.
- **Seguridad y privacidad:** el token es un secreto (cifrado en reposo, fuera de logs y respuestas); el `state` impide CSRF en el retorno; ningún evento lleva el email, la carpeta ni tokens. Riesgo principal: que Google no ofrezca el selector en la pantalla de autorización a un cliente «Aplicación web» (ver `design.md`, D2 y la comprobación del grupo 1 de `tasks.md`).
