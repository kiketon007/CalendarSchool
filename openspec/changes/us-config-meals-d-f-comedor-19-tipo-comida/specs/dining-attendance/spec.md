## MODIFIED Requirements

### Requirement: Guardar la lista del día
`PUT /api/dining/attendance/classes/{classId}/days/{date}` con `{ changes?: [{ studentId, attended, mealTypeId? }], removals?: [studentId] }` MUST:
- crear la lista de la clase y el día si no existe, también sin ningún cambio (lista con 0 asistentes);
- aplicar cada cambio como una fila por alumno, creándola o actualizándola, sin tocar a los alumnos que no vienen en el cuerpo;
- responder `200` con el panel (`{ attendance }`) y `Cache-Control: no-store`.

El cliente MUST enviar solo los alumnos que el usuario ha cambiado, de modo que dos guardados simultáneos de alumnos distintos se suman (US-COMEDOR-2, criterio 3). Reglas del cuerpo, cada error en `400 VALIDATION_ERROR` sin guardar nada:
- `changes` y `removals`: listas de como mucho 200 elementos (`OUT_OF_RANGE`); `studentId` con formato UUID (`INVALID_FORMAT`); `attended` booleano obligatorio (`REQUIRED`, `INVALID_FORMAT`); un alumno repetido en el cuerpo da `DUPLICATE`.
- `changes[<i>].mealTypeId` es opcional. Si viene, MUST ser un UUID; si es `null` o no es un UUID, `INVALID_FORMAT`.
- Cada `changes[<i>].studentId` MUST ser un alumno del colegio que hoy está en la clase (con o sin comedor) o que ya tiene fila en la lista; si no, `NOT_FOUND`.
- Una fila nueva MUST guardar `added: true` si el alumno no tiene comedor; una fila existente conserva su `added`.
- Un `changes[<i>].mealTypeId` solo se admite si la fila del alumno queda `added: true` tras el guardado, nueva o ya existente. Si no (por ejemplo, un alumno con comedor), el error es `NOT_ALLOWED` en `changes[<i>].mealTypeId`. Además, MUST ser un tipo de comida del colegio; si no existe o es de otro colegio, `NOT_FOUND` en `changes[<i>].mealTypeId`.
- Un `mealTypeId` admitido MUST guardarse como tipo de comida en la ficha del alumno (US-COMEDOR-19), en la misma transacción que la lista, sin cambiar su `cafeteria`. El panel de la respuesta lo muestra ya con el tipo nuevo.
- Cada `removals[<i>]` MUST ser un alumno con fila `added: true` en la lista, que se borra; si no, `NOT_ALLOWED`.

El estado del día MUST comprobarse dentro de la transacción, con el calendario vigente bloqueado en modo compartido, y si no está `OPEN` MUST responder `409 DINING_DAY_NOT_OPEN` sin guardar nada. `DINING_ATTENDANCE_SAVED` MUST añadir el recuento `meal_types_changed`, sin identificadores ni nombres de tipos ni de alumnos.

#### Scenario: Guardar diez de doce
- **GIVEN** el panel de hoy de «1º A» con 12 alumnos y sin lista
- **WHEN** se guardan 10 cambios con `attended: true`
- **THEN** la lista queda creada con 10 asistentes y `listSaved: true`

#### Scenario: Lista sin asistentes
- **WHEN** se guarda la lista de hoy sin cambios
- **THEN** la lista queda creada con 0 asistentes y el panel dice `listSaved: true`

#### Scenario: Volver a guardar
- **GIVEN** la lista de hoy con Ana como asistente
- **WHEN** se guarda `{ changes: [{ studentId: <Ana>, attended: false }] }`
- **THEN** Ana deja de ser asistente y la lista tiene una sola fila de Ana

#### Scenario: Dos usuarios a la vez
- **GIVEN** dos usuarios con el panel de hoy de «1º A» abierto
- **WHEN** el primero guarda a Ana como asistente y el segundo, a la vez, a Luis
- **THEN** Ana y Luis constan como asistentes en una sola lista

