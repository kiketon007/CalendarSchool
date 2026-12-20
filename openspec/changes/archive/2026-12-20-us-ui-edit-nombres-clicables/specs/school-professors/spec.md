## ADDED Requirements

### Requirement: Nombre del profesor como enlace a su edición
En `/profesores`, el nombre de cada profesor («Apellido, Nombre») MUST ser, para los dos roles, un enlace a `/profesores/{id}/editar`, la misma pantalla que abre «Editar»: dentro del `th scope="row"` de su fila en la tabla y dentro del `h3` de su fila de lista por debajo de 768 px, que siguen siendo la cabecera de fila y el encabezado. Su nombre accesible MUST ser el nombre visible. MUST distinguirse del texto normal sin depender solo del color (subrayado), ser enfocable con Tab y activarse con Intro. Los enlaces «Editar» y «Disponibilidad» y el botón «Borrar» MUST seguir en su sitio y funcionar igual, y el orden, la búsqueda, la paginación, los datos y los estados de carga, vacío y error MUST NOT cambiar. El campo «Cargo» MUST seguir en el formulario de alta y de edición, con su validación y su guardado.

#### Scenario: Nombre en la tabla
- **GIVEN** `/profesores` lista a «García, Ana» en una ventana de 1280 px
- **WHEN** un `ADMIN` o un `MEMBER` pulsa el nombre «García, Ana»
- **THEN** llega a `/profesores/<id>/editar` de esa profesora

#### Scenario: Nombre en la fila de lista
- **GIVEN** una ventana de 360 px
- **WHEN** un usuario pulsa el nombre de un profesor en su `h3`
- **THEN** llega a la edición de ese profesor

#### Scenario: Teclado y lector de pantalla
- **WHEN** un usuario llega al nombre con Tab y pulsa Intro
- **THEN** se anuncia como enlace «García, Ana», está subrayado y abre su edición

#### Scenario: El cargo sigue en la edición
- **GIVEN** un profesor que es «Jefe de estudios»
- **WHEN** se abre su edición desde el nombre
- **THEN** el campo «Cargo» muestra «Jefe de estudios» y se guarda y se valida como antes

## MODIFIED Requirements

### Requirement: Página de listado de profesores
La página `/profesores` MUST colgar del layout de las páginas autenticadas, sin guarda de rol, y seguir el patrón de las páginas de listado (ver `list-page-layout`): cabecera con el sobretítulo «Equipo docente», el `h1` «Profesores», la descripción «Organiza el equipo docente, sus asignaturas, tutorías y disponibilidad.» y los enlaces «Resumen de carga» y «Crear profesor», y el bloque «Equipo docente». MUST pedir la lista una sola vez (también con `StrictMode`), mostrar un indicador con `role="status"` mientras carga y, si falla, un aviso con `role="alert"` y el botón «Reintentar», los dos dentro del bloque. Con profesores, MUST mostrar en la cabecera del bloque el total («1 profesor», «N profesores»); desde 768 px MUST mostrar una tabla con las columnas Nombre, Asignaturas, Tutoría y Acciones (sin columna «Cargo») y una fila por profesor, con el nombre («Apellido, Nombre») como cabecera de su fila; por debajo de 768 px, una fila de lista (`li`, sin tarjeta anidada) por profesor con el nombre como `h3`, los mismos datos y sus acciones, sin pintar las dos estructuras a la vez. El listado MUST NOT mostrar el cargo, ni en la tabla ni en las filas de lista: el cargo solo se ve y se cambia en el formulario de alta y de edición. El nombre MUST ser, para los dos roles, un enlace a `/profesores/{id}/editar` (ver «Nombre del profesor como enlace a su edición»). La tutoría MUST mostrarse como «Tutor de {curso} {clase}» («Tutor de 1º Primaria A») o «Sin tutoría» con el color secundario del tema. Cada profesor MUST tener un enlace «Editar» a `/profesores/{id}/editar` cuyo nombre accesible es «Editar {Apellido, Nombre}» y un botón «Borrar» cuyo nombre accesible es «Borrar {Apellido, Nombre}», que abre el diálogo de borrado; si no caben en su celda, las acciones MUST pasar a la línea siguiente. El listado MUST conservar el orden en que lo devuelve la API. Sin profesores, MUST mostrar «Todavía no hay profesores» dentro del bloque, sin total, búsqueda ni paginación. El enlace «Crear profesor» a `/profesores/nuevo` MUST estar siempre visible en la cabecera. Si llega desde la creación, MUST mostrar «Profesor «{nombre}» creado» en un `role="status"`; si llega desde la edición, «Profesor «{nombre}» actualizado» y, si otro profesor perdió su tutoría, «{nombre} queda sin tutoría»; estos avisos y los del borrado MUST ir entre la cabecera y el bloque. Los nombres y las asignaturas MUST pintarse como texto plano y, si son largos, partirse en varias líneas sin truncarse ni ensanchar la tabla. La página MUST NOT mostrar acciones ni columnas de funcionalidades que aún no existen ni recargar la lista por su cuenta, salvo cuando el diálogo de borrado descubre que un profesor ya no existe.

#### Scenario: Tabla en escritorio
- **GIVEN** un colegio con «García López, José María», jefe de estudios y tutor de la clase A de «1º Primaria», y una ventana de 1280 px
- **WHEN** un usuario abre `/profesores`
- **THEN** ve, dentro del bloque «Equipo docente» con «1 profesor», una tabla con las columnas Nombre, Asignaturas, Tutoría y Acciones, sin «Cargo», y esa fila con el nombre como enlace, «Tutor de 1º Primaria A», el enlace «Editar» y el botón «Borrar», sin «Jefe de estudios»

#### Scenario: Filas en móvil
- **GIVEN** una ventana de 360 px
- **WHEN** un usuario abre `/profesores`
- **THEN** ve una fila por profesor con su nombre como `h3` (y como enlace), los mismos datos sin el cargo, el enlace «Editar» y el botón «Borrar», ninguna tabla y ninguna tarjeta dentro del bloque

#### Scenario: Cabecera de la página
- **WHEN** un usuario abre `/profesores`
- **THEN** ve el sobretítulo «Equipo docente», el `h1` «Profesores», la descripción, «Resumen de carga» y «Crear profesor»

#### Scenario: Profesor sin tutoría
- **GIVEN** un profesor sin cargo y que no tutoriza ninguna clase
- **THEN** se muestra «Sin tutoría» y no se muestra «Sin cargo»

#### Scenario: Listado vacío
- **WHEN** un usuario de un colegio sin profesores abre `/profesores`
- **THEN** ve «Todavía no hay profesores» dentro del bloque y el enlace «Crear profesor», sin total, campo de búsqueda ni paginación

#### Scenario: Error al cargar
- **GIVEN** que la API responde `503`
- **WHEN** se abre `/profesores`
- **THEN** se ve dentro del bloque un aviso con `role="alert"` y «Reintentar», que vuelve a pedir la lista

#### Scenario: Aviso tras crear
- **WHEN** se llega a `/profesores` tras crear «Ana García»
- **THEN** se ve «Profesor «Ana García» creado» fuera del bloque, el profesor en el listado y la primera página

#### Scenario: Aviso tras editar
- **WHEN** se llega a `/profesores` tras editar a «Ana García» quitándole la clase a «Luis Pérez»
- **THEN** se ve «Profesor «Ana García» actualizado. Luis Pérez queda sin tutoría» en un `role="status"`
