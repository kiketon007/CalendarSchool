## MODIFIED Requirements

### Requirement: Panel de asistencia de una clase
`GET /api/dining/attendance/classes/{classId}/days/{date}` MUST responder `200` con `{ attendance }`: `date`, `status` (el estado del día), `class` (`id`, `name`) y `course` (`id`, `name`), `listSaved` (si la lista existe) y `savedAt` (su `updated_at`, o `null`), `students` y `addableStudents`. Si el día no está `OPEN`, `students` y `addableStudents` MUST ir vacíos. Si está `OPEN`:
- `students` MUST contener los alumnos que hoy están en la clase con `cafeteria = true` más los que ya tienen fila en la lista de ese día (aunque hoy estén en otra clase o sin comedor), sin los alumnos borrados; cada uno con `id`, `firstName`, `lastName`, `mealType` (el tipo de comida de su ficha, `{ id, name, color }`, o `null` si no tiene; también si no tiene comedor), `attended` (falso si no tiene fila) y `added`, ordenados por apellidos y nombre con la comparación del castellano. MUST NOT incluir la beca (`scholarship`), `foodType` ni `observations` (US-COMEDOR-9).
- `addableStudents` MUST contener los alumnos que hoy están en la clase con `cafeteria = false` y no están en `students`, con `id`, `firstName`, `lastName` y `mealType` (igual que en `students`), en el mismo orden.

El tipo de comida MUST ser el actual del catálogo (su nombre y su color de hoy) y leerse en las mismas consultas del panel, sin una por alumno. Un alumno con comedor y sin clase MUST NOT aparecer en ningún panel.

#### Scenario: Doce de veinticinco
- **GIVEN** que hoy es día de comedor y «1º A» tiene 25 alumnos, 12 con comedor, de los que 3 tienen beca y 2 tienen el tipo «Sin gluten»
- **WHEN** se abre el panel de hoy
- **THEN** `students` son esos 12 por orden alfabético, ninguno con `attended`, 2 con `mealType` «Sin gluten» y su color, el resto con `mealType: null`, ninguno con `scholarship`, y `addableStudents` son los otros 13

#### Scenario: Alumno sin comedor con tipo de comida
- **GIVEN** que Pablo no tiene comedor y conserva el tipo «Vegetariana»
- **WHEN** se abre el panel de su clase un día de comedor
- **THEN** Pablo está en `addableStudents` con `mealType` «Vegetariana»
- **AND** si se añade y se guarda, aparece en `students` con `added: true` y el mismo `mealType`

#### Scenario: Color cambiado en el catálogo
- **GIVEN** que Marcos tiene «Sin gluten» y el `ADMIN` cambia su color a naranja
- **WHEN** se abre el panel
- **THEN** Marcos tiene `mealType.color: "orange"`

#### Scenario: Clase sin alumnos de comedor
- **GIVEN** una clase sin ningún alumno con comedor
- **WHEN** se abre su panel de un día de comedor
- **THEN** la respuesta es `200` con `students` vacío

#### Scenario: Día sin comedor
- **WHEN** se abre el panel de un sábado
- **THEN** la respuesta es `200` con `status: "WEEKEND"` y `students` vacío

### Requirement: Panel de asistencia en la interfaz
`/comedor/asistencia/:classId` (los dos roles) MUST pedir el panel de hoy, o el de `?fecha=AAAA-MM-DD` si la trae, una vez (también con `StrictMode`), con «Reintentar» y la vista «no existe» ante un `404`. Un `ADMIN` MUST tener además un campo «Día» (como mucho hoy) que cambia `?fecha`; un `403` MUST decir «Solo puedes pasar lista del día de hoy». MUST mostrar el curso, la clase y la fecha y:
- si el día no está `OPEN`, el motivo («No se puede pasar lista: …», también «es un día futuro») y ninguna lista;
- si está `OPEN`, si la lista ya está guardada («Lista guardada a las {hora}») o «Todavía no se ha pasado lista»; una casilla por alumno con su nombre como etiqueta y, junto al nombre, si tiene tipo de comida, un chip con el nombre del tipo sobre el fondo de su color (sin chip ni texto vacío si no lo tiene); ningún alumno MUST mostrar la beca (ni fondo, ni icono, ni el texto «Beca»), que sigue en la ficha del alumno; los añadidos con el texto «Añadido» y un botón «Quitar», además de su chip; el recuento «{n} de {total} asistentes»; «Marcar a todos», que marca a todos los mostrados; «Añadir un alumno de la clase», con los `addableStudents` en un desplegable, que lo añade marcado y con su chip; y «Guardar la lista»;
- sin alumnos de comedor, «Esta clase no tiene alumnos que coman en el comedor», con la opción de añadir y de guardar la lista vacía.

