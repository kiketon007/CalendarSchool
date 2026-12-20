# school-professors Specification

## Purpose
Define los profesores de un colegio: el contrato de `POST` y `GET /api/professors`, el alta de un profesor (un registro del colegio, no una cuenta) con un cargo y la clase que tutoriza, ambos opcionales, la asignación de la clase con un `UPDATE` condicionado en la misma transacción (`classes.tutor_id` único y `ON DELETE SET NULL`), el listado ordenado por apellidos y nombre, la observabilidad sin nombres y las páginas `/profesores` y `/profesores/nuevo` con el enlace «Profesores» de la cabecera.
## Requirements
### Requirement: Contrato de los profesores en OpenAPI
`docs/api-spec.yml` MUST documentar `POST /api/professors` (`createProfessor`), `GET /api/professors` (`listProfessors`), `GET /api/professors/{id}` (`getProfessor`), `PUT /api/professors/{id}` (`updateProfessor`) y `DELETE /api/professors/{id}` (`deleteProfessor`), todos con seguridad Bearer, con los esquemas `CreateProfessorRequest` (`firstName`, `lastName`, `position` y `classId` opcionales), `UpdateProfessorRequest` (`firstName` y `lastName` obligatorios; `position` y `classId` opcionales, que admiten `null`), `Professor` (`id`, `firstName`, `lastName`, `position` que es `DIRECTOR`, `JEFE_ESTUDIOS` o `null`, `subjects`, la lista de lo que tiene asignado (US-PROF-ASSIGN) como `ProfessorSubject` (`{ subjectId, subjectName, courseId, courseName, classId, className, sessionsPerWeek }`, en orden natural por asignatura, curso y clase; vacía si no tiene asignaciones), y `tutoredClass`, que es `null` o `{ id, name, courseId, courseName }`), la respuesta de la edición `{ professor, replacedTutor }`, donde `replacedTutor` es `null` o `{ id, firstName, lastName }`, y la del borrado `{ deleted: { freedClass } }`, donde `freedClass` es `null` o `{ id, name, courseName }`. `POST` MUST declarar `201`, `400`, `401`, `409` (`CLASS_ALREADY_HAS_TUTOR`), `500` y `503`; `GET /api/professors`, `200`, `401`, `500` y `503`; `GET /api/professors/{id}`, `200`, `401`, `404`, `500` y `503`; `PUT /api/professors/{id}`, `200`, `400`, `401`, `404`, `409` (`PROFESSOR_ALREADY_TUTOR`), `500` y `503`; `DELETE /api/professors/{id}`, `200`, `401`, `404`, `500` y `503`. El enum `FieldErrorCode` MUST incluir `NOT_FOUND` y el enum `ErrorCode` MUST incluir `CLASS_ALREADY_HAS_TUTOR`. Los tipos del frontend MUST regenerarse desde el contrato.

#### Scenario: Operaciones documentadas
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consultan `createProfessor`, `listProfessors`, `getProfessor`, `updateProfessor` y `deleteProfessor`
- **THEN** todas exigen Bearer y declaran las respuestas indicadas, y cada profesor devuelto lleva `subjects` como lista de `ProfessorSubject` y `tutoredClass`

#### Scenario: Tipos al día
- **WHEN** se ejecuta `npm run api:types:check -w frontend`
- **THEN** termina sin diferencias y `api/schema.test.ts` fija las cinco operaciones y los esquemas

### Requirement: Crear un profesor con POST /api/professors
`POST /api/professors` MUST crear, en una única transacción, un profesor del colegio de la identidad y, si el cuerpo trae `classId`, asignarle esa clase como tutoría, y responder `201` con `success: true` y en `data.professor` el `id` (UUIDv7 generado por la aplicación), `firstName` y `lastName` (recortados y con los espacios repetidos colapsados), `position` (o `null`), `subjects: []` y `tutoredClass` (la clase asignada con su curso, o `null`). Si falla cualquier escritura, MUST NOT quedar ni el profesor ni la asignación. MUST ignorar las propiedades desconocidas del cuerpo, también un `subjectIds`, un `schoolId` o un `email`. MUST NOT exigir unicidad: puede haber varios profesores con el mismo nombre y apellido.

#### Scenario: Profesor sin cargo ni clase
- **GIVEN** un usuario autenticado de un colegio
- **WHEN** envía `{ "firstName": "  José   María ", "lastName": "García López" }`
- **THEN** la respuesta es `201` con «José María», «García López», `position: null`, `subjects: []` y `tutoredClass: null`
- **AND** la base de datos tiene un profesor del colegio de la identidad

#### Scenario: Profesor con cargo y clase
- **GIVEN** la clase «A» de «1º Primaria» sin tutor
- **WHEN** se envía el profesor con `position: "JEFE_ESTUDIOS"` y el `classId` de esa clase
- **THEN** la respuesta es `201` con el cargo y `tutoredClass` con el nombre de la clase y del curso, y la clase tiene a ese profesor como tutor

#### Scenario: Homónimos
- **GIVEN** un profesor «José García López»
- **WHEN** se crea otro con el mismo nombre y apellido
- **THEN** la respuesta es `201` y existen dos profesores

#### Scenario: Atomicidad
- **GIVEN** que la asignación de la clase falla
- **WHEN** se procesa la petición
- **THEN** no queda el profesor en la base de datos

#### Scenario: Colegio de la identidad
- **WHEN** el cuerpo incluye un `schoolId` de otro colegio o un `subjectIds`
- **THEN** se ignoran: el profesor se crea en el colegio de la identidad y con `subjects: []`

### Requirement: Reglas de los campos del profesor
El nombre y el apellido MUST ser obligatorios y tener de 1 a 100 caracteres tras recortar los espacios, con las mismas reglas que el nombre y el apellido del registro (letras con acentos, dígitos, `·`, espacios, apóstrofo y guion). El cargo, si viene, MUST ser `DIRECTOR` o `JEFE_ESTUDIOS`. `classId`, si viene, MUST ser un UUID. Una petición no válida MUST responder `400 VALIDATION_ERROR` con un elemento `{ field, code }` en `details` por cada campo inválido (`firstName`, `lastName`, `position` o `classId`) y los códigos `REQUIRED`, `INVALID_LENGTH`, `INVALID_CHARACTERS` o `INVALID_FORMAT`, sin crear nada. Las mismas reglas MUST aplicarse en el frontend antes de enviar, recorriendo la misma tabla de ejemplos `test-fixtures/professor-fields.json` que el backend.

#### Scenario: Sin nombre o sin apellido
- **WHEN** se envía un profesor sin `firstName` o con solo espacios
- **THEN** la respuesta es `400` con `{ field: "firstName", code: "REQUIRED" }`

#### Scenario: Nombre demasiado largo o con caracteres no permitidos
- **WHEN** el apellido tiene 101 caracteres o contiene `<`
- **THEN** la respuesta es `400` con `{ field: "lastName", code: "INVALID_LENGTH" }` o `INVALID_CHARACTERS`

#### Scenario: Caracteres especiales permitidos
- **WHEN** se crean «José María», «D'Angelo Müller» y «García-López»
- **THEN** se aceptan

#### Scenario: Cargo no válido o clase mal formada
- **WHEN** el cargo es `PRESIDENTE` o el `classId` es `abc`
- **THEN** la respuesta es `400` con `{ field: "position", code: "INVALID_FORMAT" }` o `{ field: "classId", code: "INVALID_FORMAT" }`

