## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-comedor-20-exportar-drive` desde `main` actualizada, llevando los cambios sin confirmar (este cambio), y comprobar que es la rama activa
- [x] 0.2 Comprobar US-COMEDOR-20 en `docs/User_Stories_MVP.md` y anotar en ella el ajuste del criterio 21 (plazo de 8 s, `design.md` D8); actualizar la fila «Integraciones: Google Drive» del resumen (US-CONFIG-DRIVE ya verificada en producción)

## 1. Comprobación previa con el cliente real (design.md D5–D6, BLOQUEANTE)

- [x] 1.1 La persona usuaria habilita la API de Google Sheets en el proyecto de Google Cloud del cliente OAuth
- [x] 1.2 El agente prepara en el scratchpad un script independiente del backend que escucha en :3011 (el `redirect_uri` dado de alta), obtiene con el cliente de `backend/.env` un permiso `drive.file` real con el selector de carpeta, mantiene el token solo en memoria y comprueba: `files.get` de la carpeta, `files.create` de una hoja en ella, `spreadsheets.get` de la primera pestaña, un `batchUpdate` con `appendDimension` + `updateCells` (texto «=SUMA(A1)» y números), una segunda escritura más corta que borra el resto, `files.get` de la hoja en la papelera (`trashed`) y `files.delete`; imprime solo códigos de estado, sin tokens ni ids
- [x] 1.3 Ejecutarlo y documentar en `reports/<fecha>-step-1-google-sheets-check.md`. Si algo falla con `drive.file`, detenerse y actualizar `design.md`, la spec y estas tareas antes de seguir (§7)

## 2. Contrato

- [ ] 2.1 `docs/api-spec.yml`: el endpoint `POST /dining/calendars/{id}/report/days/{date}/google-drive-export`, el esquema `DiningDriveExport` y los códigos `GOOGLE_DRIVE_NOT_CONNECTED`, `GOOGLE_DRIVE_CONNECTION_INVALID`, `GOOGLE_DRIVE_FOLDER_UNAVAILABLE` y `GOOGLE_DRIVE_UNAVAILABLE`; añadirlos a `ERROR_CODES` en `appError.ts`; regenerar `schema.ts` y ver que `appError.test.ts` y `api:types:check` pasan

## 3. Backend: dominio (TDD)

- [ ] 3.1 `test-fixtures/dining-day-sheet.json` con los casos de la spec (cabecera con dos tipos, clase sin lista, sin tipo sí/no, tipo sin asistentes, ceros vacíos y «TOTAL» 0, fila «TOTAL», colegio sin clases, catálogo vacío) y `diningDaySheet.test.ts` que la recorre. Ver que falla
- [ ] 3.2 Implementar `buildDiningDaySheet` (`domain/dining/diningDaySheet.ts`, pura) hasta que pase
- [ ] 3.3 Errores de dominio `GoogleFileNotFound`, `GoogleDriveNotConnected`, `GoogleDriveConnectionInvalid`, `GoogleDriveFolderUnavailable` y `GoogleDriveUnavailable`

## 4. Backend: pasarela (TDD)

- [ ] 4.1 `httpGoogleDriveGateway.test.ts`, tests que fallan: `fileState` (disponible, `trashed`, `404`, `403`), `createSpreadsheet` (cuerpo exacto con `parents` y `mimeType`, `404` de la carpeta → `GoogleFileNotFound`), `writeFirstSheet` (localiza la primera pestaña por `index`, añade `appendDimension` solo si faltan filas o columnas, `updateCells` con `range` de la pestaña entera, `fields: "userEnteredValue"`, `stringValue`/`numberValue`, vacías sin valor), `deleteFile`, 5xx/`429`/red → `GoogleUnavailable`, y el `signal` del llamante aborta (→ `GoogleUnavailable`). Implementar
- [ ] 4.2 `FakeGoogleDriveGateway`: hojas en memoria (crear, leer lo escrito, papelera), carpeta `fake-folder-missing` no disponible, y las mismas reglas de errores; con sus tests

## 5. Backend: casos de uso, repositorios y ruta (TDD, dominio → aplicación → infraestructura → presentación)

- [ ] 5.1 Extraer `googleAccessTokenFor` (descifrar → renovar → con `GoogleGrantInvalid`, `markInvalid`) de `GetGoogleDriveConnection` sin cambiar su comportamiento (sus tests siguen pasando) y con tests propios
- [ ] 5.2 `exportDiningDayToGoogleDrive.test.ts`, tests que fallan con dobles en memoria: el orden de D2 (fecha antes que conexión), los cinco rechazos con su evento, primera exportación (crea y recuerda), reutilización, hoja en la papelera (crea otra), carrera perdida en `replaceSpreadsheet` (borra la sobrante y escribe en la recordada; borrado fallido solo `warn`), plazo de 8 s agotado → `GoogleDriveUnavailable`, y eventos sin nombres ni ids de Google. Implementar `ExportDiningDayToGoogleDrive`
- [ ] 5.3 `PrismaDiningReportRepository.getDayMealTypesByClass` con test de integración: cruce por clase y tipo, añadidos, borrados y tipo de otro colegio en el grupo nulo, y la suma igual a los asistentes del día del informe
- [ ] 5.4 `PrismaGoogleDriveConnectionRepository.replaceSpreadsheet` (compara y sustituye, filtrado por colegio) con test de integración, incluidas dos llamadas simultáneas desde `null` (solo una gana)
- [ ] 5.5 Ruta en `diningCalendarsRouter` y traducción en `errorHandler.ts` (`409`/`503`); tests de la ruta (`403` a un `MEMBER` antes de validar, `404` con `id` no UUID, `400` de la fecha, respuesta `200`). Cablear en `composeApp`, `app.ts` y `appDoubles.ts`
- [ ] 5.6 `diningDriveExport.int.test.ts`: flujo HTTP con la pasarela falsa (conectar, exportar, leer las celdas escritas, exportar otro día en la misma hoja, hoja en papelera, carpeta no disponible, revocada → `INVALID` en `GET /api/google-drive`, aislamiento entre colegios) y el log sin nombres de clases, tipos ni colegio

