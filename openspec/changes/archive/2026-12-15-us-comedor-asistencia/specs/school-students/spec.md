## MODIFIED Requirements

### Requirement: Tabla de alumnos
La migración `add_students` MUST crear la tabla `students` con `id` (UUID), `school_id` (clave ajena a `schools`, sin cascada, como `courses` y `professors`), `course_id` (nulo, clave ajena a `courses`, `ON DELETE SET NULL`), `class_id` (nulo, clave ajena a `classes`, `ON DELETE SET NULL`), `first_name` y `last_name` (`VARCHAR(100)`), `cafeteria` (`BOOLEAN NOT NULL`), `scholarship` (`BOOLEAN` nulo), `food_type` (`VARCHAR(255)` nulo), `observations` (`TEXT` nulo), `created_at` y `updated_at`, con índices por `school_id`, `course_id` y `class_id`. MUST impedir con una restricción `CHECK` (`students_scholarship_check`) un alumno de comedor sin respuesta de beca. La migración `add_dining_attendance` MUST retirar `students_cafeteria_check`: un alumno sin comedor MAY conservar su beca y su tipo de comida. MUST NOT tener columnas de estado, borrado lógico ni email.

#### Scenario: Restricción del comedor
- **WHEN** se inserta directamente un alumno con `cafeteria = true` y `scholarship` nulo
- **THEN** la base de datos rechaza la fila

#### Scenario: Sin comedor con beca guardada
- **WHEN** se inserta directamente un alumno con `cafeteria = false`, `scholarship = true` y `food_type` «Sin gluten»
- **THEN** la base de datos acepta la fila

### Requirement: Comedor, beca y tipo de comida
Con `cafeteria: true`, `scholarship` MUST ser un booleano obligatorio (`REQUIRED` si falta o es `null`) y `foodType` es opcional. Con `cafeteria: false`, `scholarship` y `foodType` del cuerpo MUST ignorarse sin error: en un alta quedan nulos y en una edición MUST conservarse los que el alumno tenía guardados, para que darse de baja del comedor no borre la beca ni el tipo de comida (US-COMEDOR-2, criterio 12). La beca es siempre de comedor: la interfaz MUST mostrarla solo con `cafeteria: true`.

#### Scenario: Alta sin comedor con beca en el cuerpo
- **WHEN** se envía un alta con `cafeteria: false`, `scholarship: false` y `foodType: "Sin gluten"`
- **THEN** la respuesta es `201` con `scholarship: null` y `foodType: null`

#### Scenario: Baja del comedor
- **GIVEN** «Juan García» con comedor, beca y «Vegetariana»
- **WHEN** se edita con `cafeteria: false` y sin `scholarship` ni `foodType`
- **THEN** la respuesta es `200` con `cafeteria: false`, `scholarship: true` y `foodType: "Vegetariana"`, y sus asistencias del comedor siguen igual

#### Scenario: Comedor sin respuesta de beca
- **WHEN** se envía `cafeteria: true` sin `scholarship`
- **THEN** la respuesta es `400` con `scholarship: REQUIRED`

### Requirement: Editar un alumno con PUT /api/students/{id}
`PUT /api/students/{id}` MUST recibir el **estado final** del alumno con las mismas reglas de campos, de comedor y de curso y clase que el alta («Reglas de los campos del alumno», «Comedor, beca y tipo de comida», «Curso y clase del alumno»), validado con la misma tabla `test-fixtures/student-fields.json`: lo que falta o es `null` (`classId`, `foodType` con comedor, `observations`) queda vacío, salvo la beca y el tipo de comida con `cafeteria: false`, que se conservan. Con un cuerpo válido MUST actualizar el alumno en una única transacción y responder `200` con `success: true`, `data.student` con la forma `Student` y `Cache-Control: no-store`. MUST ignorar las propiedades desconocidas del cuerpo, también `id` y `schoolId`. Un `id` que no es UUID, inexistente o de otro colegio MUST responder `404 NOT_FOUND`; los errores de validación, `400 VALIDATION_ERROR` en el orden del alta. Gana el último guardado: MUST NOT haber control de versión. Si falla cualquier escritura, el alumno MUST NOT cambiar.