#### Scenario: Validación compartida
- **WHEN** se ejecutan los tests de validación del backend y del frontend
- **THEN** ambos recorren `test-fixtures/professor-fields.json` y dan el mismo resultado para cada ejemplo

### Requirement: Clase que tutoriza el profesor
Si el cuerpo trae `classId`, la clase MUST pertenecer a un curso del colegio de la identidad y no tener tutor. La asignación MUST hacerse como un `UPDATE` condicionado a que la clase siga sin tutor, dentro de la misma transacción del alta, sin bloqueos. Una clase inexistente o de otro colegio MUST responder `400 VALIDATION_ERROR` con `{ field: "classId", code: "NOT_FOUND" }`, sin distinguir los dos casos. Una clase que ya tiene tutor MUST responder `409 CLASS_ALREADY_HAS_TUTOR` sin crear nada. Un profesor MUST tutorizar como mucho una clase, garantizado por un índice único de la base de datos sobre `classes.tutor_id`. Dos peticiones simultáneas con la misma clase MUST dar un `201` y un `409`.

#### Scenario: Clase que ya tiene tutor
- **GIVEN** la clase «A» con un tutor
- **WHEN** se crea otro profesor con el `classId` de esa clase
- **THEN** la respuesta es `409` con `error.code` igual a `CLASS_ALREADY_HAS_TUTOR`, no se crea el profesor y la clase conserva a su tutor

#### Scenario: Clase de otro colegio o inexistente
- **WHEN** se envía el `classId` de una clase de otro colegio o un UUID que no existe
- **THEN** la respuesta es `400` con `{ field: "classId", code: "NOT_FOUND" }` y no se crea nada

#### Scenario: Altas simultáneas con la misma clase
- **WHEN** se envían a la vez dos altas con el `classId` de la misma clase sin tutor
- **THEN** una responde `201` y la otra `409`, y existe un único profesor nuevo

#### Scenario: Una clase por profesor
- **GIVEN** un profesor que ya tutoriza una clase
- **WHEN** se intenta asignar a la base de datos la misma persona como tutor de otra clase
- **THEN** el índice único `classes_tutor_id_key` lo rechaza

### Requirement: Listado de profesores con GET /api/professors
`GET /api/professors` MUST responder `200` con `success: true` y en `data.professors` los profesores del colegio de la identidad, y solo esos, cada uno con `id`, `firstName`, `lastName`, `position`, `subjects` (sus asignaciones, leídas en la misma consulta del listado y no una por profesor) y `tutoredClass`. MUST ordenarlos por apellido y después por nombre con la comparación del castellano y numérica. Sin profesores, `data.professors` MUST ser un array vacío. La respuesta MUST llevar `Cache-Control: no-store`. No admite parámetros de búsqueda ni de paginación.

#### Scenario: Profesores del colegio ordenados
- **GIVEN** un colegio con «Pérez, Luis», «García, Ana» y «García, Álvaro», y otro colegio con sus propios profesores
- **WHEN** un usuario del primer colegio pide `GET /api/professors`
- **THEN** recibe «García, Álvaro», «García, Ana» y «Pérez, Luis», cada uno con su `tutoredClass`, y ninguno del otro colegio

#### Scenario: Colegio sin profesores
- **WHEN** un usuario de un colegio sin profesores pide `GET /api/professors`
- **THEN** la respuesta es `200` con `professors: []`

#### Scenario: Asignaturas de cada profesor
- **GIVEN** «Ruiz, Eva» asignada a Inglés en 1º Primaria A y en 1º Primaria B, y «Pérez, Luis» sin asignaciones
- **WHEN** se pide `GET /api/professors`
- **THEN** Eva Ruiz lleva dos `subjects`, con «Inglés», «1º Primaria», la clase y las sesiones de Inglés en 1º, y Luis Pérez lleva `subjects: []`

### Requirement: Acceso a los profesores
`POST /api/professors`, `GET /api/professors`, `GET /api/professors/{id}`, `PUT /api/professors/{id}` y `DELETE /api/professors/{id}` MUST exigir una sesión válida (`requireAuthentication`) y MUST admitir los roles `ADMIN` y `MEMBER`. El colegio MUST salir siempre de la identidad de la petición. Sin token o con una sesión no válida MUST responder `401 INVALID_SESSION`; con la base de datos caída, `503 DATABASE_UNAVAILABLE`.

#### Scenario: Miembro
- **GIVEN** un `MEMBER` con sesión iniciada
- **WHEN** crea un profesor, los lista, lee uno, lo edita y lo borra
- **THEN** recibe `201`, `200`, `200`, `200` y `200`

#### Scenario: Sin sesión
- **WHEN** se llama a cualquiera de las cinco operaciones sin `Authorization`
- **THEN** la respuesta es `401` con `INVALID_SESSION` y `WWW-Authenticate: Bearer`

#### Scenario: Base de datos no disponible
- **GIVEN** que la base de datos no responde
- **WHEN** se crea, se lista, se lee, se edita o se borra un profesor
- **THEN** la respuesta es `503` con `DATABASE_UNAVAILABLE`

### Requirement: Eventos de log de los profesores
El backend MUST registrar `PROFESSOR_CREATED` con `school_id`, `actor_id`, `professor_id`, `has_class` y `position` tras crear un profesor, y `PROFESSOR_CREATION_REJECTED` con `school_id`, `actor_id` y `reason` igual a `"class_has_tutor"` o `"class_not_found"` cuando se rechaza por la clase. Los eventos MUST NOT incluir el nombre ni el apellido.

#### Scenario: Profesor creado
- **WHEN** se crea un profesor con una clase
- **THEN** el log tiene `PROFESSOR_CREATED` con `has_class: true` y sin el nombre

#### Scenario: Alta rechazada
- **WHEN** se rechaza un alta porque la clase ya tiene tutor
- **THEN** el log tiene `PROFESSOR_CREATION_REJECTED` con `reason: "class_has_tutor"`

