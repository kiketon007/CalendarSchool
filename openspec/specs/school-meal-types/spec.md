# school-meal-types Specification

## Purpose
TBD - created by archiving change us-config-meals. Update Purpose after archive.
## Requirements
### Requirement: Consulta de los tipos de comida del colegio
`GET /api/meal-types` MUST devolver `200` con `{ success: true, data: { mealTypes: MealType[] } }`, donde cada `MealType` es `{ id, name, createdAt }`, solo con los tipos del colegio de la sesión (el colegio sale siempre del token) y ordenados alfabéticamente por `name` según las reglas del castellano: sin distinguir mayúsculas, con la «ñ» tras la «n» y las vocales con tilde junto a la suya. El orden MUST darlo el backend, no la intercalación de la base de datos, para que sea el mismo en todos los entornos; a igual nombre según esas reglas, desempata el `id`. Solo un `ADMIN` puede consultarlos: un `MEMBER` MUST recibir `403 FORBIDDEN` y una petición sin sesión válida, `401`. Un colegio sin tipos MUST recibir una lista vacía.

#### Scenario: Listado ordenado
- **GIVEN** un `ADMIN` cuyo colegio tiene «Vegetariana», «halal» y «Sin gluten»
- **WHEN** pide `GET /api/meal-types`
- **THEN** recibe `200` con «halal», «Sin gluten» y «Vegetariana», en ese orden

#### Scenario: La «ñ» y las tildes
- **GIVEN** un colegio con «Ñoquis», «Normal» y «Árabe»
- **WHEN** un `ADMIN` pide la lista
- **THEN** el orden es «Árabe», «Normal» y «Ñoquis»

#### Scenario: Colegio sin tipos
- **WHEN** un `ADMIN` de un colegio sin tipos pide la lista
- **THEN** recibe `200` con `data.mealTypes` vacío (`[]`)

#### Scenario: Aislamiento por colegio
- **GIVEN** el colegio A tiene «Halal» y el colegio B tiene «Vegetariana»
- **WHEN** un `ADMIN` del colegio A pide la lista
- **THEN** solo recibe «Halal»

#### Scenario: Un miembro no puede consultarlos
- **WHEN** un `MEMBER` pide `GET /api/meal-types`
- **THEN** recibe `403` con `error.code` `FORBIDDEN`

#### Scenario: Sin sesión
- **WHEN** se pide `GET /api/meal-types` sin un access token válido
- **THEN** la respuesta es `401`

### Requirement: Alta de un tipo de comida
`POST /api/meal-types` con `{ name }` MUST crear un tipo de comida en el colegio de la sesión y responder `201` con `{ success: true, data: { mealType: MealType } }`. Antes de validar y de guardar, el nombre MUST limpiarse: forma NFC, sin espacios en los extremos y con cada tramo de espacios del interior reducido a uno; lo guardado y lo devuelto es el nombre limpio. El nombre limpio MUST tener de 1 a 100 caracteres y ningún carácter de control; si no, la respuesta es `400 VALIDATION_ERROR` con `fields` para `name` (`REQUIRED` si está vacío o solo tiene espacios o falta, `INVALID_LENGTH` si supera 100 caracteres, `INVALID_CHARACTERS` si tiene caracteres de control) y no se crea nada. Se admiten letras con tilde, dígitos, signos de puntuación y paréntesis. Dentro de un colegio el nombre MUST ser único sin distinguir mayúsculas, sobre el nombre ya limpio y distinguiendo las tildes; un duplicado MUST responder `409 MEAL_TYPE_ALREADY_EXISTS` sin crear otro, también si dos altas iguales llegan a la vez (lo garantiza un índice único de la base de datos por colegio y nombre normalizado). El mismo nombre MAY existir en colegios distintos. Solo un `ADMIN` puede dar de alta: un `MEMBER` MUST recibir `403 FORBIDDEN` y una petición sin sesión válida, `401`, sin modificar nada. El alta MUST registrarse en el log con el id y el nombre del tipo, sin datos de alumnos.

#### Scenario: Alta correcta
- **WHEN** un `ADMIN` envía `{ "name": "Vegetariana" }`
- **THEN** recibe `201` con un `MealType` de nombre «Vegetariana», un `id` y `createdAt`
- **AND** el tipo aparece en `GET /api/meal-types`

#### Scenario: Nombre limpio al guardar
- **WHEN** un `ADMIN` envía `{ "name": "  Sin   gluten " }`
- **THEN** recibe `201` con el nombre «Sin gluten»

#### Scenario: Nombres con signos aceptados
- **WHEN** un `ADMIN` da de alta «Halal» y «Menú sin frutos secos (alergia)»
- **THEN** los dos se crean con `201`

#### Scenario: Nombre vacío
- **WHEN** un `ADMIN` envía `{ "name": "   " }` o no envía `name`
- **THEN** recibe `400 VALIDATION_ERROR` con `name` `REQUIRED` y no se crea nada

