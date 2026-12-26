## Why

Cocina necesita cada día los recuentos del comedor por clase y tipo de comida, y hoy el administrador los copia a mano desde el informe a una hoja de cálculo. Con la cuenta de Google del colegio ya conectada (US-CONFIG-DRIVE, en producción desde el 2026-12-25), un botón puede escribirlos en la misma hoja de siempre (US-COMEDOR-20 de `docs/User_Stories_MVP.md`; amplía el módulo de comedor del PRD §3 —asistencia diaria e informes— y la validó el responsable de producto el 2026-12-24, fuera del PRD).

## What Changes

- Nuevo endpoint `POST /api/dining/calendars/{id}/report/days/{date}/google-drive-export` (solo `ADMIN`): calcula los recuentos del día por clase y tipo de comida con el mismo cálculo que el informe y los escribe en la hoja de Google del colegio en una sola operación de la API de Sheets.
- La primera exportación crea en la carpeta de destino la hoja «Comedor · {nombre del colegio}» y la aplicación la recuerda (`google_drive_connections.spreadsheet_id`, columna que ya existe); las siguientes sustituyen su contenido entero. Si la hoja se borró o está en la papelera, se crea otra.
- Contenido: la fecha en A1; en la fila 2, por cada tipo de comida del colegio su nombre y una columna «Observaciones» vacía, «Sin tipo de comida» si hace falta y «TOTAL»; una fila por clase y una fila «TOTAL». Solo recuentos: ningún dato de los alumnos.
- La pasarela de Google gana las llamadas de Drive y Sheets que hacen falta (estado de un fichero, crear la hoja, escribirla y borrar una hoja sobrante), con sus implementaciones real y falsa.
- Códigos de error nuevos: `GOOGLE_DRIVE_NOT_CONNECTED`, `GOOGLE_DRIVE_CONNECTION_INVALID`, `GOOGLE_DRIVE_FOLDER_UNAVAILABLE` y `GOOGLE_DRIVE_UNAVAILABLE`.
- En la pestaña «Día» del informe del comedor, el botón «Exportar a Google Drive» junto a «Exportar a HTML», con sus estados (sin conexión, conexión no válida, día sin comedor, exportando), la confirmación con el enlace «Abrir la hoja» y los avisos de error.
- Eventos de log `DINING_REPORT_DRIVE_EXPORTED` y `DINING_REPORT_DRIVE_EXPORT_REJECTED`, sin nombres ni identificadores de Google.
- **Ajuste sobre la historia:** el criterio 21 suponía 20 s de espera; la API corta cada petición a los 10 s (`REQUEST_TIMEOUT_MS`) y la Lambda a los 15 s, así que las llamadas a Google de una exportación tienen un plazo conjunto de 8 s (ver `design.md`).

Fuera de alcance: exportar «Mes» o «Calendario»; las filas «LLEVAR», «PROFES», «DIETA BLANDA» o el resumen de texto de la hoja de ejemplo; formatos (negritas, colores, anchos); conservar lo escrito a mano en la hoja; varias hojas o pestañas; exportar automáticamente; cambiar el nombre de la hoja después de crearla.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `dining-reports`: añade la exportación del informe de un día a la hoja de Google del colegio (endpoint, contenido de la hoja, reutilización, errores y el botón de la pestaña «Día»).

## Impact

- **Backend:** caso de uso nuevo en `application/dining/`, función pura de la hoja en `domain/dining/`, una consulta agregada nueva en el repositorio del informe (asistentes por clase y tipo de un día), métodos nuevos en `GoogleDriveGateway` (`HttpGoogleDriveGateway` y `FakeGoogleDriveGateway`) y en `GoogleDriveConnectionRepository` (recordar la hoja), ruta en `diningCalendarsRouter`, cuatro códigos de error.
- **Frontend:** `DiningReportPage` (pestaña «Día»), un servicio de exportación, textos en `es.json` y `en.json`, tipos regenerados.
- **Contrato:** `docs/api-spec.yml` (endpoint, esquemas y códigos de error).
- **Modelo de datos:** sin migración; empieza a usarse `google_drive_connections.spreadsheet_id` (se documenta en `MODELO_DATOS.md`).
- **Infraestructura:** sin cambios en CDK. La persona usuaria habilita la API de Google Sheets en el proyecto de Google Cloud (`PUESTA_EN_MARCHA.md`).
- **Dependencias:** ninguna nueva (`fetch`, como el resto de la pasarela).