### Requirement: Página de listado de profesores
La página `/profesores` MUST colgar del layout de las páginas autenticadas, sin guarda de rol, y seguir el patrón de las páginas de listado (ver `list-page-layout`): cabecera con el sobretítulo «Equipo docente», el `h1` «Profesores», la descripción «Organiza el equipo docente, sus asignaturas, tutorías y disponibilidad.» y los enlaces «Resumen de carga» y «Crear profesor», y el bloque «Equipo docente». MUST pedir la lista una sola vez (también con `StrictMode`), mostrar un indicador con `role="status"` mientras carga y, si falla, un aviso con `role="alert"` y el botón «Reintentar», los dos dentro del bloque. Con profesores, MUST mostrar en la cabecera del bloque el total («1 profesor», «N profesores»); desde 768 px MUST mostrar una tabla con las columnas Nombre, Asignaturas, Tutoría y Acciones (sin columna «Cargo») y una fila por profesor, con el nombre («Apellido, Nombre») como cabecera de su fila; por debajo de 768 px, una fila de lista (`li`, sin tarjeta anidada) por profesor con el nombre como `h3`, los mismos datos y sus acciones, sin pintar las dos estructuras a la vez. El listado MUST NOT mostrar el cargo, ni en la tabla ni en las filas de lista: el cargo solo se ve y se cambia en el formulario de alta y de edición. El nombre MUST ser, para los dos roles, un enlace a `/profesores/{id}/editar` (ver «Nombre del profesor como enlace a su edición»). La tutoría MUST mostrarse como «Tutor de {curso} {clase}» («Tutor de 1º Primaria A») o «Sin tutoría» con el color secundario del tema. Cada profesor MUST tener un enlace «Editar» a `/profesores/{id}/editar` cuyo nombre accesible es «Editar {Apellido, Nombre}» y un botón «Borrar» cuyo nombre accesible es «Borrar {Apellido, Nombre}», que abre el diálogo de borrado; si no caben en su celda, las acciones MUST pasar a la línea siguiente. El listado MUST conservar el orden en que lo devuelve la API. Sin profesores, MUST mostrar «Todavía no hay profesores» dentro del bloque, sin total, búsqueda ni paginación. El enlace «Crear profesor» a `/profesores/nuevo` MUST estar siempre visible en la cabecera. Si llega desde la creación, MUST mostrar «Profesor «{nombre}» creado» en un `role="status"`; si llega desde la edición, «Profesor «{nombre}» actualizado» y, si otro profesor perdió su tutoría, «{nombre} queda sin tutoría»; estos avisos y los del borrado MUST ir entre la cabecera y el bloque. Los nombres y las asignaturas MUST pintarse como texto plano y, si son largos, partirse en varias líneas sin truncarse ni ensanchar la tabla. La página MUST NOT mostrar acciones ni columnas de funcionalidades que aún no existen ni recargar la lista por su cuenta, salvo cuando el diálogo de borrado descubre que un profesor ya no existe.

#### Scenario: Tabla en escritorio
- **GIVEN** un colegio con «García López, José María», jefe de estudios y tutor de la clase A de «1º Primaria», y una ventana de 1280 px
- **WHEN** un usuario abre `/profesores`
- **THEN** ve, dentro del bloque «Equipo docente» con «1 profesor», una tabla con las columnas Nombre, Asignaturas, Tutoría y Acciones, sin «Cargo», y esa fila con el nombre como enlace, «Tutor de 1º Primaria A», el enlace «Editar» y el botón «Borrar», sin «Jefe de estudios»

#### Scenario: Filas en móvil
- **GIVEN** una ventana de 360 px
- **WHEN** un usuario abre `/profesores`
- **THEN** ve una fila por profesor con su nombre como `h3` (y como enlace), los mismos datos sin el cargo, el enlace «Editar» y el botón «Borrar», ninguna tabla y ninguna tarjeta dentro del bloque

#### Scenario: Cabecera de la página
- **WHEN** un usuario abre `/profesores`
- **THEN** ve el sobretítulo «Equipo docente», el `h1` «Profesores», la descripción, «Resumen de carga» y «Crear profesor»

#### Scenario: Profesor sin tutoría
- **GIVEN** un profesor sin cargo y que no tutoriza ninguna clase
- **THEN** se muestra «Sin tutoría» y no se muestra «Sin cargo»

#### Scenario: Listado vacío
- **WHEN** un usuario de un colegio sin profesores abre `/profesores`
- **THEN** ve «Todavía no hay profesores» dentro del bloque y el enlace «Crear profesor», sin total, campo de búsqueda ni paginación

#### Scenario: Error al cargar
- **GIVEN** que la API responde `503`
- **WHEN** se abre `/profesores`
- **THEN** se ve dentro del bloque un aviso con `role="alert"` y «Reintentar», que vuelve a pedir la lista

#### Scenario: Aviso tras crear
- **WHEN** se llega a `/profesores` tras crear «Ana García»
- **THEN** se ve «Profesor «Ana García» creado» fuera del bloque, el profesor en el listado y la primera página

#### Scenario: Aviso tras editar
- **WHEN** se llega a `/profesores` tras editar a «Ana García» quitándole la clase a «Luis Pérez»
- **THEN** se ve «Profesor «Ana García» actualizado. Luis Pérez queda sin tutoría» en un `role="status"`

### Requirement: Página de creación de un profesor
La página `/profesores/nuevo` MUST colgar del layout de las páginas autenticadas, sin guarda de rol, y mostrar un formulario con nombre, apellido, cargo («Sin cargo», «Director» y «Jefe de estudios») y clase («Sin clase» y las clases sin tutor agrupadas por curso, obtenidas de `GET /api/courses`). MUST validar con las reglas compartidas al enviar, mostrando cada error bajo su campo y con el foco en el primero, sin enviar nada si hay errores. MUST tener una guarda síncrona contra el doble envío y deshabilitar «Guardar» mientras se envía. Con el `201` MUST navegar a `/profesores` reemplazando la entrada del historial y pasar el nombre para el aviso. Un `400` MUST marcar sus campos (también `classId`); un `409 CLASS_ALREADY_HAS_TUTOR`, el campo de la clase con «Esa clase ya tiene tutor. Elige otra»; un `503`, un `500` o un error de red MUST mostrar «No se pudo crear el profesor. Inténtalo de nuevo» con `role="alert"`, conservando lo escrito. Si no hay clases sin tutor, el campo de la clase MUST decirlo. Si la lista de cursos no se puede cargar, el formulario MUST seguir sirviendo sin clase. «Cancelar» MUST volver a `/profesores`.

#### Scenario: Crear un profesor con clase
- **WHEN** un usuario rellena «Ana», «García», elige «1º Primaria · A» y pulsa «Guardar»
- **THEN** se envía una sola petición y la aplicación navega a `/profesores` con el aviso

#### Scenario: Obligatorios
- **WHEN** pulsa «Guardar» sin nombre ni apellido
- **THEN** ve el error bajo cada campo, el foco está en el nombre y no se envía nada

#### Scenario: Solo clases sin tutor
- **GIVEN** los cursos «1º Primaria» con la clase «A» (con tutor) y «B» (sin tutor)
- **THEN** el desplegable de la clase ofrece «Sin clase» y «1º Primaria · B», y no «1º Primaria · A»

#### Scenario: Sin clases libres
- **GIVEN** que todas las clases tienen tutor, o que no hay cursos
- **THEN** el campo de la clase indica que no hay clases sin tutor y el formulario se puede enviar sin clase

#### Scenario: Doble pulsación
- **WHEN** el usuario pulsa «Guardar» dos veces seguidas
- **THEN** se envía una única petición

#### Scenario: Clase que ya tiene tutor
- **GIVEN** que la API responde `409 CLASS_ALREADY_HAS_TUTOR`
- **THEN** el campo de la clase muestra «Esa clase ya tiene tutor. Elige otra» y el formulario conserva lo escrito

#### Scenario: Error del servidor
- **GIVEN** que la API responde `503`
- **THEN** se ve «No se pudo crear el profesor. Inténtalo de nuevo» con `role="alert"`, sin mensajes técnicos, y se puede reenviar

### Requirement: Enlace a los profesores en la navegación
La navegación de las páginas autenticadas MUST mostrar a los roles `ADMIN` y `MEMBER` el enlace «Profesores» a `/profesores`, marcado con `aria-current="page"` en esa ruta y en `/profesores/nuevo`, junto a «Cursos» y antes de «Usuarios», que sigue mostrándose solo a `ADMIN`.

#### Scenario: Miembro
- **GIVEN** un `MEMBER` con sesión iniciada
- **WHEN** abre `/onboarding`
- **THEN** ve «Cursos» y «Profesores» en la navegación y no ve «Usuarios»

#### Scenario: Enlace activo
- **WHEN** se abre `/profesores/nuevo`
- **THEN** «Profesores» tiene `aria-current="page"`

