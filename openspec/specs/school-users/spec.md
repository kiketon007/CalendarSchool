# school-users Specification

## Purpose
Define la lista de usuarios de un colegio para sus administradores y su gestión: el contrato de `GET /api/users`, sus campos, los estados incluidos, el orden y el aislamiento por colegio, y la página `/usuarios` con su enlace en la navegación (US02_b1); y el cambio de rol, la baja y la reactivación, con la regla de que el colegio conserve siempre un administrador activo, también con peticiones simultáneas, la baja propia prohibida, la idempotencia, el `404` uniforme y las acciones de la página con su confirmación (US02_b2).
## Requirements
### Requirement: Listado de usuarios con GET /api/users
`GET /api/users` MUST ser un endpoint protegido reservado al rol `ADMIN`. MUST responder `200` con `success: true` y en `data` un array con los usuarios del colegio de la identidad cuyo estado sea `ACTIVE` o `SUSPENDED`, cada uno con exactamente `id`, `firstName`, `lastName`, `email`, `role`, `status`, `createdAt` (fecha y hora ISO 8601) `passwordResetPending` (booleano: `true` si el usuario tiene un restablecimiento de contraseña sin usar, sin revocar y sin caducar en el instante de la petición) y `defaultClass` (su clase por defecto como `{ id, name, courseName }`, con el nombre actual de la clase y de su curso, o `null`). Los usuarios `DELETED` MUST NOT aparecer. La lista MUST ordenarse por `lastName`, después `firstName` y después `email`. No hay paginación. La respuesta MUST llevar `Cache-Control: no-store` y MUST NOT contener el hash de la contraseña, datos de consentimiento ni ningún dato del enlace de restablecimiento (id, token o hash).

#### Scenario: Administrador con usuarios en su colegio
- **GIVEN** un colegio con un `ADMIN` y un `MEMBER` activos y un `MEMBER` `SUSPENDED`
- **WHEN** el `ADMIN` llama a `GET /api/users`
- **THEN** la respuesta es `200` con los tres usuarios, cada uno con `id`, `firstName`, `lastName`, `email`, `role`, `status`, `createdAt`, `passwordResetPending` y `defaultClass`, y nada más

#### Scenario: Restablecimiento pendiente
- **GIVEN** un `MEMBER` con un restablecimiento pendiente, otro con uno caducado y otro con uno usado
- **WHEN** el `ADMIN` llama a `GET /api/users`
- **THEN** solo el primero tiene `passwordResetPending` igual a `true`

#### Scenario: Usuarios eliminados
- **GIVEN** un colegio con un usuario en estado `DELETED`
- **WHEN** el `ADMIN` llama a `GET /api/users`
- **THEN** ese usuario no aparece en la respuesta

#### Scenario: Orden
- **GIVEN** los usuarios «Pérez Ruiz, Ana», «García López, Luis» y «García López, Ana»
- **WHEN** el `ADMIN` llama a `GET /api/users`
- **THEN** aparecen en el orden «García López, Ana», «García López, Luis» y «Pérez Ruiz, Ana»

#### Scenario: Sin caché
- **WHEN** el `ADMIN` llama a `GET /api/users`
- **THEN** la respuesta lleva `Cache-Control: no-store`

#### Scenario: Clase por defecto en el listado
- **GIVEN** un `MEMBER` con la clase «A» del curso «1º Primaria» por defecto y otro sin clase por defecto
- **WHEN** el `ADMIN` llama a `GET /api/users`
- **THEN** el primero lleva `defaultClass` con el `id` de la clase, `name` «A» y `courseName` «1º Primaria», y el segundo `defaultClass: null`

#### Scenario: Clase renombrada
- **GIVEN** un `MEMBER` con la clase «A» por defecto
- **WHEN** la clase pasa a llamarse «B» y el `ADMIN` llama a `GET /api/users`
- **THEN** su `defaultClass` conserva el `id` y lleva `name` «B»

### Requirement: Solo los usuarios del propio colegio
`GET /api/users` MUST devolver solo los usuarios del colegio de la identidad de la petición, aunque existan otros colegios con usuarios.

#### Scenario: Dos colegios
- **GIVEN** dos colegios, cada uno con su administrador y un miembro
- **WHEN** el administrador del primero llama a `GET /api/users`
- **THEN** la respuesta solo contiene los dos usuarios del primer colegio

