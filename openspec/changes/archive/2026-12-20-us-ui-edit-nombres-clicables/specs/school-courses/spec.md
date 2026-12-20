## ADDED Requirements

### Requirement: Nombre del curso como enlace a su edición
En `/cursos`, el nombre de cada curso MUST ser, para los dos roles (los dos pueden editar cursos), un enlace a `/cursos/{id}/editar`, la misma pantalla que abre «Editar»: dentro del `th scope="row"` de su fila en la tabla y dentro del `h3` de su tarjeta por debajo de 768 px, que siguen siendo la cabecera de fila y el encabezado. Su nombre accesible MUST ser el nombre del curso. MUST distinguirse del texto normal sin depender solo del color (subrayado), ser enfocable con Tab y activarse con Intro. Los enlaces «Carga horaria», «Profesores» y «Editar» y el botón «Borrar» MUST seguir en su sitio y funcionar igual, y el orden, la búsqueda, los datos y los estados de carga, vacío y error MUST NOT cambiar. El nombre MUST seguir pintándose como texto plano dentro del enlace.

#### Scenario: Nombre en la tabla
- **GIVEN** `/cursos` lista «1º Primaria» en una ventana de 1280 px
- **WHEN** un `ADMIN` o un `MEMBER` pulsa el nombre «1º Primaria»
- **THEN** llega a `/cursos/<id>/editar` de ese curso

#### Scenario: Nombre en la tarjeta
- **GIVEN** una ventana de 360 px
- **WHEN** un usuario pulsa el nombre «1º Primaria» en el `h3` de su tarjeta
- **THEN** llega a la edición de ese curso

#### Scenario: Teclado y lector de pantalla
- **WHEN** un usuario llega al nombre con Tab y pulsa Intro
- **THEN** se anuncia como enlace «1º Primaria», está subrayado y abre su edición

#### Scenario: Se mantienen las acciones
- **WHEN** se abre `/cursos` con cursos
- **THEN** cada curso sigue teniendo «Carga horaria», «Profesores», «Editar» y «Borrar», con sus mismos destinos

#### Scenario: Con una búsqueda activa
- **GIVEN** que la búsqueda deja solo «1º Primaria»
- **THEN** su nombre es un enlace y la línea «Mostrando 1 de N cursos» no cambia
