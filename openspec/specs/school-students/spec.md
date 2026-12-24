# school-students Specification

## Purpose
TBD - created by archiving change us14-crear-alumno. Update Purpose after archive.
## Requirements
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
`POST /api/students` MUST crear, en una única transacción, un alumno del colegio de la identidad y responder `201` con `success: true` y en `data.student` el `id` (UUIDv7 generado por la aplicación), `firstName` y `lastName` (recortados y con los espacios repetidos colapsados), `course` y `class` con su `id` y su nombre (`class: null` sin clase), `cafeteria`, `scholarship` (`null` sin comedor), `mealType` (`{ id, name, color }` del tipo elegido, tenga o no comedor, o `null` si el alumno sin comedor no lo trae o lo trae `null`) y `observations` (recortadas, o `null` si faltan o quedan vacías). MUST ignorar las propiedades desconocidas del cuerpo, también un `schoolId` y un `foodType`. Si falla cualquier escritura, MUST NOT crearse el alumno.

#### Scenario: Alumno completo
- **GIVEN** la clase «A» de «1º Primaria» y el tipo de comida «Vegetariana» (`indigo`) en el colegio de la identidad
- **WHEN** se envía `{ "firstName": " Juan ", "lastName": "García", "courseId": "<1º Primaria>", "classId": "<A>", "cafeteria": true, "scholarship": true, "mealTypeId": "<Vegetariana>", "observations": "Necesita apoyo" }`
- **THEN** la respuesta es `201` con «Juan», «García», `course` «1º Primaria», `class` «A», `cafeteria: true`, `scholarship: true`, `mealType` `{ id: <Vegetariana>, name: "Vegetariana", color: "indigo" }` y «Necesita apoyo»

#### Scenario: Alumno sin clase y sin comedor
- **WHEN** se envía un alumno con `courseId`, sin `classId`, con `cafeteria: false` y sin `mealTypeId`
- **THEN** la respuesta es `201` con `class: null`, `scholarship: null`, `mealType: null` y `observations: null`

#### Scenario: El texto libre ya no se guarda
- **WHEN** se envía un alumno sin comedor, sin `mealTypeId` y con `foodType: "Vegetariana"`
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
Con `cafeteria: true`, `scholarship` MUST ser un booleano obligatorio (`REQUIRED` si falta o es `null`) y `mealTypeId` MUST ser obligatorio: si falta o es `null`, `REQUIRED` (US-CONFIG-MEALS_f), tanto en el alta como en la edición. Con `cafeteria: false`, `scholarship` del cuerpo MUST ignorarse sin error (en un alta queda `null` y en una edición se conserva la guardada, porque la beca es siempre de comedor y la interfaz MUST mostrarla solo con `cafeteria: true`), y `mealTypeId` es opcional pero MUST validarse y guardarse como con comedor (US-CONFIG-MEALS_d): un UUID se comprueba contra el catálogo del colegio y se guarda, y `null` deja al alumno sin tipo. En una edición con `cafeteria: false`, un `mealTypeId` ausente MUST conservar el tipo guardado; en un alta, deja al alumno sin tipo. Darse de baja del comedor MUST NOT borrar la beca ni el tipo de comida (US-COMEDOR-2, criterio 12). La base de datos MUST NOT imponer el tipo con un `CHECK`, porque hay alumnos de comedor anteriores sin tipo: la regla vive en la validación del backend y del frontend, y esos alumnos MUST seguir leyéndose, listándose y pasando lista como hasta ahora hasta que se editen.

#### Scenario: Alta sin comedor con beca y tipo en el cuerpo
- **WHEN** se envía un alta con `cafeteria: false`, `scholarship: false` y el `mealTypeId` de «Sin gluten»
- **THEN** la respuesta es `201` con `scholarship: null` y `mealType` «Sin gluten»

#### Scenario: Baja del comedor
- **GIVEN** «Juan García» con comedor, beca y «Vegetariana»
- **WHEN** se edita con `cafeteria: false` y sin `scholarship` ni `mealTypeId`
- **THEN** la respuesta es `200` con `cafeteria: false`, `scholarship: true` y `mealType` «Vegetariana», y sus asistencias del comedor siguen igual

#### Scenario: Elegir el tipo sin comedor
- **GIVEN** «Juan García» sin comedor y sin tipo
- **WHEN** se edita con `cafeteria: false` y el `mealTypeId` de «Vegetariana»
- **THEN** la respuesta es `200` con `cafeteria: false` y `mealType` «Vegetariana»

#### Scenario: Quitar el tipo sin comedor
- **GIVEN** «Juan García» sin comedor con «Vegetariana»
- **WHEN** se edita con `cafeteria: false` y `mealTypeId: null`
- **THEN** la respuesta es `200` con `mealType: null`

#### Scenario: Sin comedor, un tipo de otro colegio se rechaza
- **GIVEN** «Juan García» sin comedor que conserva «Vegetariana»
- **WHEN** se edita con `cafeteria: false` y el `mealTypeId` de un tipo de otro colegio
- **THEN** la respuesta es `400` con `mealTypeId: NOT_FOUND` y conserva «Vegetariana»

#### Scenario: Comedor sin respuesta de beca
- **WHEN** se envía `cafeteria: true` sin `scholarship`
- **THEN** la respuesta es `400` con `scholarship: REQUIRED`

#### Scenario: Comedor sin tipo de comida
- **WHEN** se envía un alta o una edición con `cafeteria: true`, `scholarship: false` y `mealTypeId` ausente o `null`
- **THEN** la respuesta es `400` con `mealTypeId: REQUIRED` y no se crea ni cambia nada

#### Scenario: Alumnos de comedor anteriores sin tipo
- **GIVEN** un alumno con comedor y sin tipo guardado antes de esta regla
- **WHEN** se lee con `GET /api/students/{id}`, aparece en el listado y se pasa lista de su clase
- **THEN** todo responde como antes, con `mealType: null`

### Requirement: Curso y clase del alumno
El curso MUST existir en el colegio de la identidad y la clase, si se indica, MUST ser de ese curso. Un curso inexistente o de otro colegio MUST responder `400` con `courseId: NOT_FOUND`; una clase inexistente, de otro curso o de otro colegio, `400` con `classId: NOT_FOUND`, sin distinguir los casos. La comprobación MUST hacerse dentro de la transacción del alta con la fila del curso bloqueada en modo compartido, de modo que un borrado o una edición simultáneos del mismo curso no dejen al alumno con un curso o una clase inexistentes ni con una clase de otro curso.

#### Scenario: Clase de otro curso
- **GIVEN** «1º Primaria» y «2º Primaria» con sus clases «A»
- **WHEN** se envía el `courseId` de 1º con el `classId` de la «A» de 2º
- **THEN** la respuesta es `400` con `classId: NOT_FOUND`

#### Scenario: Curso de otro colegio
- **WHEN** se envía el `courseId` de un curso de otro colegio
- **THEN** la respuesta es `400` con `courseId: NOT_FOUND` y no se crea nada

#### Scenario: Alta mientras se borra el curso
- **WHEN** se envían a la vez el alta de un alumno en un curso y el `DELETE` de ese curso
- **THEN** ninguna respuesta es `500`; si el alta se procesa después responde `400` con `courseId: NOT_FOUND`, y si se procesa antes el alumno queda sin curso ni clase tras el borrado