### Requirement: Página de usuarios
La página `/usuarios` MUST colgar del layout de las páginas autenticadas y de la guarda de rol `ADMIN`. MUST mostrar una tabla con nombre, apellidos, email, rol, estado, clase por defecto y fecha de alta de cada usuario, con el rol y el estado traducidos, la clase por defecto como «curso · clase» («1º Primaria · A», el formato del informe del comedor) o «Sin clase por defecto», y la fecha formateada con el idioma activo. Mientras carga MUST mostrar un indicador con `role="status"`. Si la petición falla con `503`, por la red o con cualquier respuesta inesperada, MUST mostrar «No se ha podido cargar la lista de usuarios» con `role="alert"` y un botón «Reintentar» que repite la petición. Si la API responde `403 FORBIDDEN`, la página MUST renovar la sesión y navegar a `/onboarding` reemplazando la entrada del historial, sin mensaje. Todos los textos MUST venir de i18n. El servicio que llama al endpoint MUST interpretar la respuesta por su código y MUST NOT lanzar excepciones.

#### Scenario: Administrador abre la página
- **GIVEN** un `ADMIN` con sesión iniciada
- **WHEN** abre `/usuarios` y la API responde `200`
- **THEN** ve la tabla con los usuarios de su colegio, con su rol y su estado traducidos, su clase por defecto y la fecha de alta

#### Scenario: Cargando
- **WHEN** se abre `/usuarios` y la API aún no ha respondido
- **THEN** se muestra un indicador con `role="status"`

#### Scenario: Servicio no disponible y reintento
- **GIVEN** que la API responde `503` a la primera petición
- **WHEN** el administrador abre `/usuarios`
- **THEN** ve «No se ha podido cargar la lista de usuarios» con `role="alert"` y el botón «Reintentar»
- **AND** al pulsarlo, si la API responde `200`, ve la tabla

#### Scenario: Rol perdido con la página abierta
- **GIVEN** un usuario cuya sesión en memoria dice `ADMIN` pero cuyo rol ya es `MEMBER`
- **WHEN** abre `/usuarios` y la API responde `403 FORBIDDEN`
- **THEN** se renueva la sesión y llega a `/onboarding`

#### Scenario: Columna de la clase por defecto
- **GIVEN** un `MEMBER` con la clase «A» de «1º Primaria» por defecto y otro sin clase
- **WHEN** el `ADMIN` abre `/usuarios`
- **THEN** la fila del primero dice «1º Primaria · A» y la del segundo «Sin clase por defecto»

### Requirement: Acceso a la página de usuarios desde la navegación
La navegación de las páginas autenticadas MUST mostrar el enlace «Usuarios» a `/usuarios` solo cuando el rol de la sesión es `ADMIN`.

#### Scenario: Administrador
- **GIVEN** un `ADMIN` con sesión iniciada
- **WHEN** abre `/onboarding`
- **THEN** ve el enlace «Usuarios» en la navegación, y al pulsarlo llega a `/usuarios`

#### Scenario: Miembro
- **GIVEN** un `MEMBER` con sesión iniciada
- **WHEN** abre `/onboarding`
- **THEN** no ve el enlace «Usuarios»

### Requirement: Usuarios del colegio de extremo a extremo
El E2E MUST cubrir, contra el build servido con `vite preview`, que un administrador recién registrado llega a `/usuarios` desde la navegación y se ve en la lista; que un `MEMBER` del mismo colegio, creado con la tarea de Cypress `createUser` (solo sobre bases `*_test`), no ve el enlace y es llevado a `/onboarding` al abrir `/usuarios`; y que tras cerrar la sesión `/usuarios` lleva a `/login`.

#### Scenario: Administrador en el E2E
- **GIVEN** un administrador registrado con datos únicos en el E2E
- **WHEN** pulsa «Usuarios» en la navegación
- **THEN** llega a `/usuarios` y ve una fila con su email y el rol de administrador

#### Scenario: Miembro en el E2E
- **GIVEN** un `MEMBER` creado con `createUser` que inicia sesión
- **WHEN** abre `/usuarios`
- **THEN** llega a `/onboarding` sin ver el enlace «Usuarios»

#### Scenario: Tras cerrar la sesión
- **GIVEN** un administrador en `/usuarios`
- **WHEN** cierra la sesión y vuelve a abrir `/usuarios`
- **THEN** llega a `/login`

### Requirement: Endpoints de gestión de usuarios
La API MUST ofrecer tres endpoints protegidos reservados al rol `ADMIN`, que reutilizan la autenticación y la guarda de rol de los endpoints protegidos (sin sesión válida, `401 INVALID_SESSION`; con rol `MEMBER`, `403 FORBIDDEN`, siempre antes de cualquier otra comprobación):
- `PUT /api/users/{id}/role` con el cuerpo `{ "role": "ADMIN" | "MEMBER" }`; un cuerpo sin `role` o con otro valor MUST responder `400 VALIDATION_ERROR`.
- `POST /api/users/{id}/suspend`, sin cuerpo.
- `POST /api/users/{id}/reactivate`, sin cuerpo.

