# school-meal-types Specification

## Purpose
TBD - created by archiving change us-config-meals. Update Purpose after archive.
## Requirements
### Requirement: Consulta de los tipos de comida del colegio
`GET /api/meal-types` MUST devolver `200` con `{ success: true, data: { mealTypes: MealType[] } }`, donde cada `MealType` es `{ id, name, color, isDefault, createdAt }`. `color` es una clave de la paleta `SubjectColor`: `blue`, `indigo`, `purple`, `pink`, `red`, `orange`, `yellow`, `green`, `teal`, `cyan`, `brown` o `gray`. `isDefault` es `true` solo en el tipo predeterminado del colegio, si lo hay (US-CONFIG-MEALS_e). La lista MUST traer solo los tipos del colegio de la sesión (el colegio sale siempre del token).

Orden:
- MUST ser alfabético por `name` según las reglas del castellano: sin distinguir mayúsculas, con la «ñ» tras la «n» y las vocales con tilde junto a la suya.
- MUST darlo el backend, no la intercalación de la base de datos, para que sea el mismo en todos los entornos.
- A igual nombre según esas reglas, desempata el `id`.

Los dos roles (`ADMIN` y `MEMBER`) pueden consultarlos, porque los dos editan alumnos y eligen su tipo de comida (US-CONFIG-MEALS_c) y pasan lista (US-COMEDOR-19). Dar de alta un tipo, cambiar su color y marcar el predeterminado siguen siendo solo del `ADMIN`. Una petición sin sesión válida MUST recibir `401`. Un colegio sin tipos MUST recibir una lista vacía.

#### Scenario: Listado ordenado
- **GIVEN** un `ADMIN` cuyo colegio tiene «Vegetariana», «halal» y «Sin gluten»
- **WHEN** pide `GET /api/meal-types`
- **THEN** recibe `200` con «halal», «Sin gluten» y «Vegetariana», en ese orden

#### Scenario: Cada tipo con su color
- **GIVEN** un colegio con «Halal» azul y «Vegetariana» índigo
- **WHEN** un `ADMIN` pide la lista
- **THEN** cada `MealType` lleva su `color` (`blue` y `indigo`)

#### Scenario: El predeterminado
- **GIVEN** un colegio con «Normal» predeterminado y «Vegetariana»
- **WHEN** un `ADMIN` o un `MEMBER` pide la lista
- **THEN** «Normal» lleva `isDefault: true` y «Vegetariana» `isDefault: false`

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

#### Scenario: Un miembro también los consulta
- **GIVEN** un colegio con «Halal» y «Vegetariana»
- **WHEN** un `MEMBER` del colegio pide `GET /api/meal-types`
- **THEN** recibe `200` con «Halal» y «Vegetariana», con su color, en el mismo orden que un `ADMIN`

#### Scenario: Sin sesión
- **WHEN** se pide `GET /api/meal-types` sin un access token válido
- **THEN** la respuesta es `401`

### Requirement: Alta de un tipo de comida
`POST /api/meal-types` con `{ name }` MUST crear un tipo de comida en el colegio de la sesión y responder `201` con `{ success: true, data: { mealType: MealType } }`. Antes de validar y de guardar, el nombre MUST limpiarse: forma NFC, sin espacios en los extremos y con cada tramo de espacios del interior reducido a uno; lo guardado y lo devuelto es el nombre limpio. El nombre limpio MUST tener de 1 a 100 caracteres y ningún carácter de control; si no, la respuesta es `400 VALIDATION_ERROR` con `fields` para `name` (`REQUIRED` si está vacío o solo tiene espacios o falta, `INVALID_LENGTH` si supera 100 caracteres, `INVALID_CHARACTERS` si tiene caracteres de control) y no se crea nada. Se admiten letras con tilde, dígitos, signos de puntuación y paréntesis. Dentro de un colegio el nombre MUST ser único sin distinguir mayúsculas, sobre el nombre ya limpio y distinguiendo las tildes; un duplicado MUST responder `409 MEAL_TYPE_ALREADY_EXISTS` sin crear otro, también si dos altas iguales llegan a la vez (lo garantiza un índice único de la base de datos por colegio y nombre normalizado). El mismo nombre MAY existir en colegios distintos.

