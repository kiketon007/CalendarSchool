## ADDED Requirements

### Requirement: Nombre del alumno como enlace a su edición
En `/alumnos`, el nombre de cada alumno («Apellidos, Nombre») MUST ser, para los dos roles, un enlace a `/alumnos/{id}/editar`, la misma pantalla que abre «Editar», con el mismo estado de navegación que «Editar» (`{ listSearch: <búsqueda actual de la URL del listado> }`), para que al volver o al guardar se regrese al listado con los mismos filtros y la misma página. Va dentro del `th scope="row"` de su fila en la tabla y dentro del `h3` de su fila de lista por debajo de 768 px, que siguen siendo la cabecera de fila y el encabezado. Su nombre accesible MUST ser el nombre visible. MUST distinguirse del texto normal sin depender solo del color (subrayado), ser enfocable con Tab y activarse con Intro. El enlace «Editar» y el botón «Borrar» MUST seguir en su sitio y funcionar igual, y el orden, los filtros, la paginación, los datos y los estados MUST NOT cambiar. El tipo de comida y las observaciones MUST NOT aparecer en el listado, en la URL ni en ningún texto accesible, y el nombre del alumno MUST NOT constar en ningún evento de log.

#### Scenario: Nombre en la tabla
- **GIVEN** `/alumnos` lista a «García, Juan» en una ventana de 1280 px
- **WHEN** un `ADMIN` o un `MEMBER` pulsa el nombre «García, Juan»
- **THEN** llega a `/alumnos/<id>/editar` de ese alumno

#### Scenario: Nombre en la fila de lista
- **GIVEN** una ventana de 360 px
- **WHEN** un usuario pulsa el nombre de un alumno en su `h3`
- **THEN** llega a la edición de ese alumno

#### Scenario: Conserva filtros y página
- **GIVEN** el listado en `/alumnos?curso=<id>&pagina=2`
- **WHEN** se entra en un alumno pulsando su nombre y se guarda o se cancela
- **THEN** se vuelve a `/alumnos?curso=<id>&pagina=2`, igual que desde «Editar»

#### Scenario: Sin datos sensibles
- **WHEN** se inspeccionan el enlace del nombre, su `href` y su nombre accesible
- **THEN** solo contienen el nombre y el identificador del alumno, nunca el tipo de comida ni las observaciones

#### Scenario: Teclado y lector de pantalla
- **WHEN** un usuario llega al nombre con Tab y pulsa Intro
- **THEN** se anuncia como enlace «García, Juan», está subrayado y abre su edición