## 6. Frontend (TDD)

- [ ] 6.1 `services/diningDriveExportService.ts` con sus tests: resultado discriminado por código, URL aceptada solo si es `https://docs.google.com/`, nunca lanza
- [ ] 6.2 `DriveExportAction.test.tsx`, tests que fallan: los estados de conexión (`NOT_CONFIGURED` oculto, sin conexión o sin carpeta, `INVALID`, lectura fallida habilitado), día sin comedor deshabilitado, «Exportando…», una sola petición con doble pulsación, éxito con `role="status"` y enlace (`target="_blank"`, `rel="noopener noreferrer"`), los tres errores con enlace, `role="alert"` del fallo, `axe` sin violaciones. Ver que fallan
- [ ] 6.3 Implementar `DriveExportAction` e i18n (`dining.report.drive.*`, mismas claves en `es` y `en`)
- [ ] 6.4 `DiningReportPage`: leer el estado de la conexión una vez al montar, montar la acción en la pestaña «Día» junto a «Exportar a HTML» (no en «Mes» ni «Calendario»), limpiar el aviso al cambiar de día y tratar el `403` como el resto del informe; tests de la página

## 7. Revisar tests existentes (MANDATORY)

- [ ] 7.1 Revisar `DiningReportPage.test.tsx`, `getGoogleDriveConnection.test.ts`, `fakeGoogleDriveGateway.test.ts`, `app.test.ts`, `appDoubles.ts` y `appError.test.ts`, y adaptar lo que cambie

## 8. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [ ] 8.1 Capturar el estado de la base de desarrollo (colegios, usuarios, conexiones de Google)
- [ ] 8.2 Ejecutar los tests afectados y después, desde la raíz: `npm test`, `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [ ] 8.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/<fecha>-step-8-unit-test-and-db-verification-drive-export.md`

## 9. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [ ] 9.1 Arrancar el backend local con la base de test en :3011 sin variables de Google (pasarela falsa) y preparar un colegio con un `ADMIN`, un `MEMBER`, un calendario de comedor, clases, tipos de comida y una lista de un día
- [ ] 9.2 Comprobar con `curl`: sin conexión → `409 GOOGLE_DRIVE_NOT_CONNECTED`; conectar; exportar → `200` con `createdSpreadsheet: true`; repetir → `false` y la misma URL; sábado → `400 NOT_ALLOWED`; fuera del periodo → `OUT_OF_RANGE`; `MEMBER` → `403`; sin token → `401`; `fake-revoked` → `409 GOOGLE_DRIVE_CONNECTION_INVALID`; en el log, ni nombres ni ids de Google
- [ ] 9.3 Con el cliente real de `backend/.env`: conectar una cuenta real en :3011, exportar un día, abrir la hoja en el navegador (la persona usuaria confirma el contenido), exportar otro día, enviar la hoja a la papelera y exportar (se crea otra) y desconectar
- [ ] 9.4 Parar el backend y comprobar que el puerto queda libre; documentar en `reports/<fecha>-step-9-curl-manual-testing-drive-export.md`, sin tokens, ids ni emails

## 10. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [ ] 10.1 Spec del informe del comedor: conectar con la pasarela falsa, exportar un día con lista y ver la confirmación con «Abrir la hoja», exportar otro día con el mismo enlace, el botón deshabilitado con aviso y enlace sin conexión, y la pestaña «Día» a 360 px sin desplazamiento horizontal ni violaciones de `axe`
- [ ] 10.2 Ejecutar en modo headless la spec y después `npm run test:e2e` completo (en segundo plano con un límite de 1 h)
- [ ] 10.3 Documentar en `reports/<fecha>-step-10-e2e-cypress-drive-export.md`

## 11. Documentación (MANDATORY)

- [ ] 11.1 `docs/User_Stories_MVP.md` (estado), `CLAUDE.md` (línea de Google Drive y del comedor) y `docs/Modelo_de_Datos/MODELO_DATOS.md` (uso de `spreadsheet_id`)
- [ ] 11.2 Aplicar la skill `update-docs`: `backend/CLAUDE.md` (exportación, pasarela ampliada, plazo conjunto y compara y sustituye), `frontend/CLAUDE.md` (acción de la pestaña «Día»), `docs/arquitectura/ARQUITECTURA_COMPLETA.md` (API de Sheets) y `docs/despliegue/PUESTA_EN_MARCHA.md` (habilitar la API de Google Sheets)
- [ ] 11.3 Volver a Sonnet en `.claude/settings.json` para implementar, ejecutar `graphify update .` y `openspec validate us-comedor-20-exportar-drive --strict`

## 12. Despliegue y comprobación en producción

- [ ] 12.1 Abrir la PR con los grupos 0–11 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [ ] 12.2 Con la API de Sheets habilitada, la persona usuaria conecta la cuenta del colegio en producción y exporta un día real; comprobar la hoja y una segunda exportación en la misma hoja
- [ ] 12.3 Documentar en `reports/<fecha>-step-12-production-drive-export.md`