El cliente MUST NOT elegir el color (un `color` en el cuerpo se ignora): el servidor MUST asignar el primer color de la paleta, en su orden (`blue`, `indigo`, `purple`, `pink`, `red`, `orange`, `yellow`, `green`, `teal`, `cyan`, `brown`, `gray`), que no usa ningún otro tipo del colegio. El color MUST ser único por colegio (lo garantiza un índice único de la base de datos por colegio y color), así que un colegio tiene como mucho 12 tipos: con los 12 colores en uso, la respuesta MUST ser `409 MEAL_TYPE_LIMIT_REACHED` sin crear nada. Si dos altas simultáneas de nombres distintos eligen el mismo color, la que choca con el índice MUST reintentar con los colores actualizados (como mucho tantas veces como colores tiene la paleta) y recibir el siguiente libre, o `409 MEAL_TYPE_LIMIT_REACHED` si ya no queda ninguno. Un nombre duplicado MUST responder `409 MEAL_TYPE_ALREADY_EXISTS` aunque no queden colores. Colegios distintos MAY usar los mismos colores.

Solo un `ADMIN` puede dar de alta: un `MEMBER` MUST recibir `403 FORBIDDEN` y una petición sin sesión válida, `401`, sin modificar nada. El alta MUST registrarse en el log con el id, el nombre y el color del tipo, sin datos de alumnos; el rechazo por límite MUST registrarse como `MEAL_TYPE_CREATION_REJECTED` con el motivo `limit_reached`.

#### Scenario: Alta correcta
- **WHEN** un `ADMIN` de un colegio sin tipos envía `{ "name": "Vegetariana" }`
- **THEN** recibe `201` con un `MealType` de nombre «Vegetariana», color `blue`, un `id` y `createdAt`
- **AND** el tipo aparece en `GET /api/meal-types`

#### Scenario: Primer color libre
- **GIVEN** el colegio tiene «Halal» `blue` y «Sin gluten» `indigo`
- **WHEN** un `ADMIN` da de alta «Vegetariana»
- **THEN** recibe `201` con color `purple`

#### Scenario: Hueco en la paleta
- **GIVEN** el colegio tiene tipos con `blue` y `purple`, pero ninguno con `indigo`
- **WHEN** un `ADMIN` da de alta otro tipo
- **THEN** recibe `201` con color `indigo`

#### Scenario: El color del cuerpo se ignora
- **WHEN** un `ADMIN` de un colegio sin tipos envía `{ "name": "Halal", "color": "red" }`
- **THEN** recibe `201` con color `blue`

#### Scenario: Máximo de 12 tipos
- **GIVEN** el colegio ya tiene 12 tipos, uno por color
- **WHEN** un `ADMIN` da de alta «Kosher»
- **THEN** recibe `409` con `error.code` `MEAL_TYPE_LIMIT_REACHED` y no se crea nada

#### Scenario: Dos altas a la vez con un color libre
- **GIVEN** el colegio tiene 10 tipos (quedan `brown` y `gray`)
- **WHEN** llegan a la vez las altas de «Kosher» y «Halal»
- **THEN** las dos reciben `201`, una con `brown` y otra con `gray`

#### Scenario: Dos altas a la vez con el último color
- **GIVEN** el colegio tiene 11 tipos (solo queda `gray`)
- **WHEN** llegan a la vez las altas de «Kosher» y «Halal»
- **THEN** una recibe `201` con `gray` y la otra `409 MEAL_TYPE_LIMIT_REACHED`, y el colegio queda con 12 tipos

#### Scenario: Mismos colores en otro colegio
- **GIVEN** el colegio A tiene «Halal» `blue`
- **WHEN** un `ADMIN` del colegio B sin tipos da de alta «Vegetariana»
- **THEN** recibe `201` con color `blue`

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

#### Scenario: Duplicado con los 12 colores en uso
- **GIVEN** el colegio tiene 12 tipos, entre ellos «Vegetariana»
- **WHEN** un `ADMIN` envía «vegetariana»
- **THEN** recibe `409` con `error.code` `MEAL_TYPE_ALREADY_EXISTS`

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
`/configuracion` MUST ser una página solo para `ADMIN`: la guarda `RequireRole`, y un `MEMBER` que escribe la dirección llega a `/onboarding` sin pedir nada a la API. Lleva la cabecera común de las páginas (sobretítulo, `h1` «Configuración» y una descripción) y se organiza en secciones con encabezado propio, para poder añadir otras opciones del colegio después. La primera y única sección es «Tipos de comida» (`h2`), con su listado y el formulario para añadir uno. La sección MUST pedir la lista una sola vez al abrirse (también con `StrictMode`) y mostrar:
- mientras carga, un indicador `role="status"`;
- si falla, un `role="alert"` con «Reintentar», que vuelve a pedirla;
- sin tipos, «Todavía no hay tipos de comida» y el formulario;
- con tipos, el total («N tipos de comida», con su plural) en la cabecera de la sección y la lista en el orden de la API.