#### Scenario: Alumno de otra clase
- **WHEN** se guarda un cambio de un alumno que está en «1º B» y no tiene fila en la lista de «1º A»
- **THEN** la respuesta es `400` con `NOT_FOUND` en `changes[0].studentId` y no se guarda nada

#### Scenario: Día que no admite lista
- **WHEN** se guarda la lista de un sábado, de un día sin comedor, de mañana o de un colegio sin calendario vigente
- **THEN** la respuesta es `409 DINING_DAY_NOT_OPEN` y no se crea ninguna lista

#### Scenario: Añadir con un tipo de comida
- **GIVEN** Pablo, sin comedor y con «Normal», en «1º A»
- **WHEN** se guarda `{ changes: [{ studentId: <Pablo>, attended: true, mealTypeId: <Vegetariana> }] }`
- **THEN** Pablo aparece en `students` con `added: true` y `mealType` «Vegetariana», y su ficha tiene «Vegetariana» con `cafeteria: false`

#### Scenario: Tipo para un alumno con comedor
- **GIVEN** Ana, con comedor, en «1º A»
- **WHEN** se guarda un cambio de Ana con un `mealTypeId`
- **THEN** la respuesta es `400` con `NOT_ALLOWED` en `changes[0].mealTypeId` y no se guarda nada

#### Scenario: Tipo de otro colegio
- **WHEN** se añade a Pablo con el `mealTypeId` de un tipo de otro colegio
- **THEN** la respuesta es `400` con `NOT_FOUND` en `changes[0].mealTypeId`, no se crea la fila y su ficha no cambia

#### Scenario: El tipo no se guarda si falla la lista
- **WHEN** se añade a Pablo con un `mealTypeId` válido un día que no está `OPEN`
- **THEN** la respuesta es `409 DINING_DAY_NOT_OPEN` y la ficha de Pablo conserva su tipo

## ADDED Requirements

### Requirement: Revisar el tipo de comida al añadir un alumno
En `/comedor/asistencia/:classId` (los dos roles, también un `ADMIN` en un día pasado), al añadir un alumno con «Añadir un alumno de la clase», el panel MUST pedir los tipos de comida (`GET /api/meal-types`, una sola vez por página) para conocer el predeterminado y ofrecer el desplegable (US-COMEDOR-19):
- **Tiene el tipo predeterminado:** si el `mealType` del alumno es el tipo con `isDefault: true`, su fila MUST mostrar, además de su chip, «{Nombre} tiene el tipo predeterminado «{tipo}». ¿Quieres cambiarlo?», con los botones «Cambiar» y «Mantener» (nombres accesibles «Cambiar el tipo de comida de {Nombre Apellidos}» y «Mantener el tipo de comida de {Nombre Apellidos}»), anunciada en un `role="status"`. «Mantener» MUST quitar la pregunta sin cambiar nada. «Cambiar» MUST sustituir la pregunta por un desplegable «Tipo de comida de {Nombre Apellidos}» con los tipos del colegio, en el orden del servidor y con el actual elegido, sin la opción «Sin tipo de comida».
- **No tiene tipo:** su fila MUST mostrar directamente el desplegable, con la opción «Sin tipo de comida» seguida de los tipos y el predeterminado elegido, si lo hay.
- **Tiene otro tipo, o el colegio no tiene predeterminado:** MUST NOT mostrarse ninguna pregunta ni desplegable, como hasta ahora (US-COMEDOR-9).

En los dos primeros casos:
- El chip de la fila MUST reflejar el tipo elegido en el desplegable, y ninguno con «Sin tipo de comida».
- Al «Guardar la lista», el cambio del alumno añadido MUST llevar `mealTypeId` solo si el tipo elegido es distinto del de su ficha.
- La pregunta no bloquea: guardar sin responder envía al alumno sin `mealTypeId`.
- Quitar al alumno antes de guardar MUST descartar su elección.

