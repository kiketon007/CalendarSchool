# Paso 1: comprobación de la API de Sheets con `drive.file` (us-comedor-20-exportar-drive)

Fecha: 2026-12-26. Rama: `feature/us-comedor-20-exportar-drive`.

## Preparación

- La persona usuaria habilitó la API de Google Sheets en el proyecto de Google Cloud del cliente OAuth de desarrollo (tarea 1.1).
- Script de comprobación en el scratchpad (no se versiona). Es independiente del backend, igual que la comprobación del selector de US-CONFIG-DRIVE: escucha en :3011 (el `redirect_uri` dado de alta), lee el cliente de `backend/.env` sin imprimirlo, pide `drive.file` con el selector de carpeta y, con el token en memoria, hace las mismas llamadas que hará la pasarela (`design.md` D5–D6). Así no hace falta guardar ni descifrar una conexión en la base. Solo imprime códigos de estado, tiempos y comprobaciones booleanas: ni tokens, ni ids, ni el email.
- Al terminar borra la hoja de prueba y revoca el permiso.

## Resultado

| # | Llamada | Resultado |
| --- | --- | --- |
| — | Intercambio del código | `200`; permiso concedido: solo `drive.file` |
| 1 | `files.get` de la carpeta elegida (`fields=id,trashed,mimeType`) | `200` (333 ms); no está en la papelera; es una carpeta |
| 2 | `files.get` de un id que no existe | `404` |
| 3 | `files.create` de una hoja (`mimeType` de hoja de cálculo, `parents` = la carpeta) | `200` (1666 ms) |
| 4 | `spreadsheets.get?fields=sheets.properties(sheetId,index,gridProperties)` | `200` (1152 ms); una pestaña, `index` 0, rejilla de 1000 × 26 |
| 5 | `batchUpdate` con `appendDimension` (4 columnas) y `updateCells` de la pestaña entera (`fields: "userEnteredValue"`) | `200` (1006 ms) |
| 6 | Lectura de lo escrito (`includeGridData`) | 5 filas y 40 celdas con valor, las esperadas; «=SUMA(A1)» se guarda como texto literal, no como fórmula; los números se guardan como números; la columna 30 (AD) existe; el 0 se guarda |
| 7 | Segunda escritura, más corta (3 filas × 4 columnas) | `200` (986 ms); sin `appendDimension`; la rejilla ya era de 1000 × 30 |
| 8 | Lectura | 6 celdas con valor, las esperadas: todo lo de la primera escritura fuera de la nueva tabla queda vacío |
| 9 | `files.update` con `trashed: true` | `200` |
| 10 | `files.get` de la hoja en la papelera | `200` con `trashed=true` |
| 11 | `files.delete` | `204` |
| 12 | `files.get` tras borrar | `404` |
| — | Revocación del permiso | `200` |

## Conclusiones

- `drive.file` basta para todo el diseño: crear la hoja en la carpeta elegida en el selector, leerla y escribirla con la API de Sheets, detectar la papelera y borrarla. No hace falta otro permiso ni cambiar el cliente OAuth.
- D5 se confirma tal cual:
  - una hoja nueva tiene 26 columnas, así que hace falta `appendDimension`;
  - `updateCells` con el `range` de la pestaña entera vacía lo que no cubren las filas nuevas, con lo que una exportación más corta no deja restos;
  - `stringValue` impide que un texto se interprete como fórmula.
- D6 se confirma: un id inexistente o borrado devuelve `404`, y uno en la papelera devuelve `200` con `trashed=true`.
- Tiempos: la peor exportación, la primera, suma unos 4,5 s (renovar el token, comprobar la carpeta, crear, leer la pestaña y escribir). Cabe en el plazo conjunto de 8 s (D8). Las siguientes exportaciones no crean la hoja y rondan los 2,5–3 s.
- No hay que cambiar `design.md`, la spec ni `tasks.md`.