Cada fila de la lista MUST mostrar:
- el nombre como texto plano;
- una muestra de su color (decorativa) y el nombre del color como texto («Azul»), de modo que el color nunca es la única pista;
- si es el predeterminado, la etiqueta «Predeterminado» como texto;
- un botón «Cambiar color», cuyo nombre accesible incluye el del tipo («Cambiar color de Vegetariana»);
- el botón del predeterminado (ver «Marcar el predeterminado desde la pantalla»).

La lista MUST NOT ofrecer botones de editar el nombre, renombrar ni borrar. Si la API responde `403` (el usuario perdió el rol), la página MUST renovar la sesión y llevar a `/onboarding` con `replace`, como `/usuarios`.

#### Scenario: Administrador con tipos
- **GIVEN** un `ADMIN` cuyo colegio tiene «Halal» `blue` y «Vegetariana» `indigo`, con «Halal» predeterminado
- **WHEN** abre `/configuracion`
- **THEN** ve el `h1` «Configuración», la sección «Tipos de comida» con «2 tipos de comida», la lista con «Halal» (muestra azul, «Azul» y «Predeterminado») y «Vegetariana» (muestra índigo e «Índigo»), y el formulario
- **AND** cada fila tiene su botón «Cambiar color» y su botón del predeterminado, y no hay botones de editar el nombre ni de borrar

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
- añadir el tipo devuelto, con su color, a la lista en su sitio según el orden de la API, sin volver a pedirla;
- actualizar el total;
- vaciar el campo y dejar el foco en él, para añadir otro;
- anunciar «Tipo de comida «X» añadido» (con el nombre devuelto, como texto plano) en un `role="status"`.

Un `409 MEAL_TYPE_ALREADY_EXISTS` MUST marcar el campo con «Ya existe un tipo de comida con ese nombre» y darle el foco; un `400` MUST marcar el campo con su error; cualquier otro fallo (red, `503`) MUST mostrar un aviso `role="alert"` en el formulario. En todos los casos de error se conserva lo escrito. Una doble pulsación de «Añadir» MUST enviar una sola petición (guarda síncrona) y el botón queda deshabilitado mientras se envía. Un `403` sigue el camino de la carga (renovar la sesión y `/onboarding`).

Con 12 tipos en la lista, el campo y el botón «Añadir» MUST estar deshabilitados y, junto al formulario (enlazado con `aria-describedby`), MUST mostrarse «Has llegado al máximo de 12 tipos de comida, uno por color». Un `409 MEAL_TYPE_LIMIT_REACHED` (otro administrador completó los 12 con la página abierta) MUST mostrar ese mismo aviso como `role="alert"`, conservar lo escrito y volver a pedir la lista, que deja el formulario deshabilitado.

#### Scenario: Añadir el primero
- **GIVEN** un `ADMIN` en `/configuracion` sin tipos
- **WHEN** escribe «Vegetariana» y pulsa «Añadir»
- **THEN** «Vegetariana» aparece en la lista con su color («Azul»), el total dice «1 tipo de comida», el campo queda vacío con el foco y un `role="status"` dice «Tipo de comida «Vegetariana» añadido»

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

#### Scenario: Formulario deshabilitado con 12 tipos
- **GIVEN** el colegio tiene 12 tipos
- **WHEN** el `ADMIN` abre `/configuracion`
- **THEN** el campo «Nombre» y el botón «Añadir» están deshabilitados y ve «Has llegado al máximo de 12 tipos de comida, uno por color»

#### Scenario: Se alcanza el máximo al añadir el duodécimo
- **GIVEN** la lista tiene 11 tipos
- **WHEN** el `ADMIN` añade «Kosher»
- **THEN** «Kosher» aparece con el último color libre y el formulario queda deshabilitado con el aviso del máximo

#### Scenario: Otro administrador completó los 12
- **GIVEN** la lista muestra 11 tipos, pero otro administrador ya ha añadido el duodécimo
- **WHEN** el `ADMIN` añade «Kosher» y la API responde `409 MEAL_TYPE_LIMIT_REACHED`
- **THEN** ve el aviso del máximo como alerta, el campo conserva «Kosher», la lista se vuelve a pedir y muestra los 12 tipos, y el formulario queda deshabilitado

