## MODIFIED Requirements

### Requirement: Contrato de los alumnos en OpenAPI
`docs/api-spec.yml` MUST documentar `POST /api/students` (`createStudent`), `GET /api/students` (`listStudents`), `GET /api/students/{id}` (`getStudent`), `PUT /api/students/{id}` (`updateStudent`) y `DELETE /api/students/{id}` (`deleteStudent`), con seguridad Bearer, y los esquemas `CreateStudentRequest` (`firstName`, `lastName`, `courseId` y `cafeteria` obligatorios; `classId`, `scholarship`, `mealTypeId` y `observations` opcionales y nulables; `mealTypeId` es el UUID de un tipo de comida del catálogo del colegio), `UpdateStudentRequest` (los mismos campos y reglas, como estado final del alumno), `Student` (`id`, `firstName`, `lastName`, `course` y `class`, cada uno `{ id, name }` o `null`, `cafeteria`, `scholarship` booleano o `null`, `mealType` `{ id, name, color }` o `null`, con `color` de la paleta `SubjectColor`, y `observations` texto o `null`), `StudentSummary` (lo mismo sin `mealType` ni `observations`) y `DeleteStudentResponse` (`{ deleted: { id } }`). El contrato MUST NOT contener ya `foodType` en los esquemas de alumno. `POST` MUST declarar `201`, `400`, `401`, `500` y `503`; `GET /api/students`, `200`, `401`, `500` y `503`; `GET /api/students/{id}`, `200` (`{ student: Student }`), `401`, `404`, `500` y `503`; `PUT /api/students/{id}`, `200` (`{ student: Student }`), `400`, `401`, `404`, `500` y `503`; `DELETE /api/students/{id}`, `200` (`DeleteStudentResponse`, con `Cache-Control: no-store`), `401`, `404`, `500` y `503`, sin cuerpo en la petición. El parámetro `id` MUST ser un UUID. Las descripciones de `mealTypeId`, `mealType` y `observations` MUST indicar que son datos sensibles que no aparecen en el listado. Los tipos del frontend MUST regenerarse desde el contrato.

#### Scenario: Operaciones documentadas
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consultan `createStudent`, `listStudents`, `getStudent`, `updateStudent` y `deleteStudent`
- **THEN** las cinco exigen Bearer y declaran las respuestas indicadas, `StudentSummary` no tiene `mealType` ni `observations` y `deleteStudent` no tiene cuerpo de petición

#### Scenario: Sin texto libre en el contrato
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consultan `CreateStudentRequest`, `UpdateStudentRequest` y `Student`
- **THEN** ninguno tiene `foodType`, los dos primeros tienen `mealTypeId` nulable con formato UUID y `Student` tiene `mealType` nulable con `id`, `name` y `color`

#### Scenario: Tipos al día
- **WHEN** se ejecuta `npm run api:types:check -w frontend`
- **THEN** termina sin diferencias y `api/schema.test.ts` fija las cinco operaciones y los cinco esquemas

### Requirement: Tabla de alumnos
La migración `add_students` MUST crear la tabla `students` con `id` (UUID), `school_id` (clave ajena a `schools`, sin cascada, como `courses` y `professors`), `course_id` (nulo, clave ajena a `courses`, `ON DELETE SET NULL`), `class_id` (nulo, clave ajena a `classes`, `ON DELETE SET NULL`), `first_name` y `last_name` (`VARCHAR(100)`), `cafeteria` (`BOOLEAN NOT NULL`), `scholarship` (`BOOLEAN` nulo), `observations` (`TEXT` nulo), `created_at` y `updated_at`, con índices por `school_id`, `course_id` y `class_id`. MUST impedir con una restricción `CHECK` (`students_scholarship_check`) un alumno de comedor sin respuesta de beca. La migración `add_dining_attendance` MUST retirar `students_cafeteria_check`: un alumno sin comedor MAY conservar su beca y su tipo de comida. La migración `student_meal_type` MUST sustituir la columna de texto `food_type` por `meal_type_id` (UUID nulo, clave ajena a `meal_types`, `ON DELETE RESTRICT`, con índice). MUST NOT tener columnas de estado, borrado lógico ni email.

#### Scenario: Restricción del comedor
- **WHEN** se inserta directamente un alumno con `cafeteria = true` y `scholarship` nulo
- **THEN** la base de datos rechaza la fila