Si la operación termina bien, la respuesta MUST ser `200` con `success: true` y en `data` el usuario tras la operación, con exactamente los mismos campos que un elemento de `GET /api/users`. El colegio y el usuario que actúa MUST salir de la identidad de la petición; ningún endpoint los acepta en la ruta ni en el cuerpo. Las respuestas MUST llevar `Cache-Control: no-store`.

#### Scenario: Cambio de rol correcto
- **GIVEN** un colegio con un `ADMIN` y un `MEMBER` activos
- **WHEN** el `ADMIN` llama a `PUT /api/users/{id del MEMBER}/role` con `{ "role": "ADMIN" }`
- **THEN** la respuesta es `200` con el usuario y `role` igual a `ADMIN`

#### Scenario: Cuerpo no válido
- **WHEN** un `ADMIN` llama a `PUT /api/users/{id}/role` con `{ "role": "OWNER" }`
- **THEN** la respuesta es `400` con `VALIDATION_ERROR` y no cambia nada

#### Scenario: Un miembro no gestiona usuarios
- **GIVEN** un `MEMBER` con sesión iniciada
- **WHEN** llama a cualquiera de los tres endpoints
- **THEN** la respuesta es `403` con `FORBIDDEN` y no cambia nada

#### Scenario: Sin sesión
- **WHEN** se llama a cualquiera de los tres endpoints sin `Authorization`
- **THEN** la respuesta es `401` con `INVALID_SESSION` y la cabecera `WWW-Authenticate: Bearer`

### Requirement: Usuario objetivo del propio colegio
Los tres endpoints MUST responder `404 NOT_FOUND`, sin cambiar nada y sin distinguir los casos, cuando `{id}` no es un UUID, no existe, pertenece a otro colegio o corresponde a un usuario `DELETED`. Esta comprobación MUST ir antes que cualquier otra regla de la operación.

#### Scenario: Usuario de otro colegio
- **GIVEN** dos colegios, cada uno con su administrador y un miembro
- **WHEN** el administrador del primero llama a cualquiera de los tres endpoints con el id del miembro del segundo
- **THEN** la respuesta es `404` con `NOT_FOUND` y el miembro del segundo colegio no cambia

#### Scenario: Identificador que no es un UUID
- **WHEN** un `ADMIN` llama a `POST /api/users/no-es-un-uuid/suspend`
- **THEN** la respuesta es `404` con `NOT_FOUND`

#### Scenario: Usuario eliminado
- **GIVEN** un usuario `DELETED` del colegio
- **WHEN** el `ADMIN` llama a `POST /api/users/{id}/reactivate`
- **THEN** la respuesta es `404` con `NOT_FOUND` y el usuario sigue `DELETED`

### Requirement: Cambio de rol
`PUT /api/users/{id}/role` MUST cambiar el rol del usuario entre `ADMIN` y `MEMBER`. Si el usuario está `SUSPENDED`, MUST responder `409 USER_NOT_ACTIVE` sin cambiar nada, aunque pida el rol que ya tiene. Si el usuario ya tiene el rol pedido, MUST responder `200` sin cambios y sin registrar evento. El cambio MUST NOT revocar sus sesiones: el usuario tiene los permisos nuevos desde su siguiente petición, porque la identidad se lee de la base de datos. Cuando hay cambio, MUST registrar `USER_ROLE_CHANGED` con `schoolId`, `actorId`, `userId`, `previousRole` y `newRole`.

#### Scenario: Ascender a administrador
- **GIVEN** un `MEMBER` activo con un access token vigente
- **WHEN** el `ADMIN` le cambia el rol a `ADMIN`
- **THEN** la siguiente petición del antiguo `MEMBER` a `GET /api/users` con ese mismo access token responde `200`

#### Scenario: Pasar a miembro
- **GIVEN** un colegio con dos `ADMIN` activos
- **WHEN** uno cambia el rol del otro a `MEMBER`
- **THEN** la siguiente petición del otro a `GET /api/users` responde `403 FORBIDDEN`
- **AND** sus sesiones siguen sin revocar

#### Scenario: Usuario dado de baja
- **GIVEN** un usuario `SUSPENDED` con rol `MEMBER`
- **WHEN** el `ADMIN` llama a `PUT /api/users/{id}/role` con `{ "role": "ADMIN" }` o con `{ "role": "MEMBER" }`
- **THEN** la respuesta es `409` con `USER_NOT_ACTIVE` y el usuario no cambia

#### Scenario: Mismo rol
- **GIVEN** un `MEMBER` activo
- **WHEN** el `ADMIN` le pide el rol `MEMBER`
- **THEN** la respuesta es `200` con el usuario sin cambios y no se registra `USER_ROLE_CHANGED`