#### Scenario: Nombre demasiado largo
- **WHEN** un `ADMIN` envía un nombre de 101 caracteres tras limpiarlo
- **THEN** recibe `400 VALIDATION_ERROR` con `name` `INVALID_LENGTH` y no se crea nada
- **AND** con exactamente 100 caracteres se crea

#### Scenario: Caracteres de control
- **WHEN** un `ADMIN` envía un nombre con un tabulador o un salto de línea en medio
- **THEN** el tramo de espacios se reduce a uno y se crea, porque el tabulador y el salto de línea son espacios
- **AND** con cualquier otro carácter de control (por ejemplo `U+0007`) recibe `400` con `name` `INVALID_CHARACTERS`

#### Scenario: Duplicado sin distinguir mayúsculas ni espacios
- **GIVEN** el colegio ya tiene «Vegetariana»
- **WHEN** un `ADMIN` envía «vegetariana », «VEGETARIANA» o « Vegetariana»
- **THEN** recibe `409` con `error.code` `MEAL_TYPE_ALREADY_EXISTS` y no se crea otro

#### Scenario: Las tildes distinguen
- **GIVEN** el colegio ya tiene «Vegetariana»
- **WHEN** un `ADMIN` envía «Vegetaríana»
- **THEN** recibe `201` y el colegio tiene los dos

#### Scenario: Dos altas iguales a la vez
- **WHEN** dos peticiones del mismo colegio con «Halal» y «halal» llegan a la vez
- **THEN** una recibe `201`, la otra `409 MEAL_TYPE_ALREADY_EXISTS` y solo existe un tipo

#### Scenario: Mismo nombre en otro colegio
- **GIVEN** el colegio A tiene «Halal»
- **WHEN** un `ADMIN` del colegio B da de alta «Halal»
- **THEN** recibe `201`

#### Scenario: Un miembro no puede dar de alta
- **WHEN** un `MEMBER` envía `POST /api/meal-types`
- **THEN** recibe `403` con `error.code` `FORBIDDEN` y no se crea nada

#### Scenario: Sin sesión
- **WHEN** se envía `POST /api/meal-types` sin un access token válido
- **THEN** la respuesta es `401` y no se crea nada

### Requirement: Pantalla «Configuración»
`/configuracion` MUST ser una página solo para `ADMIN` (guarda `RequireRole`; un `MEMBER` que escribe la dirección llega a `/onboarding` sin pedir nada a la API) con la cabecera común de las páginas (sobretítulo, `h1` «Configuración» y una descripción) y organizada en secciones con encabezado propio, para poder añadir otras opciones del colegio después. La primera y única sección de esta historia es «Tipos de comida» (`h2`), con su listado y el formulario para añadir uno. La sección MUST pedir la lista una sola vez al abrirse (también con `StrictMode`) y mostrar:
- mientras carga, un indicador `role="status"`;
- si falla, un `role="alert"` con «Reintentar», que vuelve a pedirla;
- sin tipos, «Todavía no hay tipos de comida» y el formulario;
- con tipos, el total («N tipos de comida», con su plural) en la cabecera de la sección y la lista en el orden de la API, cada nombre como texto plano.

La lista MUST NOT ofrecer botones de editar, renombrar ni borrar. Si la API responde `403` (el usuario perdió el rol), la página MUST renovar la sesión y llevar a `/onboarding` con `replace`, como `/usuarios`.

#### Scenario: Administrador con tipos
- **GIVEN** un `ADMIN` cuyo colegio tiene «Halal» y «Vegetariana»
- **WHEN** abre `/configuracion`
- **THEN** ve el `h1` «Configuración», la sección «Tipos de comida» con «2 tipos de comida», la lista con «Halal» y «Vegetariana» y el formulario
- **AND** no hay botones de editar ni borrar

#### Scenario: Listado vacío
- **WHEN** un `ADMIN` de un colegio sin tipos abre `/configuracion`
- **THEN** ve «Todavía no hay tipos de comida» y el formulario para añadir el primero

#### Scenario: Error de carga
- **GIVEN** la API no responde
- **WHEN** un `ADMIN` abre `/configuracion`
- **THEN** ve el error con «Reintentar», y al pulsarlo con la API disponible ve la lista

#### Scenario: Un miembro no entra
- **WHEN** un `MEMBER` escribe `/configuracion` en la barra de direcciones
- **THEN** llega a `/onboarding` y no se pide `GET /api/meal-types`

#### Scenario: Rol perdido con la página abierta
- **GIVEN** un `ADMIN` en `/configuracion` al que otro administrador ha quitado el rol
- **WHEN** la API responde `403`
- **THEN** la sesión se renueva y llega a `/onboarding`

### Requirement: Añadir un tipo de comida desde la pantalla
El formulario de la sección MUST tener un campo «Nombre» con etiqueta visible y el botón «Añadir». Al enviar, MUST validar en el navegador con las mismas reglas que la API (recorriendo la misma tabla de casos que el backend): un nombre vacío o de solo espacios, de más de 100 caracteres tras limpiarlo o con caracteres de control muestra el error bajo el campo (`aria-invalid` y `aria-describedby`), le da el foco y no envía nada. Con el `201` MUST:
- añadir el tipo devuelto a la lista en su sitio según el orden de la API, sin volver a pedirla;
- actualizar el total;
- vaciar el campo y dejar el foco en él, para añadir otro;
- anunciar «Tipo de comida «X» añadido» (con el nombre devuelto, como texto plano) en un `role="status"`.