### Requirement: Accesibilidad, responsive e i18n de la configuración
La pantalla MUST pasar `axe` sin infracciones con la lista vacía, con tipos, con un error en el campo, con el formulario deshabilitado por el máximo y con el modal «Cambiar color» abierto (también con colores en uso deshabilitados y con un error); todos sus textos MUST salir de i18n (`es` y `en` con las mismas claves; los nombres de los colores reutilizan los de las asignaturas); a 360 px y a 1280 px no MUST haber desplazamiento horizontal, también con un nombre de 100 caracteres sin espacios (se parte con `text-break`) y con el modal abierto, y los botones «Añadir» y «Cambiar color» y las opciones de color MUST tener al menos 44 px de alto. El texto sobre cada color MUST cumplir el contraste AA (4,5:1) con los 12 colores, con los mismos estilos de la paleta que las asignaturas.

#### Scenario: Accesible
- **WHEN** se ejecuta `axe` sobre la pantalla en sus estados, también con el modal abierto
- **THEN** no hay infracciones

#### Scenario: Nombre largo a 360 px
- **GIVEN** un tipo de 100 caracteres sin espacios
- **WHEN** se ve la pantalla a 360 px, con la lista y con su modal «Cambiar color» abierto
- **THEN** el nombre se parte y no hay desplazamiento horizontal

### Requirement: Configuración de extremo a extremo
El E2E MUST cubrir con Cypress, contra el build servido con `vite preview` y un backend real:
- un administrador entra en «Configuración» desde la barra lateral, ve el vacío, añade «Vegetariana» y «Halal», las ve ordenadas, con el total y con sus colores por defecto (`blue` para la primera y `indigo` para la segunda), intenta «vegetariana » y ve el error de duplicado, y tras recargar la página la lista se conserva;
- el administrador cambia el color de «Halal» desde «Cambiar color», ve en el modal deshabilitado el color de «Vegetariana» con «En uso: Vegetariana», guarda otro color libre y, tras recargar, «Halal» conserva el nuevo;
- llega también desde la tarjeta «Configuración» de `/onboarding`;
- un `MEMBER` del mismo colegio (tarea `createUser`) no ve la entrada ni la tarjeta, y al escribir `/configuracion` llega a `/onboarding`;
- la ausencia de desplazamiento horizontal a 360 y a 1280 px.

#### Scenario: Recorrido del administrador
- **WHEN** se ejecuta la spec de configuración
- **THEN** el administrador da de alta los tipos, ve el orden, los colores por defecto y el duplicado rechazado, y los tipos siguen tras recargar

#### Scenario: Cambio de color de extremo a extremo
- **WHEN** se ejecuta la spec de configuración
- **THEN** el administrador cambia el color de un tipo sin poder elegir el de otro, y el cambio se conserva tras recargar

#### Scenario: Recorrido del miembro
- **WHEN** se ejecuta la spec de configuración con un `MEMBER`
- **THEN** no ve «Configuración» y la ruta lo lleva a `/onboarding`

### Requirement: Cambiar el color de un tipo de comida
`PATCH /api/meal-types/{id}` con `{ color?, isDefault? }` MUST cambiar el tipo de comida `id` del colegio de la sesión y responder `200` con `{ success: true, data: { mealType: MealType } }`, el tipo tal como quedó guardado. Este requisito trata `color`; `isDefault` lo trata «Tipo de comida predeterminado».

Validación del cuerpo (errores `400 VALIDATION_ERROR` sin cambiar nada):
- El cuerpo MUST llevar al menos uno de los dos campos. Si no lleva ninguno (un `color` `null` cuenta como ausente), el error va en `fields` con `color` `REQUIRED`.
- Si lleva `color`, MUST ser una clave de la paleta `SubjectColor`; si no es una cadena de la paleta, el error es `INVALID_FORMAT`.
- Son los códigos genéricos de `FieldErrorCode`, como el color de una asignatura.
- Si un campo falla, no cambia ninguno de los dos.
- Los demás campos del cuerpo (por ejemplo `name`) se ignoran.

Un `id` que no es un UUID, que no existe o que es de otro colegio MUST responder `404 NOT_FOUND`, igual en los tres casos, sin cambiar nada. Si otro tipo del mismo colegio ya usa ese color, la respuesta MUST ser `409 MEAL_TYPE_COLOR_IN_USE` y no cambia nada, también si dos cambios al mismo color llegan a la vez (lo garantiza el índice único por colegio y color). Guardar el color que el tipo ya tiene MUST responder `200` sin error (idempotente). El cambio MUST NOT tocar el nombre ni otros tipos.

Solo un `ADMIN` puede cambiarlo: un `MEMBER` MUST recibir `403 FORBIDDEN` y una petición sin sesión válida, `401`, sin modificar nada. Un cambio de color MUST registrarse en el log como `MEAL_TYPE_COLOR_CHANGED`, con el colegio, quien actúa, el id del tipo y los colores anterior y nuevo, sin datos de alumnos. El rechazo por color en uso se registra como `MEAL_TYPE_COLOR_CHANGE_REJECTED`, con el motivo `color_in_use`.

