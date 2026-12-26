## ADDED Requirements

### Requirement: Exportar el informe de un día a la hoja de Google del colegio
El sistema MUST ofrecer `POST /api/dining/calendars/{id}/report/days/{date}/google-drive-export`, sin cuerpo, solo para `ADMIN` (un `MEMBER` recibe `403 FORBIDDEN` antes de cualquier validación). Un `id` que no es UUID, un calendario inexistente o de otro colegio MUST dar `404 NOT_FOUND`; un calendario archivado se puede exportar. La fecha MUST validarse antes de mirar la conexión: `400 VALIDATION_ERROR` con `INVALID_FORMAT` en `date` si no es `AAAA-MM-DD` válida, `OUT_OF_RANGE` si está fuera del periodo del calendario y `NOT_ALLOWED` si es sábado, domingo o un día marcado sin comedor. Hoy y los días futuros de comedor se pueden exportar.

Después, por este orden, la exportación MUST responder:
- `409 GOOGLE_DRIVE_NOT_CONFIGURED` si el despliegue no tiene la configuración de Google;
- `409 GOOGLE_DRIVE_NOT_CONNECTED` si el colegio no tiene conexión o no eligió carpeta;
- `409 GOOGLE_DRIVE_CONNECTION_INVALID` si la conexión ya está marcada como no válida, si el token guardado no se puede descifrar o si Google rechaza el permiso al renovarlo (en este caso la conexión queda marcada como no válida, igual que al leerla en «Configuración»);
- `409 GOOGLE_DRIVE_FOLDER_UNAVAILABLE` si la carpeta de destino no existe, está en la papelera o la cuenta ya no tiene acceso;
- `503 GOOGLE_DRIVE_UNAVAILABLE` si Google falla, responde con un error del servidor o el conjunto de llamadas a Google de la exportación supera 8 s.

Con éxito MUST responder `200` con `{ export: { date, spreadsheetUrl, rowCount, createdSpreadsheet } }`: `spreadsheetUrl` es `https://docs.google.com/spreadsheets/d/{id}/edit`, `rowCount` el número de filas de clase escritas y `createdSpreadsheet` si se creó una hoja nueva. La respuesta MUST ser `no-store`. MUST registrar `DINING_REPORT_DRIVE_EXPORTED` (`school_id`, `actor_id`, `calendar_id`, `date`, `row_count`, `created_spreadsheet`) o `DINING_REPORT_DRIVE_EXPORT_REJECTED` (`reason`: `not_configured`, `not_connected`, `connection_invalid`, `folder_unavailable` o `google_unavailable`), y ningún evento MUST llevar nombres de clases, de tipos de comida, del colegio, el correo de la cuenta, identificadores de Google ni tokens. Un `400` o un `404` no dejan evento.

#### Scenario: Exportar un día
- **GIVEN** un `ADMIN` con la cuenta de Google conectada y una carpeta elegida, y el 24/12/2026 como día de comedor del calendario
- **WHEN** envía `POST /api/dining/calendars/{id}/report/days/2026-12-24/google-drive-export`
- **THEN** recibe `200` con `date` `2026-12-24`, el enlace de la hoja, `rowCount` igual al número de clases del día y `createdSpreadsheet`
- **AND** el log tiene `DINING_REPORT_DRIVE_EXPORTED` con `row_count` y sin nombres ni identificadores de Google

#### Scenario: Un miembro no puede exportar
- **GIVEN** un usuario `MEMBER`
- **WHEN** envía la petición, incluso con una fecha inválida
- **THEN** recibe `403 FORBIDDEN`

#### Scenario: Calendario de otro colegio
- **WHEN** un `ADMIN` exporta con el `id` de un calendario de otro colegio o con un `id` que no es UUID
- **THEN** recibe `404 NOT_FOUND` y no se llama a Google

