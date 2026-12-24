## MODIFIED Requirements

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

### Requirement: Página de creación de un alumno
`/alumnos/nuevo` MUST colgar de `AuthenticatedLayout` sin restricción de rol y pedir los cursos (`GET /api/courses`) y los tipos de comida (`GET /api/meal-types`) una sola vez. El formulario (`StudentForm`) MUST tener:
- «Nombre» y «Apellidos»;
- «Curso», un desplegable obligatorio con los cursos en el orden del servidor;
- «Clase», con «Sin clase» y las clases del curso elegido; se desactiva sin curso y vuelve a «Sin clase» al cambiar el curso;
- «¿Come en el comedor?», con dos opciones «Sí» y «No» en un grupo con leyenda y ninguna marcada al empezar;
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
- **THEN** se ven los errores de nombre, apellidos, curso y comedor, el foco está en «Nombre» y no se envía nada

#### Scenario: Curso borrado antes de guardar
- **GIVEN** que el `POST` responde `400` con `courseId: NOT_FOUND`
- **THEN** los cursos se vuelven a pedir, «Curso» muestra «Ese curso ya no existe. Elige otro» con el foco y el nombre escrito se conserva

#### Scenario: Tipo de comida que ya no existe
- **GIVEN** que el `POST` responde `400` con `mealTypeId: NOT_FOUND`
- **THEN** los tipos de comida se vuelven a pedir, «Tipo de comida» muestra «Ese tipo de comida ya no existe. Elige otro» con el foco y el nombre escrito se conserva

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

## ADDED Requirements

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