El color es un dato del tipo, no de cada alumno ni de cada asistencia: cualquier pantalla que lo pinte MUST leerlo del tipo, de modo que un cambio se ve también en los días pasados.

#### Scenario: Cambio correcto
- **GIVEN** el colegio tiene «Vegetariana» `green` y ningún tipo `orange`
- **WHEN** un `ADMIN` envía `PATCH /api/meal-types/{id de Vegetariana}` con `{ "color": "orange" }`
- **THEN** recibe `200` con «Vegetariana» y color `orange`
- **AND** `GET /api/meal-types` devuelve «Vegetariana» con `orange`

#### Scenario: El mismo color que ya tiene
- **GIVEN** «Vegetariana» es `green`
- **WHEN** un `ADMIN` envía `{ "color": "green" }` para «Vegetariana»
- **THEN** recibe `200` con color `green`

#### Scenario: Color en uso por otro tipo
- **GIVEN** «Sin gluten» es `orange` y «Vegetariana» es `green`
- **WHEN** un `ADMIN` envía `{ "color": "orange" }` para «Vegetariana»
- **THEN** recibe `409` con `error.code` `MEAL_TYPE_COLOR_IN_USE` y «Vegetariana» sigue `green`

#### Scenario: Dos cambios al mismo color a la vez
- **GIVEN** ningún tipo es `orange`
- **WHEN** llegan a la vez el cambio de «Halal» y el de «Vegetariana» a `orange`
- **THEN** uno recibe `200`, el otro `409 MEAL_TYPE_COLOR_IN_USE` y solo un tipo queda `orange`

#### Scenario: Color fuera de la paleta o cuerpo vacío
- **WHEN** un `ADMIN` envía `{ "color": "magenta" }`, `{ "color": 3 }` o `{}`
- **THEN** recibe `400 VALIDATION_ERROR` con el error en `color` (`INVALID_FORMAT` o `REQUIRED`) y no cambia nada

#### Scenario: Tipo de otro colegio o inexistente
- **WHEN** un `ADMIN` del colegio A envía el cambio para un tipo del colegio B, para un UUID que no existe o para un `id` que no es un UUID
- **THEN** recibe `404 NOT_FOUND` y el tipo del colegio B no cambia

#### Scenario: El nombre no cambia
- **WHEN** un `ADMIN` envía `{ "color": "orange", "name": "Otra" }` para «Vegetariana»
- **THEN** recibe `200` con «Vegetariana» `orange`: el nombre se ignora y no cambia

#### Scenario: Un miembro no puede cambiarlo
- **WHEN** un `MEMBER` envía `PATCH /api/meal-types/{id}`
- **THEN** recibe `403` con `error.code` `FORBIDDEN` y no cambia nada

#### Scenario: Sin sesión
- **WHEN** se envía `PATCH /api/meal-types/{id}` sin un access token válido
- **THEN** la respuesta es `401` y no cambia nada

#### Scenario: Registro del cambio
- **WHEN** un `ADMIN` cambia «Vegetariana» de `green` a `orange`
- **THEN** el log registra `MEAL_TYPE_COLOR_CHANGED` con el id del tipo, `green` y `orange`, sin datos de alumnos

### Requirement: Cambiar el color desde la pantalla
El botón «Cambiar color» de una fila MUST abrir un modal titulado «Color de {tipo}» con un grupo de opciones (`fieldset` con `legend`) de los 12 colores de la paleta, en su orden, cada una con su muestra decorativa y su nombre escrito. El color actual del tipo MUST aparecer seleccionado. Los colores que usa otro tipo del colegio (según la lista cargada) MUST aparecer deshabilitados con el texto «En uso: {tipo}» enlazado a la opción; si todos los demás están en uso, MUST mostrarse además «No quedan colores libres: todos los colores están en uso por otros tipos de comida». El modal MUST atrapar el foco, ponerlo al abrirse en la opción seleccionada, cerrarse con «Cancelar», con la cruz o con Escape sin enviar nada ni cambiar el color, y devolver al cerrarse el foco al botón «Cambiar color» de esa fila.

Al pulsar «Guardar» MUST enviar `PATCH /api/meal-types/{id}` con el color elegido (con guarda síncrona contra la doble pulsación y el botón deshabilitado mientras se envía) y, con el `200`:
- cerrar el modal y actualizar la fila con el color devuelto, sin volver a pedir la lista;
- anunciar «Color de «{tipo}» cambiado a {color}» en un `role="status"`;
- devolver el foco al botón «Cambiar color» de la fila.