#### Scenario: Sin comedor con beca y tipo guardados
- **WHEN** se inserta directamente un alumno con `cafeteria = false`, `scholarship = true` y el `meal_type_id` de «Sin gluten»
- **THEN** la base de datos acepta la fila

#### Scenario: Tipo de comida inexistente
- **WHEN** se inserta directamente un alumno con un `meal_type_id` que no está en `meal_types`
- **THEN** la base de datos rechaza la fila

#### Scenario: Tipo de comida en uso
- **GIVEN** un alumno con el tipo «Sin gluten»
- **WHEN** se borra directamente la fila de «Sin gluten» en `meal_types`
- **THEN** la base de datos rechaza el borrado

### Requirement: Crear un alumno con POST /api/students
`POST /api/students` MUST crear, en una única transacción, un alumno del colegio de la identidad y responder `201` con `success: true` y en `data.student` el `id` (UUIDv7 generado por la aplicación), `firstName` y `lastName` (recortados y con los espacios repetidos colapsados), `course` y `class` con su `id` y su nombre (`class: null` sin clase), `cafeteria`, `scholarship` (`null` sin comedor), `mealType` (`{ id, name, color }` del tipo elegido, o `null` si falta, es `null` o el alumno no tiene comedor) y `observations` (recortadas, o `null` si faltan o quedan vacías). MUST ignorar las propiedades desconocidas del cuerpo, también un `schoolId` y un `foodType`. Si falla cualquier escritura, MUST NOT crearse el alumno.

#### Scenario: Alumno completo
- **GIVEN** la clase «A» de «1º Primaria» y el tipo de comida «Vegetariana» (`indigo`) en el colegio de la identidad
- **WHEN** se envía `{ "firstName": " Juan ", "lastName": "García", "courseId": "<1º Primaria>", "classId": "<A>", "cafeteria": true, "scholarship": true, "mealTypeId": "<Vegetariana>", "observations": "Necesita apoyo" }`
- **THEN** la respuesta es `201` con «Juan», «García», `course` «1º Primaria», `class` «A», `cafeteria: true`, `scholarship: true`, `mealType` `{ id: <Vegetariana>, name: "Vegetariana", color: "indigo" }` y «Necesita apoyo»

#### Scenario: Alumno sin clase y sin comedor
- **WHEN** se envía un alumno con `courseId`, sin `classId` y con `cafeteria: false`
- **THEN** la respuesta es `201` con `class: null`, `scholarship: null`, `mealType: null` y `observations: null`

#### Scenario: El texto libre ya no se guarda
- **WHEN** se envía un alumno con comedor, sin `mealTypeId` y con `foodType: "Vegetariana"`
- **THEN** la respuesta es `201` con `mealType: null`

#### Scenario: Atomicidad
- **GIVEN** que la escritura del alumno falla
- **WHEN** se procesa el alta
- **THEN** la respuesta es un error y no queda ningún alumno nuevo

### Requirement: Reglas de los campos del alumno
`firstName` y `lastName` MUST seguir las reglas de la persona del registro (obligatorios, de 1 a 100 caracteres tras recortar y colapsar espacios, letras con acentos, espacios, guiones, apóstrofos y `·`), sin unicidad. `courseId` MUST ser un UUID obligatorio y `classId`, si viene y no es `null`, un UUID. `cafeteria` MUST ser un booleano obligatorio. `mealTypeId`, si viene y no es `null`, MUST ser un UUID (`INVALID_FORMAT` si no lo es, también una cadena vacía o un número). `observations` MUST tener como máximo 5000 caracteres tras recortar los extremos (conserva los saltos de línea interiores); vacía equivale a `null`. Los errores MUST devolverse en el orden `firstName`, `lastName`, `courseId`, `classId`, `cafeteria`, `scholarship`, `mealTypeId`, `observations`. Backend y frontend MUST recorrer la misma tabla `test-fixtures/student-fields.json`.

#### Scenario: Campos inválidos
- **WHEN** se envía `{ "firstName": "", "lastName": "<b>G</b>", "courseId": "abc", "cafeteria": "sí", "observations": "<5001 caracteres>" }`
- **THEN** la respuesta es `400 VALIDATION_ERROR` con, en este orden, `firstName: REQUIRED`, `lastName: INVALID_CHARACTERS`, `courseId: INVALID_FORMAT`, `cafeteria: INVALID_FORMAT` y `observations: INVALID_LENGTH`