### Requirement: Listado de alumnos con GET /api/students
`GET /api/students` MUST responder `200` con `success: true` y en `data.students` todos los alumnos del colegio de la identidad con la forma `StudentSummary`, ordenados por apellidos y después por nombre según el español (sin distinguir mayúsculas ni acentos). MUST NOT devolver `foodType` ni `observations`. Sin alumnos, MUST devolver una lista vacía.

#### Scenario: Listado ordenado
- **GIVEN** los alumnos «Juan García», «Ana Álvarez» y «Eva García»
- **WHEN** se pide `GET /api/students`
- **THEN** el orden es Álvarez Ana, García Eva, García Juan, y ningún elemento tiene `foodType` ni `observations`

#### Scenario: Alumno sin curso
- **GIVEN** un alumno cuyo curso se borró
- **THEN** aparece en el listado con `course: null` y `class: null`

### Requirement: Acceso a los alumnos
`POST` y `GET /api/students`, y `GET`, `PUT` y `DELETE /api/students/{id}`, MUST exigir una sesión válida (`401` sin ella) y MUST estar abiertos a `ADMIN` y `MEMBER`. El colegio MUST salir siempre de la identidad: un alumno se crea en el colegio de quien lo crea, el listado solo trae los alumnos de su colegio y un alumno de otro colegio MUST responder `404 NOT_FOUND` al leerlo, editarlo o borrarlo, igual que uno inexistente, sin modificarse.

#### Scenario: Miembro
- **GIVEN** un usuario `MEMBER`
- **WHEN** crea un alumno, pide el listado, lo lee, lo edita y lo borra
- **THEN** recibe `201`, `200`, `200`, `200` y `200`, y el alumno era de su colegio

#### Scenario: Sin sesión
- **WHEN** se llama a cualquiera de los cinco sin token
- **THEN** la respuesta es `401` y no se borra ni se modifica nada

#### Scenario: Aislamiento
- **GIVEN** alumnos en dos colegios
- **WHEN** un usuario del primero pide el listado, y lee, edita y borra un alumno del segundo por su `id`
- **THEN** el listado solo trae los de su colegio, y la lectura, la edición y el borrado responden `404` sin cambiar ni borrar el alumno del segundo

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

### Requirement: Página de listado de alumnos
`/alumnos` MUST colgar de `AuthenticatedLayout` sin restricción de rol, seguir el patrón de las páginas de listado (ver `list-page-layout`): cabecera con el sobretítulo «Comunidad escolar», el `h1` «Alumnos», la descripción «Consulta y organiza el alumnado por curso, clase, comedor y beca.» y «Crear alumno», y el bloque «Alumnado»; pedir la lista una sola vez (también con `StrictMode`) y mostrar un `role="status"` dentro del bloque mientras carga. Desde 768 px MUST mostrar una tabla, con el nombre del bloque, con las columnas «Nombre» («Apellidos, Nombre» en un `th scope="row"`), «Curso y clase», «Comedor» y «Acciones»; por debajo, una fila de lista (`li`, sin tarjeta anidada) por alumno con el nombre como `h3`. «Curso y clase» MUST decir «1º Primaria A», «1º Primaria · Sin clase» o «Sin curso»; «Comedor», «Sí · Con beca», «Sí» o «No». Cada fila MUST llevar un enlace «Editar» hacia `/alumnos/<id>/editar` con el nombre accesible «Editar {Apellidos, Nombre}» y, en el estado de la navegación, la búsqueda actual de la URL del listado (`{ listSearch: "?curso=…&pagina=…" }`, o `""` sin parámetros), y junto a él un botón «Borrar» (`outline-danger`) con el nombre accesible «Borrar {Apellidos, Nombre}» que abre el diálogo de borrado; si no caben, las acciones MUST pasar a la línea siguiente. MUST respetar el orden del servidor, mostrar siempre «Crear alumno» (hacia `/alumnos/nuevo`) en la cabecera, «Todavía no hay alumnos» con «Crear alumno» dentro del bloque si no hay ninguno y, dentro del bloque, un `role="alert"` con «Reintentar» si falla. MUST leer del estado de la navegación, con una guarda de tipo, el aviso `{ studentCreated: <texto no vacío> }` o `{ studentUpdated: <texto no vacío> }` y mostrar «Alumno «{nombre}» creado» o «Alumno «{nombre}» actualizado» como texto plano en un `role="status"`, entre la cabecera y el bloque, que se conserva al cambiar los filtros o la página. Un aviso de la propia página (alumno eliminado o que ya no existe), en el mismo sitio, MUST sustituir al de llegada. MUST NOT mostrar el tipo de comida ni las observaciones.

#### Scenario: Tabla y filas de móvil
- **GIVEN** «Juan García» en «1º Primaria» A con comedor y beca, y «Ana Álvarez» sin curso ni comedor
- **WHEN** se abre `/alumnos` a 1280 px y a 360 px
- **THEN** la tabla y las filas de móvil muestran «Álvarez, Ana | Sin curso | No» y «García, Juan | 1º Primaria A | Sí · Con beca», cada uno con su enlace «Editar» y su botón «Borrar»; a 360 px cada nombre es un `h3` y no hay tarjetas dentro del bloque

#### Scenario: Cabecera de la página
- **WHEN** se abre `/alumnos`
- **THEN** se ve el sobretítulo «Comunidad escolar», el `h1` «Alumnos», la descripción y «Crear alumno», y debajo el bloque «Alumnado»

#### Scenario: Editar con los filtros
- **GIVEN** `/alumnos?comedor=si&pagina=2`
- **WHEN** se pulsa «Editar» en «García, Juan»
- **THEN** se navega a `/alumnos/<id de Juan>/editar` con `{ listSearch: "?comedor=si&pagina=2" }` en el estado

#### Scenario: Vacío y error
- **WHEN** no hay alumnos, o la lista responde `503`
- **THEN** se ve dentro del bloque «Todavía no hay alumnos» con «Crear alumno», o el error con «Reintentar» que vuelve a pedirla

#### Scenario: Aviso de llegada
- **WHEN** se llega con `{ studentCreated: "<b>Juan</b> García" }` o con `{ studentUpdated: "<b>Juan</b> García" }`
- **THEN** se ve, fuera del bloque, «Alumno «<b>Juan</b> García» creado» o «… actualizado» como texto, sin interpretar el HTML
- **AND** un estado con otra forma (`{ studentUpdated: 3 }`) no muestra aviso

#### Scenario: Aviso de borrado en lugar del de llegada
- **GIVEN** que se llegó con «Alumno «Juan García» actualizado»
- **WHEN** se borra a «Ana Álvarez»
- **THEN** solo se ve «Alumno «Ana Álvarez» eliminado»

#### Scenario: Escritorio con la barra lateral
- **GIVEN** una ventana de 1280 px y un alumno con un nombre largo, curso, clase, comedor con beca y sus dos acciones
- **WHEN** se abre `/alumnos`
- **THEN** ni la página ni la tabla se desplazan en horizontal