Si el color elegido es el que ya tenía, «Guardar» MUST cerrar el modal sin enviar nada. Un `409 MEAL_TYPE_COLOR_IN_USE` MUST mostrar en el modal «Ese color ya lo usa otro tipo de comida; elige otro» (`role="alert"`), volver a pedir la lista y actualizar los colores en uso del modal, que sigue abierto. Un `404` MUST mostrar «Este tipo de comida ya no existe» y volver a pedir la lista. Cualquier otro fallo (red, `503`) MUST mostrar un `role="alert"` en el modal, que sigue abierto con el color elegido seleccionado para reintentar, y el tipo conserva su color anterior. Un `403` sigue el camino de la carga (renovar la sesión y `/onboarding`).

#### Scenario: Cambiar a un color libre
- **GIVEN** «Vegetariana» es `green` y ningún tipo es `orange`
- **WHEN** el `ADMIN` pulsa «Cambiar color de Vegetariana», elige «Naranja» y pulsa «Guardar»
- **THEN** el modal se cierra, la fila muestra la muestra naranja y «Naranja», un `role="status"` dice «Color de «Vegetariana» cambiado a Naranja» y el foco vuelve al botón «Cambiar color de Vegetariana»

#### Scenario: Colores en uso deshabilitados
- **GIVEN** «Sin gluten» es `orange` y «Vegetariana» es `green`
- **WHEN** el `ADMIN` abre «Cambiar color de Vegetariana»
- **THEN** «Naranja» está deshabilitado con «En uso: Sin gluten», «Verde» está seleccionado y no está deshabilitado

#### Scenario: Sin colores libres
- **GIVEN** el colegio tiene 12 tipos
- **WHEN** el `ADMIN` abre «Cambiar color» de cualquiera
- **THEN** solo su color actual está habilitado y seleccionado, los otros 11 están deshabilitados con su «En uso: …» y ve «No quedan colores libres: todos los colores están en uso por otros tipos de comida»

#### Scenario: Cancelar
- **GIVEN** el `ADMIN` ha abierto «Cambiar color de Vegetariana» y elegido otro color
- **WHEN** pulsa «Cancelar», la cruz o Escape
- **THEN** el modal se cierra sin enviar ninguna petición, «Vegetariana» conserva su color y el foco vuelve a su botón «Cambiar color»

#### Scenario: Guardar sin cambiar
- **WHEN** el `ADMIN` abre «Cambiar color de Vegetariana» y pulsa «Guardar» sin elegir otro color
- **THEN** el modal se cierra sin enviar ninguna petición

#### Scenario: Otro administrador cogió el color
- **GIVEN** el modal de «Vegetariana» muestra «Naranja» libre, pero otro administrador acaba de poner «Sin gluten» en naranja
- **WHEN** el `ADMIN` elige «Naranja» y pulsa «Guardar», y la API responde `409 MEAL_TYPE_COLOR_IN_USE`
- **THEN** el modal sigue abierto con «Ese color ya lo usa otro tipo de comida; elige otro», la lista se vuelve a pedir y «Naranja» pasa a estar deshabilitado con «En uso: Sin gluten»

#### Scenario: Fallo al guardar
- **GIVEN** la API no responde
- **WHEN** el `ADMIN` elige «Naranja» para «Vegetariana» y pulsa «Guardar»
- **THEN** ve un aviso de error en el modal, «Naranja» sigue seleccionado y la fila de «Vegetariana» conserva su color anterior

#### Scenario: Doble pulsación de «Guardar»
- **WHEN** el `ADMIN` pulsa «Guardar» dos veces con la primera petición aún pendiente
- **THEN** se envía una sola petición y el botón está deshabilitado mientras tanto

### Requirement: Color de los tipos de comida que ya existen
Al aplicar la migración que añade el color, cada tipo de comida existente MUST recibir un color con la regla del alta, recorriendo los tipos de cada colegio por orden alfabético en castellano (sin distinguir mayúsculas, con la «ñ» tras la «n»; a igual nombre, el `id`): el primero recibe `blue`, el segundo `indigo` y así en el orden de la paleta. Ningún tipo MUST quedar sin color ni compartir color con otro de su colegio. Si algún colegio tiene más de 12 tipos, la migración MUST fallar sin cambiar nada (se cancela entera) con un mensaje que indica el colegio, para resolverlo a mano antes de desplegar.

#### Scenario: Colores por orden alfabético
- **GIVEN** un colegio con «Vegetariana», «halal» y «Sin gluten» antes de la migración
- **WHEN** se aplica la migración
- **THEN** «halal» es `blue`, «Sin gluten» es `indigo` y «Vegetariana» es `purple`