#### Scenario: Curso y comedor obligatorios
- **WHEN** se envía un alumno sin `courseId` ni `cafeteria`
- **THEN** la respuesta es `400` con `courseId: REQUIRED` y `cafeteria: REQUIRED`

#### Scenario: Tipo de comida con formato no válido
- **WHEN** se envía un alumno con comedor y `mealTypeId: "Vegetariana"`
- **THEN** la respuesta es `400` con `mealTypeId: INVALID_FORMAT` y no se crea nada

#### Scenario: Límite de las observaciones
- **WHEN** se envían `observations` de 5000 caracteres
- **THEN** el alumno se crea, y con 5001 la respuesta es `400` con `observations: INVALID_LENGTH`

### Requirement: Comedor, beca y tipo de comida
Con `cafeteria: true`, `scholarship` MUST ser un booleano obligatorio (`REQUIRED` si falta o es `null`) y `mealTypeId` es opcional. Con `cafeteria: false`, `scholarship` y `mealTypeId` del cuerpo MUST ignorarse sin error, también un `mealTypeId` inexistente o de otro colegio: en un alta quedan nulos y en una edición MUST conservarse los que el alumno tenía guardados, para que darse de baja del comedor no borre la beca ni el tipo de comida (US-COMEDOR-2, criterio 12; US-CONFIG-MEALS_c, criterios 3 y 8). La beca es siempre de comedor: la interfaz MUST mostrarla solo con `cafeteria: true`.

#### Scenario: Alta sin comedor con beca y tipo en el cuerpo
- **WHEN** se envía un alta con `cafeteria: false`, `scholarship: false` y el `mealTypeId` de «Sin gluten»
- **THEN** la respuesta es `201` con `scholarship: null` y `mealType: null`

#### Scenario: Baja del comedor
- **GIVEN** «Juan García» con comedor, beca y «Vegetariana»
- **WHEN** se edita con `cafeteria: false` y sin `scholarship` ni `mealTypeId`
- **THEN** la respuesta es `200` con `cafeteria: false`, `scholarship: true` y `mealType` «Vegetariana», y sus asistencias del comedor siguen igual

#### Scenario: Sin comedor, un tipo de otro colegio se ignora
- **GIVEN** «Juan García» sin comedor que conserva «Vegetariana»
- **WHEN** se edita con `cafeteria: false` y el `mealTypeId` de un tipo de otro colegio
- **THEN** la respuesta es `200` con `mealType` «Vegetariana»

#### Scenario: Comedor sin respuesta de beca
- **WHEN** se envía `cafeteria: true` sin `scholarship`
- **THEN** la respuesta es `400` con `scholarship: REQUIRED`

### Requirement: Datos sensibles de los alumnos
El tipo de comida de cada alumno y las observaciones MUST tratarse como datos sensibles (pueden revelar datos de salud o creencias de menores): MUST NOT aparecer en ningún log ni en `GET /api/students`, y MUST mostrarse siempre como texto plano. Ningún log ni evento MUST relacionar a un alumno con su tipo de comida (ni su id ni su nombre). El nombre de un tipo del catálogo por sí solo no es un dato sensible. El formulario MUST mostrar bajo «Observaciones» la ayuda «Anota solo lo necesario para atender al alumno. No aparece en el listado.» y bajo «Tipo de comida» la ayuda «No aparece en el listado.», ligadas a su campo.

#### Scenario: Nada en los logs
- **WHEN** se crea un alumno con el tipo «Sin gluten» y unas observaciones
- **THEN** ningún evento del log contiene el id ni el nombre del tipo, las observaciones, el nombre ni los apellidos

### Requirement: Eventos de log de los alumnos
Un alta correcta MUST registrar `STUDENT_CREATED` con `school_id`, `actor_id`, `student_id`, `has_class` y `cafeteria`. Un alta rechazada por el curso, la clase o el tipo de comida MUST registrar `STUDENT_CREATION_REJECTED` con `school_id`, `actor_id` y `reason` (`course_not_found`, `class_not_found` o `meal_type_not_found`), sin el id del tipo. Un error de validación del cuerpo no MUST registrar evento de rechazo.

#### Scenario: Evento del alta
- **WHEN** se crea un alumno con clase y comedor
- **THEN** se registra `STUDENT_CREATED` con `has_class: true` y `cafeteria: true` y sin datos personales

