# dining-calendar Specification

## Purpose
Define el calendario del comedor de cada colegio (US-COMEDOR-1): un calendario vigente con su periodo de hasta 12 meses, los días laborables sin comedor y el precio por persona y día por tramos que cambia desde mañana en hora de Madrid, su archivado manual y de solo lectura, la API `/api/dining/calendars` solo para `ADMIN`, las páginas de `/comedor`, su accesibilidad y su E2E. Origen: cambio `us-comedor-calendario`.
## Requirements
### Requirement: Modelo del calendario del comedor
El sistema MUST guardar los calendarios del comedor en tres tablas:
- `dining_calendars`: `id` (UUIDv7), `school_id` (FK → `schools`), `name` (`VARCHAR(50)`), `normalized_name`, `start_date` y `end_date` (`DATE`), `archived_at` (`TIMESTAMPTZ`, nulo mientras está vigente), `created_at` y `updated_at`. Índice único (`school_id`, `normalized_name`) e índice único parcial sobre `school_id` `WHERE archived_at IS NULL` (un solo calendario vigente por colegio). `CHECK` `end_date >= start_date`.
- `dining_closed_days`: `calendar_id` (FK con borrado en cascada) y `date` (`DATE`), con clave primaria (`calendar_id`, `date`) y un `CHECK` que impide guardar un sábado o un domingo.
- `dining_prices`: `calendar_id` (FK con borrado en cascada), `effective_from` (`DATE`), `price_cents` (`INTEGER`, `CHECK` de 0 a 9999) y `created_at`, con clave primaria (`calendar_id`, `effective_from`).

Los sábados y domingos MUST NOT guardarse: son siempre días sin comedor y se calculan. El precio de un día D MUST ser el de la fila con el mayor `effective_from` menor o igual que D, y la fila más antigua de un calendario MUST tener siempre `effective_from` menor o igual que `start_date`, de modo que todo día del periodo tiene precio.

#### Scenario: Un vigente por colegio en la base de datos
- **GIVEN** un colegio con un calendario del comedor sin `archived_at`
- **WHEN** se inserta otro sin `archived_at` para el mismo colegio
- **THEN** la base de datos lo rechaza por el índice único parcial

#### Scenario: Un fin de semana no se guarda
- **WHEN** se inserta en `dining_closed_days` un sábado
- **THEN** la base de datos lo rechaza por su `CHECK`

#### Scenario: Precio de un día
- **GIVEN** un calendario con los precios 650 desde el 1 de septiembre y 700 desde el 11 de noviembre
- **WHEN** se busca el precio del 10 y del 11 de noviembre
- **THEN** son 650 y 700

### Requirement: Fecha de hoy en hora de Madrid
El backend MUST decidir qué día es «hoy» con un reloj inyectado en `createApp()` (puerto `Clock`, `today()` devuelve `AAAA-MM-DD`), cuyo adaptador de producción usa siempre la zona horaria `Europe/Madrid`, igual para todos los colegios. Ningún caso de uso MUST leer la fecha del sistema directamente.

#### Scenario: Medianoche en Madrid
- **GIVEN** el instante 2026-11-10T23:30:00Z (00:30 del 11 de noviembre en Madrid)
- **WHEN** el reloj de producción da la fecha de hoy
- **THEN** es `2026-11-11`

### Requirement: Crear un calendario del comedor
`POST /api/dining/calendars` con `{ name, startDate, endDate, priceCents }` MUST crear un calendario vigente del colegio de la identidad, sin días marcados y con una fila de precio cuyo `effective_from` es `startDate`, y responder `201` con `{ calendar }` y `Cache-Control: no-store`. Si el colegio ya tiene un calendario vigente MUST responder `409 DINING_CALENDAR_ALREADY_ACTIVE` sin crear nada ni archivar el existente; si el nombre coincide con el de otro calendario del colegio (vigente o archivado, sin mayúsculas ni espacios sobrantes), `409 DINING_CALENDAR_ALREADY_EXISTS`. Un periodo que empieza antes de hoy MUST admitirse.

#### Scenario: Crear con el curso ya empezado
- **GIVEN** un administrador de un colegio sin calendario del comedor y hoy es 14 de diciembre de 2026
- **WHEN** crea «2026-2027» del 2026-09-01 al 2027-06-30 con `priceCents` 650
- **THEN** la respuesta es `201` con el calendario vigente, sin días marcados y con el precio 650 desde el 2026-09-01