### Requirement: Baja de un usuario
`POST /api/users/{id}/suspend` MUST pasar al usuario a `SUSPENDED` y, en la misma transacción, revocar todas sus sesiones que sigan sin revocar. Si `{id}` es el usuario que actúa, MUST responder `409 CANNOT_SUSPEND_SELF` sin cambiar nada, haya o no otros administradores. Si el usuario ya está `SUSPENDED`, MUST responder `200` sin cambios, sin revocar nada y sin registrar evento. Tras la baja, el usuario MUST NOT poder iniciar sesión (`403 ACCOUNT_SUSPENDED`), renovar su sesión ni usar sus access tokens (`401 INVALID_SESSION`). Cuando hay cambio, MUST registrar `USER_SUSPENDED` con `schoolId`, `actorId`, `userId` y el número de sesiones revocadas.

#### Scenario: Dar de baja a otro usuario
- **GIVEN** un `MEMBER` activo con dos sesiones abiertas
- **WHEN** el `ADMIN` llama a `POST /api/users/{id}/suspend`
- **THEN** la respuesta es `200` con `status` igual a `SUSPENDED`
- **AND** las dos sesiones quedan revocadas, su access token anterior recibe `401 INVALID_SESSION`, su refresh token no renueva y su inicio de sesión con la contraseña correcta responde `403 ACCOUNT_SUSPENDED`

#### Scenario: Darse de baja a uno mismo
- **GIVEN** un colegio con dos `ADMIN` activos
- **WHEN** uno llama a `POST /api/users/{su propio id}/suspend`
- **THEN** la respuesta es `409` con `CANNOT_SUSPEND_SELF`, sigue `ACTIVE` y sus sesiones no se revocan

#### Scenario: Ya dado de baja
- **GIVEN** un usuario `SUSPENDED`
- **WHEN** el `ADMIN` vuelve a darlo de baja
- **THEN** la respuesta es `200` con el usuario sin cambios y no se registra `USER_SUSPENDED`

### Requirement: Reactivación de un usuario
`POST /api/users/{id}/reactivate` MUST pasar a `ACTIVE` a un usuario `SUSPENDED`, con el mismo rol y la misma contraseña. Las sesiones revocadas MUST seguir revocadas: el usuario vuelve a iniciar sesión. Si el usuario ya está `ACTIVE`, MUST responder `200` sin cambios y sin registrar evento. Cuando hay cambio, MUST registrar `USER_REACTIVATED` con `schoolId`, `actorId` y `userId`.

#### Scenario: Reactivar
- **GIVEN** un usuario `SUSPENDED` con rol `MEMBER`
- **WHEN** el `ADMIN` llama a `POST /api/users/{id}/reactivate`
- **THEN** la respuesta es `200` con `status` igual a `ACTIVE` y `role` igual a `MEMBER`
- **AND** el usuario inicia sesión con su contraseña de antes, y sus sesiones de antes de la baja siguen revocadas

#### Scenario: Ya activo
- **GIVEN** un usuario `ACTIVE`
- **WHEN** el `ADMIN` llama a `POST /api/users/{id}/reactivate`
- **THEN** la respuesta es `200` con el usuario sin cambios y no se registra `USER_REACTIVATED`

### Requirement: Siempre queda un administrador activo
Ninguna operación MUST dejar el colegio sin al menos un usuario con rol `ADMIN` y estado `ACTIVE`. Si la dejara (pasar a `MEMBER` a un `ADMIN` activo, también a uno mismo, o dar de baja a un `ADMIN` activo), la API MUST responder `409 LAST_ADMIN_REQUIRED` sin cambiar nada. La regla MUST cumplirse también con operaciones simultáneas del mismo colegio: cada operación MUST ejecutarse en una transacción que bloquea el colegio antes de contar los administradores y escribir. Las comprobaciones MUST aplicarse en este orden: usuario del colegio (`404`), baja propia (`CANNOT_SUSPEND_SELF`), usuario no activo en el cambio de rol (`USER_NOT_ACTIVE`), idempotencia (`200` sin cambios) y último administrador (`LAST_ADMIN_REQUIRED`). Cada rechazo `409` MUST registrar `USER_MANAGEMENT_REJECTED` con `reason`, `schoolId`, `actorId` y `userId`, sin datos personales.

#### Scenario: Único administrador se pasa a miembro
- **GIVEN** un colegio con un único `ADMIN` activo
- **WHEN** se llama a `PUT /api/users/{su id}/role` con `{ "role": "MEMBER" }`
- **THEN** la respuesta es `409` con `LAST_ADMIN_REQUIRED` y sigue siendo `ADMIN`

#### Scenario: Pasarse a miembro habiendo otro administrador
- **GIVEN** un colegio con dos `ADMIN` activos
- **WHEN** uno se cambia a sí mismo el rol a `MEMBER`
- **THEN** la respuesta es `200` y queda un `ADMIN` activo

#### Scenario: Un administrador dado de baja no cuenta
- **GIVEN** un colegio con un `ADMIN` activo y otro `ADMIN` `SUSPENDED`
- **WHEN** el activo intenta pasarse a `MEMBER`
- **THEN** la respuesta es `409` con `LAST_ADMIN_REQUIRED`