#### Scenario: Evento del rechazo
- **WHEN** el alta falla porque la clase no es del curso
- **THEN** se registra `STUDENT_CREATION_REJECTED` con `reason: "class_not_found"`

#### Scenario: Rechazo por el tipo de comida
- **WHEN** el alta falla porque el tipo de comida es de otro colegio
- **THEN** se registra `STUDENT_CREATION_REJECTED` con `reason: "meal_type_not_found"` y sin el id del tipo

### Requirement: Página de creación de un alumno
`/alumnos/nuevo` MUST colgar de `AuthenticatedLayout` sin restricción de rol y pedir los cursos (`GET /api/courses`) y los tipos de comida (`GET /api/meal-types`) una sola vez. El formulario (`StudentForm`) MUST tener «Nombre», «Apellidos», «Curso» (desplegable obligatorio con los cursos en el orden del servidor), «Clase» («Sin clase» y las clases del curso elegido; desactivado sin curso; vuelve a «Sin clase» al cambiar el curso), «¿Come en el comedor?» (dos opciones «Sí» y «No» en un grupo con leyenda, sin ninguna marcada al empezar), y solo con «Sí», «Beca de comedor» (casilla, desmarcada al empezar) y «Tipo de comida» (el desplegable de «Tipo de comida del alumno en el formulario», con «Sin tipo de comida» elegido al empezar); y «Observaciones» con un contador de caracteres. Al pasar a «No», la beca y el tipo de comida MUST descartarse y no enviarse. MUST validar al salir de cada campo y al enviar, con los errores bajo su campo (`aria-invalid`, `aria-describedby`), llevar el foco al primer campo inválido y no enviar nada con errores. MUST enviar un único `POST` aunque se pulse dos veces y mostrar «Guardando…». Con el `201` MUST navegar a `/alumnos` con `replace` y el aviso. Un `400` MUST marcar sus campos; `courseId` o `classId` `NOT_FOUND` MUST volver a pedir los cursos, marcar su desplegable («Ese curso ya no existe. Elige otro» o «Esa clase ya no existe. Elige otra»), darle el foco y conservar lo demás; `mealTypeId` `NOT_FOUND` MUST volver a pedir los tipos de comida, marcar «Tipo de comida» con «Ese tipo de comida ya no existe. Elige otro», darle el foco y conservar lo demás. Cualquier otro fallo MUST mostrar «No se pudo crear el alumno. Inténtalo de nuevo» con `role="alert"` y conservar lo escrito. Si los cursos no cargan, «Curso» y «Clase» MUST desactivarse con un aviso y «Reintentar», y el formulario no MUST poder enviarse; sin cursos en el colegio, un texto con enlace a «Crear curso».

#### Scenario: Clases según el curso
- **GIVEN** «1º Primaria» con «A» y «B» y «2º Primaria» con «A»
- **WHEN** se elige «1º Primaria», la clase «B» y después «2º Primaria»
- **THEN** la clase vuelve a «Sin clase» y solo ofrece la «A» de 2º

#### Scenario: Comedor
- **WHEN** se elige «Sí», se marca la beca y se elige «Vegetariana», y después se elige «No» y se guarda
- **THEN** la beca y el tipo de comida desaparecen y el `POST` lleva `cafeteria: false` sin `scholarship` ni `mealTypeId`

#### Scenario: Alta con tipo de comida
- **WHEN** se elige «Sí», se deja la beca sin marcar, se elige «Sin gluten» y se guarda
- **THEN** el `POST` lleva `cafeteria: true`, `scholarship: false` y el `mealTypeId` de «Sin gluten»

#### Scenario: Validación antes de enviar
- **WHEN** se pulsa «Guardar» con todo vacío
- **THEN** se ven los errores de nombre, apellidos, curso y comedor, el foco está en «Nombre» y no se envía nada

#### Scenario: Curso borrado antes de guardar
- **GIVEN** que el `POST` responde `400` con `courseId: NOT_FOUND`
- **THEN** los cursos se vuelven a pedir, «Curso» muestra «Ese curso ya no existe. Elige otro» con el foco y el nombre escrito se conserva

#### Scenario: Tipo de comida que ya no existe
- **GIVEN** que el `POST` responde `400` con `mealTypeId: NOT_FOUND`
- **THEN** los tipos de comida se vuelven a pedir, «Tipo de comida» muestra «Ese tipo de comida ya no existe. Elige otro» con el foco y el nombre escrito se conserva