### Requirement: Página de creación de un alumno
`/alumnos/nuevo` MUST colgar de `AuthenticatedLayout` sin restricción de rol y pedir los cursos (`GET /api/courses`) y los tipos de comida (`GET /api/meal-types`) una sola vez. El formulario (`StudentForm`) MUST tener:
- «Nombre» y «Apellidos»;
- «Curso», un desplegable obligatorio con los cursos en el orden del servidor;
- «Clase», con «Sin clase» y las clases del curso elegido; se desactiva sin curso y vuelve a «Sin clase» al cambiar el curso;
- «¿Come en el comedor?», con dos opciones «Sí» y «No» en un grupo con leyenda y «No» marcada al empezar (US-CONFIG-MEALS_g);
- solo con «Sí», «Beca de comedor», una casilla desmarcada al empezar;
- siempre, «Tipo de comida», el desplegable de «Tipo de comida del alumno en el formulario», con «Sin tipo de comida» elegido al empezar y el predeterminado propuesto al elegir «Sí» (ver «Tipo de comida predeterminado en el formulario»);
- «Observaciones», con un contador de caracteres.

Al pasar a «No», la beca MUST descartarse y no enviarse; el tipo de comida se conserva y se envía.

Validación y envío:
- MUST validar al salir de cada campo y al enviar, con los errores bajo su campo (`aria-invalid`, `aria-describedby`), llevar el foco al primer campo inválido y no enviar nada con errores.
- MUST enviar un único `POST` aunque se pulse dos veces, y mostrar «Guardando…».
- Con el `201`, MUST navegar a `/alumnos` con `replace` y el aviso.

Errores del servidor:
- Un `400` MUST marcar sus campos.
- `courseId` o `classId` `NOT_FOUND` MUST volver a pedir los cursos, marcar su desplegable («Ese curso ya no existe. Elige otro» o «Esa clase ya no existe. Elige otra»), darle el foco y conservar lo demás.
- `mealTypeId` `NOT_FOUND` MUST volver a pedir los tipos de comida, marcar «Tipo de comida» con «Ese tipo de comida ya no existe. Elige otro», darle el foco y conservar lo demás.
- `mealTypeId` `REQUIRED` MUST marcar «Tipo de comida» con «Elige el tipo de comida».
- Cualquier otro fallo MUST mostrar «No se pudo crear el alumno. Inténtalo de nuevo» con `role="alert"` y conservar lo escrito.

Si los cursos no cargan, «Curso» y «Clase» MUST desactivarse con un aviso y «Reintentar», y el formulario no MUST poder enviarse. Sin cursos en el colegio, se muestra un texto con enlace a «Crear curso».

#### Scenario: Clases según el curso
- **GIVEN** «1º Primaria» con «A» y «B» y «2º Primaria» con «A»
- **WHEN** se elige «1º Primaria», la clase «B» y después «2º Primaria»
- **THEN** la clase vuelve a «Sin clase» y solo ofrece la «A» de 2º

#### Scenario: Comedor
- **WHEN** se elige «Sí», se marca la beca y se elige «Vegetariana», y después se elige «No» y se guarda
- **THEN** la beca desaparece, «Tipo de comida» sigue con «Vegetariana» y el `POST` lleva `cafeteria: false`, el `mealTypeId` de «Vegetariana» y ninguna `scholarship`

#### Scenario: Alta con tipo de comida
- **WHEN** se elige «Sí», se deja la beca sin marcar, se elige «Sin gluten» y se guarda
- **THEN** el `POST` lleva `cafeteria: true`, `scholarship: false` y el `mealTypeId` de «Sin gluten»

#### Scenario: Validación antes de enviar
- **WHEN** se pulsa «Guardar» con todo vacío
- **THEN** se ven los errores de nombre, apellidos y curso, el foco está en «Nombre», no hay error de comedor y no se envía nada

#### Scenario: Curso borrado antes de guardar
- **GIVEN** que el `POST` responde `400` con `courseId: NOT_FOUND`
- **THEN** los cursos se vuelven a pedir, «Curso» muestra «Ese curso ya no existe. Elige otro» con el foco y el nombre escrito se conserva

#### Scenario: Tipo de comida que ya no existe
- **GIVEN** que el `POST` responde `400` con `mealTypeId: NOT_FOUND`
- **THEN** los tipos de comida se vuelven a pedir, «Tipo de comida» muestra «Ese tipo de comida ya no existe. Elige otro» con el foco y el nombre escrito se conserva

### Requirement: Enlace a los alumnos en la navegación
La navegación de la barra lateral MUST mostrar «Alumnos» hacia `/alumnos` a los dos roles, en «Espacio de trabajo» entre «Profesores» y «Calendarios», con `aria-current="page"` en `/alumnos` y sus subrutas.

#### Scenario: Navegación
- **GIVEN** un usuario `MEMBER` con sesión
- **THEN** la navegación muestra «Cursos», «Profesores» y «Alumnos», y «Alumnos» lleva `aria-current` en `/alumnos/nuevo`

### Requirement: Accesibilidad, responsive e i18n de los alumnos
Las páginas de alumnos MUST tener etiquetas visibles, errores ligados a su campo, el contador y la ayuda ligados por `aria-describedby`, el comedor en un `fieldset` con `legend`, ninguna violación de las reglas WCAG 2.1 AA que comprueba `axe-core` (listado vacío y con datos, formulario vacío, con errores y con comedor «Sí»), ningún desplazamiento horizontal a 360 px y todos sus textos en `es.json` y `en.json`.

#### Scenario: Sin violaciones
- **WHEN** se ejecuta `axe-core` en cada uno de esos estados
- **THEN** no hay violaciones

### Requirement: Alumnos de extremo a extremo
Los tests E2E MUST cubrir: crear un alumno con clase, comedor y beca y verlo en el listado; crear uno sin clase y sin comedor; la validación antes de enviar; el curso que otra persona borra antes de guardar; un `MEMBER` que crea un alumno; el listado y el formulario a 360 px sin desplazamiento horizontal; y borrar un curso con alumnos (el diálogo los cuenta, el aviso dice que quedan sin curso y `/alumnos` los muestra «Sin curso»).

#### Scenario: Recorrido completo
- **WHEN** se ejecuta `npm run test:e2e`
- **THEN** pasan los casos de alumnos de `students.cy.ts` y el de borrar un curso con alumnos

### Requirement: Total y paginación del listado de alumnos
Con alumnos en el colegio, `/alumnos` MUST mostrar en la cabecera del bloque el total de alumnos cargados («N alumnos», «1 alumno» en singular) y MUST paginar de 20 en 20 en el navegador con el componente de paginación de los profesores («Anterior», «Página X de N» en una región `aria-live="polite"` y «Siguiente»), que no se pinta con una sola página. La tabla y las filas de móvil MUST mostrar la misma página. Una página fuera de rango MUST acotarse a la última. Al cambiar de página, la vista MUST desplazarse al principio del bloque sin mover el foco. MUST NOT hacer peticiones nuevas al paginar.

#### Scenario: Más de una página
- **GIVEN** 45 alumnos
- **WHEN** se abre `/alumnos` a 1280 px o a 360 px
- **THEN** se ven «45 alumnos», los 20 primeros por apellidos y nombre y «Página 1 de 3»
- **AND** en la página 3 se ven 5 alumnos