### Requirement: Accesibilidad, responsive e i18n de los profesores
Las páginas `/profesores` y `/profesores/nuevo` MUST cumplir WCAG 2.1 AA: un `h1` por página, cada campo de formulario con su etiqueta visible, errores asociados a su campo (`aria-invalid` y `aria-describedby`) y foco visible. La tabla y la lista del listado MUST tener nombre (el título del bloque, «Equipo docente»), la tabla cabeceras de columna y el nombre del profesor como cabecera de fila, y el contenido del listado MUST NOT aparecer dos veces en el árbol de accesibilidad. La paginación MUST ser una `nav` con nombre y botones con texto visible, y el cambio de página MUST anunciarse sin perder el foco. El campo de búsqueda MUST tener su etiqueta «Buscar por nombre, apellidos o asignatura» como nombre accesible (visualmente oculta), el mismo texto como `placeholder` y una lupa decorativa, y su resultado MUST anunciarse. El diálogo de borrado MUST tener nombre (su título), foco inicial en «Cancelar» y devolver el foco al botón «Borrar» al cancelar. A 360 px de ancho MUST NOT haber desplazamiento horizontal, y a 1280 px, con la barra lateral, tampoco en la tabla. Todos los textos (también el total con su plural, la tutoría, la paginación, la búsqueda, el sobretítulo, la descripción, el título del bloque y el borrado) MUST venir de `es.json` y `en.json`.

#### Scenario: Sin violaciones
- **WHEN** se analizan las páginas con `axe` (WCAG 2.1 A y AA): el listado en tabla, en filas de móvil, con paginación, con búsqueda, sin resultados, vacío, cargando, con error, con el aviso y con el diálogo de borrado abierto, y el formulario vacío, con errores y sin clases libres
- **THEN** no hay violaciones

#### Scenario: Búsqueda con nombre
- **GIVEN** el listado con profesores
- **THEN** el campo de búsqueda se llama «Buscar por nombre, apellidos o asignatura» y muestra ese texto mientras está vacío

#### Scenario: Tabla con nombre
- **GIVEN** el listado en tabla
- **THEN** la tabla se llama «Equipo docente», tiene cabeceras de columna y cada nombre de profesor es la cabecera de su fila

#### Scenario: Móvil
- **GIVEN** una ventana de 360 px
- **WHEN** se abren `/profesores` (también con paginación, búsqueda, nombres largos y el diálogo de borrado abierto) y `/profesores/nuevo`
- **THEN** no hay desplazamiento horizontal

#### Scenario: Escritorio con la barra lateral
- **GIVEN** una ventana de 1280 px y un profesor con muchas asignaturas, tutoría y sus tres acciones
- **WHEN** se abre `/profesores`
- **THEN** ni la página ni la tabla se desplazan en horizontal

### Requirement: Profesores de extremo a extremo
El E2E MUST cubrir, contra el build servido con `vite preview` y un backend real, que un administrador recién registrado ve el listado de profesores vacío; que crea un curso y un profesor con esa clase desde «Profesores» y lo ve en el listado como «Tutor de {curso} {clase}» y como tutor en la columna «Tutores» de `/cursos`; que un `MEMBER` del mismo colegio (tarea `createUser`) ve «Profesores» y crea un profesor; que el formulario valida sin enviar nada; que una clase que ya tiene tutor no se puede elegir y, si otra persona se la da a alguien entre la carga y el envío (por la API), se ve el error en el campo; que borrar un curso con tutor deja al profesor en el listado con «Sin tutoría»; que el listado es una tabla a 1280 px y tarjetas sin desplazamiento horizontal a 360 px; que, con más de 20 profesores creados por la API, se ven el total, la primera página y la segunda con «Siguiente»; que la búsqueda encuentra sin acentos y con varias palabras en cualquier orden, muestra el mensaje sin resultados, limpia la búsqueda y reduce a una página un resultado de más de 20; que se edita un profesor desde «Editar»: nombre y cargo, cambio a una clase libre, quitar la tutoría y tomar la clase de otro profesor con su aviso, un `id` inexistente y la edición a 360 px; y que se borra un profesor desde «Borrar»: sin tutoría y con tutoría (la clase queda «Sin tutor» en `/cursos`), cancelar con Escape y el foco, el profesor que otra persona borra antes de confirmar, con una búsqueda activa y a 360 px con el diálogo abierto.

#### Scenario: Administrador
- **WHEN** se ejecuta el E2E del administrador
- **THEN** crea el profesor con su clase, lo ve en el listado con su tutoría y en `/cursos`, y la clase deja de ofrecerse en el formulario

#### Scenario: Miembro
- **WHEN** se ejecuta el E2E del miembro
- **THEN** ve «Profesores», no ve «Usuarios» y crea un profesor

#### Scenario: Clase tomada entre medias
- **WHEN** se ejecuta el E2E con la clase asignada por la API tras abrir el formulario
- **THEN** al enviar se ve «Esa clase ya tiene tutor. Elige otra» en el campo y no se crea nada

#### Scenario: Tabla y tarjetas
- **WHEN** se ejecuta el E2E a 1280 px y a 360 px
- **THEN** a 1280 px el listado es una tabla y a 360 px son tarjetas, sin desplazamiento horizontal

#### Scenario: Paginación
- **GIVEN** 25 profesores creados por la API
- **WHEN** se abre `/profesores`
- **THEN** se ven «25 profesores», 20 filas y «Página 1 de 2»; con «Siguiente», 5 filas y «Página 2 de 2»

#### Scenario: Búsqueda
- **GIVEN** profesores creados por la API, entre ellos «García-López, José María»
- **WHEN** se busca «garcia jose», después «zzz» y se pulsa «Limpiar búsqueda»
- **THEN** primero se ve solo ese profesor y «Mostrando 1 de N profesores», después el mensaje sin resultados, y al limpiar vuelven todos con el foco en el campo

#### Scenario: Edición
- **GIVEN** «Ana García», tutora de 1º A, y «Luis Pérez», tutor de 2º A, creados por la API
- **WHEN** se edita a Ana desde «Editar» cambiando el cargo y eligiendo 2º A
- **THEN** se ve el aviso «Al guardar, Luis Pérez dejará de ser tutor de 2º Primaria A», al guardar el listado dice que Luis queda sin tutoría, Ana aparece como «Tutor de 2º Primaria A» y Luis como «Sin tutoría», y 1º A queda sin tutor en `/cursos`

#### Scenario: Borrado
- **GIVEN** «Ana García», tutora de 1º A, creada por la API
- **WHEN** se pulsa «Borrar» en su fila y se confirma
- **THEN** el diálogo avisa de que 1º Primaria A quedará sin tutor, al confirmar Ana desaparece del listado con «Profesor «Ana García» eliminado. La clase 1º Primaria A queda sin tutor», el foco está en el título y 1º A aparece «Sin tutor» en `/cursos`