#### Scenario: Ya hay uno vigente
- **GIVEN** un colegio con el calendario vigente «2026-2027»
- **WHEN** el administrador crea «2027-2028»
- **THEN** la respuesta es `409` con `DINING_CALENDAR_ALREADY_ACTIVE` y «2026-2027» sigue vigente

#### Scenario: Nombre de un archivado
- **GIVEN** un colegio con el calendario archivado «2025-2026» y ninguno vigente
- **WHEN** el administrador crea «2025-2026 »
- **THEN** la respuesta es `409` con `DINING_CALENDAR_ALREADY_EXISTS`

### Requirement: Validación del nombre, el periodo y el precio
El cuerpo MUST validarse con estas reglas, que comparten backend y frontend en `test-fixtures/dining-calendar-fields.json`, y cada campo inválido MUST devolverse en `400 VALIDATION_ERROR`:
- `name`: obligatorio (`REQUIRED`), de 1 a 50 caracteres tras recortar y colapsar los espacios (`INVALID_LENGTH`) y con los caracteres admitidos en el nombre de un curso (`INVALID_CHARACTERS`).
- `startDate` y `endDate`: obligatorias y con formato `AAAA-MM-DD` de una fecha real (`REQUIRED`, `INVALID_FORMAT`); `endDate` anterior a `startDate` da `INVALID_RANGE` en `endDate`; un periodo de más de 12 meses (el fin, como mucho, el día anterior al mismo día del año siguiente al inicio; para un inicio el 29 de febrero, el 28 de febrero del año siguiente) da `TOO_LONG` en `endDate`.
- `priceCents`: obligatorio, entero (`INVALID_FORMAT`) y de 0 a 9999 (`OUT_OF_RANGE`).

#### Scenario: Periodo al revés
- **WHEN** se envía `startDate` 2027-06-30 y `endDate` 2026-09-01
- **THEN** la respuesta es `400` con `{ field: "endDate", code: "INVALID_RANGE" }`

#### Scenario: Más de 12 meses
- **WHEN** se envía del 2026-09-01 al 2027-09-01
- **THEN** la respuesta es `400` con `{ field: "endDate", code: "TOO_LONG" }`
- **AND** del 2026-09-01 al 2027-08-31 se acepta

#### Scenario: Precio fuera de rango
- **WHEN** se envía `priceCents` 10000 o -1
- **THEN** la respuesta es `400` con `{ field: "priceCents", code: "OUT_OF_RANGE" }`

### Requirement: Días sin comedor
`PUT /api/dining/calendars/{id}/days` con `{ closedDays: ["AAAA-MM-DD", …] }` MUST sustituir el conjunto de días laborables sin comedor del calendario por el enviado (estado final) y responder `200` con `{ calendar }`. Los sábados y domingos del cuerpo MUST ignorarse y los repetidos MUST guardarse una sola vez; una fecha mal escrita da `INVALID_FORMAT` y una fuera del periodo, `OUT_OF_RANGE`, en `closedDays[<i>]`, sin guardar nada. Un día que no estaba sin comedor y ya tiene alguna lista de asistencia del calendario MUST rechazarse con `NOT_ALLOWED` en cada posición afectada, sin guardar ningún día (US-COMEDOR-2, criterio 20); la comprobación MUST hacerse bajo el bloqueo del calendario, para que no se cuele una lista guardada a la vez. Desmarcar un día es enviar el conjunto sin él; un sábado o un domingo MUST seguir siendo día sin comedor en cualquier caso.

#### Scenario: Navidad y días sueltos
- **GIVEN** el calendario vigente «2026-2027»
- **WHEN** se guardan los días del 21 de diciembre de 2026 al 6 de enero de 2027 y el 9 y el 12 de octubre, el 7 y el 8 de diciembre y el 8 y el 9 de abril
- **THEN** el calendario devuelve esos días, extremos incluidos, sin ningún sábado ni domingo y sin repetidos

#### Scenario: Desmarcar un día
- **GIVEN** el 9 de octubre marcado
- **WHEN** se guarda el conjunto sin él
- **THEN** el 9 de octubre vuelve a ser día de comedor