#### Scenario: Una sola página
- **GIVEN** 3 alumnos
- **THEN** se ve «3 alumnos» y no hay paginación

#### Scenario: La vista vuelve al bloque
- **GIVEN** 45 alumnos
- **WHEN** se pulsa «Siguiente»
- **THEN** la vista vuelve al principio del bloque «Alumnado» y el foco se queda en la paginación

### Requirement: Búsqueda de alumnos por nombre o apellidos
Con alumnos en el colegio, `/alumnos` MUST mostrar un campo de búsqueda (`type="search"`) con la etiqueta visible «Buscar por nombre o apellidos» y un máximo de 100 caracteres. Al escribir, desde el primer carácter y sin peticiones, MUST mostrar solo los alumnos en cuyo nombre o apellidos aparece **cada** palabra del texto, en cualquier orden y como parte de una palabra, sin distinguir mayúsculas, acentos (la «ñ» busca como «n») ni espacios sobrantes: la misma regla que la búsqueda de profesores. El texto MUST NOT guardarse en la URL ni en almacenamiento.

#### Scenario: Palabras en cualquier orden
- **GIVEN** «García López, Juan», «García, Ana» y «Muñoz, José»
- **WHEN** se escribe «juan garcia»
- **THEN** se ve solo «García López, Juan»
- **AND** «JOSE munoz» encuentra a «Muñoz, José»

#### Scenario: Sin rastro en la URL
- **WHEN** se escribe en la búsqueda
- **THEN** la URL no cambia y no se hace ninguna petición a `GET /api/students`

### Requirement: Filtros del listado de alumnos
Con alumnos en el colegio, `/alumnos` MUST ofrecer dentro del bloque, debajo de su cabecera y encima del listado, junto a la búsqueda (con una lupa decorativa en el campo), cuatro desplegables con etiqueta visible, opcionales y combinables con ella (un alumno se muestra solo si cumple todos):
- **Curso:** «Todos los cursos», los cursos que tienen algún alumno cargado, en orden natural en castellano («2º» antes que «10º»), y «Sin curso» si algún alumno no tiene curso.
- **Clase:** desactivado, con una ayuda ligada por `aria-describedby`, mientras no se elija un curso concreto; con uno, «Todas las clases», las clases de ese curso que tienen algún alumno, en orden natural, y «Sin clase» si algún alumno de ese curso no tiene clase. Cambiar de curso MUST volver a «Todas las clases».
- **Comedor:** «Todos», «Come en el comedor» y «No come en el comedor».
- **Beca:** desactivado, con una ayuda ligada, salvo con «Come en el comedor»; entonces «Todos», «Con beca» y «Sin beca». Dejar «Come en el comedor» MUST volver a «Todos».
Cambiar cualquier filtro o el texto de búsqueda MUST volver a la página 1. El contador de la cabecera MUST seguir diciendo el total; mientras haya algún filtro o texto, una línea dentro del bloque MUST decir «Mostrando N de M alumnos» en un `role="status"`; sin filtros ni texto, esa línea MUST NOT existir; sin coincidencias, MUST decir «No hay alumnos que coincidan con los filtros», con «Limpiar filtros», que quita todos los filtros y el texto, vuelve a la página 1 y lleva el foco al campo de búsqueda; sin listado ni paginación. Sin alumnos en el colegio, MUST mostrar el vacío de siempre sin barra de filtros. MUST NOT filtrar ni mostrar el tipo de comida ni las observaciones.

#### Scenario: Curso y clase
- **GIVEN** alumnos en «1º Primaria» A, en «1º Primaria» sin clase, en «2º Primaria» B y uno sin curso
- **WHEN** se abre `/alumnos`
- **THEN** «Curso» ofrece «Todos los cursos», «1º Primaria», «2º Primaria» y «Sin curso», y «Clase» está desactivado con su ayuda
- **AND** al elegir «1º Primaria», «Clase» ofrece «Todas las clases», «A» y «Sin clase»; al elegir «A» se ven solo los de 1º A
- **AND** al cambiar a «2º Primaria», «Clase» vuelve a «Todas las clases»
- **AND** «Sin curso» muestra solo el alumno sin curso

#### Scenario: Comedor y beca
- **GIVEN** alumnos con comedor y beca, con comedor sin beca y sin comedor
- **WHEN** se elige «Come en el comedor»
- **THEN** se ven solo los inscritos y «Beca» se activa; «Con beca» y «Sin beca» filtran entre ellos
- **AND** al elegir «No come en el comedor» se ven solo los no inscritos y «Beca» vuelve a «Todos» y se desactiva

#### Scenario: Combinados y vuelta a la página 1
- **GIVEN** que se está en la página 2
- **WHEN** se escribe «juan», se elige «1º Primaria» y «Come en el comedor»
- **THEN** se ven solo los alumnos que cumplen las tres condiciones, desde la página 1, «Mostrando N de M alumnos» dentro del bloque y el total en su cabecera

#### Scenario: Sin coincidencias
- **WHEN** los filtros no dejan ningún alumno
- **THEN** se ve «No hay alumnos que coincidan con los filtros» con «Limpiar filtros», sin tabla ni paginación
- **AND** al pulsar «Limpiar filtros» vuelven todos los alumnos en la página 1, los desplegables a su primera opción, la búsqueda vacía y con el foco

### Requirement: Filtros del listado de alumnos en la URL
`/alumnos` MUST leer y escribir en la URL los filtros y la página, con estos parámetros: `curso` (el `id` de un curso o `sin-curso`), `clase` (el `id` de una clase o `sin-clase`; solo cuenta con un `curso` concreto), `comedor` (`si` o `no`), `beca` (`si` o `no`; solo cuenta con `comedor=si`) y `pagina` (entero mayor que 1; la primera página no se escribe). Los parámetros sin valor o con el valor por defecto MUST NOT escribirse. Cada cambio MUST sustituir la entrada del historial (`replace`). Un valor desconocido o que no corresponde a ningún alumno de la lista **tal como se cargó** (un curso borrado, una clase de otro curso, un curso de otro colegio, `pagina=abc`) MUST tratarse como si no estuviera, sin error; una página mayor que la última MUST mostrarse como la última. Las opciones de los desplegables de curso y clase MUST calcularse también sobre la lista tal como se cargó, de modo que borrar al último alumno de un curso o de una clase no quita esa opción ni desactiva su filtro hasta que la lista se vuelve a pedir. El texto de búsqueda MUST NOT escribirse en la URL. Los parámetros MUST NOT enviarse a la API.

#### Scenario: Recargar conserva los filtros
- **GIVEN** que se ha elegido «1º Primaria», «Come en el comedor» y la página 2
- **THEN** la URL es `/alumnos?curso=<id>&comedor=si&pagina=2`
- **AND** al recargar la página se ven los mismos filtros y la misma página

#### Scenario: Valores obsoletos
- **WHEN** se abre `/alumnos?curso=<id de un curso que ya no existe o de otro colegio>&comedor=quizas&pagina=99`
- **THEN** se ve el listado sin filtro de curso ni de comedor, en la última página, sin mensaje de error

#### Scenario: Beca sin comedor
- **WHEN** se abre `/alumnos?beca=si`
- **THEN** «Beca» está desactivado en «Todos» y no filtra