### Requirement: Leer un alumno con GET /api/students/{id}
`GET /api/students/{id}` MUST responder `200` con `success: true` y en `data.student` el alumno del colegio de la identidad con la forma `Student`, incluidos `mealType` (con el nombre y el color actuales del tipo) y `observations`, y la cabecera `Cache-Control: no-store`. Un `id` que no es UUID, inexistente o de otro colegio MUST responder `404 NOT_FOUND`, sin distinguir los casos.

#### Scenario: Alumno con datos sensibles
- **GIVEN** «Juan García» en «1º Primaria» A con comedor, beca, «Vegetariana» y unas observaciones
- **WHEN** se pide `GET /api/students/<id>`
- **THEN** la respuesta es `200` con todos sus datos, también `mealType` «Vegetariana» con su color y las observaciones, y `Cache-Control: no-store`

#### Scenario: Color actual del tipo
- **GIVEN** «Juan García» con «Vegetariana» y un administrador que cambia el color de «Vegetariana» a `orange`
- **WHEN** se pide `GET /api/students/<id>`
- **THEN** `mealType.color` es `orange`

#### Scenario: Alumno sin curso
- **GIVEN** un alumno cuyo curso se borró
- **WHEN** se pide por su `id`
- **THEN** la respuesta es `200` con `course: null` y `class: null`

#### Scenario: Identificador no válido
- **WHEN** se pide `GET /api/students/abc`
- **THEN** la respuesta es `404 NOT_FOUND`

### Requirement: Editar un alumno con PUT /api/students/{id}
`PUT /api/students/{id}` MUST recibir el **estado final** del alumno con las mismas reglas de campos, de comedor, de curso y clase y de tipo de comida que el alta («Reglas de los campos del alumno», «Comedor, beca y tipo de comida», «Curso y clase del alumno», «Tipo de comida del catálogo del colegio»), validado con la misma tabla `test-fixtures/student-fields.json`: lo que falta o es `null` (`classId`, `mealTypeId` con comedor, `observations`) queda vacío, salvo la beca y el tipo de comida con `cafeteria: false`, que se conservan. Con un cuerpo válido MUST actualizar el alumno en una única transacción y responder `200` con `success: true`, `data.student` con la forma `Student` y `Cache-Control: no-store`. MUST ignorar las propiedades desconocidas del cuerpo, también `id`, `schoolId` y `foodType`. Un `id` que no es UUID, inexistente o de otro colegio MUST responder `404 NOT_FOUND`; los errores de validación, `400 VALIDATION_ERROR` en el orden del alta. Gana el último guardado: MUST NOT haber control de versión. Si falla cualquier escritura, el alumno MUST NOT cambiar.

#### Scenario: Cambiar nombre y comedor
- **GIVEN** «Juan García» con comedor, beca y «Vegetariana»
- **WHEN** se envía `{ "firstName": "Juanito", "lastName": "García", "courseId": "<su curso>", "classId": "<su clase>", "cafeteria": false }`
- **THEN** la respuesta es `200` con «Juanito», `cafeteria: false`, `scholarship: true` y `mealType` «Vegetariana», y la base de datos lo refleja

#### Scenario: Cambiar el tipo de comida
- **GIVEN** «Juan García» con comedor y «Vegetariana»
- **WHEN** se envía su estado con `cafeteria: true` y el `mealTypeId` de «Sin gluten»
- **THEN** la respuesta es `200` con `mealType` «Sin gluten»

#### Scenario: Estado final
- **GIVEN** un alumno con comedor, clase «A», «Vegetariana» y observaciones
- **WHEN** se envía su estado con comedor y sin `classId`, `mealTypeId` ni `observations`
- **THEN** el alumno queda sin clase, con `mealType: null` y con `observations: null`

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

### Requirement: Eventos de log de la edición de alumnos
Una edición correcta MUST registrar `STUDENT_UPDATED` con `school_id`, `actor_id`, `student_id`, `changed_fields` (los **nombres** de los campos cuyo valor cambió, en el orden del alta: `firstName`, `lastName`, `courseId`, `classId`, `cafeteria`, `scholarship`, `mealTypeId`, `observations`), `has_class` y `cafeteria`. Una edición rechazada porque el alumno no existe o por el curso, la clase o el tipo de comida MUST registrar `STUDENT_UPDATE_REJECTED` con `school_id`, `actor_id` y `reason` (`not_found`, `course_not_found`, `class_not_found` o `meal_type_not_found`). Un error de validación del cuerpo no MUST registrar evento de rechazo. Ningún evento MUST contener nombres, apellidos, el tipo de comida (ni su id ni su nombre) ni observaciones.