#### Scenario: Día sin comedor
- **WHEN** un `ADMIN` exporta un sábado, un día marcado sin comedor o un día fuera del periodo
- **THEN** recibe `400 VALIDATION_ERROR` con `NOT_ALLOWED` (o `OUT_OF_RANGE` fuera del periodo) en `date` y no se llama a Google

#### Scenario: Sin conexión o sin carpeta
- **GIVEN** un colegio que no ha conectado Google Drive, o que lo conectó sin elegir carpeta
- **WHEN** el `ADMIN` exporta un día de comedor
- **THEN** recibe `409 GOOGLE_DRIVE_NOT_CONNECTED` y el log tiene `DINING_REPORT_DRIVE_EXPORT_REJECTED` con `not_connected`

#### Scenario: Permiso revocado en Google
- **GIVEN** una conexión cuyo permiso se revocó desde la cuenta de Google
- **WHEN** el `ADMIN` exporta
- **THEN** recibe `409 GOOGLE_DRIVE_CONNECTION_INVALID`, la conexión queda marcada como no válida y `GET /api/google-drive` responde `INVALID`

#### Scenario: Carpeta borrada
- **GIVEN** una carpeta de destino que se envió a la papelera
- **WHEN** el `ADMIN` exporta
- **THEN** recibe `409 GOOGLE_DRIVE_FOLDER_UNAVAILABLE` y la hoja no se crea ni se modifica

#### Scenario: Google no responde
- **GIVEN** que Google tarda más de 8 s en el conjunto de llamadas o responde con un error del servidor
- **WHEN** el `ADMIN` exporta
- **THEN** recibe `503 GOOGLE_DRIVE_UNAVAILABLE` y la hoja queda como estaba o con el contenido completo del día, nunca a medias

#### Scenario: Despliegue sin configuración de Google
- **GIVEN** producción sin los parámetros de Google
- **WHEN** el `ADMIN` exporta
- **THEN** recibe `409 GOOGLE_DRIVE_NOT_CONFIGURED`

### Requirement: Contenido de la hoja del comedor
La exportación MUST sustituir el contenido entero de la primera pestaña de la hoja en **una sola operación** de la API de Sheets (si falla, la hoja queda como estaba), con lo escrito a mano incluido, y MUST escribir solo valores (sin tocar formatos). Los textos de la hoja MUST ir en castellano sea cual sea el idioma de la interfaz. El contenido MUST ser:
- **A1:** la fecha en `DD/MM/AAAA`, como texto; el resto de la fila 1, vacío.
- **Fila 2:** A2 vacía y, por cada tipo de comida del catálogo del colegio (todos, tengan o no asistentes ese día), una columna con su nombre seguida de una columna «Observaciones»; después, solo si algún asistente del día no tiene tipo de comida, «Sin tipo de comida» y su «Observaciones»; y al final «TOTAL». Los tipos MUST ir por nombre con la comparación del castellano y, a igual nombre, por `id` (el orden de `GET /api/meal-types`).
- **Una fila por clase:** en la columna A «{curso} {clase}», y las mismas clases y en el mismo orden que el desglose por clase del informe de ese día (también las que no tienen lista). En cada columna de tipo, el número de asistentes de esa clase con ese tipo de comida; las columnas «Observaciones» vacías; y en «TOTAL» los asistentes de la clase. Cuentan los alumnos con asistencia marcada, también los añadidos, con su tipo de comida de hoy; un alumno sin tipo, borrado o con un tipo de otro colegio cuenta como «Sin tipo de comida». Una cifra 0 MUST dejar la celda vacía, salvo en «TOTAL», que MUST decir 0.
- **Última fila:** «TOTAL» en A, la suma de cada columna de tipo (vacía si es 0), las «Observaciones» vacías y el total general, que MUST coincidir con los asistentes del día del informe.

Las cifras MUST escribirse como números y los nombres y la fecha como texto, sin que la hoja los interprete como fórmulas o fechas. La hoja MUST NOT contener nombres de alumnos, observaciones, becas ni ningún otro dato de los alumnos.

