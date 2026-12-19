## MODIFIED Requirements

### Requirement: Restablecimiento desde la página de usuarios
En `/usuarios`, el modal «Editar» de un usuario `ACTIVE` (incluido el propio) MUST ofrecer «Restablecer contraseña»; las filas `SUSPENDED` no ofrecen «Editar». Si el usuario tiene `passwordResetPending`, su fila MUST mostrar la insignia «Restablecimiento pendiente» y su modal MUST ofrecer además «Revocar restablecimiento». Las dos acciones MUST enviarse al momento, sin esperar a «Guardar», y MUST conservar el rol y la clase elegidos sin guardar.

Tras el `201`, el modal MUST mostrar dentro el panel del enlace (el mismo componente que el de las invitaciones) con el enlace en un campo de solo lectura, «Copiar» (con la selección del texto como alternativa), el aviso «Copia este enlace ahora: no se volverá a mostrar. Si el usuario tenía otro enlace pendiente, ha dejado de funcionar.» y «Hecho», y marcar la fila como pendiente sin volver a pedir la lista. El panel MUST NOT pintarse fuera del modal. **Mientras el enlace está a la vista, el modal MUST NOT cerrarse:** Escape y el clic fuera MUST NOT cerrarlo, y la «×», «Cancelar» y «Guardar» MUST estar deshabilitados. «Hecho» MUST descartar el enlace y dejar el modal abierto con lo que tenía, que vuelve a poder cerrarse y guardarse. Revocar con el enlace a la vista MUST descartarlo. El enlace MUST vivir solo en memoria.

Una guarda MUST impedir los envíos repetidos, y mientras una petición del modal está en curso sus botones MUST estar deshabilitados. Los fallos MUST mostrar su aviso en un `role="alert"` dentro del modal: `409 USER_NOT_ACTIVE` → «Reactiva el usuario antes de restablecer su contraseña»; otros → «No se ha podido generar el enlace» o «No se ha podido revocar el restablecimiento». Un `404` MUST cerrar el modal, mostrar el aviso de usuario no disponible sobre la tabla y recargar la lista; un `403` MUST seguir el camino de la página (renovar la sesión y `/onboarding`). Los textos MUST venir de i18n y la página MUST cumplir WCAG 2.1 AA.

#### Scenario: Generar desde el modal
- **GIVEN** un `ADMIN` en `/usuarios` con un `MEMBER` `ACTIVE` en la lista
- **WHEN** abre «Editar» en su fila y pulsa «Restablecer contraseña»
- **THEN** ve dentro del modal el panel con el enlace, «Copiar», el aviso y «Hecho», la fila muestra «Restablecimiento pendiente» y el modal ofrece «Revocar restablecimiento»

#### Scenario: El modal no se cierra con el enlace a la vista
- **GIVEN** el modal con el enlace de restablecimiento a la vista
- **WHEN** el administrador pulsa Escape o fuera del modal
- **THEN** el modal sigue abierto con el enlace
- **AND** la «×», «Cancelar» y «Guardar» están deshabilitados

#### Scenario: Hecho descarta el enlace
- **GIVEN** el modal con el enlace a la vista y otra clase elegida sin guardar
- **WHEN** el administrador pulsa «Hecho»
- **THEN** el enlace desaparece, el modal sigue abierto con la otra clase elegida y «Cancelar» vuelve a estar habilitado

#### Scenario: Revocar desde el modal
- **GIVEN** el modal de un usuario con «Restablecimiento pendiente»
- **WHEN** el `ADMIN` pulsa «Revocar restablecimiento» y la API responde `204`
- **THEN** la fila deja de mostrar el restablecimiento pendiente y el modal deja de ofrecer «Revocar restablecimiento»

#### Scenario: Usuario dado de baja entre medias
- **WHEN** el `ADMIN` genera un restablecimiento desde el modal y la API responde `409 USER_NOT_ACTIVE`
- **THEN** ve «Reactiva el usuario antes de restablecer su contraseña» en un `role="alert"` dentro del modal

#### Scenario: Doble clic
- **WHEN** el `ADMIN` pulsa dos veces seguidas «Restablecer contraseña» en el modal
- **THEN** se envía una sola petición