#### Scenario: Evento de la edición
- **WHEN** se cambian el nombre y las observaciones de un alumno
- **THEN** se registra `STUDENT_UPDATED` con `changed_fields: ["firstName", "observations"]` y sin los valores

#### Scenario: Cambio del tipo de comida
- **WHEN** se cambia el tipo de comida de un alumno de «Vegetariana» a «Sin gluten»
- **THEN** se registra `STUDENT_UPDATED` con `changed_fields: ["mealTypeId"]` y ningún id ni nombre de tipo

#### Scenario: Evento del rechazo
- **WHEN** la edición falla porque el alumno es de otro colegio
- **THEN** se registra `STUDENT_UPDATE_REJECTED` con `reason: "not_found"`

### Requirement: Página de edición de un alumno
`/alumnos/:id/editar` MUST colgar de `AuthenticatedLayout` sin restricción de rol, pedir el alumno (`GET /api/students/{id}`), los cursos y los tipos de comida una sola vez (también con `StrictMode`) y mostrar un `role="status"` mientras carga. Con un `404` MUST mostrar «Este alumno no existe o ya no está disponible» con un enlace a «Alumnos»; con otro fallo al cargar el alumno, un `role="alert"` con «Reintentar». MUST usar el `StudentForm` del alta, con el título «Editar alumno» (sin el nombre en el título del documento), precargado con todos los datos del alumno (también la beca y el tipo de comida guardados de un alumno sin comedor, que se ven al elegir «Sí») y con «Guardar» deshabilitado mientras los valores que se enviarían (nombre y apellidos recortados y colapsados, vacíos como `null`, beca y tipo de comida descartados con «No») sean iguales a los cargados. Un alumno sin curso MUST mostrar bajo «Curso», ligado por `aria-describedby`, «Este alumno no tiene curso. Elige uno para guardar.», y el curso MUST seguir siendo obligatorio. MUST enviar un único `PUT` aunque se pulse dos veces y mostrar «Guardando…». Con el `200` MUST navegar con `replace` a `/alumnos` seguido de la búsqueda recibida en `listSearch` y con `{ studentUpdated: «Nombre Apellidos» }` en el estado. Un `400` MUST marcar sus campos como en el alta (también `courseId` o `classId` `NOT_FOUND`, que vuelven a pedir los cursos, y `mealTypeId` `NOT_FOUND`, que vuelve a pedir los tipos de comida); un `404` al guardar MUST mostrar «Este alumno no existe o ya no está disponible»; cualquier otro fallo, «No se pudo guardar el alumno. Inténtalo de nuevo» con `role="alert"` y lo escrito conservado. «Cancelar» MUST volver a `/alumnos` con la misma búsqueda sin preguntar ni guardar. Si los cursos no cargan, MUST comportarse como el alta (aviso, «Reintentar» y sin poder enviar); si no cargan los tipos de comida, el formulario MUST poder guardarse sin cambiar el tipo actual (ver «Tipo de comida del alumno en el formulario»).

#### Scenario: Precarga sin cambios
- **GIVEN** «Juan García» en «1º Primaria» A con comedor, beca y «Vegetariana»
- **WHEN** se abre su edición
- **THEN** todos los campos muestran sus valores, «Tipo de comida» tiene elegido «Vegetariana» y «Guardar» está deshabilitado
- **AND** si se añade un espacio al final del nombre, o se cambia y se deshace, «Guardar» sigue deshabilitado

#### Scenario: Vuelta al comedor
- **GIVEN** un alumno sin comedor que conserva la beca y «Vegetariana»
- **WHEN** se abre su edición y se elige «Sí» en el comedor
- **THEN** la beca aparece marcada y «Tipo de comida» tiene elegido «Vegetariana»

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
- **WHEN** se ejecuta `axe-core` con el formulario cargado, con errores, con un alumno sin curso y con los tipos de comida sin cargar, a 1280 px y a 360 px
- **THEN** no hay violaciones ni desplazamiento horizontal, y todos los textos están en `es.json` y `en.json`