#### Scenario: Fecha fuera del periodo
- **WHEN** se guarda un conjunto con el 2027-07-15 en un calendario que acaba el 2027-06-30
- **THEN** la respuesta es `400` con `OUT_OF_RANGE` en esa posición y no se guarda ningún día

#### Scenario: Día que ya tiene lista
- **GIVEN** que el 14 de octubre ya tiene la lista de «1º A»
- **WHEN** se guarda un conjunto con el rango del 13 al 16 de octubre
- **THEN** la respuesta es `400` con `NOT_ALLOWED` en la posición del 14 de octubre y no se marca ningún día del rango

### Requirement: Modificar el nombre y el periodo
`PATCH /api/dining/calendars/{id}` con al menos uno de `name`, `startDate` y `endDate` MUST aplicar las reglas de validación al resultado y responder `200` con `{ calendar }`. Al adelantar el inicio, la fila de precio más antigua MUST pasar a tener `effective_from` igual al nuevo inicio, de modo que los días nuevos toman el primer precio sin cambiar el de ningún otro día. Los días marcados que queden fuera del nuevo periodo MUST borrarse en la misma transacción. Un fin anterior a la fecha de la última lista de asistencia del calendario MUST rechazarse con `NOT_ALLOWED` en `endDate`, y un inicio posterior a la de la primera, con `NOT_ALLOWED` en `startDate`, sin modificar nada (US-COMEDOR-2, criterio 21); la comprobación MUST hacerse bajo el bloqueo del calendario. Un nombre repetido da `409 DINING_CALENDAR_ALREADY_EXISTS`.

#### Scenario: Adelantar el inicio
- **GIVEN** un calendario del 1 de septiembre al 30 de junio con el precio 650 desde el 1 de septiembre y 700 desde el 11 de noviembre
- **WHEN** se adelanta el inicio al 25 de agosto
- **THEN** el 25 de agosto cuesta 650 y el 11 de noviembre sigue costando 700

#### Scenario: Ampliar el fin
- **WHEN** se amplía el fin del 30 de junio al 15 de julio
- **THEN** los sábados y domingos del 1 al 15 de julio son días sin comedor sin guardar nada más

#### Scenario: Acortar por debajo de la última lista
- **GIVEN** un calendario del 1 de septiembre al 30 de junio con listas del 15 de septiembre al 20 de marzo
- **WHEN** se mueve el fin al 19 de marzo o el inicio al 16 de septiembre
- **THEN** la respuesta es `400` con `NOT_ALLOWED` en `endDate` o en `startDate` y el calendario no cambia
- **AND** mover el fin al 20 de marzo o el inicio al 15 de septiembre se acepta

### Requirement: Precio por persona y día
`PUT /api/dining/calendars/{id}/price` con `{ priceCents }` (las reglas de `priceCents` de la validación) MUST grabar el precio desde el día siguiente a hoy en hora de Madrid, o desde el inicio del periodo si aún no ha empezado, y responder `200` con `{ calendar }`. Si ya existe una fila con esa fecha (otro cambio hoy) MUST sustituirla: vale el último. Una fila con `effective_from` menor o igual que hoy MUST NOT modificarse ni borrarse nunca, salvo para adelantar su fecha al adelantar el inicio del periodo. Si el día siguiente ya queda fuera del periodo MUST responder `400` con `{ field: "priceCents", code: "NOT_ALLOWED" }`.

#### Scenario: Cambio desde mañana
- **GIVEN** el calendario vigente con el precio 650 y hoy es 10 de noviembre
- **WHEN** se cambia a 700
- **THEN** el 10 de noviembre y los anteriores cuestan 650 y el 11 de noviembre y los siguientes, 700

#### Scenario: Dos cambios el mismo día
- **GIVEN** que hoy, 10 de noviembre, ya se cambió el precio a 700
- **WHEN** se cambia a 720
- **THEN** hay una sola fila desde el 11 de noviembre, con 720

#### Scenario: Calendario que aún no ha empezado
- **GIVEN** un calendario que empieza el 1 de septiembre con el precio 650 y hoy es 20 de julio
- **WHEN** se cambia a 680
- **THEN** el precio desde el 1 de septiembre es 680

