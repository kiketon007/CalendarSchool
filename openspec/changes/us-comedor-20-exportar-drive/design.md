## Context

US-CONFIG-DRIVE (`openspec/specs/school-google-drive/`, en producción desde el 2026-12-25) deja a cada colegio con una fila en `google_drive_connections`: la cuenta, el token de renovación cifrado (AES-256-GCM), la carpeta elegida en la propia autorización (permiso `drive.file`) y una columna `spreadsheet_id` nula que se reservó para esta historia y que conectar de nuevo vuelve a poner a nulo. Las llamadas a Google están detrás del puerto `GoogleDriveGateway` (`application/googleDrive`), con tres implementaciones que elige `createGoogleDriveGateway`: `HttpGoogleDriveGateway` (`fetch`, sin `googleapis`), `FakeGoogleDriveGateway` (desarrollo, tests y E2E) y ninguna en producción sin configuración.

El informe del comedor (`GetDiningReport` + `buildDiningReport`, puro) ya calcula, para un rango de un día, las clases esperadas en su orden (`days[0].classes`, con las que no tienen lista) y los asistentes por tipo (`mealTypes`, una consulta agregada en `PrismaDiningReportRepository.getData`). Falta el cruce clase × tipo.

Límites de la plataforma: `requestTimeout` corta cada petición de la API a los 10 s (`REQUEST_TIMEOUT_MS`) y la Lambda de la API tiene 15 s. La historia (criterio 21, `[Asumido]`) suponía 20 s.

## Goals / Non-Goals

**Goals:**
- Exportar el informe de un día a una hoja de cálculo reutilizada, en una sola escritura atómica.
- Recuentos idénticos a los del informe (mismas filas de asistencia, mismas clases y mismo orden).
- Errores de Google distinguibles por el administrador y nunca una hoja a medias.
- Sin migración, sin dependencias nuevas y sin cambios de infraestructura.

**Non-Goals:**
- Exportar «Mes» o «Calendario», formatos de celda, varias pestañas, exportación automática o programada.
- Conservar lo escrito a mano (la historia acepta que se pierde).
- Renombrar la hoja si cambia el nombre del colegio.

## Decisions

### D1. Endpoint bajo el informe del calendario
`POST /api/dining/calendars/{id}/report/days/{date}/google-drive-export` en `diningCalendarsRouter`, que ya aplica `requireRole('ADMIN')` a todo el router (el `403` va antes que el `id` y la fecha). `POST` sin cuerpo porque tiene efectos fuera (crea y escribe un fichero) y no es idempotente en el primer uso. Responde `200` con `{ export: { date, spreadsheetUrl, rowCount, createdSpreadsheet } }`; `no-store` como todo `/api`.
- *Alternativa descartada:* `POST /api/google-drive/exports` con el calendario y la fecha en el cuerpo. Separa la exportación del informe que exporta y duplicaría la validación de calendario y día.

### D2. Orden de comprobaciones
`requireRole` → `id` UUID (`404`) → `date` (`INVALID_FORMAT`) → calendario del colegio (`DiningCalendarNotFound`, `404`; vale archivado) → día de comedor (`OUT_OF_RANGE` fuera del periodo, `NOT_ALLOWED` en fin de semana o día cerrado, con `diningDaysBetween`) → pasarela configurada (`GOOGLE_DRIVE_NOT_CONFIGURED`) → conexión con carpeta (`GOOGLE_DRIVE_NOT_CONNECTED`) → `invalid_at` nulo (`GOOGLE_DRIVE_CONNECTION_INVALID`) → datos del informe → llamadas a Google, la primera de las cuales descifra el token y lo renueva (si no se descifra o Google lo rechaza, `GOOGLE_DRIVE_CONNECTION_INVALID`). Lo barato y lo que no depende de Google va primero: una fecha mala nunca llama a Google y una base de datos caída tampoco.