#### Scenario: Cada colegio empieza la paleta
- **GIVEN** el colegio A con «Halal» y el colegio B con «Vegetariana» antes de la migración
- **WHEN** se aplica la migración
- **THEN** los dos tipos son `blue`

#### Scenario: Colegio con más de 12 tipos
- **GIVEN** un colegio con 13 tipos antes de la migración
- **WHEN** se aplica la migración
- **THEN** falla con un mensaje que indica el colegio y la tabla queda como estaba

### Requirement: Tipo de comida predeterminado
Un colegio MUST tener como mucho un tipo de comida predeterminado (US-CONFIG-MEALS_e). Lo garantiza un índice único parcial de `meal_types` por `school_id` donde `is_default` es cierto. Un tipo nuevo (`POST /api/meal-types`) MUST crearse con `isDefault: false`; un `isDefault` en el cuerpo del alta se ignora.

`PATCH /api/meal-types/{id}` con `isDefault`:
- Con `isDefault: true`, el tipo pasa a ser el predeterminado y el que lo era deja de serlo, en una sola transacción. Dos peticiones simultáneas para tipos distintos MUST dejar uno solo, el de la que confirma la última, y las dos responden `200`.
- Con `isDefault: false`, el tipo deja de serlo y el colegio puede quedarse sin predeterminado.
- Las dos operaciones son idempotentes.
- `isDefault` MUST ser un booleano. Si es `null` o de otro tipo, la respuesta es `400 VALIDATION_ERROR` con `isDefault` `INVALID_FORMAT`.
- `color` e `isDefault` pueden venir juntos y se aplican en la misma transacción. Si el color está en uso, la respuesta es `409 MEAL_TYPE_COLOR_IN_USE` y no cambia ninguno de los dos.
- El `id`, los permisos y la sesión siguen las reglas de «Cambiar el color de un tipo de comida».

Cambiar el predeterminado MUST NOT cambiar el tipo de ningún alumno: solo afecta a lo que proponen el formulario del alumno y la pantalla de pasar lista. Un cambio que modifica el predeterminado MUST registrarse en el log como `MEAL_TYPE_DEFAULT_CHANGED`, con el colegio, quien actúa, el id del tipo, `is_default` y, si otro tipo dejó de serlo, su id (`previous_default_id`), sin datos de alumnos.

#### Scenario: Marcar el predeterminado
- **GIVEN** un colegio con «Normal» y «Vegetariana», sin predeterminado
- **WHEN** un `ADMIN` envía `PATCH /api/meal-types/{id de Normal}` con `{ "isDefault": true }`
- **THEN** recibe `200` con «Normal» `isDefault: true`, y `GET /api/meal-types` lo confirma

#### Scenario: Cambiar el predeterminado
- **GIVEN** «Normal» es el predeterminado
- **WHEN** un `ADMIN` envía `{ "isDefault": true }` para «Vegetariana»
- **THEN** recibe `200` con «Vegetariana» `isDefault: true`, y «Normal» queda con `isDefault: false`

#### Scenario: Quitar el predeterminado
- **GIVEN** «Normal» es el predeterminado
- **WHEN** un `ADMIN` envía `{ "isDefault": false }` para «Normal»
- **THEN** recibe `200` con `isDefault: false` y ningún tipo del colegio es el predeterminado

#### Scenario: Dos cambios a la vez
- **WHEN** llegan a la vez `{ "isDefault": true }` para «Normal» y para «Vegetariana»
- **THEN** las dos reciben `200` y solo uno de los dos queda predeterminado

#### Scenario: Valor no booleano
- **WHEN** un `ADMIN` envía `{ "isDefault": "yes" }` o `{ "isDefault": null }`
- **THEN** recibe `400 VALIDATION_ERROR` con `isDefault` `INVALID_FORMAT` y no cambia nada

#### Scenario: Color en uso junto al predeterminado
- **GIVEN** «Sin gluten» es `orange`
- **WHEN** un `ADMIN` envía `{ "color": "orange", "isDefault": true }` para «Vegetariana»
- **THEN** recibe `409 MEAL_TYPE_COLOR_IN_USE` y «Vegetariana» no pasa a ser el predeterminado

#### Scenario: Otro colegio no cambia
- **GIVEN** el colegio B tiene «Halal» predeterminado
- **WHEN** un `ADMIN` del colegio A marca su «Normal»
- **THEN** «Halal» de B sigue predeterminado, y el mismo `PATCH` con el `id` de «Halal» de B responde `404`