#### Scenario: Peticiones simultáneas
- **GIVEN** un colegio con exactamente dos `ADMIN` activos
- **WHEN** cada uno cambia a la vez el rol del otro a `MEMBER`
- **THEN** una petición responde `200`, la otra `409` con `LAST_ADMIN_REQUIRED`, y queda exactamente un `ADMIN` activo

#### Scenario: Rechazo registrado
- **WHEN** una operación responde `409`
- **THEN** se registra `USER_MANAGEMENT_REJECTED` con el `reason` del código, sin emails ni nombres

### Requirement: Acciones sobre los usuarios en la página
La página `/usuarios` MUST mostrar en cada fila una columna de acciones: para un usuario `ACTIVE`, «Editar» (con nombre accesible «Editar a {nombre} {apellidos}», que contiene el texto visible) y «Dar de baja»; para un `SUSPENDED`, solo «Reactivar». La fila MUST NOT ofrecer botones para cambiar el rol, la clase por defecto ni la contraseña: esos cambios se hacen en el modal «Editar». La fila del usuario de la sesión MUST llevar la marca «(tú)» y MUST NOT mostrar «Dar de baja». «Dar de baja» MUST pedir confirmación en un diálogo modal que nombra al usuario y avisa de que se cerrarán sus sesiones; cancelar MUST NOT enviar ninguna petición. Mientras la petición de una fila está en curso, los botones de esa fila MUST estar deshabilitados y un segundo clic MUST NOT enviar otra petición; las demás filas siguen disponibles. Con `200`, la fila MUST sustituirse por el usuario devuelto sin recargar la lista. Los rechazos de la baja y la reactivación MUST mostrar un aviso con `role="alert"` sobre la tabla y dejar la fila como estaba: `CANNOT_SUSPEND_SELF`, `USER_NOT_ACTIVE` y `LAST_ADMIN_REQUIRED`, su propio mensaje; `404`, «Este usuario ya no está disponible» y recarga la lista; `503`, un fallo de red o cualquier respuesta inesperada, un aviso genérico. Un `403` de cualquier acción de la página o del modal MUST seguir el mismo camino que la carga de la lista (renovar la sesión y navegar a `/onboarding`). Todos los textos MUST venir de i18n, y el servicio que llama a los endpoints MUST interpretar la respuesta por su código y MUST NOT lanzar excepciones.

#### Scenario: Acciones según el estado
- **GIVEN** un `ADMIN` en `/usuarios` con un `MEMBER` activo y un usuario `SUSPENDED` en la lista
- **THEN** la fila del `MEMBER` ofrece solo «Editar» y «Dar de baja», la del `SUSPENDED` solo «Reactivar», y la suya lleva «(tú)», ofrece «Editar» y no ofrece «Dar de baja»

#### Scenario: Confirmar la baja
- **GIVEN** el modal de confirmación de la baja de un `MEMBER`
- **WHEN** el administrador confirma y la API responde `200`
- **THEN** la fila muestra el estado «Dado de baja» y solo ofrece «Reactivar»

#### Scenario: Cancelar la baja
- **GIVEN** el modal de confirmación de la baja
- **WHEN** el administrador lo cancela
- **THEN** no se envía ninguna petición y la fila no cambia

#### Scenario: Doble clic
- **WHEN** el administrador pulsa dos veces seguidas «Reactivar» en la misma fila
- **THEN** se envía una sola petición

#### Scenario: Usuario que ya no está disponible
- **WHEN** la baja o la reactivación recibe `404 NOT_FOUND`
- **THEN** se muestra «Este usuario ya no está disponible» con `role="alert"` y la lista se vuelve a cargar

### Requirement: Gestión de usuarios de extremo a extremo
El E2E MUST cubrir, contra el build servido con `vite preview`, que un administrador recién registrado asciende desde el modal «Editar» a un `MEMBER` creado con la tarea `createUser`; que lo da de baja confirmando el modal y ese usuario ya no puede iniciar sesión; que lo reactiva y el usuario vuelve a iniciar sesión con su contraseña; que el único administrador que intenta pasarse a `MEMBER` desde su modal ve el aviso del último administrador; y que un administrador que se pasa a `MEMBER` desde su modal habiendo otro llega a `/onboarding`.

#### Scenario: Ascender desde el modal en el E2E
- **GIVEN** un administrador registrado y un `MEMBER` del mismo colegio creado con `createUser`
- **WHEN** el administrador abre «Editar» en la fila del `MEMBER`, elige «Administrador» y guarda
- **THEN** el modal se cierra y la fila dice «Administrador»