### D3. El cruce clase × tipo, del mismo cálculo que el informe
`PrismaDiningReportRepository` gana `getDayMealTypesByClass(schoolId, calendarId, date)`: la misma consulta que el recuento por tipo del día (asistencias `attended` de las listas de ese día y calendario, `LEFT JOIN students` y `LEFT JOIN meal_types` filtrados por el colegio de la lista) con `GROUP BY l.class_id, mt.id`. Un alumno sin tipo, borrado o con un tipo ajeno cae en el grupo nulo. Las filas de la hoja salen de `buildDiningReport` para ese día (`days[0].classes`: clases esperadas y su orden) y las columnas, del catálogo completo (`MealTypeRepository`, ordenado con `compareText` y desempate por `id`, como `ListMealTypes`). Así el total general es por construcción `days[0].attendees` y un test de integración lo compara con el informe.
- *Alternativa descartada:* calcular el cruce en memoria leyendo las asistencias una a una. Más datos por la red sin necesidad; la agregación ya es el patrón del informe.

### D4. La hoja, una función pura del dominio
`buildDiningDaySheet` (`domain/dining/diningDaySheet.ts`) recibe la fecha, las clases del día, los tipos del catálogo y el cruce, y devuelve una matriz de celdas `{ kind: 'text' | 'number' | 'empty' }`. Contiene todas las reglas de la spec (A1, cabecera con «Observaciones», «Sin tipo de comida» solo si hace falta, vacío para 0 salvo en «TOTAL», fila «TOTAL»). Los textos fijos («Observaciones», «Sin tipo de comida», «TOTAL») están en castellano en el dominio: la hoja es un documento del colegio para cocina, no la interfaz, y el backend no tiene i18n. Se prueba con una tabla `test-fixtures/dining-day-sheet.json`.

### D5. Escritura atómica con la API de Sheets
La escritura es **un** `POST https://sheets.googleapis.com/v4/spreadsheets/{id}:batchUpdate`, que Google valida entero y aplica entero o nada. Antes, un `GET …/spreadsheets/{id}?fields=sheets.properties(sheetId,index,gridProperties)` localiza la primera pestaña (el usuario pudo borrar o reordenar pestañas) y su tamaño. El lote lleva, si hace falta, un `appendDimension` de filas o columnas (una hoja nueva tiene 26 columnas y 12 tipos dan 27) y un `updateCells` con `range` = la pestaña entera y `fields: "userEnteredValue"`: lo que el lote no cubre se borra (también lo escrito a mano) y los formatos no se tocan. Las celdas van como `stringValue` o `numberValue`, así que un nombre «=SUMA(A1)» o la fecha no se interpretan.
- *Alternativa descartada:* subir un CSV con `files.update` de Drive (conversión). No necesita la API de Sheets, pero la hoja interpretaría la fecha y los textos según su configuración regional y no permite garantizar texto literal.
- *Alternativa descartada:* `values.clear` + `values.update`. Son dos llamadas: un fallo entre ellas deja la hoja vacía.

### D6. Crear y reencontrar la hoja con Drive
La hoja se crea con `POST https://www.googleapis.com/drive/v3/files` (`name: "Comedor · {colegio}"`, `mimeType: application/vnd.google-apps.spreadsheet`, `parents: [folderId]`): la API de Sheets no puede crear dentro de una carpeta. Con `drive.file`, la aplicación ve la carpeta (elegida en el selector) y los ficheros que ella crea. Antes de escribir se mira el estado de la carpeta y de la hoja recordada con `files.get?fields=id,trashed` (`404`, `403` o `trashed` → no disponible; un `403` cuyo motivo es de saturación o de cuota, `rateLimitExceeded`, `userRateLimitExceeded` o `quotaExceeded`, es un fallo de Google y no «hoja perdida»: dar por perdida una hoja que existe crearía otra duplicada). Carpeta no disponible → `GOOGLE_DRIVE_FOLDER_UNAVAILABLE` y no se crea nada; hoja no disponible → se crea otra.