#### Scenario: Cabecera y recuentos
- **GIVEN** un colegio con los tipos «Menú general» y «Menú musulmán» y, el 24/12/2026, 9 «Menú general» y 4 «Menú musulmán» en «1º Primaria A»
- **WHEN** se exporta ese día
- **THEN** A1 dice «24/12/2026», la fila 2 dice «», «Menú general», «Observaciones», «Menú musulmán», «Observaciones», «TOTAL»
- **AND** la fila de «1º Primaria A» dice 9, vacío, 4, vacío y 13

#### Scenario: Clase sin lista
- **GIVEN** que «2º Primaria B» no tiene lista ese día
- **WHEN** se exporta
- **THEN** su fila aparece en el orden del informe con las columnas de tipo vacías y 0 en «TOTAL»

#### Scenario: Asistentes sin tipo de comida
- **GIVEN** que 2 asistentes del día no tienen tipo de comida
- **WHEN** se exporta
- **THEN** antes de «TOTAL» aparecen «Sin tipo de comida» y su «Observaciones», con esos 2 asistentes en la fila de su clase

#### Scenario: Todos con tipo
- **GIVEN** que todos los asistentes del día tienen tipo de comida
- **WHEN** se exporta
- **THEN** no aparece la columna «Sin tipo de comida»

#### Scenario: Tipo sin asistentes
- **GIVEN** un tipo «Sin gluten» sin asistentes ese día
- **WHEN** se exporta
- **THEN** su columna aparece en la cabecera con todas sus cifras vacías

#### Scenario: Fila TOTAL
- **GIVEN** un día con 120 asistentes en el informe
- **WHEN** se exporta
- **THEN** la última fila dice «TOTAL», la suma de cada tipo y 120 en la columna «TOTAL»

#### Scenario: Lo escrito a mano desaparece
- **GIVEN** una hoja con observaciones y filas escritas a mano tras la última exportación
- **WHEN** se vuelve a exportar
- **THEN** la hoja solo contiene la tabla del día exportado

#### Scenario: Nombres que parecen fórmulas
- **GIVEN** una clase llamada «=SUMA(A1)»
- **WHEN** se exporta
- **THEN** su celda contiene ese texto literal y no una fórmula

### Requirement: Una sola hoja reutilizada por colegio
La primera exportación de un colegio MUST crear, en su carpeta de destino, una hoja de cálculo de Google llamada «Comedor · {nombre del colegio}» y recordarla en la conexión; las siguientes MUST escribir en esa misma hoja sin crear otro fichero ni cambiarle el nombre. Si la hoja recordada ya no existe, está en la papelera o la aplicación ya no puede verla, la exportación MUST crear otra en la carpeta de destino y recordar la nueva. Volver a conectar la cuenta o cambiar de carpeta MUST olvidar la hoja (la siguiente exportación crea otra). Si dos exportaciones simultáneas crean una hoja cada una, MUST quedar recordada una sola, ambas MUST escribir en ella y la sobrante MUST borrarse (si el borrado falla, se registra y la exportación no falla).

#### Scenario: Primera exportación
- **GIVEN** un colegio «CEIP Les Arts» conectado con carpeta y sin hoja
- **WHEN** el `ADMIN` exporta el 24/12/2026
- **THEN** se crea en la carpeta la hoja «Comedor · CEIP Les Arts» con los datos del día, la respuesta lleva `createdSpreadsheet: true` y la conexión la recuerda

#### Scenario: Exportar otro día
- **GIVEN** que la hoja ya existe
- **WHEN** el `ADMIN` exporta el 25/12/2026, o el mismo día otra vez
- **THEN** se escribe en la misma hoja, sin crear otro fichero, y la respuesta lleva `createdSpreadsheet: false`

#### Scenario: Hoja enviada a la papelera
- **GIVEN** que alguien envió la hoja recordada a la papelera
- **WHEN** el `ADMIN` exporta
- **THEN** se crea otra hoja en la carpeta de destino y la conexión recuerda la nueva

