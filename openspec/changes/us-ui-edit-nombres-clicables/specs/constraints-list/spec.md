## MODIFIED Requirements

### Requirement: Enlaces de cada regla según el rol
Cada regla MUST llevar un enlace a donde se define:
- **`MAX_PER_DAY` y `BLOCK`:** la carga del curso, `/cursos/{curso}/carga`.
- **`FORBIDDEN_SLOTS`:** su cuadrícula, `/cursos/{curso}/carga/{asignatura}/prohibidas`.
- **`PREFERRED_SLOTS`:** su cuadrícula, `/cursos/{curso}/carga/{asignatura}/preferidas`.

El texto visible es «Editar» para el `ADMIN` y «Ver» para el `MEMBER`. El nombre accesible contiene el texto visible y dice la regla, por ejemplo «Editar Franjas prohibidas de Religión en 1º Primaria». Los dos roles van a la misma página, que el `MEMBER` ve sin poder editar, como ya hace. Mientras la sesión no está autenticada, la página no pinta nada que dependa del rol.

Además, el nombre del curso de cada regla MUST ser un enlace al mismo destino que su «Editar» o «Ver»: dentro del `th scope="row"` de su fila en la tabla y dentro del `dd` «Curso» de su fila de lista por debajo de 768 px (el `h3` sigue siendo la asignatura, sin enlace). Su nombre accesible MUST empezar por el nombre visible del curso y decir la regla que abre: «1º Primaria: editar Máximo al día de Matemáticas» para el `ADMIN` y «1º Primaria: ver Máximo al día de Matemáticas» para el `MEMBER`. MUST distinguirse del texto normal sin depender solo del color (subrayado), ser enfocable con Tab y activarse con Intro. Mientras la sesión no está autenticada, el curso MUST pintarse como texto. El botón «Editar» o «Ver» MUST seguir en su sitio, y los filtros, los avisos de cada regla, el recuento y el orden MUST NOT cambiar.

#### Scenario: El administrador edita
- **WHEN** un `ADMIN` pulsa «Editar» en las franjas prohibidas de «Religión» en 1º
- **THEN** llega a la cuadrícula de prohibidas de esa asignatura en ese curso

#### Scenario: El miembro ve
- **WHEN** un `MEMBER` pulsa «Ver» en el máximo al día de «Inglés» en 1º
- **THEN** llega a la carga de 1º en su vista de solo lectura

#### Scenario: El administrador pulsa el curso
- **GIVEN** una regla de franjas preferidas de «Matemáticas» en «1º Primaria» y una ventana de 1280 px
- **WHEN** un `ADMIN` pulsa «1º Primaria» en su fila
- **THEN** llega a `/cursos/<id>/carga/<asignatura>/preferidas`, el mismo destino que su «Editar»

#### Scenario: El miembro pulsa el curso
- **GIVEN** una regla de máximo al día de «Inglés» en «1º Primaria»
- **WHEN** un `MEMBER` pulsa «1º Primaria»
- **THEN** llega a la carga de 1º en su vista de solo lectura, como con «Ver»

#### Scenario: Curso en la fila de lista
- **GIVEN** una ventana de 360 px
- **WHEN** un usuario pulsa el curso en el `dd` «Curso» de una regla
- **THEN** llega al mismo destino que su botón

#### Scenario: Nombre accesible del curso
- **WHEN** un `ADMIN` llega con Tab al curso de la regla de máximo al día de «Matemáticas» en «1º Primaria»
- **THEN** se anuncia como enlace «1º Primaria: editar Máximo al día de Matemáticas» y está subrayado

#### Scenario: Con filtros activos
- **GIVEN** el filtro «Solo con avisos» activo
- **THEN** los cursos de las reglas visibles son enlaces y el recuento y los avisos no cambian