### Requirement: Paginación del listado de profesores
Cuando la lista que se muestra (todos los profesores o, con búsqueda, los que coinciden) tiene más de 20, la página `/profesores` MUST mostrar 20 por página, en el orden de la API, y debajo del listado una navegación (`nav` con el nombre «Paginación de profesores») con el botón «Anterior», el indicador «Página X de N» y el botón «Siguiente». «Anterior» MUST estar deshabilitado en la primera página y «Siguiente» en la última. El indicador MUST anunciarse al cambiar de página (`aria-live="polite"`); el foco MUST quedarse en el botón pulsado o, si queda deshabilitado, pasar al otro botón; la vista MUST volver al principio del listado. La paginación MUST hacerse en el navegador, sin parámetros en `GET /api/professors`, y la página actual MUST vivir solo en el estado de la página (ni en la URL ni en almacenamiento): al abrir `/profesores` se empieza en la primera, y cada cambio del texto de búsqueda MUST volver a la primera. Con 20 o menos, MUST NOT mostrarse la navegación. La paginación MUST aplicarse igual a la tabla y a las tarjetas.

#### Scenario: Primera página
- **GIVEN** 45 profesores
- **WHEN** un usuario abre `/profesores`
- **THEN** ve los 20 primeros, «45 profesores», «Página 1 de 3» y «Anterior» deshabilitado

#### Scenario: Página siguiente
- **GIVEN** la primera página de 45 profesores
- **WHEN** pulsa «Siguiente»
- **THEN** ve del 21 al 40, «Página 2 de 3» se anuncia y el foco sigue en «Siguiente»

#### Scenario: Última página
- **GIVEN** la página 2 de 3
- **WHEN** pulsa «Siguiente»
- **THEN** ve los 5 últimos, «Página 3 de 3», «Siguiente» deshabilitado y el foco en «Anterior»

#### Scenario: Volver atrás
- **GIVEN** la página 3 de 3
- **WHEN** pulsa «Anterior»
- **THEN** ve del 21 al 40 y «Página 2 de 3»

#### Scenario: Veinte o menos
- **GIVEN** 20 profesores
- **WHEN** un usuario abre `/profesores`
- **THEN** ve los 20 y ninguna navegación de paginación

#### Scenario: Tarjetas paginadas
- **GIVEN** 45 profesores y una ventana de 360 px
- **WHEN** un usuario abre `/profesores`
- **THEN** ve 20 tarjetas y la navegación de paginación, sin desplazamiento horizontal

#### Scenario: Búsqueda con más de 20 resultados
- **GIVEN** 45 profesores, 25 de ellos de apellido «Martín», y la página 2
- **WHEN** escribe «martin»
- **THEN** vuelve a la página 1, ve los 20 primeros «Martín», «Mostrando 25 de 45 profesores» y «Página 1 de 2»

### Requirement: Búsqueda de profesores por nombre y apellidos
Con profesores, la página `/profesores` MUST mostrar en la cabecera del bloque un campo `type="search"` con el nombre accesible «Buscar por nombre, apellidos o asignatura», que admita como mucho 100 caracteres. Al escribir, sin retraso ni petición al servidor, MUST mostrar solo los profesores en cuyo nombre, apellidos o nombres de sus asignaturas asignadas aparecen **todas** las palabras del texto, en cualquier orden y como parte de una palabra, sin distinguir mayúsculas, acentos (la `ñ` busca como `n`) ni espacios sobrantes; los guiones y apóstrofos MUST tratarse como texto normal. MUST conservar el orden de la API. Un texto vacío o solo con espacios MUST NOT filtrar. El contador de la cabecera MUST decir siempre «M profesores»; mientras hay texto, una línea dentro del bloque MUST ser un `role="status"` con «Mostrando N de M profesores»; sin texto, esa línea MUST NOT existir. Sin coincidencias, esa línea MUST decir «No hay profesores que coincidan con «X»» (el texto como texto plano), con un botón «Limpiar búsqueda» que vacía el campo, muestra todos y devuelve el foco al campo, sin paginación. MUST NOT buscar por cargo, tutoría, curso ni clase. El texto MUST vivir solo en el estado de la página (ni en la URL ni en almacenamiento).

#### Scenario: Por nombre
- **GIVEN** «García, Ana», «López, Juana» y «Pérez, Juan»
- **WHEN** escribe «juan»
- **THEN** ve «López, Juana» y «Pérez, Juan», en ese orden, «Mostrando 2 de 3 profesores» y, en la cabecera, «3 profesores»

#### Scenario: Por apellido
- **GIVEN** «Hernández, Eva», «Hernán, Pau» y «García, Ana»
- **WHEN** escribe «hern»
- **THEN** ve «Hernández, Eva» y «Hernán, Pau»

#### Scenario: Mayúsculas y acentos
- **WHEN** escribe «GARCIA», «garcía» o «  garcia  »
- **THEN** ve «García, Ana»

#### Scenario: Varias palabras en cualquier orden
- **GIVEN** «García, Ana», «García, Luis» y «Pérez, Ana»
- **WHEN** escribe «ana garcia» o «garcia ana»
- **THEN** ve solo «García, Ana»

#### Scenario: Guiones y apóstrofos
- **GIVEN** «García-López, José María» y «O'Neill, Mary»
- **WHEN** escribe «garcía-lópez», «lopez» u «o'neill»
- **THEN** ve el profesor correspondiente

#### Scenario: Sin resultados
- **WHEN** escribe «zzz»
- **THEN** ve «No hay profesores que coincidan con «zzz»» y «Limpiar búsqueda», sin paginación; al pulsarlo, el campo se vacía, vuelven todos y el foco está en el campo

#### Scenario: Texto vacío
- **WHEN** el campo está vacío o solo tiene espacios
- **THEN** ve todos los profesores y «M profesores» en la cabecera, sin ningún `role="status"` de resultados

#### Scenario: Texto como texto plano
- **WHEN** escribe «<b>x</b>»
- **THEN** el mensaje sin resultados muestra ese texto literal, sin interpretarlo como marcado

#### Scenario: Límite de caracteres
- **WHEN** intenta escribir más de 100 caracteres
- **THEN** el campo no admite más

#### Scenario: Por asignatura
- **GIVEN** «Ruiz, Eva» con Inglés asignado y «García, Ana» con Lengua
- **WHEN** escribe «ingl» o «eva ingles»
- **THEN** ve solo «Ruiz, Eva»

### Requirement: Leer un profesor con GET /api/professors/{id}
`GET /api/professors/{id}` MUST responder `200` con `{ professor }` (la misma forma que en el listado) para un profesor del colegio de la identidad. Un `id` que no es un UUID, un profesor inexistente y uno de otro colegio MUST responder el mismo `404 NOT_FOUND`, sin revelar cuál es el caso. La respuesta MUST llevar `Cache-Control: no-store`.

#### Scenario: Profesor del colegio
- **WHEN** se pide un profesor del colegio que tutoriza 1º A
- **THEN** la respuesta es `200` con sus datos, `subjects: []` y `tutoredClass` con la clase y su curso

#### Scenario: Otro colegio, inexistente o mal formado
- **WHEN** se pide un profesor de otro colegio, un UUID que no existe o `abc`
- **THEN** la respuesta es `404 NOT_FOUND` en los tres casos

### Requirement: Editar un profesor con PUT /api/professors/{id}
`PUT /api/professors/{id}` MUST recibir el estado final `{ firstName, lastName, position?, classId? }` y guardarlo en una única transacción. `firstName` y `lastName` MUST seguir las reglas de la creación (`professor-fields.json`); `position` MUST ser `DIRECTOR`, `JEFE_ESTUDIOS` o `null` (ausente se trata como `null`); `classId` MUST ser un UUID o `null`, y ausente MUST significar «no tocar la tutoría». Los errores de validación MUST responder `400 VALIDATION_ERROR` por campo en el orden `firstName`, `lastName`, `position`, `classId`. Un profesor de otro colegio, inexistente o con un `id` que no es UUID MUST responder `404 NOT_FOUND` sin cambiar nada. Gana el último guardado: MUST NOT haber control de versión. La respuesta MUST ser `200` con `{ professor, replacedTutor }`, leída dentro de la misma transacción.

