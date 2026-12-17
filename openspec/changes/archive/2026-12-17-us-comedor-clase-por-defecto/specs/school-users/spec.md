## MODIFIED Requirements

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

## ADDED Requirements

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
En `/usuarios`, cada fila de un usuario `ACTIVE` MUST ofrecer, junto a sus demás acciones, el botón «Clase por defecto», también en la fila del propio administrador; las filas `SUSPENDED` MUST NOT ofrecerlo. El botón MUST abrir un diálogo modal que nombra al usuario y pide las clases (`GET /api/courses`) con un indicador de carga y, si fallan, un aviso con «Reintentar»; el modal MUST tener un desplegable con etiqueta «Clase por defecto», con «Sin clase por defecto» y las clases agrupadas por curso (`<optgroup>` con el nombre del curso), y la clase actual ya elegida. «Cancelar» o cerrar el modal MUST NOT enviar ninguna petición. «Guardar» MUST llamar a `PUT /api/users/{id}/default-class` y deshabilitar los botones mientras la petición está en curso (un segundo clic no envía otra). Con `200`, el modal MUST cerrarse y la fila MUST sustituirse por el usuario devuelto sin recargar la lista; si el usuario es el de la sesión, MUST renovarse la sesión para que la clase llegue a `/comedor` al momento. Con `400` y `NOT_FOUND` en `classId`, el modal MUST mostrar «Esa clase ya no existe» con `role="alert"` y recargar las clases. `404`, `403`, `503`, la red o cualquier respuesta inesperada MUST seguir el mismo camino que las demás acciones de la fila. El foco MUST volver al botón que abrió el modal al cerrarlo. Los textos MUST venir de i18n y el servicio MUST interpretar la respuesta por su código sin lanzar excepciones.

#### Scenario: Asignar desde la página
- **GIVEN** un `ADMIN` en `/usuarios` y Marta, `MEMBER` activa sin clase
- **WHEN** pulsa «Clase por defecto» en la fila de Marta, elige «A» en el grupo «1º Primaria» y pulsa «Guardar»
- **THEN** el modal se cierra y la fila de Marta dice «1º Primaria · A»

#### Scenario: Cancelar
- **GIVEN** el modal abierto con otra clase elegida
- **WHEN** el administrador pulsa «Cancelar»
- **THEN** no se envía ninguna petición y la fila no cambia

#### Scenario: Usuario suspendido
- **GIVEN** un usuario `SUSPENDED` en la lista
- **THEN** su fila no ofrece «Clase por defecto»

#### Scenario: Su propia clase
- **GIVEN** el `ADMIN` en `/usuarios`
- **WHEN** se asigna una clase en su propia fila y la API responde `200`
- **THEN** se renueva la sesión y, al abrir `/comedor`, la ve preseleccionada

#### Scenario: Clase borrada mientras el modal está abierto
- **WHEN** el administrador guarda una clase que otro usuario acaba de borrar y la API responde `400` con `NOT_FOUND` en `classId`
- **THEN** el modal muestra «Esa clase ya no existe» y la lista de clases se recarga

### Requirement: Clase por defecto de extremo a extremo
El E2E MUST cubrir, contra el build servido con `vite preview`, que un administrador asigna una clase por defecto a un `MEMBER` creado con `createUser` desde el modal de `/usuarios`, que su fila muestra «curso · clase», y que ese `MEMBER`, al iniciar sesión y abrir `/comedor`, ve esa clase elegida en «Clase», y que si elige otra a mano y vuelve a abrir `/comedor`, ve otra vez la asignada.

#### Scenario: Del modal a «Pasar lista»
- **GIVEN** un administrador, un curso con la clase «A» y un `MEMBER` creado con `createUser`
- **WHEN** el administrador le asigna «A» en `/usuarios` y el `MEMBER` inicia sesión y abre `/comedor`
- **THEN** el desplegable «Clase» tiene «A» elegida
