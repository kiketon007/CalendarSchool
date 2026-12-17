## MODIFIED Requirements

### Requirement: Sección «Pasar lista»
`/comedor` MUST mostrar a los dos roles una sección «Pasar lista» que pide una vez (también con `StrictMode`) el estado de hoy y los cursos con sus clases (`GET /api/courses`), con «Reintentar» si falla. MUST decir «Hoy, {fecha}, hay comedor» o «Hoy no hay comedor: {motivo}» (fin de semana; día sin comedor; fuera del periodo del calendario; no hay calendario del comedor vigente), y un día de comedor, «Hoy han comido {n} alumnos» con el total de `attendees`. MUST ofrecer un desplegable «Clase» con las clases agrupadas por curso y el botón «Pasar lista», que lleva a `/comedor/asistencia/:classId`. Al cargar, si el usuario de la sesión tiene clase por defecto (`defaultClassId`) y está entre las clases cargadas, el desplegable MUST mostrarla ya elegida, para los dos roles y aunque hoy no haya comedor; si no tiene, o la clase ya no está, MUST mostrar «Elige una clase». La sección MUST NOT pasar lista ni navegar por sí sola, y una clase elegida a mano MUST NOT guardarse: al volver a abrir `/comedor` se preselecciona otra vez la clase por defecto. Sin clases MUST decir que no hay clases y, al `ADMIN`, enlazar a «Cursos».

#### Scenario: Miembro un día de comedor
- **GIVEN** un `MEMBER`, hoy es día de comedor y llevan 18 asistentes
- **WHEN** abre `/comedor`, elige «1º Primaria · A» y pulsa «Pasar lista»
- **THEN** ve «Hoy, … hay comedor», «Hoy han comido 18 alumnos» y llega a `/comedor/asistencia/<id de A>`

#### Scenario: Fin de semana
- **GIVEN** que hoy es sábado
- **WHEN** un usuario abre `/comedor`
- **THEN** ve «Hoy no hay comedor: es fin de semana» y ningún total

#### Scenario: Clase por defecto preseleccionada
- **GIVEN** un `MEMBER` con «1º Primaria · A» por defecto y hoy es día de comedor
- **WHEN** abre `/comedor`
- **THEN** el desplegable «Clase» tiene «A» elegida en el grupo «1º Primaria» y sigue en `/comedor`
- **AND** al pulsar «Pasar lista» llega a `/comedor/asistencia/<id de A>`

#### Scenario: Otra clase elegida a mano
- **GIVEN** un usuario con «A» por defecto que elige «B» y pasa lista
- **WHEN** vuelve a abrir `/comedor`
- **THEN** el desplegable tiene «A» elegida

#### Scenario: Sin clase por defecto
- **GIVEN** un usuario sin clase por defecto
- **WHEN** abre `/comedor`
- **THEN** el desplegable muestra «Elige una clase»

#### Scenario: Clase borrada con la sesión abierta
- **GIVEN** una sesión cuyo `defaultClassId` es de una clase que ya se ha borrado
- **WHEN** el usuario abre `/comedor`
- **THEN** el desplegable muestra «Elige una clase», sin error

#### Scenario: Administrador con clase por defecto
- **GIVEN** un `ADMIN` con «A» por defecto
- **WHEN** abre `/comedor`
- **THEN** ve «A» elegida, igual que un `MEMBER`

#### Scenario: Día sin comedor
- **GIVEN** un `MEMBER` con «A» por defecto y hoy es sábado
- **WHEN** abre `/comedor`
- **THEN** «A» está elegida y «Pasar lista» sigue deshabilitado como cualquier día sin comedor