#### Scenario: Un miembro no puede marcarlo
- **WHEN** un `MEMBER` envía `{ "isDefault": true }`
- **THEN** recibe `403 FORBIDDEN` y no cambia nada

#### Scenario: Los alumnos no cambian
- **GIVEN** un alumno con «Normal» y otro sin tipo
- **WHEN** «Vegetariana» pasa a ser el predeterminado
- **THEN** los dos alumnos conservan su tipo («Normal» y ninguno)

#### Scenario: Alta de un tipo
- **WHEN** un `ADMIN` da de alta «Kosher» con `{ "name": "Kosher", "isDefault": true }`
- **THEN** recibe `201` con `isDefault: false`

#### Scenario: Registro del cambio
- **GIVEN** «Normal» es el predeterminado
- **WHEN** un `ADMIN` marca «Vegetariana»
- **THEN** el log registra `MEAL_TYPE_DEFAULT_CHANGED` con el id de «Vegetariana», `is_default: true` y el id de «Normal» como `previous_default_id`, sin datos de alumnos

### Requirement: Marcar el predeterminado desde la pantalla
Cada fila de «Tipos de comida» en `/configuracion` MUST tener un botón del predeterminado:
- «Marcar como predeterminado» si el tipo no lo es, con el nombre accesible «Marcar {nombre} como predeterminado»;
- «Quitar predeterminado» si lo es, con el nombre accesible «Quitar {nombre} como predeterminado».

Al pulsarlo:
- MUST enviar `PATCH /api/meal-types/{id}` con `{ isDefault: true }` o `{ isDefault: false }`.
- Mientras se envía, el botón MUST estar deshabilitado, con una guarda síncrona contra la doble pulsación.
- Con el `200`, la lista MUST reflejar el resultado sin volver a pedirla: el tipo marcado muestra «Predeterminado» y el anterior deja de mostrarlo.
- MUST anunciarse ««{nombre}» es ahora el tipo de comida predeterminado» o ««{nombre}» ya no es el tipo de comida predeterminado» en un `role="status"`.
- El foco MUST quedarse en el botón de la misma fila, que cambia de texto.

Un `404` MUST mostrar un `role="alert"` y volver a pedir la lista. Un `403` sigue el camino de la carga (renovar la sesión y `/onboarding`). Cualquier otro fallo MUST mostrar un `role="alert"` «No se pudo cambiar el tipo de comida predeterminado. Inténtalo de nuevo» y no cambiar la lista. El botón MUST medir al menos 44 px de alto, y a 360 px las acciones de la fila MUST pasar a la línea siguiente sin desplazamiento horizontal. La pantalla con un predeterminado MUST pasar `axe` sin infracciones, y todos los textos MUST salir de i18n (`es` y `en` con las mismas claves).

#### Scenario: Marcar
- **GIVEN** un `ADMIN` en `/configuracion` con «Normal» y «Vegetariana», sin predeterminado
- **WHEN** pulsa «Marcar Normal como predeterminado»
- **THEN** se envía `{ "isDefault": true }`, la fila de «Normal» muestra «Predeterminado» y «Quitar predeterminado», y un `role="status"` lo anuncia

#### Scenario: Cambiar a otro
- **GIVEN** «Normal» es el predeterminado
- **WHEN** el `ADMIN` marca «Vegetariana»
- **THEN** «Vegetariana» muestra «Predeterminado» y «Normal» deja de mostrarlo, sin una nueva petición `GET`

#### Scenario: Quitar
- **GIVEN** «Normal» es el predeterminado
- **WHEN** el `ADMIN` pulsa «Quitar Normal como predeterminado»
- **THEN** se envía `{ "isDefault": false }` y ninguna fila muestra «Predeterminado»

#### Scenario: Fallo
- **GIVEN** la API no responde
- **WHEN** el `ADMIN` marca «Normal»
- **THEN** ve el aviso de error, la lista no cambia y el botón vuelve a estar disponible

#### Scenario: Doble pulsación
- **WHEN** el `ADMIN` pulsa dos veces seguidas el botón con la primera petición pendiente
- **THEN** se envía una sola petición

### Requirement: Predeterminado de extremo a extremo
El E2E de configuración MUST cubrir con Cypress, contra el build servido con `vite preview` y un backend real:
- un administrador marca «Vegetariana» como predeterminado, ve «Predeterminado» en su fila y, tras recargar, sigue marcado;
- después marca «Halal», y «Vegetariana» deja de serlo;
- lo quita, y ninguna fila lo muestra.

#### Scenario: Recorrido del predeterminado
- **WHEN** se ejecuta la spec de configuración
- **THEN** el administrador marca, cambia y quita el predeterminado, y el estado se conserva tras recargar