La pregunta y el desplegable MUST aparecer solo para los alumnos añadidos en esta sesión de la página: tras guardar (el panel se sustituye por la respuesta) o al reabrir una lista guardada, no se muestran. Si los tipos no cargan, la fila MUST mostrar «No se pudieron cargar los tipos de comida.» con «Reintentar», el alumno queda añadido con su tipo actual y se puede guardar. Los botones y el desplegable MUST medir al menos 44 px de alto y, a 360 px, la página MUST NOT desplazarse en horizontal, también con nombres y tipos largos. Los textos MUST salir de i18n, sin violaciones de `axe`.

#### Scenario: Pregunta por el predeterminado
- **GIVEN** «Normal» predeterminado y Pablo, sin comedor y con «Normal», en «Añadir un alumno de la clase»
- **WHEN** el usuario lo añade
- **THEN** su fila muestra el chip «Normal», «Añadido», «Quitar» y la pregunta con «Cambiar» y «Mantener»

#### Scenario: Mantener
- **GIVEN** la pregunta de Pablo visible
- **WHEN** el usuario pulsa «Mantener» y guarda
- **THEN** la pregunta desaparece y el `PUT` lleva el cambio de Pablo sin `mealTypeId`

#### Scenario: Cambiar
- **GIVEN** la pregunta de Pablo visible
- **WHEN** el usuario pulsa «Cambiar», elige «Vegetariana» y guarda
- **THEN** el chip pasa a «Vegetariana», el `PUT` lleva `mealTypeId` de «Vegetariana» y, tras el `200`, Pablo sigue con el chip «Vegetariana» y sin pregunta

#### Scenario: Sin tipo, con el predeterminado propuesto
- **GIVEN** «Normal» predeterminado y Luis, sin comedor y sin tipo
- **WHEN** el usuario lo añade y guarda sin tocar el desplegable
- **THEN** el desplegable mostraba «Normal» y el `PUT` lleva el `mealTypeId` de «Normal»

#### Scenario: Sin tipo y sin elegir ninguno
- **GIVEN** Luis, sin comedor y sin tipo
- **WHEN** el usuario lo añade, elige «Sin tipo de comida» y guarda
- **THEN** el `PUT` lleva el cambio de Luis sin `mealTypeId` y su fila no tiene chip

#### Scenario: Otro tipo, sin pregunta
- **GIVEN** «Normal» predeterminado y Lucía, sin comedor y con «Sin gluten»
- **WHEN** el usuario la añade
- **THEN** su fila muestra el chip «Sin gluten» sin pregunta ni desplegable

#### Scenario: Quitar antes de guardar
- **GIVEN** que el usuario cambió el tipo de Pablo a «Vegetariana»
- **WHEN** pulsa «Quitar» y guarda
- **THEN** el `PUT` no lleva ningún cambio de Pablo

#### Scenario: Tipos que no cargan
- **GIVEN** que `GET /api/meal-types` responde `503`
- **WHEN** el usuario añade a Luis, sin tipo
- **THEN** su fila muestra el aviso con «Reintentar» y, al guardar, el `PUT` lleva a Luis sin `mealTypeId`

### Requirement: Tipo de comida al añadir de extremo a extremo
El E2E de la asistencia MUST cubrir con Cypress, contra el build servido con `vite preview` y un backend real:
- con «Normal» predeterminado, se añade un alumno sin comedor con «Normal», se pulsa «Cambiar», se elige «Vegetariana», se guarda, y la fila y la ficha del alumno (`/alumnos/{id}/editar`) muestran «Vegetariana» con «¿Come en el comedor?: No»;
- se añade un alumno sin tipo y se guarda con el predeterminado propuesto;
- la ausencia de desplazamiento horizontal a 360 px con la pregunta visible.

#### Scenario: Recorrido del tipo al añadir
- **WHEN** se ejecuta la spec de la asistencia
- **THEN** el tipo cambiado o asignado al añadir queda en la lista y en la ficha del alumno