#### Scenario: Nombre y cargo
- **WHEN** se envía `{ firstName: "Ana María", lastName: "García", position: "DIRECTOR" }` sin `classId`
- **THEN** la respuesta es `200`, el profesor tiene esos datos, su tutoría no cambia y `replacedTutor` es `null`

#### Scenario: Validación
- **WHEN** se envía un nombre vacío y un cargo desconocido
- **THEN** la respuesta es `400` con `firstName: REQUIRED` y `position: INVALID_FORMAT`, y nada cambia

#### Scenario: Profesor de otro colegio
- **WHEN** se edita un profesor de otro colegio
- **THEN** la respuesta es `404 NOT_FOUND` y el profesor no cambia

#### Scenario: Atomicidad
- **GIVEN** que la asignación de la clase falla a mitad (un disparador temporal en la prueba)
- **WHEN** se edita el nombre y la clase a la vez
- **THEN** no cambia ni el profesor ni ninguna clase

### Requirement: Mover la tutoría al editar un profesor
Al editar, si `classId` cambia, el backend MUST liberar la clase que el profesor tutorizaba (`tutor_id` a `NULL`) y asignarle la nueva en la misma transacción, con la fila del profesor bloqueada. La clase nueva MUST existir en el colegio (si no, `400` con `classId: NOT_FOUND`, también si es de otro colegio, y nada cambia). Si la clase nueva tenía **otro** tutor, ese profesor MUST perderla y la respuesta MUST nombrarlo en `replacedTutor`. `classId: null` MUST dejar al profesor sin tutoría. Elegir la clase que ya tutoriza MUST NOT cambiar nada de la tutoría. Dos ediciones simultáneas que toman la misma clase MUST terminar con un solo tutor y sin `500`; una violación de `classes_tutor_id_key` por una carrera con otra escritura MUST responder `409 PROFESSOR_ALREADY_TUTOR` sin cambiar nada. Al crear un profesor MUST seguir ofreciéndose y aceptándose solo clases libres.

#### Scenario: A una clase libre
- **GIVEN** Ana tutoriza 1º A y 1º B está libre
- **WHEN** se edita a Ana con `classId` de 1º B
- **THEN** Ana tutoriza 1º B, 1º A queda sin tutor y `replacedTutor` es `null`

#### Scenario: Quitar la tutoría
- **WHEN** se edita a Ana con `classId: null`
- **THEN** Ana queda sin tutoría y 1º A sin tutor

#### Scenario: Tomar la clase de otro profesor
- **GIVEN** Luis tutoriza 2º A
- **WHEN** se edita a Ana con `classId` de 2º A
- **THEN** Ana tutoriza 2º A, su clase anterior queda libre, Luis queda sin tutoría y `replacedTutor` es Luis

#### Scenario: Clase de otro colegio
- **WHEN** se edita a Ana con una clase de otro colegio
- **THEN** la respuesta es `400` con `classId: NOT_FOUND` y nada cambia

#### Scenario: Ediciones simultáneas
- **WHEN** dos ediciones de profesores distintos piden a la vez la misma clase
- **THEN** las dos responden sin `500` y la clase tiene un único tutor, el del último guardado

### Requirement: Eventos de log de la edición de profesores
El backend MUST registrar `PROFESSOR_UPDATED` con `school_id`, `actor_id`, `professor_id`, `changed_fields` (de `firstName`, `lastName`, `position`, `class`), `tutor_changed` y `replaced_tutor` (booleano) tras guardar una edición con cambios, y `PROFESSOR_UPDATE_REJECTED` con `school_id`, `actor_id` y `reason` igual a `"not_found"` o `"class_not_found"` cuando se rechaza. Una edición sin cambios MUST NOT registrar `PROFESSOR_UPDATED`. Los eventos MUST NOT incluir nombres.

#### Scenario: Edición con desplazamiento
- **WHEN** Ana toma la clase de Luis
- **THEN** el log tiene `PROFESSOR_UPDATED` con `changed_fields: ["class"]`, `tutor_changed: true`, `replaced_tutor: true` y sin nombres

#### Scenario: Edición rechazada
- **WHEN** se edita un profesor inexistente
- **THEN** el log tiene `PROFESSOR_UPDATE_REJECTED` con `reason: "not_found"`

### Requirement: Página de edición de un profesor
La página `/profesores/:id/editar` MUST colgar del layout de las páginas autenticadas, sin guarda de rol, y usar el mismo formulario que la creación, con los valores actuales precargados. MUST pedir el profesor y los cursos una sola vez (también con `StrictMode`), mostrar un indicador mientras carga, «Este profesor no existe o ya no está disponible» con un enlace a «Profesores» ante un `404` (al cargar y al guardar) y un aviso con «Reintentar» si el profesor no se puede cargar. El desplegable de la clase MUST ofrecer «Sin clase» y todas las clases del colegio agrupadas por curso: las libres y la propia con su nombre, y las de otro tutor como «{clase} · tutor: {nombre}». Al elegir una clase de otro tutor, MUST aparecer bajo el campo, ligado por `aria-describedby`, «Al guardar, {nombre} dejará de ser tutor de {curso} {clase}». Si los cursos no se pueden cargar, el campo de la clase MUST desactivarse con una explicación, el formulario MUST seguir sirviendo y la tutoría MUST NOT enviarse. «Guardar» MUST estar deshabilitado mientras no haya cambios reales (nombres limpios, cargo o clase) y durante el envío, con una guarda síncrona contra el doble envío. «Cancelar» MUST volver a `/profesores` sin preguntar. Con el `200` MUST navegar a `/profesores` reemplazando la entrada del historial y pasar el nombre y el del tutor desplazado para el aviso. Un `400` MUST marcar sus campos con el foco en el primero; un `409`, un `503`, un `500` o un error de red MUST mostrar «No se pudo guardar el profesor. Inténtalo de nuevo» con `role="alert"`, conservando lo escrito. La navegación MUST marcar «Profesores» como activo en esta ruta.

#### Scenario: Precarga
- **WHEN** se abre la edición de «García, Ana», directora y tutora de 1º A
- **THEN** el formulario muestra «Ana», «García», «Director» y «1º Primaria · A», y «Guardar» está deshabilitado

#### Scenario: Sin cambios reales
- **WHEN** se añade un espacio al final del nombre, o se cambia el cargo y se vuelve al original
- **THEN** «Guardar» sigue deshabilitado

#### Scenario: Clase de otro tutor
- **GIVEN** Luis tutoriza 2º A
- **WHEN** se elige «A · tutor: Luis Pérez» en «2º Primaria»
- **THEN** aparece «Al guardar, Luis Pérez dejará de ser tutor de 2º Primaria A» ligado al campo

#### Scenario: Guardar
- **WHEN** se cambia el nombre y se pulsa «Guardar»
- **THEN** se envía una sola petición y la aplicación vuelve a `/profesores` con «Profesor «…» actualizado»

#### Scenario: Profesor que ya no existe
- **WHEN** se abre la edición de un id inexistente, o se guarda cuando el profesor ya no existe
- **THEN** se ve «Este profesor no existe o ya no está disponible» con un enlace a «Profesores»