#### Scenario: Periodo terminado
- **GIVEN** un calendario que acaba hoy
- **WHEN** se cambia el precio
- **THEN** la respuesta es `400` con `NOT_ALLOWED` en `priceCents` y no se graba nada

### Requirement: Archivar el calendario vigente
`POST /api/dining/calendars/{id}/archive`, con un cuerpo opcional `{ confirmDaysWithoutList: boolean }`, MUST poner `archived_at` al calendario vigente y responder `200` con `{ calendar }`. Si el calendario tiene días de comedor pasados sin ninguna lista (`daysWithoutList`, calculado bajo el bloqueo) y el cuerpo no trae `confirmDaysWithoutList: true`, MUST responder `409 DINING_CALENDAR_DAYS_WITHOUT_LIST` sin archivar (US-COMEDOR-2, criterio 22); sin esos días, el cuerpo no hace falta. Un calendario archivado MUST ser de solo lectura: cualquier `PATCH`, `PUT` o archivado sobre él MUST responder `409 DINING_CALENDAR_ARCHIVED` sin modificar nada, y sus listas de asistencia tampoco se pueden guardar. Tras archivar, el colegio puede crear otro calendario.

#### Scenario: Archivar y crear el siguiente
- **GIVEN** el calendario vigente «2026-2027» sin días de comedor pasados sin lista
- **WHEN** se archiva y después se crea «2027-2028»
- **THEN** «2026-2027» tiene `archivedAt` y «2027-2028» es el vigente

#### Scenario: Modificar un archivado
- **GIVEN** el calendario archivado «2025-2026»
- **WHEN** se intenta guardar sus días, cambiar su precio, editarlo o archivarlo
- **THEN** la respuesta es `409` con `DINING_CALENDAR_ARCHIVED` y nada cambia

#### Scenario: Archivar con días sin lista
- **GIVEN** el calendario vigente con el 3 y el 4 de noviembre como días de comedor pasados sin ninguna lista
- **WHEN** se archiva sin cuerpo
- **THEN** la respuesta es `409` con `DINING_CALENDAR_DAYS_WITHOUT_LIST` y el calendario sigue vigente
- **AND** con `{ confirmDaysWithoutList: true }` queda archivado

### Requirement: Consultar los calendarios
`GET /api/dining/calendars` MUST devolver `200` con `{ calendars }`: el resumen de cada calendario del colegio (`id`, `name`, `startDate`, `endDate`, `archivedAt`), el vigente primero y los archivados del más reciente al más antiguo. `GET /api/dining/calendars/{id}` MUST devolver `200` con `{ calendar }`: el resumen más `closedDays` (ordenados, sin fines de semana), `prices` (`[{ effectiveFrom, priceCents }]`, ordenados) y `daysWithoutList`: los días de comedor del periodo anteriores a hoy en hora de Madrid (laborables y no marcados sin comedor) en los que ninguna clase tiene lista, ordenados.

#### Scenario: Listado
- **GIVEN** un colegio con «2026-2027» vigente y «2024-2025» y «2025-2026» archivados
- **WHEN** el administrador lista los calendarios
- **THEN** recibe «2026-2027», «2025-2026» y «2024-2025», en ese orden

#### Scenario: Días sin lista
- **GIVEN** el calendario vigente desde el lunes 2 de noviembre, hoy es jueves 5 de noviembre y solo el 3 de noviembre tiene alguna lista
- **WHEN** el administrador consulta el calendario
- **THEN** `daysWithoutList` es `["2026-11-02", "2026-11-04"]`: el día de hoy no cuenta

### Requirement: Acceso solo para el administrador y aislamiento por colegio
Todas las rutas de `/api/dining/calendars` MUST exigir una sesión válida (`401` sin ella) y el rol `ADMIN` (`403 FORBIDDEN` para un `MEMBER`, antes de validar el cuerpo y sin llamar al caso de uso). El colegio MUST salir de la identidad: un calendario de otro colegio o inexistente, o un `id` que no es UUID, MUST responder `404 NOT_FOUND` sin modificarse.

#### Scenario: Miembro
- **GIVEN** un `MEMBER` con sesión
- **WHEN** lista, consulta, crea, edita, marca días, cambia el precio o archiva un calendario del comedor
- **THEN** la respuesta es `403` y nada cambia