## ADDED Requirements

### Requirement: Tipo de comida del catálogo del colegio
Con `cafeteria: true`, un `mealTypeId` que no es `null` MUST ser el de un tipo de comida del colegio de la identidad (el colegio sale siempre del token). Un tipo inexistente o de otro colegio MUST responder `400 VALIDATION_ERROR` con `mealTypeId: NOT_FOUND`, sin distinguir los casos y sin crear ni cambiar nada, en el alta y en la edición. La comprobación MUST hacerse dentro de la transacción del alta o de la edición. Este error MUST devolverse después de los de validación del cuerpo: solo se comprueba con un cuerpo válido, igual que el curso y la clase.

#### Scenario: Tipo de otro colegio
- **GIVEN** el colegio B tiene «Halal»
- **WHEN** un usuario del colegio A crea un alumno con comedor y el `mealTypeId` de «Halal» de B
- **THEN** la respuesta es `400` con `mealTypeId: NOT_FOUND` y no se crea nada

#### Scenario: Tipo inexistente al editar
- **GIVEN** «Juan García» con comedor y «Vegetariana»
- **WHEN** se edita con comedor y un `mealTypeId` con formato UUID que no existe
- **THEN** la respuesta es `400` con `mealTypeId: NOT_FOUND` y el alumno conserva «Vegetariana»

#### Scenario: Un miembro elige un tipo del catálogo
- **GIVEN** un `MEMBER` del colegio con el tipo «Sin gluten»
- **WHEN** crea un alumno con comedor y el `mealTypeId` de «Sin gluten»
- **THEN** la respuesta es `201` con `mealType` «Sin gluten»

### Requirement: Tipo de comida del alumno en el formulario
En `StudentForm`, con «¿Come en el comedor?» en «Sí», «Tipo de comida» MUST ser un desplegable (`select`) con la etiqueta «Tipo de comida», cuya primera opción es «Sin tipo de comida» (valor vacío, que se envía como `mealTypeId: null`) seguida de los tipos de comida del colegio en el orden que da el servidor (alfabético castellano), con el tipo del alumno elegido. El desplegable MUST estar disponible para los dos roles. Con «No», MUST NOT mostrarse. La ayuda «No aparece en el listado.» y, si los hay, el aviso del catálogo vacío y el error del campo MUST ligarse al desplegable con `aria-describedby`.
- **Catálogo vacío:** si el colegio no tiene tipos, el desplegable MUST ofrecer solo «Sin tipo de comida» y mostrar la ayuda «Los tipos de comida los da de alta un administrador en Configuración.»; para un `ADMIN`, «Configuración» MUST ser un enlace a `/configuracion`, y para un `MEMBER`, texto sin enlace.
- **Error al cargar los tipos:** si `GET /api/meal-types` falla, MUST mostrarse junto al campo un aviso «No se pudieron cargar los tipos de comida.» con «Reintentar» (que vuelve a pedirlos), el desplegable MUST quedar deshabilitado mostrando el tipo actual del alumno (su nombre, que viene en `Student.mealType`) o «Sin tipo de comida», y el resto del formulario MUST poder usarse y guardarse: el envío MUST llevar el `mealTypeId` actual del alumno sin cambiarlo.
- **Tipo actual que no está en la lista cargada:** si el tipo del alumno no aparece en la lista recibida, el desplegable MUST seguir mostrándolo elegido (con su nombre) para no cambiarlo sin querer.

#### Scenario: Selector con el tipo actual
- **GIVEN** un colegio con «Vegetariana», «halal» y «Sin gluten», y un alumno con comedor y «Sin gluten»
- **WHEN** se abre su edición
- **THEN** «Tipo de comida» ofrece, en este orden, «Sin tipo de comida», «halal», «Sin gluten» y «Vegetariana», con «Sin gluten» elegido

#### Scenario: Quitar el tipo
- **GIVEN** un alumno con comedor y «Sin gluten»
- **WHEN** se elige «Sin tipo de comida» y se guarda
- **THEN** el `PUT` lleva `mealTypeId: null`

#### Scenario: Catálogo vacío para un administrador
- **GIVEN** un `ADMIN` de un colegio sin tipos de comida
- **WHEN** abre el alta de un alumno y elige «Sí» en el comedor
- **THEN** «Tipo de comida» solo ofrece «Sin tipo de comida» y la ayuda enlaza «Configuración» a `/configuracion`