#### Scenario: Filtro que se queda sin alumnos al borrar
- **GIVEN** `/alumnos?curso=<id de 1º Primaria>` con un único alumno en ese curso
- **WHEN** se borra a ese alumno
- **THEN** la URL no cambia, «Curso» sigue en «1º Primaria» y se ve «No hay alumnos que coincidan con los filtros» con «Limpiar filtros»
- **AND** al volver a abrir `/alumnos` con esa URL el curso ya no se ofrece y el filtro se ignora

### Requirement: Alumnos filtrados de extremo a extremo
Los tests E2E MUST cubrir, contra el build servido con `vite preview` y un backend real, con alumnos creados por la API: la búsqueda por nombre y apellidos sin acentos; el filtro por curso y clase (con «Sin clase»); comedor y beca; sin coincidencias y «Limpiar filtros»; la paginación con más de 20 alumnos; que recargar una URL con filtros y página los conserva y que la búsqueda no aparece en la URL; y la barra de filtros a 360 px sin desplazamiento horizontal.

#### Scenario: Recorrido de filtros
- **WHEN** se ejecuta `npm run test:e2e`
- **THEN** pasan los casos de filtros de `students.cy.ts`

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
`PUT /api/students/{id}` MUST recibir el **estado final** del alumno con las mismas reglas de campos, de comedor, de curso y clase y de tipo de comida que el alta («Reglas de los campos del alumno», «Comedor, beca y tipo de comida», «Curso y clase del alumno», «Tipo de comida del catálogo del colegio»), validado con la misma tabla `test-fixtures/student-fields.json`. Lo que falta o es `null` (`classId`, `observations`, y `mealTypeId` `null` sin comedor) queda vacío, con dos excepciones con `cafeteria: false`: la beca se conserva, y el tipo de comida también si `mealTypeId` falta. Con comedor, `mealTypeId` es obligatorio. Con un cuerpo válido MUST actualizar el alumno en una única transacción y responder `200` con `success: true`, `data.student` con la forma `Student` y `Cache-Control: no-store`. MUST ignorar las propiedades desconocidas del cuerpo, también `id`, `schoolId` y `foodType`. Un `id` que no es UUID, inexistente o de otro colegio MUST responder `404 NOT_FOUND`; los errores de validación, `400 VALIDATION_ERROR` en el orden del alta. Gana el último guardado: MUST NOT haber control de versión. Si falla cualquier escritura, el alumno MUST NOT cambiar.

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
- **WHEN** se envía su estado con comedor, el `mealTypeId` de «Vegetariana» y sin `classId` ni `observations`
- **THEN** el alumno queda sin clase y con `observations: null`, y conserva «Vegetariana»

#### Scenario: Validación
- **WHEN** se envía `{ "firstName": "", "lastName": "García", "courseId": "<curso>", "cafeteria": true }`
- **THEN** la respuesta es `400` con `firstName: REQUIRED`, `scholarship: REQUIRED` y `mealTypeId: REQUIRED`, y el alumno no cambia

#### Scenario: Último guardado gana
- **WHEN** se envían dos `PUT` seguidos del mismo alumno con nombres distintos
- **THEN** los dos responden `200` y queda el nombre del segundo

#### Scenario: Atomicidad
- **GIVEN** que la escritura del alumno falla
- **WHEN** se procesa la edición
- **THEN** la respuesta es un error y el alumno conserva todos sus datos

### Requirement: Curso y clase al editar un alumno
La edición MUST bloquear, dentro de la transacción y en este orden, la fila del curso elegido en modo compartido (`FOR SHARE`, el mismo bloqueo del alta) y la del alumno (`FOR UPDATE`), ambas filtrando por el colegio, y comprobar que el curso es del colegio y que la clase, si se indica, es de ese curso. Un curso inexistente o de otro colegio MUST responder `400` con `courseId: NOT_FOUND`; una clase inexistente, de otro curso o de otro colegio, `400` con `classId: NOT_FOUND`, sin cambiar el alumno. Con esos bloqueos, un borrado o una edición simultáneos del curso (que lo toman `FOR UPDATE`) esperan a que termine la edición, así que ninguna carrera MUST dejar un `500` ni un alumno con una clase que no es de su curso. Un alumno sin curso MUST poder reasignarse a cualquier curso del colegio.

#### Scenario: Reasignar un alumno sin curso
- **GIVEN** un alumno cuyo curso se borró
- **WHEN** se envía su estado con el `courseId` de «2º Primaria» y la clase «A» de 2º
- **THEN** la respuesta es `200` y el alumno queda en «2º Primaria» A

#### Scenario: Clase de otro curso
- **WHEN** se envía el `courseId` de 1º con el `classId` de la «A» de 2º
- **THEN** la respuesta es `400` con `classId: NOT_FOUND` y el alumno no cambia

#### Scenario: Edición mientras se borra el curso
- **WHEN** se envían a la vez la edición de un alumno hacia un curso y el `DELETE` de ese curso
- **THEN** ninguna respuesta es `500`; si la edición se procesa después responde `400` con `courseId: NOT_FOUND` y la edición no se aplica, y si se procesa antes el alumno queda sin curso ni clase tras el borrado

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
`/alumnos/:id/editar` MUST colgar de `AuthenticatedLayout` sin restricción de rol, pedir el alumno (`GET /api/students/{id}`), los cursos y los tipos de comida una sola vez (también con `StrictMode`) y mostrar un `role="status"` mientras carga. Con un `404` MUST mostrar «Este alumno no existe o ya no está disponible» con un enlace a «Alumnos»; con otro fallo al cargar el alumno, un `role="alert"` con «Reintentar».

Formulario:
- MUST usar el `StudentForm` del alta, con el título «Editar alumno» (sin el nombre en el título del documento).
- MUST precargarse con todos los datos del alumno, también la beca guardada de un alumno sin comedor (que se ve al elegir «Sí») y su tipo de comida (visible siempre).
- «Guardar» MUST estar deshabilitado mientras los valores que se enviarían sean iguales a los cargados: nombre y apellidos recortados y colapsados, vacíos como `null` y beca descartada con «No».
- Un alumno sin curso MUST mostrar bajo «Curso», ligado por `aria-describedby`, «Este alumno no tiene curso. Elige uno para guardar.», y el curso MUST seguir siendo obligatorio. Lo mismo con un alumno con comedor y sin tipo: el error de obligatorio de «Tipo de comida» al guardar.

Envío:
- MUST enviar un único `PUT` aunque se pulse dos veces, y mostrar «Guardando…».
- Con el `200`, MUST navegar con `replace` a `/alumnos`, seguido de la búsqueda recibida en `listSearch` y con `{ studentUpdated: «Nombre Apellidos» }` en el estado.
- Un `400` MUST marcar sus campos como en el alta: `courseId` o `classId` `NOT_FOUND` vuelven a pedir los cursos, `mealTypeId` `NOT_FOUND` vuelve a pedir los tipos de comida, y `mealTypeId` `REQUIRED` marca «Tipo de comida».
- Un `404` al guardar MUST mostrar «Este alumno no existe o ya no está disponible».
- Cualquier otro fallo MUST mostrar «No se pudo guardar el alumno. Inténtalo de nuevo» con `role="alert"` y conservar lo escrito.

