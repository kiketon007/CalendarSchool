## MODIFIED Requirements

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
