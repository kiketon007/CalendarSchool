## MODIFIED Requirements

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