#### Scenario: Otro colegio
- **GIVEN** un calendario del comedor de otro colegio
- **WHEN** un administrador lo consulta o lo modifica
- **THEN** la respuesta es `404` y nada cambia

### Requirement: Eventos del calendario del comedor
El backend MUST registrar `DINING_CALENDAR_CREATED`, `DINING_CALENDAR_UPDATED` (con los campos cambiados: `name`, `period`, `closedDays` o `price`) y `DINING_CALENDAR_ARCHIVED`, con el id del colegio, del calendario y del autor, y MUST NOT incluir el nombre del calendario ni los precios.

#### Scenario: Evento al cambiar el precio
- **WHEN** un administrador cambia el precio
- **THEN** se registra `DINING_CALENDAR_UPDATED` con `changed: ["price"]` y sin el importe

### Requirement: Página del comedor
`/comedor` (`DiningPage`) MUST colgar del marco autenticado sin `RequireRole` (los dos roles) y mostrar a los dos la sección «Pasar lista» de la asistencia (capability `dining-attendance`). Para un `ADMIN` MUST además pedir la lista de calendarios una vez (también con `StrictMode`), con «Reintentar» si falla, y mostrar el calendario vigente (nombre, periodo y precio actual, con un enlace «Ver calendario») o, sin vigente, «Todavía no hay calendario del comedor» con «Crear calendario del comedor», y debajo los archivados, cada uno con su enlace. Para un `MEMBER` MUST NOT pedir nada a `/api/dining/calendars` ni mostrar el calendario, sus días o sus precios.

#### Scenario: Administrador sin calendario
- **GIVEN** un `ADMIN` de un colegio sin calendarios del comedor
- **WHEN** abre `/comedor`
- **THEN** ve «Todavía no hay calendario del comedor», el enlace «Crear calendario del comedor» y la sección «Pasar lista» con «Hoy no hay comedor: no hay calendario vigente»

#### Scenario: Miembro
- **GIVEN** un `MEMBER`
- **WHEN** abre `/comedor`
- **THEN** ve la sección «Pasar lista» y no se hace ninguna petición a `/api/dining/calendars`

### Requirement: Crear el calendario desde la interfaz
`/comedor/calendarios/nuevo` (bajo `RequireRole role="ADMIN"`) MUST proponer el periodo y el nombre según la fecha de hoy en hora de Madrid: de julio a diciembre, del 1 de septiembre de ese año al 30 de junio del siguiente; de enero a junio, del 1 de septiembre del año anterior al 30 de junio de ese año; y el nombre «AAAA-AAAA» de los dos años. El precio se escribe en euros con coma o punto decimal y hasta 2 decimales. Valida como el backend con el foco en el primer campo inválido y una guarda síncrona contra el doble envío; con el `201` navega con `replace` al calendario creado con el aviso «Calendario «X» creado»; un `409` de nombre marca el nombre y un `409` de vigente explica que hay que archivar antes el vigente, con un enlace a `/comedor`.

#### Scenario: Propuesta en diciembre
- **GIVEN** hoy es 14 de diciembre de 2026 en hora de Madrid
- **WHEN** el administrador abre `/comedor/calendarios/nuevo`
- **THEN** el formulario propone «2026-2027» del 2026-09-01 al 2027-06-30

#### Scenario: Propuesta en marzo
- **GIVEN** hoy es 3 de marzo de 2027
- **WHEN** abre el formulario
- **THEN** propone «2026-2027» del 2026-09-01 al 2027-06-30

#### Scenario: Precio con coma
- **WHEN** escribe «6,5» como precio y guarda
- **THEN** se envía `priceCents` 650

