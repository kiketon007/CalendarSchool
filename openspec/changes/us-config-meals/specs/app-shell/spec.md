## MODIFIED Requirements

### Requirement: Navegación de la barra lateral
La barra lateral MUST mostrar la marca (el icono del birrete y «Calendar» y «School» en dos colores) como enlace a `/onboarding`, y una sola navegación con el nombre accesible «Navegación principal» y dos grupos con su título visible:
- **«Espacio de trabajo»**, para los dos roles y en este orden: Inicio (`/onboarding`), Cursos (`/cursos`), Profesores (`/profesores`), Alumnos (`/alumnos`), Calendarios (`/calendarios`), Asignaturas (`/asignaturas`), Reglas (`/reglas`), Horarios (`/horarios`) y Comedor (`/comedor`).
- **«Administración»**, solo si el rol de la sesión es `ADMIN` y en este orden: Usuarios (`/usuarios`) y Configuración (`/configuracion`). Para un `MEMBER`, MUST NOT pintarse ni el grupo ni su título.

Cada grupo MUST ser una lista ligada a su título. Cada enlace lleva un icono decorativo y su texto. El enlace de la sección actual MUST llevar `aria-current="page"` y el estilo activo (fondo lavanda y texto en el color de marca); también en sus subrutas (Cursos en `/cursos/<id>/carga`, Horarios en `/horarios/borrador`, Comedor en `/comedor/calendarios/<id>`). «Inicio» solo lo lleva en `/onboarding` y ningún otro enlace lo lleva a la vez. La marca no lleva `aria-current`. El estado activo MUST NOT depender solo del color: lo anuncia `aria-current` y lo distingue además el peso del texto.

#### Scenario: Miembro
- **GIVEN** un `MEMBER` con sesión iniciada
- **WHEN** abre `/onboarding`
- **THEN** ve en «Espacio de trabajo» los 9 enlaces en ese orden, con «Comedor» el último
- **AND** no ve el grupo «Administración», ni «Usuarios» ni «Configuración»

#### Scenario: Administrador
- **GIVEN** un `ADMIN` con sesión iniciada
- **WHEN** abre `/onboarding`
- **THEN** ve además «Administración» con «Usuarios», que lleva a `/usuarios`, y debajo «Configuración», que lleva a `/configuracion`

#### Scenario: Configuración activa
- **WHEN** un administrador abre `/configuracion`
- **THEN** «Configuración» lleva `aria-current="page"` y ningún otro enlace lo lleva

#### Scenario: Enlace activo en una subruta
- **WHEN** un usuario abre `/cursos/<id>/carga`
- **THEN** «Cursos» lleva `aria-current="page"` y ningún otro enlace lo lleva

#### Scenario: Comedor activo en una subruta
- **WHEN** un administrador abre `/comedor/calendarios/<id>`
- **THEN** «Comedor» lleva `aria-current="page"` y ningún otro enlace lo lleva

#### Scenario: Inicio
- **WHEN** un usuario abre `/onboarding`
- **THEN** «Inicio» lleva `aria-current="page"` y la marca no

#### Scenario: Volver al inicio desde la marca
- **GIVEN** un usuario en `/reglas`
- **WHEN** pulsa la marca
- **THEN** llega a `/onboarding`
