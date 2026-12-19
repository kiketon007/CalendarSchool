## MODIFIED Requirements

### Requirement: Atajo a Usuarios para el administrador
Solo cuando el rol de la sesión es `ADMIN`, la página MUST mostrar, después de las secciones, una sección con el `h2` «Administración» y, en este orden, una tarjeta **Usuarios**, con su descripción, que es un enlace a `/usuarios`, y una tarjeta **Configuración**, con su descripción, que es un enlace a `/configuracion`, las dos con el mismo aspecto que las tarjetas de las secciones. Un `MEMBER` MUST NOT ver la sección ni ninguna de las dos tarjetas. Los atajos son una comodidad de la interfaz: la autorización de `/usuarios`, de `/configuracion` y de sus API la siguen decidiendo la guarda de rol y el backend.

#### Scenario: Administrador
- **GIVEN** un `ADMIN` con sesión iniciada
- **WHEN** abre `/onboarding` y pulsa la tarjeta «Usuarios»
- **THEN** ve la sección «Administración» y llega a `/usuarios`

#### Scenario: Administrador entra en Configuración
- **GIVEN** un `ADMIN` con sesión iniciada en `/onboarding`
- **WHEN** pulsa la tarjeta «Configuración»
- **THEN** llega a `/configuracion`

#### Scenario: Miembro
- **GIVEN** un `MEMBER` con sesión iniciada
- **WHEN** abre `/onboarding`
- **THEN** no ve la sección «Administración» ni las tarjetas «Usuarios» y «Configuración»