### Requirement: Página de un calendario del comedor
`/comedor/calendarios/:id` (bajo `RequireRole role="ADMIN"`) MUST pedir el calendario una vez (también con `StrictMode`), con «Reintentar» y la vista «no existe» ante un `404`, y mostrar su estado como texto («Vigente» o «Archivado»). Para el vigente MUST ofrecer:
- **Días sin comedor:** una cuadrícula por mes del periodo (semanas de lunes a domingo), con un botón por día laborable con `aria-pressed` y su fecha completa como nombre; los sábados y domingos se ven como «Fin de semana» y no son botones; los días fuera del periodo no se pueden pulsar. Un formulario «Marcar un rango» (desde, hasta) marca o desmarca todos los días laborables del rango, y rechaza en el cliente un inicio posterior al fin o una fecha fuera del periodo. Nada se envía hasta «Guardar los días», que solo se habilita con cambios y lleva guarda síncrona. Un `400` con `NOT_ALLOWED` en días MUST listar en un `role="alert"` las fechas que ya tienen lista y conservar las marcas en pantalla.
- **Precio:** los tramos de precio (desde y precio, en euros con coma decimal) y un formulario «Nuevo precio» con la ayuda «Se aplicará desde el {fecha}».
- **Datos:** editar el nombre y el periodo; un `NOT_ALLOWED` en `startDate` o `endDate` MUST explicar bajo el campo que hay listas de asistencia fuera del periodo nuevo.
- **Archivar:** un diálogo de confirmación (foco inicial en «Cancelar», sin «X») que explica que el calendario quedará en solo lectura y, si `daysWithoutList` no está vacío, lista esos días como «Días de comedor sin lista» (como mucho 10 fechas y «y {n} más») y envía `confirmDaysWithoutList: true` al confirmar. Un `409 DINING_CALENDAR_DAYS_WITHOUT_LIST` (aparecieron días nuevos) MUST volver a pedir el calendario y mostrar el diálogo con los días actualizados.

Un archivado MUST mostrarse igual pero sin ningún control de edición. Un `409 DINING_CALENDAR_ARCHIVED` MUST volver a pedir el calendario y avisar.

#### Scenario: Marcar Navidad con un rango
- **GIVEN** el calendario vigente «2026-2027» abierto
- **WHEN** el administrador marca el rango del 21 de diciembre al 6 de enero y pulsa «Guardar los días»
- **THEN** los días laborables del rango aparecen marcados y se envía el conjunto completo

#### Scenario: Calendario archivado
- **GIVEN** el calendario archivado «2025-2026»
- **WHEN** el administrador lo abre
- **THEN** ve sus días y sus precios sin ningún botón de edición ni «Archivar»

#### Scenario: Marcar un día con lista
- **GIVEN** que el 14 de octubre ya tiene lista
- **WHEN** el administrador lo marca y guarda
- **THEN** ve «No se pueden marcar sin comedor estos días porque ya tienen lista: 14 de octubre de 2026» y la marca sigue en pantalla sin guardar

#### Scenario: Archivar con días sin lista
- **GIVEN** el calendario vigente con el 3 y el 4 de noviembre sin lista
- **WHEN** el administrador pulsa «Archivar»
- **THEN** el diálogo lista el 3 y el 4 de noviembre y, al confirmar, se envía `confirmDaysWithoutList: true`

### Requirement: Accesibilidad, responsive e i18n del comedor
Las páginas del comedor MUST cumplir WCAG 2.1 AA (sin violaciones de `axe`), funcionar a 360 px sin desplazamiento horizontal de la página y tener todos sus textos en `es.json` y `en.json` (`dining.*`). El estado de cada día MUST NOT depender solo del color: lleva un icono y un texto oculto («Sin comedor», «Fin de semana»). Los importes MUST mostrarse en euros con 2 decimales y el formato del idioma.

#### Scenario: Cuadrícula a 360 px
- **GIVEN** un viewport de 360 px
- **WHEN** el administrador abre el calendario vigente
- **THEN** la página no se desplaza en horizontal y cada día sigue siendo pulsable

### Requirement: Calendario del comedor de extremo a extremo
Los tests E2E MUST cubrir: crear el calendario con el periodo propuesto; marcar un rango y días sueltos y guardarlos; desmarcar un día; cambiar el precio y ver el tramo nuevo desde mañana; adelantar el inicio; el `409` al crear con uno vigente; archivar y crear el siguiente; un archivado en solo lectura; un `MEMBER` que ve el texto en `/comedor` y al que `/comedor/calendarios/nuevo` lleva a `/onboarding`; y la cuadrícula a 360 px.

#### Scenario: Recorrido completo
- **GIVEN** un administrador de un colegio sin calendario del comedor
- **WHEN** crea «2026-2027», marca Navidad, cambia el precio, lo archiva y crea «2027-2028»
- **THEN** `/comedor` muestra «2027-2028» como vigente y «2026-2027» entre los archivados