#### Scenario: Baja y reactivación en el E2E
- **GIVEN** un administrador registrado y un `MEMBER` del mismo colegio creado con `createUser`
- **WHEN** el administrador da de baja al `MEMBER` confirmando el modal
- **THEN** el inicio de sesión del `MEMBER` muestra el mensaje de cuenta suspendida
- **AND** tras reactivarlo, el `MEMBER` inicia sesión con su contraseña

#### Scenario: Último administrador en el E2E
- **GIVEN** un administrador recién registrado, único `ADMIN` de su colegio
- **WHEN** abre «Editar» en su fila, elige «Miembro» y guarda
- **THEN** ve «El colegio debe tener al menos un administrador» dentro del modal

### Requirement: Asignar la clase por defecto de un usuario
`PUT /api/users/{id}/default-class` MUST ser un endpoint protegido reservado al rol `ADMIN` (sin sesión válida, `401 INVALID_SESSION`; con rol `MEMBER`, `403 FORBIDDEN`, antes de cualquier otra comprobación) con el cuerpo `{ "classId": <uuid> | null }`: un `uuid` asigna esa clase y `null` quita la clase por defecto. Las propiedades desconocidas MUST ignorarse; el colegio y el usuario que actúa salen de la identidad. MUST responder `404 NOT_FOUND`, sin cambiar nada, cuando `{id}` no es un UUID, no existe, es de otro colegio o es un usuario `DELETED`, y ese `404` MUST ganar a cualquier error del cuerpo de la clase. Un cuerpo sin `classId` MUST responder `400 VALIDATION_ERROR` con `REQUIRED` en `classId`, y un `classId` que no es UUID ni `null`, con `INVALID_FORMAT`. Una clase que no existe o que es de otro colegio MUST responder `400 VALIDATION_ERROR` con `NOT_FOUND` en `classId`. En todos los rechazos MUST NOT cambiar nada. Si termina bien, MUST responder `200` con el usuario tras la operación, con los mismos campos que un elemento de `GET /api/users`, y `Cache-Control: no-store`. El usuario puede estar `ACTIVE` o `SUSPENDED`; un usuario suspendido conserva su clase por defecto al reactivarse. Una misma clase MAY ser la clase por defecto de varios usuarios. Asignar la misma clase que ya tiene MUST responder `200` sin escribir.

La clase por defecto MUST guardarse en el usuario como referencia opcional a la clase con `ON DELETE SET NULL`: al borrar la clase, o su curso, el usuario MUST quedarse sin clase por defecto sin error y sin borrarse; al renombrar la clase, la referencia MUST conservarse. El endpoint MUST documentarse en `docs/api-spec.yml`.

#### Scenario: Asignar una clase
- **GIVEN** un `ADMIN` y un `MEMBER` activos y la clase «A» de «1º Primaria» del colegio
- **WHEN** el `ADMIN` llama a `PUT /api/users/{id del MEMBER}/default-class` con `{ "classId": "<id de A>" }`
- **THEN** la respuesta es `200` con el usuario y `defaultClass` `{ id, name: "A", courseName: "1º Primaria" }`

#### Scenario: Quitar la clase
- **GIVEN** un `MEMBER` con una clase por defecto
- **WHEN** el `ADMIN` envía `{ "classId": null }`
- **THEN** la respuesta es `200` con `defaultClass: null`

#### Scenario: Clase de otro colegio o inexistente
- **WHEN** el `ADMIN` envía el `id` de una clase de otro colegio, o uno que no existe
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `NOT_FOUND` en `classId` y la clase por defecto del usuario no cambia

#### Scenario: Cuerpo no válido
- **WHEN** el `ADMIN` envía `{}` o `{ "classId": "no-es-un-uuid" }`
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `REQUIRED` o `INVALID_FORMAT` en `classId`

#### Scenario: Usuario de otro colegio
- **WHEN** el `ADMIN` llama al endpoint con el `id` de un usuario de otro colegio, aunque la clase tampoco exista
- **THEN** la respuesta es `404 NOT_FOUND` y no cambia nada

#### Scenario: Un miembro no la asigna
- **GIVEN** un `MEMBER` con sesión iniciada
- **WHEN** llama al endpoint para sí mismo o para otro usuario
- **THEN** la respuesta es `403 FORBIDDEN` y no cambia nada

#### Scenario: Usuario suspendido
- **GIVEN** un `MEMBER` `SUSPENDED` con la clase «A» por defecto
- **WHEN** el `ADMIN` lo reactiva
- **THEN** sigue teniendo la clase «A» por defecto
- **AND** el endpoint también acepta cambiarle la clase mientras está suspendido

#### Scenario: Borrar la clase
- **GIVEN** dos usuarios con la clase «A» por defecto
- **WHEN** se borra la clase «A» o su curso
- **THEN** los dos quedan con `defaultClass: null` y siguen existiendo

