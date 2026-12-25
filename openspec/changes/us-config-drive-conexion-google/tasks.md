## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-config-drive-conexion-google` desde `main` actualizada, llevando los cambios sin confirmar (las historias y este cambio), y comprobar que es la rama activa
- [x] 0.2 Comprobar US-CONFIG-DRIVE y US-COMEDOR-20 en `docs/User_Stories_MVP.md` con las decisiones aceptadas (OAuth, una sola hoja reutilizada, «Observaciones» vacías, clases y fila TOTAL, el selector en la autorización) y la fila «Integraciones: Google Drive» del resumen

## 1. Comprobación previa del selector en la autorización (design.md D2, BLOQUEANTE)

- [x] 1.1 La persona usuaria crea en Google Cloud un proyecto con la Drive API habilitada, la pantalla de consentimiento (modo «Prueba», con su cuenta como usuario de prueba) y un cliente OAuth «Aplicación web» con el `redirect_uri` `http://localhost:3011/api/google-drive/oauth/callback`, y deja el id y el secreto en `backend/.env` local (nunca en la conversación ni en el repositorio)
- [x] 1.2 El agente prepara un script de comprobación en el scratchpad que imprime la URL de autorización de D2 (`drive.file`, `prompt=consent`, `trigger_onepick=true`, `allow_folder_selection=true`, `mimetypes` de carpeta) y un servidor mínimo en :3011 que recibe el retorno, intercambia el código y llama a `drive/v3/about` y `drive/v3/files/{id}`, imprimiendo solo «ok»/códigos de estado, sin tokens
- [x] 1.3 La persona usuaria abre la URL en su navegador, elige una carpeta y el agente comprueba que llegan `code` y `picked_file_ids`, que hay token de renovación, que se lee el email y que la carpeta es accesible. Documentar en `reports/<fecha>-step-1-google-picker-check.md`
- [x] 1.4 (No aplica: la comprobación pasó) Si falla, detenerse y actualizar `design.md` (plan B de D2), las specs y estas tareas antes de seguir (§7)

## 2. Contrato y configuración

- [x] 2.1 `docs/api-spec.yml`: las cuatro operaciones, `GoogleDriveConnection`, `GoogleDriveAuthorization` y `GOOGLE_DRIVE_NOT_CONFIGURED`; `ERROR_CODES` en `appError.ts`; regenerar `schema.ts` y ver que `appError.test.ts` y `api:types:check` pasan
- [x] 2.2 `config.test.ts`, tests que fallan: las tres, ninguna (también en producción), solo alguna, clave que no son 32 bytes; ningún valor en el error. Implementar en `config.ts` (`googleDrive`) y documentarlas comentadas en `backend/.env.example`

## 3. Backend: modelo y cifrado (TDD)

- [x] 3.1 `schema.prisma` y migración (`--create-only`, revisar el SQL) con `google_drive_connections` y `google_oauth_states`; test de integración del esquema (clave primaria por colegio, unicidad de `state_hash`, cascadas)
- [x] 3.2 `AesGcmTokenCipher`, tests que fallan: ida y vuelta, IV distinto en cada cifrado, texto manipulado y otra clave fallan con un error propio. Implementar con `node:crypto`

## 4. Backend: dominio y pasarela (TDD)

- [x] 4.1 `domain/googleDrive/`: `connectionStatus` (pura) con sus casos y los errores `GoogleGrantInvalid` y `GoogleUnavailable`
- [x] 4.2 `HttpGoogleDriveGateway` con un `fetch` inyectado, tests que fallan: parámetros exactos de la URL de autorización, intercambio del código, renovación, `invalid_grant` → `GoogleGrantInvalid`, 5xx/red/10 s → `GoogleUnavailable`, `about` y `files.get` (carpeta, no carpeta, `404` → `null`) y revocación. Implementar
- [x] 4.3 `FakeGoogleDriveGateway` y `createGoogleDriveGateway(config)`: real con variables, falsa sin ellas fuera de producción, ninguna en producción; los códigos `fake-invalid-grant`, `fake-unavailable` y `fake-revoked`

## 5. Backend: casos de uso y repositorios (TDD, dominio → aplicación → infraestructura → presentación)

- [x] 5.1 `StartGoogleDriveAuthorization`: sin pasarela → `GoogleDriveNotConfigured`; con ella, guarda el SHA-256 del `state` (10 min) y devuelve la URL
- [x] 5.2 `CompleteGoogleDriveAuthorization`: los resultados `connected`, `noFolder`, `cancelled`, `expired` (state usado, caducado, inventado o usuario que ya no es `ADMIN` activo) y `failed`, en el orden de la spec; eventos sin datos sensibles
- [x] 5.3 `GetGoogleDriveConnection` (los cuatro estados, la renovación que marca `INVALID`, Google no disponible devuelve lo guardado, descifrado fallido → `INVALID`) y `DisconnectGoogleDrive` (revoca y borra, idempotente, sigue si Google falla)
- [x] 5.4 `PrismaGoogleOAuthStateRepository` (consumo atómico con `UPDATE … RETURNING`) y `PrismaGoogleDriveConnectionRepository` (`upsert`, `markInvalid`, `delete`, filtrados por colegio), con tests de integración (incluido el consumo concurrente del mismo `state`: solo uno gana)
- [x] 5.5 `googleDriveRouter`: retorno público montado antes de las rutas con sesión y siempre `303`; el resto con `requireAuthentication` + `requireRole('ADMIN')`; `errorHandler` traduce `GoogleDriveNotConfigured` a `409`. Cablear en `composeApp`, `app.ts` y `appDoubles.ts`
- [x] 5.6 `googleDrive.int.test.ts`: flujo HTTP completo con la pasarela falsa (conectar, consultar, cambiar carpeta, desconectar), `403` a un `MEMBER`, aislamiento entre colegios y el log sin email, carpeta ni tokens