«Cancelar» MUST volver a `/alumnos` con la misma búsqueda, sin preguntar ni guardar. Si los cursos no cargan, MUST comportarse como el alta (aviso, «Reintentar» y sin poder enviar). Si no cargan los tipos de comida, el formulario MUST poder guardarse sin cambiar el tipo actual (ver «Tipo de comida del alumno en el formulario»).

#### Scenario: Precarga sin cambios
- **GIVEN** «Juan García» en «1º Primaria» A con comedor, beca y «Vegetariana»
- **WHEN** se abre su edición
- **THEN** todos los campos muestran sus valores, «Tipo de comida» tiene elegido «Vegetariana» y «Guardar» está deshabilitado
- **AND** si se añade un espacio al final del nombre, o se cambia y se deshace, «Guardar» sigue deshabilitado

#### Scenario: Vuelta al comedor
- **GIVEN** un alumno sin comedor que conserva la beca y «Vegetariana»
- **WHEN** se abre su edición y se elige «Sí» en el comedor
- **THEN** la beca aparece marcada y «Tipo de comida» sigue con «Vegetariana»

#### Scenario: Alumno de comedor anterior sin tipo
- **GIVEN** un alumno con comedor y sin tipo
- **WHEN** se abre su edición, se cambia el nombre y se pulsa «Guardar»
- **THEN** «Tipo de comida» muestra «Elige el tipo de comida» con el foco y no se envía nada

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
- **WHEN** se ejecuta `axe-core` con el formulario cargado, con errores (también el de tipo obligatorio), con un alumno sin curso, con «No» y el tipo visible, y con los tipos de comida sin cargar, a 1280 px y a 360 px
- **THEN** no hay violaciones ni desplazamiento horizontal, y todos los textos están en `es.json` y `en.json`

### Requirement: Edición de alumnos de extremo a extremo
Los tests E2E MUST cubrir, contra el build servido con `vite preview` y un backend real, con alumnos creados por la API: editar el nombre desde un listado filtrado y volver a la misma URL con el aviso; cambiar de curso (la clase vuelve a «Sin clase»); pasar el comedor a «No»; reasignar un alumno sin curso; un `id` inexistente; un `MEMBER` que edita; y la edición a 360 px sin desplazamiento horizontal.

#### Scenario: Recorrido de edición
- **WHEN** se ejecuta `npm run test:e2e`
- **THEN** pasan los casos de edición de `students.cy.ts`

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

### Requirement: Eventos de log del borrado de alumnos
Un borrado correcto MUST registrar `STUDENT_DELETED` con `school_id`, `actor_id` y `student_id`, y MUST NOT incluir nombres, curso, clase, comedor, tipo de comida ni observaciones. Un borrado que responde `404` MUST NOT registrar ningún evento.

#### Scenario: Evento del borrado
- **WHEN** se borra a «Ana García», con «Alérgica a frutos secos» como tipo de comida
- **THEN** se registra `STUDENT_DELETED` con los tres identificadores y ningún evento contiene «Ana», «García» ni ese texto

#### Scenario: Sin evento en el 404
- **WHEN** se borra un alumno de otro colegio
- **THEN** no se registra ningún evento de borrado

### Requirement: Diálogo de borrado de un alumno
El botón «Borrar» de `/alumnos` MUST abrir un diálogo (`DeleteStudentModal`) **sin pedir nada a la API**, con el título «¿Borrar a {Nombre Apellidos}?» como nombre accesible, el texto «Esta acción no se puede deshacer» y los botones «Cancelar» y «Borrar alumno», sin «X» de cabecera, con el foco inicial en «Cancelar». MUST NOT mostrar curso, clase, tipo de comida ni observaciones. «Cancelar», Escape o el clic fuera MUST cerrarlo sin enviar nada y devolver el foco al botón que lo abrió. Al confirmar MUST enviar un único `DELETE` (guarda síncrona contra la doble pulsación) y, mientras tanto, mostrar «Borrando…», deshabilitar los botones e impedir que Escape o el clic fuera lo cierren. Tras el `200`, el diálogo MUST cerrarse, el alumno MUST quitarse de la lista cargada **sin volver a pedirla** (el total, los filtros y la página se recalculan y una página que se queda sin filas se acota a la última), la URL del listado y el texto de búsqueda MUST NOT cambiar, MUST verse «Alumno «{Nombre Apellidos}» eliminado» en un `role="status"` y el foco MUST pasar al título de la página. Un `404` MUST cerrar el diálogo, mostrar «Ese alumno ya no existe» y volver a pedir la lista. Cualquier otro fallo MUST quedarse en el diálogo con un `role="alert"` «No se pudo borrar el alumno. Inténtalo de nuevo» y permitir reintentar. Si la sesión se perdió, MUST NOT hacer nada (el layout lleva a `/login`).

#### Scenario: Abrir sin pedir nada
- **WHEN** se pulsa «Borrar» en «García, Ana»
- **THEN** se abre «¿Borrar a Ana García?» con «Esta acción no se puede deshacer» y el foco en «Cancelar», y no se hace ninguna petición

#### Scenario: Confirmar con filtros y búsqueda
- **GIVEN** `/alumnos?comedor=si&pagina=2` con «gar» en la búsqueda
- **WHEN** se borra a «Ana García»
- **THEN** se envía un único `DELETE`, desaparece de la lista sin volver a pedirla, la URL sigue siendo `/alumnos?comedor=si&pagina=2`, «gar» sigue escrito, se ve «Alumno «Ana García» eliminado» y el foco está en «Alumnos»

#### Scenario: Última fila de la página y último alumno
- **WHEN** se borra al único alumno de la última página, o al único alumno del colegio
- **THEN** se muestra la página anterior, o «Todavía no hay alumnos»

#### Scenario: Cancelar
- **WHEN** se pulsa «Cancelar» o Escape
- **THEN** el diálogo se cierra sin petición y el foco vuelve a «Borrar» de esa fila

#### Scenario: Doble pulsación
- **WHEN** se pulsa dos veces seguidas «Borrar alumno»
- **THEN** se envía un único `DELETE`, se ve «Borrando…» con los botones deshabilitados y Escape no cierra el diálogo

#### Scenario: Ya no existe
- **WHEN** el `DELETE` responde `404`
- **THEN** el diálogo se cierra, se ve «Ese alumno ya no existe» y la lista se vuelve a pedir

#### Scenario: Fallo
- **WHEN** el `DELETE` responde `503`
- **THEN** el diálogo sigue abierto con «No se pudo borrar el alumno. Inténtalo de nuevo», el alumno sigue en la lista y se puede reintentar

#### Scenario: Accesibilidad
- **WHEN** se analiza el diálogo abierto, borrando y con error con `axe`, y a 360 px
- **THEN** no hay violaciones ni desplazamiento horizontal, y los textos están en `es.json` y `en.json`

### Requirement: Borrado de alumnos de extremo a extremo
Los tests E2E MUST cubrir, contra el build servido con `vite preview` y un backend real, con alumnos creados por la API: borrar desde un listado filtrado y en la página 2 conservando la URL; cancelar con Escape y el retorno del foco; el alumno que otra persona borra antes de confirmar; borrar al último alumno de un curso filtrado; un `MEMBER` que borra; y el diálogo abierto a 360 px sin desplazamiento horizontal.