#### Scenario: Asignación y borrado simultáneos
- **WHEN** se asigna la clase «A» a un usuario mientras otra petición borra el curso de «A»
- **THEN** o la asignación responde `400` con `NOT_FOUND` en `classId`, o responde `200` y el borrado deja después la clase por defecto a `null`; nunca hay un `500` ni un interbloqueo

### Requirement: Eventos de la clase por defecto sin datos personales
Un cambio de la clase por defecto MUST registrar `USER_DEFAULT_CLASS_CHANGED` con `school_id`, `actor_id`, `user_id`, `previous_class_id` y `class_id` (cualquiera de los dos puede ser `null`), solo si el valor cambió. Una clase que no existe o es de otro colegio MUST registrar `USER_DEFAULT_CLASS_CHANGE_REJECTED` con `reason` `CLASS_NOT_FOUND`. Un `404` del usuario MUST NOT dejar evento. Ningún evento MUST contener nombres de usuarios, de clases ni de cursos, ni emails.

#### Scenario: Cambio registrado
- **WHEN** el `ADMIN` asigna la clase «A» a un `MEMBER` que no tenía
- **THEN** el log tiene `USER_DEFAULT_CLASS_CHANGED` con `previous_class_id: null` y el `class_id` de «A»
- **AND** no contiene el nombre ni el email del usuario ni el nombre de la clase

#### Scenario: Sin cambio no hay evento
- **WHEN** el `ADMIN` asigna a un usuario la clase que ya tiene
- **THEN** la respuesta es `200` y no se registra `USER_DEFAULT_CLASS_CHANGED`

### Requirement: Clase por defecto en la página de usuarios
En `/usuarios`, el botón «Editar» de cada fila `ACTIVE` (también la del propio administrador) MUST abrir un diálogo modal titulado con el nombre del usuario que reúne su rol, su clase por defecto y el restablecimiento de su contraseña; las filas `SUSPENDED` MUST NOT ofrecerlo. El foco MUST entrar en el modal, quedar atrapado dentro y volver al botón «Editar» al cerrarlo.

- **Rol:** MUST ser un `fieldset` con `legend` «Rol» y dos botones de radio, «Administrador» y «Miembro», con el rol actual elegido.
- **Clase por defecto:** al abrirse, el modal MUST pedir las clases (`GET /api/courses`) con un indicador de carga y, si fallan, un aviso con «Reintentar» y el desplegable deshabilitado. El desplegable, con etiqueta «Clase por defecto», MUST tener «Sin clase por defecto» y las clases agrupadas por curso (`<optgroup>` con el nombre del curso), con la clase actual elegida, y debajo un texto de ayuda siempre visible, ligado por `aria-describedby`, que explica que es la clase que el usuario ve elegida al pasar lista en el comedor y que puede elegir otra.
- **Guardar:** MUST estar deshabilitado mientras el rol y la clase elegidos coincidan con los del usuario. Al pulsarlo MUST enviar, solo si difieren y en este orden, primero `PUT /api/users/{id}/default-class` y después el cambio de rol, y MUST NOT enviar el rol si la clase no se ha guardado. Mientras haya una petición en curso, los botones del modal MUST estar deshabilitados, el modal MUST NOT cerrarse y un segundo clic MUST NOT enviar otra petición. Cada `200` MUST sustituir la fila por el usuario devuelto sin recargar la lista. Si todo lo enviado responde `200`, el modal MUST cerrarse. Si el usuario es el de la sesión, MUST renovarse la sesión tras guardar su clase (para que llegue a `/comedor`) y tras quitarse el rol de administrador (y la guarda de rol lo lleva a `/onboarding`).
- **Guardado parcial:** si la clase se guarda y el rol se rechaza o falla, el modal MUST seguir abierto con la elección del rol intacta, decir en un `role="status"` que la clase por defecto se ha guardado y mostrar en un `role="alert"` el motivo del rol (`LAST_ADMIN_REQUIRED` → «El colegio debe tener al menos un administrador»; `USER_NOT_ACTIVE`, su mensaje; `503`, la red o una respuesta inesperada, un aviso genérico). Un nuevo «Guardar» MUST enviar solo lo que aún difiere.
- **Errores de la clase:** con `400` y `NOT_FOUND` en `classId`, el modal MUST seguir abierto con «Esa clase ya no existe» en un `role="alert"` y recargar las clases; con `503`, la red o una respuesta inesperada, un aviso genérico en el modal. En los dos casos MUST NOT enviarse el rol y MUST conservarse lo elegido.
- **Usuario no disponible:** un `404` de cualquier petición del modal MUST cerrarlo, mostrar «Este usuario ya no está disponible» sobre la tabla y recargar la lista.
- **Cancelar:** «Cancelar», la «×», Escape o el clic fuera MUST cerrar el modal sin enviar nada, salvo mientras haya una petición en curso o un enlace de restablecimiento a la vista (requisito «Restablecimiento desde la página de usuarios» de `password-reset`).