#### Scenario: Cambiar nombre y comedor
- **GIVEN** «Juan García» con comedor, beca y «Vegetariana»
- **WHEN** se envía `{ "firstName": "Juanito", "lastName": "García", "courseId": "<su curso>", "classId": "<su clase>", "cafeteria": false }`
- **THEN** la respuesta es `200` con «Juanito», `cafeteria: false`, `scholarship: true` y `foodType: "Vegetariana"`, y la base de datos lo refleja

#### Scenario: Estado final
- **GIVEN** un alumno con clase «A» y observaciones
- **WHEN** se envía su estado sin `classId` ni `observations`
- **THEN** el alumno queda sin clase y con `observations: null`

#### Scenario: Validación
- **WHEN** se envía `{ "firstName": "", "lastName": "García", "courseId": "<curso>", "cafeteria": true }`
- **THEN** la respuesta es `400` con `firstName: REQUIRED` y `scholarship: REQUIRED`, y el alumno no cambia

#### Scenario: Último guardado gana
- **WHEN** se envían dos `PUT` seguidos del mismo alumno con nombres distintos
- **THEN** los dos responden `200` y queda el nombre del segundo

#### Scenario: Atomicidad
- **GIVEN** que la escritura del alumno falla
- **WHEN** se procesa la edición
- **THEN** la respuesta es un error y el alumno conserva todos sus datos

### Requirement: Página de edición de un alumno
`/alumnos/:id/editar` MUST colgar de `AuthenticatedLayout` sin restricción de rol, pedir el alumno (`GET /api/students/{id}`) y los cursos una sola vez (también con `StrictMode`) y mostrar un `role="status"` mientras carga. Con un `404` MUST mostrar «Este alumno no existe o ya no está disponible» con un enlace a «Alumnos»; con otro fallo al cargar el alumno, un `role="alert"` con «Reintentar». MUST usar el `StudentForm` del alta, con el título «Editar alumno» (sin el nombre en el título del documento), precargado con todos los datos del alumno (también la beca y el tipo de comida guardados de un alumno sin comedor, que se ven al elegir «Sí») y con «Guardar» deshabilitado mientras los valores que se enviarían (nombre y apellidos recortados y colapsados, vacíos como `null`, beca y tipo de comida descartados con «No») sean iguales a los cargados. Un alumno sin curso MUST mostrar bajo «Curso», ligado por `aria-describedby`, «Este alumno no tiene curso. Elige uno para guardar.», y el curso MUST seguir siendo obligatorio. MUST enviar un único `PUT` aunque se pulse dos veces y mostrar «Guardando…». Con el `200` MUST navegar con `replace` a `/alumnos` seguido de la búsqueda recibida en `listSearch` y con `{ studentUpdated: «Nombre Apellidos» }` en el estado. Un `400` MUST marcar sus campos como en el alta (también `courseId` o `classId` `NOT_FOUND`, que vuelven a pedir los cursos); un `404` al guardar MUST mostrar «Este alumno no existe o ya no está disponible»; cualquier otro fallo, «No se pudo guardar el alumno. Inténtalo de nuevo» con `role="alert"` y lo escrito conservado. «Cancelar» MUST volver a `/alumnos` con la misma búsqueda sin preguntar ni guardar. Si los cursos no cargan, MUST comportarse como el alta (aviso, «Reintentar» y sin poder enviar).

#### Scenario: Precarga sin cambios
- **GIVEN** «Juan García» en «1º Primaria» A con comedor, beca y «Vegetariana»
- **WHEN** se abre su edición
- **THEN** todos los campos muestran sus valores y «Guardar» está deshabilitado
- **AND** si se añade un espacio al final del nombre, o se cambia y se deshace, «Guardar» sigue deshabilitado

#### Scenario: Vuelta al comedor
- **GIVEN** un alumno sin comedor que conserva la beca y «Vegetariana»
- **WHEN** se abre su edición y se elige «Sí» en el comedor
- **THEN** la beca aparece marcada y el tipo de comida dice «Vegetariana»

#### Scenario: Guardar y volver con los filtros
- **GIVEN** que se llegó con `{ listSearch: "?comedor=si&pagina=2" }`
- **WHEN** se cambia el nombre a «Juanito» y se guarda
- **THEN** se envía un `PUT` y se navega a `/alumnos?comedor=si&pagina=2` con «Alumno «Juanito García» actualizado»

#### Scenario: Sin búsqueda de vuelta
- **GIVEN** que se abrió la edición por un enlace directo, sin estado de la navegación
- **WHEN** se pulsa «Cancelar» o se guarda
- **THEN** se vuelve a `/alumnos` sin parámetros