Los dos roles MUST ver el tipo de comida de la misma forma. «Guardar la lista» MUST enviar solo los alumnos cambiados respecto a lo cargado y los quitados, estar deshabilitado mientras se envía (con una guarda síncrona contra el doble envío) y, con el `200`, sustituir el panel por la respuesta y avisar «Lista guardada». Un `409 DINING_DAY_NOT_OPEN` MUST volver a pedir el panel y explicar el motivo; un fallo de red o del servidor MUST mostrar un `role="alert"` y conservar las marcas.

#### Scenario: Marcar a todos y desmarcar uno
- **GIVEN** el panel de hoy con 12 alumnos sin marcar
- **WHEN** el usuario pulsa «Marcar a todos», desmarca a Luis y guarda
- **THEN** se envían 11 cambios con `attended: true` y el panel dice «11 de 12 asistentes» y «Lista guardada»

#### Scenario: Sin beca en la lista
- **GIVEN** que Lucía tiene beca de comedor
- **WHEN** se muestra el panel de su clase
- **THEN** Lucía sigue en la lista y su fila no tiene fondo de beca, ni icono, ni el texto «Beca»

#### Scenario: Tipo de comida con su color
- **GIVEN** que Marcos tiene el tipo «Sin gluten», de color naranja
- **WHEN** se muestra el panel
- **THEN** junto a su nombre aparece «Sin gluten» sobre el fondo naranja de la paleta

#### Scenario: Sin tipo de comida
- **GIVEN** un alumno sin tipo de comida
- **WHEN** se muestra el panel
- **THEN** su fila solo tiene la casilla con su nombre, sin chip

#### Scenario: Alumno añadido con tipo de comida
- **GIVEN** que Pablo, sin comedor y con «Vegetariana», está en «Añadir un alumno de la clase»
- **WHEN** el usuario lo añade
- **THEN** su fila muestra el chip «Vegetariana», «Añadido» y «Quitar», antes y después de guardar

#### Scenario: Tipo de comida accesible
- **GIVEN** que Marcos tiene «Sin gluten»
- **WHEN** un lector de pantalla llega a su casilla
- **THEN** anuncia «Marcos …» como etiqueta y «Sin gluten» como descripción (`aria-describedby`), y el tipo se distingue por su texto, no solo por el color

#### Scenario: Fallo al guardar
- **GIVEN** que el `PUT` falla por la red
- **WHEN** el usuario pulsa «Guardar la lista»
- **THEN** ve el aviso de error, las marcas siguen y el botón vuelve a estar disponible

### Requirement: Accesibilidad, responsive e i18n de la asistencia
La sección y el panel MUST cumplir WCAG 2.1 AA (sin violaciones de `axe`), funcionar a 360 px sin desplazamiento horizontal con casillas de al menos 44 px de alto, también con nombres y tipos de comida largos, y tener todos sus textos en `es.json` y `en.json` (`dining.attendance.*`). El chip del tipo de comida MUST tener contraste AA entre su texto y su fondo, y ni el tipo de comida ni «Añadido» MUST depender solo del color. El recuento MUST anunciarse en un `role="status"`.

#### Scenario: Panel a 360 px
- **GIVEN** un viewport de 360 px, una clase con nombres largos y un alumno con un tipo de comida de 100 caracteres
- **WHEN** se abre el panel
- **THEN** la página no se desplaza en horizontal y cada casilla mide al menos 44 px de alto

### Requirement: Asistencia del comedor de extremo a extremo
Los tests E2E MUST cubrir: un `MEMBER` ve el estado de hoy en `/comedor`, pasa lista de una clase (marcar a todos, desmarcar uno, guardar) y al volver la ve guardada; la lista vacía; añadir y quitar un alumno sin comedor; el aviso de cambios sin guardar al salir; un `ADMIN` corrige la lista de un día pasado; marcar sin comedor un día con lista y acortar el periodo por debajo de una lista se rechazan; archivar con días sin lista exige confirmar; la baja del comedor conserva la beca; el panel muestra el chip del tipo de comida (también en un alumno añadido) y ninguna marca de beca, igual para un `MEMBER` que para un `ADMIN`; y el panel a 360 px.

#### Scenario: Recorrido del miembro
- **GIVEN** un calendario vigente con hoy como día de comedor y una clase con 3 alumnos de comedor
- **WHEN** un `MEMBER` pasa lista con «Marcar a todos», desmarca a uno y guarda
- **THEN** al recargar el panel ve «2 de 3 asistentes» y «Lista guardada»

#### Scenario: Tipo de comida en la lista
- **GIVEN** una clase con un alumno con beca y «Sin gluten», otro sin tipo y uno sin comedor con «Vegetariana»
- **WHEN** un `MEMBER` abre el panel y añade al tercero
- **THEN** ve los chips «Sin gluten» y «Vegetariana», ninguno en el segundo y ninguna marca «Beca»