#### Scenario: Cambio de carpeta
- **GIVEN** un colegio con hoja que vuelve a conectar la cuenta eligiendo otra carpeta
- **WHEN** el `ADMIN` exporta
- **THEN** se crea una hoja nueva en la carpeta nueva

#### Scenario: Dos exportaciones a la vez sin hoja
- **GIVEN** un colegio sin hoja
- **WHEN** llegan dos exportaciones a la vez
- **THEN** la conexión recuerda una sola hoja, las dos respuestas llevan su enlace y no queda una segunda hoja en la carpeta

### Requirement: Botón «Exportar a Google Drive» en la pestaña «Día»
La pestaña «Día» del informe del comedor MUST mostrar, junto a «Exportar a HTML», el botón «Exportar a Google Drive» (`dining.report.drive.button`; «Export to Google Drive» en inglés) con la ayuda «Sustituye el contenido de la hoja» (`dining.report.drive.hint`; «Replaces the sheet's content») asociada por `aria-describedby`. «Mes» y «Calendario» MUST NOT mostrarlo. Al abrir la página, el estado de la conexión se lee una vez con `GET /api/google-drive`:
- `NOT_CONFIGURED`: el botón MUST NOT aparecer;
- `DISCONNECTED`, o `CONNECTED` sin carpeta: el botón MUST estar deshabilitado y debajo MUST decir «Conecta Google Drive en Configuración para exportar» con un enlace a `/configuracion`;
- `INVALID`: deshabilitado, con «La conexión con Google ya no es válida. Vuelve a conectarla en Configuración» y el enlace;
- si la lectura falla, el botón MUST estar habilitado y decide la exportación.

En un día sin comedor el botón MUST estar deshabilitado. Al pulsarlo MUST enviar una sola exportación, decir «Exportando…» y estar deshabilitado hasta la respuesta (una segunda pulsación no envía otra). Con éxito MUST anunciar en un `role="status"` «Informe del {DD/MM/AAAA} exportado a Google Drive» con el enlace «Abrir la hoja» (en otra pestaña, `rel="noopener noreferrer"`, solo si la URL es `https`). Los errores MUST mostrarse en lenguaje claro: `GOOGLE_DRIVE_NOT_CONNECTED` y `GOOGLE_DRIVE_NOT_CONFIGURED` con el texto de conexión y el enlace; `GOOGLE_DRIVE_FOLDER_UNAVAILABLE` con «La carpeta de destino ya no está disponible. Elige otra en Configuración» y el enlace; `GOOGLE_DRIVE_CONNECTION_INVALID` con «La conexión con Google ya no es válida. Vuelve a conectarla en Configuración» y el enlace (y el botón pasa a deshabilitado); y `GOOGLE_DRIVE_UNAVAILABLE`, un error de red o cualquier otro con «No se pudo exportar a Google Drive. Inténtalo de nuevo» en un `role="alert"`. Un `403` MUST tratarse como en el resto del informe. Cambiar de día MUST quitar el aviso anterior. Todos los textos MUST ir por i18n (es y en). El botón MUST medir al menos 44 px de alto, los botones de acciones MUST repartirse a 360 px sin desplazamiento horizontal y la pestaña MUST NOT tener violaciones de `axe`.

#### Scenario: Ver el botón
- **GIVEN** un `ADMIN` con la cuenta conectada y carpeta elegida
- **WHEN** abre la pestaña «Día» de un día de comedor
- **THEN** ve «Exportar a Google Drive» habilitado junto a «Exportar a HTML», con la ayuda «Sustituye el contenido de la hoja»

#### Scenario: Solo en «Día»
- **WHEN** el administrador abre «Mes» o «Calendario»
- **THEN** no aparece «Exportar a Google Drive»

#### Scenario: Sin conexión
- **GIVEN** un colegio sin conexión con Google Drive, o conectado sin carpeta
- **WHEN** el administrador abre «Día»
- **THEN** el botón está deshabilitado y debajo dice «Conecta Google Drive en Configuración para exportar» con un enlace a `/configuracion`

#### Scenario: Despliegue sin Google
- **GIVEN** `GET /api/google-drive` responde `NOT_CONFIGURED`
- **WHEN** el administrador abre «Día»
- **THEN** no aparece el botón

#### Scenario: Día sin comedor
- **WHEN** el administrador elige un sábado en «Día»
- **THEN** «Exportar a Google Drive» está deshabilitado

#### Scenario: Exportar con éxito
- **GIVEN** el día 24/12/2026 elegido
- **WHEN** el administrador pulsa «Exportar a Google Drive»
- **THEN** el botón dice «Exportando…» y está deshabilitado
- **AND** al responder, un `role="status"` dice «Informe del 24/12/2026 exportado a Google Drive» con el enlace «Abrir la hoja», que se abre en otra pestaña

#### Scenario: Doble pulsación
- **WHEN** el administrador pulsa el botón dos veces seguidas
- **THEN** se envía una sola exportación

#### Scenario: Carpeta no disponible
- **GIVEN** la exportación responde `409 GOOGLE_DRIVE_FOLDER_UNAVAILABLE`
- **WHEN** termina
- **THEN** se ve «La carpeta de destino ya no está disponible. Elige otra en Configuración» con el enlace a `/configuracion`

#### Scenario: Conexión no válida al exportar
- **GIVEN** la exportación responde `409 GOOGLE_DRIVE_CONNECTION_INVALID`
- **WHEN** termina
- **THEN** se ve «La conexión con Google ya no es válida. Vuelve a conectarla en Configuración» con el enlace y el botón queda deshabilitado

#### Scenario: Google no responde
- **GIVEN** la exportación responde `503 GOOGLE_DRIVE_UNAVAILABLE` o falla la red
- **WHEN** termina
- **THEN** un `role="alert"` dice «No se pudo exportar a Google Drive. Inténtalo de nuevo» y el botón vuelve a estar habilitado

#### Scenario: Cambiar de día
- **GIVEN** el aviso de una exportación terminada
- **WHEN** el administrador elige otro día
- **THEN** el aviso desaparece

#### Scenario: Interfaz en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el administrador exporta con éxito el 24/12/2026
- **THEN** el botón dice «Export to Google Drive» y el aviso «Report for 24/12/2026 exported to Google Drive» con el enlace «Open the sheet»

#### Scenario: Accesible a 360 px
- **GIVEN** una pantalla de 360 px
- **WHEN** el administrador mira las acciones de «Día»
- **THEN** «Exportar a HTML» y «Exportar a Google Drive» miden al menos 44 px, no hay desplazamiento horizontal y `axe` no encuentra violaciones

### Requirement: Exportación a Google Drive de extremo a extremo
El E2E con la pasarela falsa de Google MUST recorrer: conectar la cuenta en «Configuración», abrir la pestaña «Día» de un día con asistencia, exportar y ver la confirmación con el enlace; exportar otro día y comprobar (con la pasarela falsa) que se reutilizó la misma hoja; ver el botón deshabilitado con el aviso y el enlace sin conexión; y comprobar a 360 px que no hay desplazamiento horizontal ni violaciones de `axe`.

#### Scenario: Recorrido completo
- **GIVEN** un `ADMIN` que conecta la cuenta con la pasarela falsa y un día con lista
- **WHEN** abre «Día», pulsa «Exportar a Google Drive» y después exporta otro día
- **THEN** ve las dos confirmaciones con «Abrir la hoja» y las dos respuestas llevan el mismo enlace

#### Scenario: Sin conexión de extremo a extremo
- **GIVEN** un colegio nuevo sin conexión
- **WHEN** el `ADMIN` abre «Día»
- **THEN** el botón está deshabilitado con el aviso y el enlace a `/configuracion`