#### Scenario: Recorrido de borrado
- **WHEN** se ejecuta `npm run test:e2e`
- **THEN** pasan los casos de borrado de `students.cy.ts`

### Requirement: Nombre del alumno como enlace a su edición
En `/alumnos`, el nombre de cada alumno («Apellidos, Nombre») MUST ser, para los dos roles, un enlace a `/alumnos/{id}/editar`, la misma pantalla que abre «Editar», con el mismo estado de navegación que «Editar» (`{ listSearch: <búsqueda actual de la URL del listado> }`), para que al volver o al guardar se regrese al listado con los mismos filtros y la misma página. Va dentro del `th scope="row"` de su fila en la tabla y dentro del `h3` de su fila de lista por debajo de 768 px, que siguen siendo la cabecera de fila y el encabezado. Su nombre accesible MUST ser el nombre visible. MUST distinguirse del texto normal sin depender solo del color (subrayado), ser enfocable con Tab y activarse con Intro. El enlace «Editar» y el botón «Borrar» MUST seguir en su sitio y funcionar igual, y el orden, los filtros, la paginación, los datos y los estados MUST NOT cambiar. El tipo de comida y las observaciones MUST NOT aparecer en el listado, en la URL ni en ningún texto accesible, y el nombre del alumno MUST NOT constar en ningún evento de log.

#### Scenario: Nombre en la tabla
- **GIVEN** `/alumnos` lista a «García, Juan» en una ventana de 1280 px
- **WHEN** un `ADMIN` o un `MEMBER` pulsa el nombre «García, Juan»
- **THEN** llega a `/alumnos/<id>/editar` de ese alumno

#### Scenario: Nombre en la fila de lista
- **GIVEN** una ventana de 360 px
- **WHEN** un usuario pulsa el nombre de un alumno en su `h3`
- **THEN** llega a la edición de ese alumno

#### Scenario: Conserva filtros y página
- **GIVEN** el listado en `/alumnos?curso=<id>&pagina=2`
- **WHEN** se entra en un alumno pulsando su nombre y se guarda o se cancela
- **THEN** se vuelve a `/alumnos?curso=<id>&pagina=2`, igual que desde «Editar»

#### Scenario: Sin datos sensibles
- **WHEN** se inspeccionan el enlace del nombre, su `href` y su nombre accesible
- **THEN** solo contienen el nombre y el identificador del alumno, nunca el tipo de comida ni las observaciones

#### Scenario: Teclado y lector de pantalla
- **WHEN** un usuario llega al nombre con Tab y pulsa Intro
- **THEN** se anuncia como enlace «García, Juan», está subrayado y abre su edición

### Requirement: Tipo de comida del catálogo del colegio
Un `mealTypeId` que no es `null` MUST ser el de un tipo de comida del colegio de la identidad (el colegio sale siempre del token), con o sin comedor. Un tipo inexistente o de otro colegio MUST responder `400 VALIDATION_ERROR` con `mealTypeId: NOT_FOUND`, sin distinguir los casos y sin crear ni cambiar nada, en el alta y en la edición. La comprobación MUST hacerse dentro de la transacción del alta o de la edición. Este error MUST devolverse después de los de validación del cuerpo: solo se comprueba con un cuerpo válido, igual que el curso y la clase.

#### Scenario: Tipo de otro colegio
- **GIVEN** el colegio B tiene «Halal»
- **WHEN** un usuario del colegio A crea un alumno con comedor y el `mealTypeId` de «Halal» de B
- **THEN** la respuesta es `400` con `mealTypeId: NOT_FOUND` y no se crea nada

#### Scenario: Tipo inexistente al editar
- **GIVEN** «Juan García» con comedor y «Vegetariana»
- **WHEN** se edita con comedor y un `mealTypeId` con formato UUID que no existe
- **THEN** la respuesta es `400` con `mealTypeId: NOT_FOUND` y el alumno conserva «Vegetariana»

#### Scenario: Tipo inexistente sin comedor
- **WHEN** se crea un alumno sin comedor con un `mealTypeId` con formato UUID que no existe
- **THEN** la respuesta es `400` con `mealTypeId: NOT_FOUND` y no se crea nada

#### Scenario: Un miembro elige un tipo del catálogo
- **GIVEN** un `MEMBER` del colegio con el tipo «Sin gluten»
- **WHEN** crea un alumno con comedor y el `mealTypeId` de «Sin gluten»
- **THEN** la respuesta es `201` con `mealType` «Sin gluten»

### Requirement: Tipo de comida del alumno en el formulario
En `StudentForm`, «Tipo de comida» MUST ser un desplegable (`select`) con la etiqueta «Tipo de comida», visible siempre, con «¿Come en el comedor?» en «Sí», en «No» o sin responder (US-CONFIG-MEALS_d). Su primera opción es «Sin tipo de comida» (valor vacío, que se envía como `mealTypeId: null`), seguida de los tipos de comida del colegio en el orden que da el servidor (alfabético castellano), con el tipo del alumno elegido. El desplegable MUST estar disponible para los dos roles. Cambiar el comedor de «Sí» a «No» MUST NOT cambiar el tipo elegido, que se envía también con «No». Con «Sí», el campo es obligatorio: «Sin tipo de comida» MUST mostrar el error «Elige el tipo de comida» al salir del campo y al enviar, con el foco en el campo si es el primer inválido, y no se envía nada (US-CONFIG-MEALS_f). Con «No», es opcional. La ayuda «No aparece en el listado.» y, si los hay, el aviso del catálogo vacío y el error del campo MUST ligarse al desplegable con `aria-describedby`.
- **Catálogo vacío:** si el colegio no tiene tipos, el desplegable MUST ofrecer solo «Sin tipo de comida» y mostrar la ayuda «Los tipos de comida los da de alta un administrador en Configuración.»; para un `ADMIN`, «Configuración» MUST ser un enlace a `/configuracion`, y para un `MEMBER`, texto sin enlace. Con «Sí», el alumno no se puede guardar (error de obligatorio).
- **Error al cargar los tipos:** si `GET /api/meal-types` falla, MUST mostrarse junto al campo un aviso «No se pudieron cargar los tipos de comida.» con «Reintentar» (que vuelve a pedirlos), el desplegable MUST quedar deshabilitado mostrando el tipo actual del alumno (su nombre, que viene en `Student.mealType`) o «Sin tipo de comida», y el resto del formulario MUST poder usarse y guardarse: el envío MUST llevar el `mealTypeId` actual del alumno sin cambiarlo. Con «Sí» y sin tipo actual, se muestra el error de obligatorio junto al aviso.
- **Tipo actual que no está en la lista cargada:** si el tipo del alumno no aparece en la lista recibida, el desplegable MUST seguir mostrándolo elegido (con su nombre) para no cambiarlo sin querer.

#### Scenario: Selector con el tipo actual
- **GIVEN** un colegio con «Vegetariana», «halal» y «Sin gluten», y un alumno con comedor y «Sin gluten»
- **WHEN** se abre su edición
- **THEN** «Tipo de comida» ofrece, en este orden, «Sin tipo de comida», «halal», «Sin gluten» y «Vegetariana», con «Sin gluten» elegido