## 6. Frontend (TDD)

- [x] 6.1 `services/googleDriveService.ts` (`get`, `authorize`, `disconnect`; valida la forma, nunca lanza) con sus tests
- [x] 6.2 `GoogleDriveSection.test.tsx`, tests que fallan: los cuatro estados, una sola petición con `StrictMode`, «Reintentar», «Conectar con Google» navega a la URL (con `window.location.assign` simulado) y no repite con doble pulsación, `409`, diálogo de desconexión con foco inicial en «Cancelar», `axe` sin violaciones. Ver que fallan
- [x] 6.3 `GoogleDriveSection`, `ConfirmDisconnectGoogleDriveModal` e i18n (`googleDrive.*`, mismas claves en `es` y `en`); montar en `SettingsPage` tras «Tipos de comida»
- [x] 6.4 `SettingsPage`: leer `?googleDrive=`, anunciar el resultado en un `role="status"` y quitarlo con `replace` (tests de los cinco resultados y de un valor desconocido, que se ignora)

## 7. Revisar tests existentes (MANDATORY)

- [x] 7.1 Revisar `SettingsPage.test.tsx`, `app.test.ts`, `appDoubles.ts`, `config.test.ts` y `appError.test.ts`, y adaptar lo que cambie

## 8. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [x] 8.1 Capturar el estado de la base de desarrollo (colegios, usuarios y las dos tablas nuevas)
- [x] 8.2 Ejecutar los tests afectados y después, desde la raíz: `npm test`, `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 8.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/<fecha>-step-8-unit-test-and-db-verification-google-drive.md`

## 9. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 9.1 Arrancar el backend local con la base de test en :3011 (sin variables de Google: pasarela falsa) y preparar un colegio con un `ADMIN` y un `MEMBER`
- [x] 9.2 Comprobar con `curl`: `GET` → `DISCONNECTED`; `POST /authorization` → URL; seguir la URL → `303` a `connected`; repetirla → `expired`; `GET` → `CONNECTED`; `error=access_denied`, `fake-invalid-grant`, `fake-unavailable`, `fake-revoked` (→ `INVALID`) y sin carpeta; `DELETE` → `204` dos veces; `MEMBER` → `403`; sin token → `401`; en el log, ni email ni carpeta ni tokens
- [x] 9.3 Con el cliente real de 1.1 (si la persona usuaria lo deja en `.env`), una conexión real de extremo a extremo en :3011 y su desconexión
- [x] 9.4 Parar el backend y comprobar que el puerto queda libre; documentar en `reports/<fecha>-step-9-curl-manual-testing-google-drive.md`, sin tokens ni emails

## 10. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 10.0 `googleDriveService.authorize` admite `https` o una URL del propio origen (la de la pasarela falsa) y rechaza el resto, con su test unitario
- [x] 10.1 `settings.cy.ts`: conectar y volver con cuenta y carpeta, cambiar la carpeta, desconectar con confirmación, un `MEMBER` sin acceso y la sección a 360 px sin desplazamiento horizontal
- [x] 10.2 Ejecutar en modo headless la spec y después `npm run test:e2e` completo (en segundo plano con un límite de 1 h)
- [x] 10.3 Documentar en `reports/<fecha>-step-10-e2e-cypress-google-drive.md`

## 11. Documentación (MANDATORY)

- [x] 11.1 `docs/User_Stories_MVP.md` (estado), `CLAUDE.md` (línea de configuración) y `docs/Modelo_de_Datos/MODELO_DATOS.md` con el diagrama (las dos tablas)
- [x] 11.2 Aplicar la skill `update-docs`: `backend/CLAUDE.md` (módulo `googleDrive`, pasarela falsa, cifrado y retorno público), `frontend/CLAUDE.md` (la sección y el aviso de vuelta), `docs/arquitectura/ARQUITECTURA_COMPLETA.md` (Google Drive como sistema externo) y `docs/despliegue/PUESTA_EN_MARCHA.md` (cliente OAuth, pantalla de consentimiento publicada y los tres parámetros de SSM con `read -rs`)
- [x] 11.3 Volver a Sonnet en `.claude/settings.json` para implementar, ejecutar `graphify update .` y `openspec validate us-config-drive-conexion-google --strict`

## 12. Despliegue y comprobación en producción

- [ ] 12.1 Abrir la PR con los grupos 0–11 y, tras integrarla la persona usuaria, verificar el despliegue automático (con la migración) y el smoke test
- [ ] 12.2 Sin variables en SSM: `GET /api/google-drive` sin token responde `401` y la sección dice «no disponible»
- [ ] 12.3 La persona usuaria añade el `redirect_uri` de producción al cliente OAuth, publica la pantalla de consentimiento y crea los tres parámetros en SSM; tras un nuevo despliegue, conecta la cuenta del colegio con una carpeta en un navegador real y la desconecta
- [ ] 12.4 Documentar en `reports/<fecha>-step-12-production-google-drive.md`