### D7. Recordar la hoja sin bloqueos largos
No se abre una transacción mientras se llama a Google (hasta 8 s con el _pooler_ en modo transacción y `poolMax: 2` en Lambda). `GoogleDriveConnectionRepository` gana `replaceSpreadsheet(schoolId, expected: string | null, next: string): Promise<boolean>`, un `updateMany` condicionado a `spreadsheet_id IS NOT DISTINCT FROM expected` (compara y sustituye). Flujo: crear la hoja → `replaceSpreadsheet(old, new)`; si devuelve `false` (otra exportación ganó, o se reconectó la cuenta), se borra la hoja recién creada (`files.delete`, mejor esfuerzo; un fallo solo se registra) y se relee la conexión para escribir en la que quedó recordada. La escritura (D5) va **después** de fijar la hoja, así que nunca se escribe dos veces ni queda una hoja con datos sin recordar.

### D8. La pasarela gana cuatro llamadas y un plazo conjunto
`GoogleDriveGateway` añade `fileState(accessToken, id, signal)` → `'AVAILABLE' | 'MISSING'`, `createSpreadsheet(accessToken, { title, folderId }, signal)` → id, `writeFirstSheet(accessToken, spreadsheetId, cells, signal)` (D5) y `deleteFile(accessToken, id, signal)`; `accessToken` acepta también un `signal` opcional. Errores: los de siempre (`GoogleGrantInvalid`, `GoogleUnavailable`) y `GoogleFileNotFound` (`404`/`403` de un fichero, que el caso de uso traduce según el fichero). El caso de uso crea **un** `AbortSignal.timeout(8_000)` (`DRIVE_EXPORT_DEADLINE_MS`) para todas las llamadas de la exportación, combinado en el adaptador con el límite propio de cada llamada (`AbortSignal.any`); al agotarse → `GoogleUnavailable` → `503`. 8 s deja margen bajo los 10 s de `requestTimeout` (lectura del informe incluida) y bajo los 15 s de la Lambda.
- `FakeGoogleDriveGateway` guarda las hojas en memoria (título, carpeta, celdas, papelera) y expone en desarrollo y E2E un modo de fallo por nombre del colegio o por carpeta (`fake-folder-missing`), además de leer lo escrito para los tests.
- *Alternativa descartada:* un puerto `GoogleSheetsGateway` aparte. Duplicaría la elección real/falsa/ninguna y el manejo de errores para cuatro métodos que usan el mismo token.
- *Alternativa descartada:* subir `requestTimeout` y la Lambda para respetar los 20 s de la historia. Afecta a toda la API por una llamada; 8 s sobran para 4–5 llamadas de unos cientos de milisegundos.

### D9. Caso de uso y capas
- `domain/dining/diningDaySheet.ts`: `buildDiningDaySheet` (pura).
- `application/dining/exportDiningDayToGoogleDrive.ts`: `ExportDiningDayToGoogleDrive` (orquesta D2–D8) con los puertos que ya existen (`DiningCalendarRepository`, `DiningReportRepository`, `MealTypeRepository`, `SchoolNameReader` para el nombre del colegio (un puerto nuevo de una sola operación, `domain/school/`, con `PrismaSchoolNameReader`: no existía ninguno que diera el nombre por identificador), `GoogleDriveConnectionRepository`, `TokenCipher`, `GoogleDriveGateway | null`, `Clock`, logger). Reutiliza la renovación del token de `GetGoogleDriveConnection` extrayéndola a `googleAccessTokenFor` (ya prevista en el diseño de US-CONFIG-DRIVE): descifrar → `accessToken` → con `GoogleGrantInvalid`, `markInvalid`.
- `infrastructure/`: la consulta nueva en `PrismaDiningReportRepository`, `replaceSpreadsheet` en `PrismaGoogleDriveConnectionRepository`, los métodos nuevos en las dos pasarelas.
- `presentation/dining/diningCalendarsRouter.ts`: la ruta; errores nuevos en `errorHandler.ts` (`GoogleDriveNotConnected` y `GoogleDriveConnectionInvalid` → `409`, `GoogleDriveFolderUnavailable` → `409`, `GoogleDriveUnavailable` → `503`) y en `ERROR_CODES` y el enum `ErrorCode` del contrato.
- Eventos: `DINING_REPORT_DRIVE_EXPORTED` y `DINING_REPORT_DRIVE_EXPORT_REJECTED` (spec); el borrado fallido de una hoja sobrante es un `warn` `orphan_spreadsheet_not_deleted` sin el id.

