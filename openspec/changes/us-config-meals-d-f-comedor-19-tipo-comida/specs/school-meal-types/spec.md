## MODIFIED Requirements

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

## ADDED Requirements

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