#### Scenario: Cursos no disponibles
- **GIVEN** que `GET /api/courses` falla
- **THEN** el campo de la clase está desactivado con una explicación y al guardar el cuerpo no lleva `classId`

#### Scenario: Error del servidor
- **GIVEN** que la API responde `503`
- **THEN** se ve «No se pudo guardar el profesor. Inténtalo de nuevo» con `role="alert"` y se conserva lo escrito

#### Scenario: Accesibilidad y móvil
- **WHEN** se analiza la página con `axe` (cargando, precargada, con errores, con el aviso de desplazamiento, no disponible) y se abre a 360 px
- **THEN** no hay violaciones ni desplazamiento horizontal

### Requirement: Borrar un profesor con DELETE /api/professors/{id}
`DELETE /api/professors/{id}` MUST borrar de verdad (sin borrado lógico) al profesor del colegio de la identidad en una única transacción con su fila bloqueada (`FOR UPDATE`), leyendo antes la clase que tutoriza. La clase MUST quedar sin tutor por la clave ajena `ON DELETE SET NULL`, sin borrarse ni cambiar nada más. La respuesta MUST ser `200` con `{ deleted: { freedClass } }`, donde `freedClass` es la clase que tutorizaba en el momento del borrado (`{ id, name, courseName }`) o `null`. Un `id` que no es un UUID, un profesor inexistente y uno de otro colegio MUST responder el mismo `404 NOT_FOUND` sin borrar nada. Con el bloqueo, de dos borrados simultáneos uno MUST responder `200` y el otro `404`, y una edición simultánea MUST esperar y responder `404` si el borrado confirma primero. Si el borrado falla a mitad, MUST NOT quedar nada cambiado.

#### Scenario: Profesor sin tutoría
- **WHEN** se borra un profesor que no tutoriza ninguna clase
- **THEN** la respuesta es `200` con `freedClass: null` y el profesor ya no existe

#### Scenario: Profesor con tutoría
- **GIVEN** Ana tutoriza 1º Primaria A
- **WHEN** se borra a Ana
- **THEN** la respuesta es `200` con `freedClass` 1º Primaria A, la clase sigue existiendo sin tutor y `GET /api/courses` la muestra con `tutor: null`

#### Scenario: Otro colegio, inexistente o mal formado
- **WHEN** se borra un profesor de otro colegio, un UUID que no existe o `abc`
- **THEN** la respuesta es `404 NOT_FOUND` y no se borra nada

#### Scenario: Borrados simultáneos
- **WHEN** se borra el mismo profesor dos veces a la vez
- **THEN** una respuesta es `200` y la otra `404`

#### Scenario: Atomicidad
- **GIVEN** que el borrado falla a mitad (un disparador temporal en la prueba)
- **WHEN** se borra un profesor con tutoría
- **THEN** el profesor y su tutoría siguen como estaban

### Requirement: Evento de log del borrado de profesores
El backend MUST registrar `PROFESSOR_DELETED` con `school_id`, `actor_id`, `professor_id` y `freed_class` (booleano) tras borrar un profesor. Un `404` MUST NOT registrar evento. El evento MUST NOT incluir nombres.

#### Scenario: Borrado con tutoría
- **WHEN** se borra a Ana, tutora de 1º A
- **THEN** el log tiene `PROFESSOR_DELETED` con `freed_class: true` y sin nombres

### Requirement: Diálogo de borrado de un profesor
El botón «Borrar» de cada profesor MUST abrir un diálogo con el título «¿Borrar a {Nombre Apellidos}?», foco inicial en «Cancelar» y sin «X» de cabecera. Al abrirse, el diálogo MUST pedir el profesor (`GET /api/professors/{id}`) una sola vez (también con `StrictMode`), mostrar «Comprobando…» con «Borrar profesor» deshabilitado y, después, «Tutoriza {curso} {clase}: la clase quedará sin tutor» si tutoriza una clase y siempre «Esta acción no se puede deshacer». Si la consulta falla, MUST mostrar un `role="alert"` con «Reintentar» y mantener «Borrar profesor» deshabilitado. Al confirmar, MUST tener una guarda síncrona contra la doble pulsación, mostrar «Borrando…» con los botones deshabilitados y no cerrarse con Escape ni con el clic fuera. Con el `200`, el diálogo MUST cerrarse y la página MUST quitar al profesor de la lista cargada sin volver a pedirla (recalculando total, búsqueda y página), mostrar en un `role="status"` «Profesor «{nombre}» eliminado» o, si tenía tutoría, «Profesor «{nombre}» eliminado. La clase {curso} {clase} queda sin tutor», y llevar el foco al título un turno después de cerrarse el diálogo. Un `404` al consultar o al borrar MUST cerrar el diálogo, mostrar «Ese profesor ya no existe» y volver a pedir la lista. Un fallo al borrar MUST quedarse en el diálogo con un `role="alert"` («No se pudo borrar el profesor. Inténtalo de nuevo») y permitir reintentar. Cancelar o Escape MUST cerrar sin borrar y devolver el foco al botón «Borrar».

#### Scenario: Con tutoría
- **GIVEN** Ana tutoriza 1º Primaria A
- **WHEN** se pulsa «Borrar» en su fila
- **THEN** el diálogo muestra «Comprobando…» y después «Tutoriza 1º Primaria A: la clase quedará sin tutor» y «Esta acción no se puede deshacer», con el foco en «Cancelar»

#### Scenario: Confirmar
- **WHEN** se pulsa «Borrar profesor»
- **THEN** se envía una sola petición, el profesor desaparece de la lista sin volver a pedirla, se ve el aviso y el foco está en el título

#### Scenario: Cancelar
- **WHEN** se pulsa «Cancelar» o Escape
- **THEN** no se borra nada y el foco vuelve al botón «Borrar»

#### Scenario: Ya no existe
- **GIVEN** que otra persona borró al profesor
- **WHEN** se abre el diálogo o se confirma
- **THEN** el diálogo se cierra, se ve «Ese profesor ya no existe» y la lista se vuelve a pedir

#### Scenario: Fallo
- **WHEN** la consulta falla, o el borrado responde `503`
- **THEN** se ve un aviso con «Reintentar» y no se puede confirmar, o «No se pudo borrar el profesor. Inténtalo de nuevo» en el diálogo y se puede reintentar

#### Scenario: Con búsqueda y paginación
- **GIVEN** una búsqueda activa cuyo único resultado se borra
- **WHEN** se confirma el borrado
- **THEN** se ve «No hay profesores que coincidan con «X»» con «Limpiar búsqueda»

### Requirement: Recuento de tramos no disponibles del profesor
Cada `Professor` MUST llevar `unavailableCount`, un entero ≥ 0 con el número de tramos no disponibles guardados (ya normalizados) del profesor. Lo llevan las respuestas de `GET /api/professors`, `GET /api/professors/{id}`, `POST` y `PUT`.

`professorsService` del frontend MUST exigirlo: cualquier otra forma es `unavailable`.

#### Scenario: Recuento en el listado
- **GIVEN** un profesor con dos tramos y otro sin ninguno
- **WHEN** se pide `GET /api/professors`
- **THEN** el primero lleva `unavailableCount: 2` y el segundo `unavailableCount: 0`

#### Scenario: Profesor recién creado
- **WHEN** se crea un profesor
- **THEN** la respuesta lleva `unavailableCount: 0`