Un `409 MEAL_TYPE_ALREADY_EXISTS` MUST marcar el campo con «Ya existe un tipo de comida con ese nombre» y darle el foco; un `400` MUST marcar el campo con su error; cualquier otro fallo (red, `503`) MUST mostrar un aviso `role="alert"` en el formulario. En todos los casos de error se conserva lo escrito. Una doble pulsación de «Añadir» MUST enviar una sola petición (guarda síncrona) y el botón queda deshabilitado mientras se envía. Un `403` sigue el camino de la carga (renovar la sesión y `/onboarding`).

#### Scenario: Añadir el primero
- **GIVEN** un `ADMIN` en `/configuracion` sin tipos
- **WHEN** escribe «Vegetariana» y pulsa «Añadir»
- **THEN** «Vegetariana» aparece en la lista, el total dice «1 tipo de comida», el campo queda vacío con el foco y un `role="status"` dice «Tipo de comida «Vegetariana» añadido»

#### Scenario: Aparece en su sitio
- **GIVEN** la lista tiene «Halal» y «Vegetariana»
- **WHEN** el `ADMIN` añade «Sin gluten»
- **THEN** la lista queda «Halal», «Sin gluten» y «Vegetariana» sin una nueva petición `GET`

#### Scenario: Validación en el navegador
- **WHEN** el `ADMIN` pulsa «Añadir» con el campo vacío, con solo espacios o con 101 caracteres
- **THEN** ve el error bajo el campo, el campo recibe el foco y no se envía ninguna petición

#### Scenario: Duplicado
- **GIVEN** la lista tiene «Vegetariana»
- **WHEN** el `ADMIN` añade «vegetariana »
- **THEN** ve «Ya existe un tipo de comida con ese nombre» bajo el campo, con el foco en él y lo escrito conservado
- **AND** la lista no cambia

#### Scenario: Fallo al guardar
- **GIVEN** la API no responde
- **WHEN** el `ADMIN` añade «Halal»
- **THEN** ve un aviso de error en el formulario y el campo conserva «Halal»

#### Scenario: Doble pulsación
- **WHEN** el `ADMIN` pulsa «Añadir» dos veces seguidas con la primera petición aún pendiente
- **THEN** se envía una sola petición y el botón está deshabilitado mientras tanto

### Requirement: Los tipos de comida no cambian la ficha del alumno
Mientras ninguna historia enlace el catálogo con los alumnos, el campo «Tipo de comida» de la ficha del alumno (alta y edición) MUST seguir siendo el texto libre de hoy, y la API de alumnos MUST NOT validar `foodType` contra el catálogo.

#### Scenario: Ficha sin cambios
- **GIVEN** un colegio con tipos de comida en el catálogo
- **WHEN** se abre el alta o la edición de un alumno con comedor
- **THEN** «Tipo de comida» es un campo de texto libre y acepta un valor que no está en el catálogo

### Requirement: Accesibilidad, responsive e i18n de la configuración
La pantalla MUST pasar `axe` sin infracciones con la lista vacía, con tipos y con un error en el campo; todos sus textos MUST salir de i18n (`es` y `en` con las mismas claves); a 360 px y a 1280 px no MUST haber desplazamiento horizontal, también con un nombre de 100 caracteres sin espacios (se parte con `text-break`), y el botón «Añadir» MUST tener al menos 44 px de alto.

#### Scenario: Accesible
- **WHEN** se ejecuta `axe` sobre la pantalla en sus estados
- **THEN** no hay infracciones

#### Scenario: Nombre largo a 360 px
- **GIVEN** un tipo de 100 caracteres sin espacios
- **WHEN** se ve la pantalla a 360 px
- **THEN** el nombre se parte y no hay desplazamiento horizontal

### Requirement: Configuración de extremo a extremo
El E2E MUST cubrir con Cypress, contra el build servido con `vite preview` y un backend real:
- un administrador entra en «Configuración» desde la barra lateral, ve el vacío, añade «Vegetariana» y «Halal», las ve ordenadas y con el total, intenta «vegetariana » y ve el error de duplicado, y tras recargar la página la lista se conserva;
- llega también desde la tarjeta «Configuración» de `/onboarding`;
- un `MEMBER` del mismo colegio (tarea `createUser`) no ve la entrada ni la tarjeta, y al escribir `/configuracion` llega a `/onboarding`;
- la ausencia de desplazamiento horizontal a 360 y a 1280 px.

#### Scenario: Recorrido del administrador
- **WHEN** se ejecuta la spec de configuración
- **THEN** el administrador da de alta los tipos, ve el orden y el duplicado rechazado, y los tipos siguen tras recargar

#### Scenario: Recorrido del miembro
- **WHEN** se ejecuta la spec de configuración con un `MEMBER`
- **THEN** no ve «Configuración» y la ruta lo lleva a `/onboarding`