#### Scenario: Búsqueda de vuelta no válida
- **GIVEN** un estado con `{ listSearch: "//otro-sitio" }` o con un valor que no es texto
- **WHEN** se vuelve al listado
- **THEN** se navega a `/alumnos` sin parámetros

#### Scenario: Alumno sin curso
- **GIVEN** un alumno sin curso
- **WHEN** se abre su edición y se pulsa «Guardar» tras cambiar el nombre
- **THEN** se ve el aviso bajo «Curso», el error de curso obligatorio con el foco y no se envía nada

#### Scenario: Alumno que ya no existe
- **WHEN** se abre `/alumnos/<id inexistente>/editar`, o el `PUT` responde `404`
- **THEN** se ve «Este alumno no existe o ya no está disponible» con el enlace a «Alumnos»

#### Scenario: Fallo al guardar
- **GIVEN** que el `PUT` responde `503`
- **THEN** se ve «No se pudo guardar el alumno. Inténtalo de nuevo» y lo escrito se conserva

#### Scenario: Accesibilidad
- **WHEN** se ejecuta `axe-core` con el formulario cargado, con errores y con un alumno sin curso, a 1280 px y a 360 px
- **THEN** no hay violaciones ni desplazamiento horizontal, y todos los textos están en `es.json` y `en.json`

### Requirement: Borrar un alumno con DELETE /api/students/{id}
`DELETE /api/students/{id}` MUST borrar de verdad la fila del alumno del colegio de la identidad (sin papelera ni estado) en una transacción que bloquea antes esa fila (`SELECT … FOR UPDATE` filtrando por `id` y colegio) y MUST responder `200` con `{ deleted: { id } }` y `Cache-Control: no-store`. Un alumno de otro colegio, inexistente, ya borrado o con un `id` que no es un UUID MUST responder `404 NOT_FOUND` sin distinguir el caso y sin borrar nada. El borrado MUST NOT modificar el curso, la clase, otros alumnos ni sus asistencias del comedor, que se conservan con su identificador y la clase del día, sin nombre ni apellidos (US-COMEDOR-2, criterio 14). El borrado MUST bloquear solo la fila del alumno (no su curso): una edición (`PUT`) o un segundo borrado simultáneos del mismo alumno MUST esperar y, si el borrado confirma primero, responder `404`; el borrado simultáneo de su curso MUST terminar sin interbloqueo. Si el borrado falla, MUST NOT quedar nada a medias.

#### Scenario: Borrado
- **GIVEN** «Ana García» en «1º Primaria» A con comedor y observaciones
- **WHEN** se llama a `DELETE /api/students/<id de Ana>`
- **THEN** la respuesta es `200` con `{ deleted: { id: <id de Ana> } }` y `Cache-Control: no-store`
- **AND** `GET /api/students` ya no la trae, `GET /api/students/<id de Ana>` responde `404` y el curso, la clase y los demás alumnos siguen igual

#### Scenario: Borrado con asistencias
- **GIVEN** «Ana García» con asistencias del comedor registradas en «1º A»
- **WHEN** se borra
- **THEN** sus filas de `dining_attendances` siguen con su identificador en las listas de «1º A» y no aparece su nombre en ninguna parte

#### Scenario: Identificador no válido o ya borrado
- **WHEN** se llama con `id` `abc`, con el `id` de un alumno inexistente o con el de un alumno ya borrado
- **THEN** la respuesta es `404 NOT_FOUND` y no se borra nada

#### Scenario: Dos borrados a la vez
- **WHEN** se piden dos `DELETE` del mismo alumno a la vez
- **THEN** uno responde `200` y el otro `404`

#### Scenario: Edición a la vez
- **WHEN** se piden a la vez el `DELETE` y un `PUT` del mismo alumno, y el borrado confirma primero
- **THEN** el `PUT` responde `404` y el alumno no vuelve a existir

#### Scenario: Borrado del curso a la vez
- **WHEN** se borran a la vez un alumno y su curso, varias veces
- **THEN** ninguna petición responde `500` ni se interbloquea, el alumno queda borrado y el curso también

#### Scenario: Atomicidad
- **GIVEN** un disparador de prueba que hace fallar el borrado de la fila
- **WHEN** se llama al `DELETE`
- **THEN** la respuesta es un error y el alumno sigue como estaba
