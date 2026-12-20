## ADDED Requirements

### Requirement: Nombre de la asignatura como enlace a su edición
En `/asignaturas`, para el `ADMIN`, el nombre de cada asignatura MUST ser un enlace a `/asignaturas/{id}/editar`, la misma pantalla que abre «Editar», dentro de su `h3` (que sigue nombrando el `article`), también para las asignaturas inactivas, que conservan su distintivo «Inactiva». El enlace MUST abarcar solo el nombre: la muestra de color MUST quedar fuera y seguir siendo decorativa, y el código también MUST quedar fuera. Su nombre accesible MUST ser el nombre de la asignatura. MUST distinguirse del texto normal sin depender solo del color (subrayado), ser enfocable con Tab y activarse con Intro. Para el `MEMBER`, que no puede editar asignaturas, el nombre MUST seguir siendo texto, sin enlace. El enlace «Editar» y el botón «Borrar» MUST seguir en su sitio y funcionar igual, y los filtros, la búsqueda, el desplegable de cursos, los datos y los estados MUST NOT cambiar.

#### Scenario: El administrador pulsa el nombre
- **GIVEN** `/asignaturas` lista «Matemáticas»
- **WHEN** un `ADMIN` pulsa el nombre «Matemáticas»
- **THEN** llega a `/asignaturas/<id>/editar` de esa asignatura

#### Scenario: Asignatura inactiva
- **GIVEN** una asignatura inactiva
- **WHEN** un `ADMIN` mira el listado
- **THEN** su nombre es un enlace y conserva el distintivo «Inactiva»

#### Scenario: El color queda fuera del enlace
- **WHEN** un `ADMIN` mira una asignatura
- **THEN** la muestra de color y el código no forman parte del enlace

#### Scenario: El miembro ve texto
- **WHEN** un `MEMBER` abre `/asignaturas`
- **THEN** el nombre de cada asignatura es texto, sin enlace, igual que hoy no ve «Editar» ni «Borrar»

#### Scenario: Teclado y lector de pantalla
- **WHEN** un `ADMIN` llega al nombre con Tab y pulsa Intro
- **THEN** se anuncia como enlace «Matemáticas», está subrayado y abre su edición
