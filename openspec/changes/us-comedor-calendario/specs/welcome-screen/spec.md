## MODIFIED Requirements

### Requirement: Secciones del colegio
Bajo el sobretítulo «Tu colegio» y el `h2` «¿Qué quieres gestionar hoy?», la página MUST mostrar una tarjeta por cada sección de trabajo, en este orden: **Horarios** (`/horarios`), **Cursos** (`/cursos`), **Profesores** (`/profesores`), **Alumnos** (`/alumnos`), **Calendarios** (`/calendarios`), **Asignaturas** (`/asignaturas`), **Reglas** (`/reglas`) y **Comedor** (`/comedor`).

Cada tarjeta:
- MUST ser un enlace a su ruta, con el icono que la sección tiene en la barra lateral (decorativo), un tono, una flecha decorativa, un `h3` con su nombre y una descripción breve;
- tiene como nombre accesible el contenido del enlace;
- MUST llevar el mismo nombre que la sección en la barra lateral.

El conjunto de destinos de las tarjetas MUST coincidir con el de los enlaces de «Espacio de trabajo» de la barra lateral, salvo «Inicio». No MUST existir ninguna tarjeta sin destino ni ninguna insignia «Próximamente».

#### Scenario: Ocho secciones enlazadas
- **GIVEN** un usuario autenticado
- **WHEN** abre `/onboarding`
- **THEN** ve, en orden, «Horarios», «Cursos», «Profesores», «Alumnos», «Calendarios», «Asignaturas», «Reglas» y «Comedor», cada una como un enlace a su ruta y con su descripción
- **AND** no ve «Gestión de comedor» ni el texto «Próximamente»

#### Scenario: Las mismas secciones que la barra lateral
- **GIVEN** los enlaces de «Espacio de trabajo» de la barra lateral
- **WHEN** se comparan con los destinos de las tarjetas
- **THEN** son los mismos, salvo «Inicio», que no tiene tarjeta

#### Scenario: Ir a una sección
- **GIVEN** un usuario en `/onboarding`
- **WHEN** pulsa la tarjeta «Comedor»
- **THEN** llega a `/comedor`
