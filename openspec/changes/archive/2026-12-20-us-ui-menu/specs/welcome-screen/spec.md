## MODIFIED Requirements

### Requirement: Volver al inicio desde la cabecera
En la barra lateral de las páginas autenticadas, la marca de la aplicación MUST llevar a `/onboarding`; es la única vuelta a la portada desde la barra lateral, que no tiene enlace «Inicio». Al iniciar sesión el usuario llega a `/onboarding`, como hasta ahora. La marca MUST NOT llevar `aria-current`, ni siquiera en `/onboarding`.

#### Scenario: Desde otra página
- **GIVEN** un `ADMIN` en `/usuarios`
- **WHEN** pulsa la marca «CalendarSchool» en la barra lateral
- **THEN** llega a `/onboarding`

#### Scenario: Página actual
- **WHEN** un usuario autenticado está en `/onboarding`
- **THEN** ni la marca ni ningún enlace de la barra lateral llevan `aria-current="page"`
- **AND** la barra lateral no tiene un enlace «Inicio»

### Requirement: Secciones del colegio
Bajo el sobretítulo «Tu colegio» y el `h2` «¿Qué quieres gestionar hoy?», la página MUST mostrar una tarjeta por cada sección de trabajo, en este orden: **Comedor** (`/comedor`), **Horarios** (`/horarios`), **Cursos** (`/cursos`), **Profesores** (`/profesores`), **Alumnos** (`/alumnos`), **Calendarios** (`/calendarios`), **Asignaturas** (`/asignaturas`) y **Reglas** (`/reglas`). Los tonos de las tarjetas rotan por posición (lavanda, melocotón, menta y amarillo).

Cada tarjeta:
- MUST ser un enlace a su ruta, con el icono que la sección tiene en la barra lateral (decorativo), un tono, una flecha decorativa, un `h3` con su nombre y una descripción breve;
- tiene como nombre accesible el contenido del enlace;
- MUST llevar el mismo nombre que la sección en la barra lateral.

El conjunto de destinos de las tarjetas MUST coincidir exactamente con el de los enlaces de «Espacio de trabajo» de la barra lateral, y los tests MUST fallar si una sección falta en uno de los dos lados o si su nombre o su icono divergen. No MUST existir ninguna tarjeta sin destino ni ninguna insignia «Próximamente».

#### Scenario: Ocho secciones enlazadas
- **GIVEN** un usuario autenticado
- **WHEN** abre `/onboarding`
- **THEN** ve, en orden, «Comedor», «Horarios», «Cursos», «Profesores», «Alumnos», «Calendarios», «Asignaturas» y «Reglas», cada una como un enlace a su ruta y con su descripción
- **AND** no ve «Gestión de comedor» ni el texto «Próximamente»

#### Scenario: Las mismas secciones que la barra lateral
- **GIVEN** los enlaces de «Espacio de trabajo» de la barra lateral
- **WHEN** se comparan con los destinos de las tarjetas
- **THEN** son los mismos, sin excepciones, con el mismo nombre en `es` y en `en` y el mismo icono

#### Scenario: Tonos en rotación
- **WHEN** se leen los tonos de las ocho tarjetas en orden
- **THEN** son lavanda, melocotón, menta, amarillo, lavanda, melocotón, menta y amarillo

#### Scenario: Ir a una sección
- **GIVEN** un usuario en `/onboarding`
- **WHEN** pulsa la tarjeta «Comedor»
- **THEN** llega a `/comedor`