### D10. Frontend
- `services/diningDriveExportService.ts`: `exportDayToGoogleDrive(calendarId, date)` → resultado discriminado (`exported` con la URL solo si es `https://docs.google.com/`, `notConnected`, `notConfigured`, `connectionInvalid`, `folderUnavailable`, `forbidden`, `failed`).
- `DiningReportPage`: en la pestaña «Día» lee el estado con `googleDriveService` (el de US-CONFIG-DRIVE) una vez al montar; un componente `DriveExportAction` junto a «Exportar a HTML» con el botón, la ayuda, el aviso de conexión y el resultado (`role="status"` o `role="alert"`). Una `ref` evita el doble envío además del `disabled`. El aviso se limpia al cambiar de día.
- Textos nuevos en `dining.report.drive.*` (es y en); tipos regenerados con `api:types`.

### D11. Contrato y modelo de datos
`docs/api-spec.yml`: el endpoint, `DiningDriveExport` y los cuatro códigos nuevos en `ErrorCode`. Sin migración: `MODELO_DATOS.md` documenta que `spreadsheet_id` guarda la hoja del comedor (se olvida al reconectar o si deja de existir).

### D12. Seguridad y aislamiento
La conexión, el calendario y los datos se leen siempre con el `schoolId` de la identidad; el token solo existe descifrado en memoria durante la exportación y nunca va a logs ni respuestas. La hoja solo lleva recuentos y nombres de clases y tipos (no son datos personales); la `spreadsheetUrl` es la única referencia a Google que sale, solo hacia el `ADMIN`. El frontend solo abre `https://docs.google.com/…`.

## Risks / Trade-offs

- [La API de Google Sheets no está habilitada en el proyecto de Google Cloud] → la persona usuaria la habilita (grupo 1 de `tasks.md` lo comprueba con el cliente real antes de programar; documentado en `PUESTA_EN_MARCHA.md`). Sin ella, `batchUpdate` responde `403` y la exportación da `503`.
- [`drive.file` no permitiera crear en la carpeta elegida o escribir con Sheets] → comprobación real en el grupo 1; la documentación de Google indica que `drive.file` vale para Drive y Sheets en los ficheros que crea la aplicación.
- [Cinco llamadas a Google en serie] → plazo conjunto de 8 s y `503` claro; la hoja nunca queda a medias (D5).
- [Una exportación borra lo escrito a mano] → la ayuda del botón lo advierte; aceptado en la historia.
- [Dos exportaciones simultáneas] → compara y sustituye (D7); como mucho se crea y se borra una hoja sobrante.
- [La hoja se queda con el nombre antiguo del colegio] → aceptado (fuera de alcance).

## Migration Plan

1. Sin migración de base de datos ni cambios de CDK.
2. Antes de desplegar, la persona usuaria habilita la API de Google Sheets en el proyecto de Google Cloud del cliente OAuth (no hace falta reconectar: el permiso `drive.file` no cambia).
3. Desplegar; comprobar en producción una exportación real (grupo final de `tasks.md`).
4. Vuelta atrás: revertir el despliegue; la columna `spreadsheet_id` puede quedarse con valor, la conexión sigue funcionando.

## Open Questions

- Ninguna de producto. El plazo de 8 s sustituye a los 20 s supuestos en el criterio 21; se comunica al responsable de producto con la propuesta.