#### Scenario: Catálogo vacío para un miembro
- **GIVEN** un `MEMBER` de un colegio sin tipos de comida
- **WHEN** abre el alta de un alumno y elige «Sí» en el comedor
- **THEN** ve la misma ayuda sin ningún enlace

#### Scenario: Fallo al cargar los tipos
- **GIVEN** un alumno con comedor y «Vegetariana», y que `GET /api/meal-types` responde `503`
- **WHEN** se abre su edición, se cambia el nombre y se guarda
- **THEN** se ve el aviso con «Reintentar», «Tipo de comida» está deshabilitado mostrando «Vegetariana» y el `PUT` lleva el `mealTypeId` de «Vegetariana»

#### Scenario: Reintentar
- **GIVEN** que la primera carga de los tipos falló
- **WHEN** se pulsa «Reintentar» y la carga responde `200`
- **THEN** el aviso desaparece y el desplegable se habilita con los tipos del colegio

### Requirement: Migración del tipo de comida en texto
La migración `student_meal_type` MUST convertir, en una única transacción, el texto `food_type` de cada alumno que lo tenga (con o sin comedor) en una referencia al catálogo de su colegio:
- si el texto, limpio como el nombre de un tipo (forma NFC, sin espacios en los extremos y con cada tramo de espacios reducido a uno) y en minúsculas, coincide con el `normalized_name` de un tipo de comida de su mismo colegio, el alumno MUST quedar con ese tipo (sin distinguir mayúsculas ni espacios sobrantes; las tildes distinguen);
- si no coincide con ninguno, el alumno MUST quedar sin tipo y el texto original MUST añadirse al final de sus observaciones como «Tipo de comida anterior: {texto}», en una línea nueva si ya tenía observaciones, o como único contenido si no tenía;
- si con ello las observaciones de algún alumno superasen los 5000 caracteres, la migración MUST fallar con un error que indique cuántos alumnos lo superan, sin cambiar nada (la transacción se deshace y el despliegue se detiene);
- un texto vacío o solo con espacios MUST dejar al alumno sin tipo y sin tocar sus observaciones;
- al terminar, la columna `food_type` MUST desaparecer.
La migración MUST NOT escribir textos de los alumnos en ningún log ni mensaje de error.

#### Scenario: Texto que coincide con el catálogo
- **GIVEN** un alumno con `food_type` «sin  gluten » y su colegio con el tipo «Sin gluten»
- **WHEN** se aplica la migración
- **THEN** el alumno queda con el tipo «Sin gluten» y sus observaciones no cambian

#### Scenario: Las tildes distinguen
- **GIVEN** un alumno con `food_type` «Celiaco» y su colegio solo con el tipo «Celíaco»
- **WHEN** se aplica la migración
- **THEN** el alumno queda sin tipo y sus observaciones terminan en «Tipo de comida anterior: Celiaco»

#### Scenario: Tipo de otro colegio
- **GIVEN** un alumno del colegio A con `food_type` «Halal» y solo el colegio B con el tipo «Halal»
- **WHEN** se aplica la migración
- **THEN** el alumno queda sin tipo y «Tipo de comida anterior: Halal» se añade a sus observaciones

#### Scenario: Texto que no coincide con observaciones previas
- **GIVEN** un alumno con `food_type` «Sin lactosa», ningún tipo que coincida y las observaciones «Necesita apoyo»
- **WHEN** se aplica la migración
- **THEN** sus observaciones quedan «Necesita apoyo», un salto de línea y «Tipo de comida anterior: Sin lactosa»

#### Scenario: Alumno sin comedor que conserva el tipo
- **GIVEN** un alumno con `cafeteria = false` y `food_type` «Vegetariana», y su colegio con el tipo «Vegetariana»
- **WHEN** se aplica la migración
- **THEN** el alumno sigue sin comedor y con el tipo «Vegetariana»

#### Scenario: Observaciones demasiado largas
- **GIVEN** un alumno con 4990 caracteres de observaciones y un `food_type` que no coincide con el catálogo
- **WHEN** se aplica la migración
- **THEN** la migración falla, `food_type` sigue existiendo con sus valores y ninguna fila cambia

#### Scenario: Columna retirada
- **WHEN** se aplica la migración sin errores
- **THEN** `students` ya no tiene `food_type` y tiene `meal_type_id`