#### Scenario: Selector sin comedor
- **GIVEN** un alumno sin comedor y sin tipo
- **WHEN** se abre su edición, se elige «Vegetariana» y se guarda
- **THEN** «Tipo de comida» está visible con «No», y el `PUT` lleva `cafeteria: false` y el `mealTypeId` de «Vegetariana»

#### Scenario: Pasar a «No» conserva el tipo
- **GIVEN** un alumno con comedor y «Sin gluten»
- **WHEN** se elige «No» y se guarda
- **THEN** «Tipo de comida» sigue mostrando «Sin gluten» y el `PUT` lleva su `mealTypeId`

#### Scenario: Con comedor, el tipo es obligatorio
- **GIVEN** un alumno con comedor y sin tipo
- **WHEN** se pulsa «Guardar» con «Sin tipo de comida»
- **THEN** «Tipo de comida» muestra «Elige el tipo de comida» con `aria-invalid` y el foco, y no se envía nada

#### Scenario: Sin comedor, «Sin tipo de comida» es válido
- **GIVEN** un alumno sin comedor con «Vegetariana»
- **WHEN** se elige «Sin tipo de comida» y se guarda
- **THEN** el `PUT` lleva `mealTypeId: null`

#### Scenario: Catálogo vacío para un administrador
- **GIVEN** un `ADMIN` de un colegio sin tipos de comida
- **WHEN** abre el alta de un alumno y elige «Sí» en el comedor
- **THEN** «Tipo de comida» solo ofrece «Sin tipo de comida», la ayuda enlaza «Configuración» a `/configuracion` y al pulsar «Guardar» se ve «Elige el tipo de comida» sin enviar nada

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

### Requirement: Tipo de comida predeterminado en el formulario
Cuando el usuario elige «Sí» en «¿Come en el comedor?» (en el alta o en la edición) y «Tipo de comida» está en «Sin tipo de comida», `StudentForm` MUST elegir el tipo predeterminado del colegio (el `MealType` con `isDefault: true` de `GET /api/meal-types`), si lo hay (US-CONFIG-MEALS_e). Si el campo ya tiene un tipo (elegido antes con «No» o guardado en el alumno), MUST conservarlo. Si los tipos aún se están cargando al elegir «Sí», el predeterminado MUST aplicarse al terminar la carga solo si el comedor sigue en «Sí», el campo sigue vacío y el usuario no lo ha tocado. Sin predeterminado, o si la carga falla, el campo queda como estaba. El usuario MUST poder cambiar el tipo propuesto antes de guardar. Abrir la edición de un alumno MUST NOT cambiar su tipo guardado, ni dejar «Guardar» habilitado, aunque tenga comedor y no tenga tipo: el predeterminado solo se propone al elegir «Sí».

#### Scenario: Alta con comedor
- **GIVEN** un colegio con «Normal» predeterminado y «Vegetariana»
- **WHEN** se abre el alta y se elige «Sí»
- **THEN** «Tipo de comida» tiene elegido «Normal»

#### Scenario: No pisa lo ya elegido
- **GIVEN** un colegio con «Normal» predeterminado
- **WHEN** en el alta se elige «No», después «Sin gluten» y después «Sí»
- **THEN** «Tipo de comida» sigue con «Sin gluten»

#### Scenario: Edición de un alumno sin tipo que pasa al comedor
- **GIVEN** un colegio con «Normal» predeterminado y un alumno sin comedor y sin tipo
- **WHEN** se abre su edición y se elige «Sí»
- **THEN** «Tipo de comida» tiene elegido «Normal»

#### Scenario: Sin predeterminado
- **GIVEN** un colegio sin tipo predeterminado
- **WHEN** se abre el alta y se elige «Sí»
- **THEN** «Tipo de comida» sigue en «Sin tipo de comida»

#### Scenario: Tipos aún cargando
- **GIVEN** un colegio con «Normal» predeterminado y que `GET /api/meal-types` aún no ha respondido
- **WHEN** se elige «Sí» y después llega la respuesta
- **THEN** «Tipo de comida» tiene elegido «Normal»

### Requirement: Tipo de comida del alumno de extremo a extremo
El E2E de alumnos MUST cubrir con Cypress, contra el build servido con `vite preview` y un backend real:
- con «Normal» marcado como predeterminado en «Configuración», el alta de un alumno con «Sí» propone «Normal» y se guarda con él;
- un alumno sin comedor se guarda con «Vegetariana» y, al reabrirlo, la conserva;
- un alta con «Sí» y «Sin tipo de comida» muestra «Elige el tipo de comida» y no se envía.

#### Scenario: Recorrido del tipo del alumno
- **WHEN** se ejecuta la spec de alumnos
- **THEN** se ve el predeterminado propuesto, el tipo guardado sin comedor y el error de obligatorio

### Requirement: Comedor en «No» por defecto en el alta
Al abrir `/alumnos/nuevo`, «¿Come en el comedor?» MUST tener «No» marcado, sin «Beca de comedor» visible y con «Tipo de comida» en «Sin tipo de comida» aunque el colegio tenga un tipo predeterminado, que solo se propone al elegir «Sí» (US-CONFIG-MEALS_g). Guardar sin tocar el comedor MUST enviar `cafeteria: false`. Elegir «Sí» MUST mostrar la beca y proponer el predeterminado como hasta ahora, y volver a «No» MUST conservar el tipo. La edición de un alumno MUST seguir mostrando el valor guardado, nunca «No» por defecto. El servidor MUST seguir exigiendo `cafeteria` en `POST /api/students` (`400` `REQUIRED` si falta). La opción «No» MUST anunciarse como marcada y no cambia el orden de tabulación.

#### Scenario: Valor inicial
- **GIVEN** un colegio con «Normal» predeterminado
- **WHEN** se abre el alta
- **THEN** «No» está marcada, no hay «Beca de comedor» y «Tipo de comida» está en «Sin tipo de comida»

#### Scenario: Guardar sin tocar el comedor
- **WHEN** se rellenan nombre, apellidos y curso y se guarda
- **THEN** el `POST` lleva `cafeteria: false` y no se muestra ningún error de comedor

#### Scenario: Elegir «Sí»
- **GIVEN** un colegio con «Normal» predeterminado
- **WHEN** en el alta se elige «Sí»
- **THEN** aparece «Beca de comedor» desmarcada y «Tipo de comida» tiene elegido «Normal»

#### Scenario: La edición muestra lo guardado
- **GIVEN** un alumno con comedor
- **WHEN** se abre su edición
- **THEN** «Sí» está marcada

#### Scenario: Sin cafeteria en la API
- **WHEN** un cliente envía `POST /api/students` sin `cafeteria`
- **THEN** la respuesta es `400` con `cafeteria: REQUIRED`

### Requirement: Comedor por defecto de extremo a extremo
El E2E de alumnos MUST cubrir con Cypress, contra el build servido con `vite preview` y un backend real, que al abrir el alta «No» está marcada, que un alumno se crea sin tocar el comedor y que, al reabrirlo, «¿Come en el comedor?» sigue en «No».

#### Scenario: Recorrido del valor por defecto
- **WHEN** se ejecuta la spec de alumnos
- **THEN** el alta empieza en «No» y el alumno creado sin tocarla se guarda sin comedor