### Requirement: Enlace a la disponibilidad desde el listado de profesores
`ProfessorsPage` MUST mostrar en cada profesor, en la columna «Acciones» de la tabla y al pie de cada tarjeta, a los dos roles, un enlace a `/profesores/{id}/disponibilidad`:
- **texto:** «Disponibilidad», o «Disponibilidad ({n} tramos)», con plural, si `unavailableCount` es mayor que 0;
- **`aria-label`:** «Disponibilidad de {Apellidos, Nombre}».

#### Scenario: Enlace con recuento
- **GIVEN** «García, Ana» con 2 tramos
- **WHEN** abro «Profesores»
- **THEN** su fila tiene el enlace «Disponibilidad (2 tramos)», que lleva a su página de disponibilidad

#### Scenario: Enlace sin tramos
- **GIVEN** un profesor sin tramos
- **THEN** su enlace dice «Disponibilidad»

### Requirement: Asignaturas en el listado de profesores
`ProfessorsPage` MUST mostrar las asignaturas de cada profesor en una columna «Asignaturas», entre «Cargo» y «Tutoría», y en un `dt`/`dd` de cada tarjeta:
- se agrupan por asignatura en orden natural, con sus clases como «{curso} {clase}» separadas por comas y los grupos separados por « · », por ejemplo «Inglés: 1º Primaria A, 1º Primaria B · Lengua: 2º Primaria A»;
- sin asignaciones, «Sin asignaturas», con el color secundario del tema;
- el texto es texto plano.

`professorsService` MUST validar cada `ProfessorSubject` y dejar de exigir la lista vacía: cualquier otra forma es `unavailable`.

#### Scenario: Columna en la tabla
- **GIVEN** «Ruiz, Eva» con Inglés en 1º Primaria A y B
- **WHEN** abro «Profesores» desde 768 px
- **THEN** su fila dice «Inglés: 1º Primaria A, 1º Primaria B» en «Asignaturas»

#### Scenario: Sin asignaturas
- **GIVEN** un profesor sin asignaciones
- **THEN** su columna dice «Sin asignaturas»

#### Scenario: En las tarjetas
- **WHEN** abro «Profesores» a 360 px
- **THEN** cada tarjeta lleva sus asignaturas con la misma forma

### Requirement: Asignaciones en el diálogo de borrado de un profesor
Con el profesor ya consultado (`GET /api/professors/{id}`), el diálogo de borrado MUST mostrar, si su `subjects` no está vacío, «Se quitarán también sus {n} asignaciones de profesores: {lista}.» (en singular con 1, «su asignación de profesor»), tras el aviso de la tutoría y antes de «Esta acción no se puede deshacer». {lista} MUST ser el mismo texto agrupado por asignatura que la columna «Asignaturas» del listado («Inglés: 1º Primaria A, 1º Primaria B · Música: 3º Primaria B»), generado por la misma función, que pasa a un módulo de `utils/` compartido. Sin asignaciones MUST NOT verse ningún texto nuevo. Los textos MUST estar en `es.json` y `en.json`, pintarse como texto plano y no MUST haber violaciones de `axe`.

#### Scenario: Profesor con asignaciones
- **GIVEN** Eva Ruiz da Inglés en 1º Primaria A y 1º Primaria B y no tutoriza ninguna clase
- **WHEN** se abre su diálogo de borrado
- **THEN** tras «Comprobando…» dice «Se quitarán también sus 2 asignaciones de profesores: Inglés: 1º Primaria A, 1º Primaria B.» y «Esta acción no se puede deshacer»

#### Scenario: Tutora con una asignación
- **GIVEN** Ana tutoriza 1º Primaria A y da Lengua solo en esa clase
- **WHEN** se abre su diálogo de borrado
- **THEN** dice «Tutoriza 1º Primaria A: la clase quedará sin tutor» y después «Se quitará también su asignación de profesor: Lengua: 1º Primaria A.»

#### Scenario: Sin asignaciones
- **GIVEN** un profesor sin asignaciones
- **WHEN** se abre su diálogo de borrado
- **THEN** no aparece ningún texto de asignaciones

### Requirement: Asignaciones en el evento de borrado de un profesor
`PROFESSOR_DELETED` MUST llevar además `assignment_count`, el número de asignaciones del profesor contado dentro de la transacción del borrado, con su fila bloqueada y antes de borrar. El evento MUST NOT llevar nombres. La respuesta de `DELETE /api/professors/{id}` MUST seguir siendo `{ deleted: { freedClass } }`, sin el recuento: el router MUST enviar solo `freedClass` aunque el resultado del caso de uso lleve más campos.

#### Scenario: Evento con asignaciones
- **GIVEN** Eva Ruiz con 2 asignaciones
- **WHEN** se borra
- **THEN** el log tiene `PROFESSOR_DELETED` con `assignment_count: 2` y `freed_class: false`, sin nombres, y no queda ninguna asignación suya

#### Scenario: Respuesta sin cambios
- **WHEN** se borra un profesor con asignaciones
- **THEN** `data.deleted` solo lleva `freedClass`

### Requirement: Enlace al resumen de carga desde el listado de profesores
`ProfessorsPage` MUST mostrar, a los dos roles y junto al título (también cuando el colegio no tiene profesores), un enlace «Resumen de carga» a `/profesores/resumen` (US-PROF-SUMMARY).

#### Scenario: Ir al resumen
- **WHEN** un `MEMBER` abre «Profesores» y pulsa «Resumen de carga»
- **THEN** llega a `/profesores/resumen`

### Requirement: Nombre del profesor como enlace a su edición
En `/profesores`, el nombre de cada profesor («Apellido, Nombre») MUST ser, para los dos roles, un enlace a `/profesores/{id}/editar`, la misma pantalla que abre «Editar»: dentro del `th scope="row"` de su fila en la tabla y dentro del `h3` de su fila de lista por debajo de 768 px, que siguen siendo la cabecera de fila y el encabezado. Su nombre accesible MUST ser el nombre visible. MUST distinguirse del texto normal sin depender solo del color (subrayado), ser enfocable con Tab y activarse con Intro. Los enlaces «Editar» y «Disponibilidad» y el botón «Borrar» MUST seguir en su sitio y funcionar igual, y el orden, la búsqueda, la paginación, los datos y los estados de carga, vacío y error MUST NOT cambiar. El campo «Cargo» MUST seguir en el formulario de alta y de edición, con su validación y su guardado.

#### Scenario: Nombre en la tabla
- **GIVEN** `/profesores` lista a «García, Ana» en una ventana de 1280 px
- **WHEN** un `ADMIN` o un `MEMBER` pulsa el nombre «García, Ana»
- **THEN** llega a `/profesores/<id>/editar` de esa profesora

#### Scenario: Nombre en la fila de lista
- **GIVEN** una ventana de 360 px
- **WHEN** un usuario pulsa el nombre de un profesor en su `h3`
- **THEN** llega a la edición de ese profesor

#### Scenario: Teclado y lector de pantalla
- **WHEN** un usuario llega al nombre con Tab y pulsa Intro
- **THEN** se anuncia como enlace «García, Ana», está subrayado y abre su edición

#### Scenario: El cargo sigue en la edición
- **GIVEN** un profesor que es «Jefe de estudios»
- **WHEN** se abre su edición desde el nombre
- **THEN** el campo «Cargo» muestra «Jefe de estudios» y se guarda y se valida como antes