Los textos MUST venir de i18n y el servicio MUST interpretar la respuesta por su código sin lanzar excepciones.

#### Scenario: Asignar la clase desde el modal
- **GIVEN** un `ADMIN` en `/usuarios` y Marta, `MEMBER` activa sin clase
- **WHEN** pulsa «Editar» en la fila de Marta, elige «A» en el grupo «1º Primaria» y pulsa «Guardar»
- **THEN** se envía solo `PUT /api/users/{id}/default-class`, el modal se cierra y la fila de Marta dice «1º Primaria · A»

#### Scenario: Cambiar el rol desde el modal
- **GIVEN** el modal «Editar» de Marta, `MEMBER`
- **WHEN** el administrador elige «Administrador» y pulsa «Guardar»
- **THEN** se envía solo el cambio de rol, el modal se cierra y la fila de Marta dice «Administrador»

#### Scenario: Clase antes que rol
- **GIVEN** el modal «Editar» de Marta con otra clase y otro rol elegidos
- **WHEN** el administrador pulsa «Guardar»
- **THEN** la petición de la clase sale antes que la del rol, y la del rol solo sale cuando la de la clase ha respondido `200`

#### Scenario: Guardar sin cambios
- **GIVEN** el modal recién abierto
- **THEN** «Guardar» está deshabilitado
- **AND** si se cambia la clase y se vuelve a elegir la original, sigue deshabilitado

#### Scenario: Ayuda de la clase por defecto
- **GIVEN** el modal abierto
- **THEN** bajo el desplegable «Clase por defecto» se ve el texto de ayuda y el desplegable lo tiene como descripción accesible

#### Scenario: Último administrador con la clase guardada
- **GIVEN** el único `ADMIN` activo, en su propio modal, con otra clase y «Miembro» elegidos
- **WHEN** pulsa «Guardar», la clase responde `200` y el rol `409 LAST_ADMIN_REQUIRED`
- **THEN** el modal sigue abierto con «Miembro» elegido, dice que la clase por defecto se ha guardado y muestra «El colegio debe tener al menos un administrador»
- **AND** su fila ya muestra la clase nueva y sigue diciendo «Administrador»

#### Scenario: Reintentar tras el guardado parcial
- **GIVEN** el modal tras un guardado parcial en el que la clase se guardó y el rol no
- **WHEN** el administrador vuelve a pulsar «Guardar»
- **THEN** solo se envía el cambio de rol

#### Scenario: Clase borrada mientras el modal está abierto
- **WHEN** el administrador guarda una clase y un rol nuevos, y la clase responde `400` con `NOT_FOUND` en `classId`
- **THEN** el modal muestra «Esa clase ya no existe», recarga las clases y no envía el rol

#### Scenario: Pasarse a miembro uno mismo
- **GIVEN** un `ADMIN` en su propio modal y otro `ADMIN` activo en el colegio
- **WHEN** elige «Miembro», pulsa «Guardar» y la API responde `200`
- **THEN** se renueva la sesión y llega a `/onboarding` sin el enlace «Usuarios»

#### Scenario: Su propia clase
- **GIVEN** el `ADMIN` en su propio modal
- **WHEN** guarda una clase y la API responde `200`
- **THEN** se renueva la sesión y, al abrir `/comedor`, la ve preseleccionada

#### Scenario: Cancelar
- **GIVEN** el modal abierto con otra clase y otro rol elegidos
- **WHEN** el administrador pulsa «Cancelar»
- **THEN** no se envía ninguna petición, la fila no cambia y el foco vuelve a su botón «Editar»

#### Scenario: Doble clic en Guardar
- **WHEN** el administrador pulsa dos veces seguidas «Guardar» con un cambio de clase
- **THEN** se envía una sola petición

#### Scenario: Usuario suspendido
- **GIVEN** un usuario `SUSPENDED` en la lista
- **THEN** su fila no ofrece «Editar»

### Requirement: Clase por defecto de extremo a extremo
El E2E MUST cubrir, contra el build servido con `vite preview`, que un administrador asigna una clase por defecto a un `MEMBER` creado con `createUser` desde el modal de `/usuarios`, que su fila muestra «curso · clase», y que ese `MEMBER`, al iniciar sesión y abrir `/comedor`, ve esa clase elegida en «Clase», y que si elige otra a mano y vuelve a abrir `/comedor`, ve otra vez la asignada.

#### Scenario: Del modal a «Pasar lista»
- **GIVEN** un administrador, un curso con la clase «A» y un `MEMBER` creado con `createUser`
- **WHEN** el administrador le asigna «A» en `/usuarios` y el `MEMBER` inicia sesión y abre `/comedor`
- **THEN** el desplegable «Clase» tiene «A» elegida

