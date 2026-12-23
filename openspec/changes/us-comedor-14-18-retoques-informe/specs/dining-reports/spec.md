## RENAMED Requirements

- FROM: `### Requirement: Sección «Por tipo de comida» en la pestaña «Día»`
- TO: `### Requirement: Sección «Totales por tipo de comida» en la pestaña «Día»`

## MODIFIED Requirements

### Requirement: Sección «Totales por tipo de comida» en la pestaña «Día»
La pestaña «Día» del informe MUST mostrar, entre los totales y las clases del día, una sección «Totales por tipo de comida» (`dining.report.mealTypes.title`; «Totals by meal type» en inglés) con un título de sección y una lista:
- cada tipo con su nombre escrito sobre el fondo de su color (el chip de pasar lista) y su cifra como texto, **a continuación del tipo en la misma línea**, separada por un espacio pequeño y sin repartir el espacio de la fila entre los dos (la cifra no se alinea al borde derecho de la tarjeta);
- «Sin tipo de comida» (`dining.report.mealTypes.none`) sin color de tipo, al final;
- en el orden de `mealTypes`.

Sin filas, MUST decir «Ningún asistente este día» (`dining.report.mealTypes.empty`), también en un día pendiente. Un día sin comedor (sin días en el informe) MUST NOT mostrar la sección, y «Mes» y «Calendario» tampoco. La sección MUST cumplir WCAG 2.1 AA con los 12 colores (sin violaciones de `axe`; el color nunca es la única pista) y MUST verse a 360 px sin desplazamiento horizontal. El texto «Por tipo de comida» MUST NOT aparecer en ningún sitio de la interfaz. Con un nombre de tipo largo, el nombre MUST partirse en varias líneas y la cifra seguir a la última.

#### Scenario: Ver los tipos de un día
- **GIVEN** la pestaña «Día» de un lunes con 4 «Sin gluten», 3 «Vegetariana» y 18 sin tipo
- **WHEN** el administrador mira el informe
- **THEN** ve la sección «Totales por tipo de comida» con «Sin gluten» 4 y «Vegetariana» 3 sobre su color y «Sin tipo de comida» 18 sin color, y la tarjeta de asistentes dice 25

#### Scenario: Cifra pegada al tipo
- **GIVEN** la pestaña «Día» con 12 «Vegetariana» y 3 «Sin gluten»
- **WHEN** el administrador mira la sección
- **THEN** cada fila muestra el chip del tipo y, a continuación en la misma línea, su cifra, sin que la cifra quede en el borde derecho de la tarjeta
- **AND** la distancia entre el chip y la cifra es la misma en todas las filas, también la de «Sin tipo de comida»

#### Scenario: Nombre de tipo largo a 360 px
- **GIVEN** un tipo con un nombre de 60 caracteres y una pantalla de 360 px
- **WHEN** el administrador mira su fila
- **THEN** el nombre se parte en varias líneas, la cifra sigue a la última y la página no se desplaza en horizontal

#### Scenario: Día sin asistentes o pendiente
- **GIVEN** la pestaña «Día» de un día de comedor sin listas, o de un día futuro
- **WHEN** el administrador mira el informe
- **THEN** la sección dice «Ningún asistente este día» y no muestra filas

#### Scenario: Día sin comedor
- **GIVEN** la pestaña «Día» de un sábado o de un día marcado sin comedor
- **WHEN** el administrador mira el informe
- **THEN** no aparece la sección «Totales por tipo de comida»

#### Scenario: Solo en «Día»
- **WHEN** el administrador abre «Mes» o «Calendario»
- **THEN** no aparece la sección «Totales por tipo de comida»

#### Scenario: Interfaz en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el administrador abre «Día»
- **THEN** la sección se titula «Totals by meal type», la fila sin tipo dice «No meal type» y, sin filas, «No attendees this day»

### Requirement: Tipos de comida en el documento exportado de un día
El documento exportado de un día de comedor MUST incluir, tras las cifras y antes de «Días de comedor», la tabla «Totales por tipo de comida» con el tipo y sus asistentes:
- las mismas filas y en el mismo orden que la pantalla;
- el nombre de cada tipo sobre su color, que también sale al imprimir;
- «Sin tipo de comida» sin color;
- el texto escapado.

Sin filas, la tabla se sustituye por «Ningún asistente este día». El documento de un día sin comedor y los de «Mes» y «Calendario» MUST NOT llevarla. Las demás tablas y cifras MUST NOT cambiar.

#### Scenario: Exportar los tipos de un día
- **GIVEN** la pestaña «Día» de un lunes con 4 «Sin gluten», 3 «Vegetariana» y 18 sin tipo
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el documento lleva la tabla «Totales por tipo de comida» con esas tres filas, «Sin gluten» y «Vegetariana» con el color de su tipo, y conserva «Días de comedor» y «Clases del día»

#### Scenario: Nombre de tipo con caracteres especiales
- **GIVEN** un tipo de comida llamado «Sin <b>gluten</b> & lactosa» con asistentes ese día
- **WHEN** el administrador exporta el día
- **THEN** el documento muestra el nombre como texto, escapado

#### Scenario: Título en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el administrador exporta un día con asistentes
- **THEN** la tabla se titula «Totals by meal type» y el texto «Por tipo de comida» no aparece

#### Scenario: Exportar un mes o un día sin comedor
- **WHEN** el administrador exporta «Mes», «Calendario» o un sábado
- **THEN** el documento no lleva la tabla «Totales por tipo de comida»

### Requirement: Expandir una clase en «Clases del día»
En la pestaña «Día» del informe, cada clase de «Clases del día» con lista MUST tener un botón para expandirla y plegarla. El botón:
- MUST llevar `aria-expanded` y `aria-controls`;
- MUST tener un nombre que incluya la clase («Ver alumnos de 1º Primaria A»);
- MUST funcionar con el teclado y medir al menos 44 px de alto.

Una clase sin lista MUST NOT poder expandirse. Al entrar y al cambiar de día, todas las clases MUST estar plegadas. Varias clases MAY estar abiertas a la vez.

Carga:
- Los alumnos MUST pedirse al expandir, y una clase ya cargada MUST NOT volver a pedirse mientras no cambie el día.
- Mientras se piden, MUST verse «Cargando…» con `role="status"`.
- Si la petición falla, MUST verse un aviso con «Reintentar» que no afecta al resto del informe.

Una clase expandida muestra «N asistentes» y, por cada alumno:
- «Apellidos, Nombre» y, **a continuación en la misma línea**, su tipo de comida como el chip de pasar lista (`MealTypeChip`: el nombre escrito sobre el fondo de su color, con contraste AA), o solo el nombre si no tiene tipo;
- las observaciones, o nada si no tiene;
- la marca «Añadido» si se añadió a mano ese día, con texto y no solo con color;
- «Alumno borrado», sin más datos, si su ficha ya no existe.

Ningún alumno MUST mostrar la marca «Beca».

Si la lista no tiene asistentes, MUST decir «Ningún alumno ha comido», sin lista de alumnos y sin «Exportar».

A 360 px, los alumnos MUST leerse sin desplazamiento horizontal, también con un nombre de tipo largo; el chip MUST pasar a la línea siguiente solo si no cabe junto al nombre. Todos los textos MUST salir de i18n (`es`, `en`). La lista MUST cumplir WCAG 2.1 AA con los 12 colores de tipo (sin violaciones de `axe`; el tipo se lee como texto y el color nunca es la única pista).

#### Scenario: Expandir y plegar una clase
- **GIVEN** un administrador en la pestaña «Día», con «1º A» con lista y 10 asistentes
- **WHEN** pulsa «Ver alumnos de 1º Primaria A»
- **THEN** el botón pasa a `aria-expanded="true"` y ve «10 asistentes» con los 10 alumnos en orden
- **AND** al pulsarlo de nuevo la clase se pliega

#### Scenario: Tipo de comida con su color
- **GIVEN** una clase expandida en la que Luis tiene «Vegetariana», que es verde, y Eva no tiene tipo
- **WHEN** el administrador mira sus filas
- **THEN** la de Luis muestra «Vegetariana» escrito sobre el fondo verde
- **AND** la de Eva no muestra ningún tipo de comida
- **AND** el chip de Luis está en la misma línea que su nombre, a continuación de él, y las observaciones y «Añadido» siguen en líneas propias debajo

#### Scenario: Nombre o tipo largos a 360 px
- **GIVEN** un alumno con un nombre largo y un tipo de 60 caracteres, y una pantalla de 360 px
- **WHEN** el administrador despliega la clase
- **THEN** el chip pasa a la línea siguiente solo si no cabe, ningún texto se corta y no hay desplazamiento horizontal

#### Scenario: Marcas y alumno borrado
- **GIVEN** una clase expandida con un alumno con beca, uno añadido a mano y uno cuya ficha se borró
- **WHEN** el administrador mira las filas
- **THEN** ve «Añadido» como texto en el alumno añadido, ninguna fila dice «Beca», y «Alumno borrado» sale al final sin nombre ni datos

#### Scenario: Clase sin lista y lista vacía
- **GIVEN** «1º B» sin lista y «1º C» con lista de 0 asistentes
- **WHEN** el administrador mira «Clases del día»
- **THEN** «1º B» muestra «Sin lista» sin botón de expandir
- **AND** «1º C» se expande y dice «Ningún alumno ha comido», sin «Exportar»

#### Scenario: Carga, error y reintento
- **GIVEN** que la petición de los alumnos tarda o falla
- **WHEN** el administrador expande la clase
- **THEN** ve «Cargando…» con `role="status"`, o un aviso con «Reintentar» mientras el resto del informe sigue visible
- **AND** al pulsar «Reintentar» se vuelve a pedir

#### Scenario: Sin peticiones repetidas y plegado al cambiar de día
- **GIVEN** «1º A» expandida y cargada
- **WHEN** el administrador la pliega y la vuelve a expandir
- **THEN** no se hace otra petición
- **AND** al cambiar de día todas las clases aparecen plegadas

#### Scenario: Pantalla estrecha
- **WHEN** el administrador expande una clase a 360 px
- **THEN** los alumnos y sus chips se leen en una lista sin desplazamiento horizontal y los botones miden al menos 44 px de alto

### Requirement: Página del informe
`/comedor/calendarios/:id/informe` (`DiningReportPage`, bajo `RequireRole role="ADMIN"`) MUST titularse «Informes» (`dining.report.title`; «Reports» en inglés), con el sobretítulo «Comedor», y MUST tener pestañas «Día», «Mes» y «Calendario»:
- **«Día»:** un campo de fecha dentro del periodo; por defecto hoy, o el último día del periodo si ya terminó.
- **«Mes»:** los meses del periodo; por defecto el actual o el último.
- **«Calendario»:** el periodo completo.

Cada vista pide su informe (una petición por cambio, con «Reintentar» y la vista «no existe» ante un `404`) y MUST mostrar:
- tarjetas con los asistentes, el «coste registrado» en euros con 2 decimales y el aviso «{n} días de comedor pasados sin lista no suman» si los hay, y «Cifras hasta hoy» si `upToToday`;
- en «Día», una fila por clase con sus asistentes y su coste, y «Sin lista» en las que no tienen, con el día señalado como «Incompleto» si es `INCOMPLETE`;
- en «Mes», primero la tabla de clases (curso · clase, asistentes y coste, con el botón «Asistencia» de cada una) y después la tabla de días (fecha, estado como texto, asistentes, precio y coste);
- en «Calendario», los días de comedor agrupados por meses (ver «Días de comedor por meses en la pestaña "Calendario"») y después la tabla de clases;
- «Exportar a HTML».

Cada calendario, vigente o archivado, MUST ofrecer en `/comedor/calendarios/:id` el enlace «Informes» (`dining.report.link`; «Reports» en inglés) a su informe. Además, el calendario vigente MUST ofrecerlo en `/comedor` (ver «Enlace al informe en el calendario vigente de `/comedor`»).

El nombre anterior, «Recuentos y coste» («Counts and cost» en inglés), MUST NOT aparecer en ningún texto de la interfaz ni de los documentos exportados. La ruta, la API y los permisos del informe MUST NOT cambiar con el nombre: una dirección guardada del informe sigue funcionando igual.

#### Scenario: Título de la página
- **GIVEN** un `ADMIN` con un calendario del comedor
- **WHEN** abre el informe de ese calendario
- **THEN** el título de la página es «Informes» y el sobretítulo, «Comedor»

#### Scenario: Interfaz en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el `ADMIN` abre el informe y el detalle de un calendario
- **THEN** el título y el enlace dicen «Reports» y no aparece «Counts and cost»

#### Scenario: Ningún texto antiguo
- **GIVEN** la interfaz en castellano
- **WHEN** se recorren `/comedor`, el detalle de un calendario, su informe y sus documentos exportados
- **THEN** «Recuentos y coste» no aparece en ningún sitio

#### Scenario: Dirección guardada
- **GIVEN** una dirección guardada `/comedor/calendarios/<id>/informe?vista=mes&mes=<mes>`
- **WHEN** el `ADMIN` la abre
- **THEN** ve el mismo informe que antes del cambio de nombre, con la misma vista

#### Scenario: Orden de las secciones en «Mes»
- **GIVEN** la pestaña «Mes» de un calendario
- **WHEN** el administrador recorre la página de arriba abajo, en pantalla ancha o a 360 px
- **THEN** ve las tarjetas de totales, «Clases» y «Días de comedor», en ese orden también en el DOM
- **AND** en «Calendario» sigue viendo «Días de comedor» por meses y después «Clases», y el documento exportado del mes conserva el orden de sus tablas

#### Scenario: Mes con días sin lista
- **GIVEN** un mes con 2 días pasados sin lista
- **WHEN** el administrador abre la pestaña «Mes»
- **THEN** ve el coste registrado, el aviso de los 2 días y esos días con el estado «Sin lista», sin agrupar

#### Scenario: Calendario archivado
- **GIVEN** un calendario archivado
- **WHEN** el administrador pulsa «Informes» en su detalle
- **THEN** ve su informe con las mismas cifras

### Requirement: Cuadrícula de asistencia de una clase en la pestaña «Mes»
En la pestaña «Mes» del informe, cada clase de la tabla «Clases» MUST tener un botón «Asistencia» para desplegar y plegar su cuadrícula del mes. En pantalla ancha la cuadrícula va en una fila de la tabla debajo de la clase, y en pantalla estrecha, debajo de su tarjeta. El botón:
- MUST llevar `aria-expanded` y `aria-controls`;
- MUST tener el nombre «Ver la asistencia de {curso} {clase}»;
- MUST funcionar con el teclado y medir al menos 44 px de alto.

Todas las clases MUST tener el botón, también las que tienen 0 asistentes. La pestaña «Calendario» MUST NOT tener el botón ni cuadrículas. Al entrar en «Mes» y al cambiar de mes, todas las clases MUST estar plegadas. Varias MAY estar abiertas a la vez.

Carga:
- La asistencia MUST pedirse al desplegar, una vez por clase y mes; plegar y volver a desplegar MUST NOT repetir la petición.
- Mientras se pide, MUST verse «Cargando…» con `role="status"`.
- Si falla, MUST verse un aviso con «Reintentar» dentro de la fila, sin afectar al resto del informe.

Con asistentes, la cuadrícula MUST ser una tabla con:
- el título «{curso} · {clase}: asistencia de {mes}» (`caption`);
- una columna por día de `days`, con el número del día y la inicial del día de la semana (`th scope="col"`), y una última columna «Días»;
- en la cabecera de cada día, su estado:
  - «s/l» en `NO_LIST`, con el texto oculto «Sin lista»;
  - «p» en `PENDING`, con el texto oculto «Pendiente»;
  - «—» en `NOT_EXPECTED`, con el texto oculto «La clase no existía»;
  - nada en `LISTED`;
- una leyenda bajo la tabla con esas tres marcas;
- una fila por alumno, en el orden de la respuesta, con «Apellidos, Nombre» y su tipo de comida como texto (`th scope="row"`), o «Alumno borrado» al final;
- en cada celda de día una «x» decorativa con el texto oculto «Asistió» si el alumno comió ese día, o vacía;
- en «Días», los días que comió el alumno;
- una última fila «Asistentes» con los asistentes de cada día y, en «Días», el total, que coincide con el de la clase en la tabla «Clases».

Los bordes: todas las celdas (cabeceras, alumnos, días, «Días» y «Asistentes») MUST llevar sus cuatro bordes de 1 px, colapsados para que entre dos celdas contiguas se vea una sola línea, también los de la columna fija al desplazarse.

El color: de un alumno con tipo de comida, la celda de su nombre y las celdas de los días en que comió (las de la «x») MUST llevar el fondo de su color de la paleta (`SUBJECT_COLOR_STYLES`) y el texto en el color de texto de la paleta (contraste AA). Los demás días de su fila y la celda del total MUST NOT llevar color, y tampoco ninguna celda de un alumno sin tipo ni la de «Alumno borrado». El tipo se lee siempre como texto: el color nunca es la única pista.

Sin asistentes, MUST verse «Ningún alumno de esta clase comió en el comedor este mes» en lugar de la tabla.

A 360 px, la cuadrícula MUST desplazarse en horizontal dentro de su contenedor, con la columna de los alumnos fija (`position: sticky`, fondo opaco) y la página sin desplazamiento horizontal. Todos los textos MUST salir de i18n (`es`, `en`) y la cuadrícula MUST cumplir WCAG 2.1 AA con los 12 colores de tipo (sin violaciones de `axe`). El documento exportado del mes MUST NOT incluir las cuadrículas.

#### Scenario: Desplegar y plegar una clase
- **GIVEN** un administrador en la pestaña «Mes» de diciembre, con «1º A» con 14 alumnos que comieron algún día
- **WHEN** pulsa «Ver la asistencia de 1º Primaria A»
- **THEN** el botón pasa a `aria-expanded="true"` y ve la tabla «1º Primaria · A: asistencia de diciembre de 2026» con una columna por día de comedor y 14 filas
- **AND** al pulsarlo de nuevo se pliega

#### Scenario: Marcas, color y totales
- **GIVEN** Marcos tiene «Sin gluten» (naranja) y comió el 3 y el 5, y Eva no tiene tipo y comió el 3
- **WHEN** el administrador mira la cuadrícula de su clase
- **THEN** la fila de Marcos tiene «x» en el 3 y el 5, «Sin gluten» escrito bajo su nombre y 2 en «Días»
- **AND** el fondo naranja solo está en la celda de su nombre y en las del 3 y el 5; los demás días y su total no tienen color
- **AND** ni el nombre ni las «x» de Eva tienen color
- **AND** la fila «Asistentes» dice 2 el 3 y 1 el 5, y su total coincide con el de la clase en la tabla «Clases»

#### Scenario: Todos los bordes
- **WHEN** el administrador despliega una cuadrícula
- **THEN** cada celda, también las de la cabecera, la columna «Días», la fila «Asistentes» y la columna fija, tiene sus cuatro bordes de 1 px visibles y entre dos celdas se ve una sola línea

#### Scenario: Estados de los días en la cabecera
- **GIVEN** un día pasado sin lista de la clase, hoy sin lista y días anteriores a la creación de la clase
- **WHEN** el administrador despliega la clase
- **THEN** sus cabeceras dicen «s/l», «p» y «—», cada una con su texto completo para el lector de pantalla, y la leyenda las explica

#### Scenario: Alumno borrado
- **GIVEN** un alumno de la clase cuya ficha se borró
- **WHEN** el administrador despliega la clase
- **THEN** «Alumno borrado» sale en la última fila de alumnos, con sus «x» y sin ningún color

#### Scenario: Clase sin asistentes
- **GIVEN** «1º C» sin ningún asistente en el mes
- **WHEN** el administrador pulsa «Ver la asistencia de 1º Primaria C»
- **THEN** ve «Ningún alumno de esta clase comió en el comedor este mes» y ninguna tabla

#### Scenario: Carga, error y reintento
- **GIVEN** que la petición de la asistencia tarda o falla
- **WHEN** el administrador despliega la clase
- **THEN** ve «Cargando…» con `role="status"`, o un aviso con «Reintentar» mientras el resto del informe sigue visible
- **AND** al pulsar «Reintentar» se vuelve a pedir

#### Scenario: Sin peticiones repetidas y plegado al cambiar de mes
- **GIVEN** «1º A» desplegada y cargada
- **WHEN** el administrador la pliega y la vuelve a desplegar
- **THEN** no se hace otra petición
- **AND** al cambiar de mes todas las clases aparecen plegadas

#### Scenario: Solo en «Mes»
- **WHEN** el administrador abre la pestaña «Calendario»
- **THEN** la tabla «Clases» no tiene botones «Asistencia»

#### Scenario: Pantalla estrecha
- **WHEN** el administrador despliega una clase con 23 días a 360 px
- **THEN** la cuadrícula se desplaza en horizontal con la columna de los alumnos fija, la página no se desplaza en horizontal y el botón mide al menos 44 px de alto

#### Scenario: Interfaz en inglés y accesibilidad
- **GIVEN** la interfaz en inglés y alumnos con cada uno de los 12 colores
- **WHEN** el administrador despliega una clase
- **THEN** los textos salen en inglés y `axe` no encuentra violaciones

### Requirement: Asistentes por tipo de comida de extremo a extremo
Los tests E2E MUST cubrir que un `ADMIN`, con alumnos de dos tipos de comida y otro sin tipo que asistieron un día:
- abre «Día», ve la sección «Totales por tipo de comida» con las cifras y los colores, y comprueba que suman los asistentes del día;
- exporta y el documento lleva la misma tabla;
- en «Mes» no ve la sección;
- a 360 px la página no se desplaza en horizontal (la ausencia de violaciones de `axe` con los 12 colores la cubren los tests de componente).

#### Scenario: Recorrido del administrador
- **GIVEN** un día con asistentes de «Sin gluten», de «Vegetariana» y sin tipo
- **WHEN** el administrador abre «Día», exporta y cambia a «Mes»
- **THEN** ve y descarga los recuentos por tipo, que suman los asistentes, y en «Mes» la sección no está

## ADDED Requirements

### Requirement: Exportar a CSV la cuadrícula de asistencia de una clase
En el panel de una clase desplegada de la pestaña «Mes» con al menos un alumno en su cuadrícula, MUST haber un botón «Exportar a CSV» (`dining.report.classMonth.exportCsv`; «Export to CSV» en inglés) con el nombre accesible «Exportar la asistencia de {curso} {clase} a CSV», alcanzable con el teclado y de al menos 44 px de alto. MUST NOT haber botón con la clase plegada, cargando, con error o sin asistentes en el mes.

El botón descarga, generado en el navegador con los datos ya cargados y sin ninguna petición nueva, el fichero `asistencia-comedor-<curso-clase>-<AAAA-MM>.csv` (por ejemplo `asistencia-comedor-1o-primaria-a-2026-12.csv`). El fichero MUST:
- estar en UTF-8 con marca BOM, separar las columnas con punto y coma y terminar cada línea con CRLF;
- entrecomillar, duplicando las comillas, las celdas que contengan punto y coma, comillas, comas o saltos de línea;
- empezar con un apóstrofo las celdas de texto que empiecen por `=`, `+`, `-` o `@`, para que la hoja de cálculo no las ejecute como fórmulas;
- tener como cabecera «Alumno», «Tipo de comida», una columna por día de comedor con su fecha `AAAA-MM-DD`, y «Días», en el orden de la pantalla;
- seguir con una fila «Estado» que dice «Sin lista», «Pendiente» o «La clase no existía» en los días con ese estado y nada en los días con lista;
- tener una fila por alumno en el orden de la pantalla, con «Apellidos, Nombre» (o «Alumno borrado»), su tipo de comida (vacío si no tiene), una «x» en los días que comió, la celda vacía en los demás y el total de días;
- acabar con la fila «Asistentes», con una celda vacía para el tipo, los asistentes de cada día con lista y, en «Días», el total, igual al de la clase en la tabla «Clases».

Los textos del fichero (cabeceras y estados) MUST salir de i18n (`es`, `en`). Son datos de menores y posiblemente de salud: el fichero MUST NOT guardarse ni enviarse a ningún sitio y ningún log ni evento MUST incluir sus datos. El documento HTML exportado del mes MUST NOT incluir las cuadrículas.

#### Scenario: Descargar la cuadrícula de una clase
- **GIVEN** la cuadrícula desplegada de «1º Primaria A» en diciembre de 2026, con Marcos (3 y 5) y Eva (3)
- **WHEN** el administrador pulsa «Exportar a CSV»
- **THEN** descarga `asistencia-comedor-1o-primaria-a-2026-12.csv` sin hacer ninguna petición al servidor
- **AND** su primera línea es la cabecera con los días, la segunda la fila «Estado», después una fila por alumno con sus «x» y su total de días, y la última «Asistentes»

#### Scenario: Formato para Excel en castellano
- **GIVEN** un alumno llamado «García López, Ana» y un tipo «Sin "gluten"; leve»
- **WHEN** el administrador exporta la clase
- **THEN** el fichero empieza por el BOM, separa con punto y coma y entrecomilla esas dos celdas, duplicando las comillas de la segunda
- **AND** las tildes se ven bien al abrirlo

#### Scenario: Celda que parece una fórmula
- **GIVEN** un tipo de comida llamado «=SUMA(A1)»
- **WHEN** el administrador exporta la clase
- **THEN** la celda del fichero empieza por un apóstrofo

#### Scenario: Sin cuadrícula no hay botón
- **GIVEN** una clase plegada, cargando, con error o sin ningún asistente en el mes
- **WHEN** el administrador mira su fila
- **THEN** no hay botón «Exportar a CSV»

#### Scenario: Interfaz en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el administrador exporta una clase con un día sin lista
- **THEN** el botón y las cabeceras salen en inglés y la fila de estado dice «No list»

### Requirement: Retoques del informe de extremo a extremo
Los tests E2E MUST cubrir que un `ADMIN`:
- en la pestaña «Día», ve «Totales por tipo de comida» con cada cifra pegada a su tipo, y en la lista desplegada de una clase el chip del tipo en la misma línea que el nombre del alumno;
- en «Mes», ve «Clases» antes que «Días de comedor», despliega una clase y ve los bordes de la cuadrícula, el color solo en el nombre y en las «x» de un alumno con tipo, y descarga su CSV con las filas esperadas;
- a 360 px, no tiene desplazamiento horizontal en ninguna de esas pantallas.

La ausencia de violaciones de `axe` con los 12 colores la cubren los tests de componente.

#### Scenario: Recorrido del administrador
- **GIVEN** una clase con Marta («Vegetariana») y Pablo (sin tipo) que comieron algún día del mes
- **WHEN** el administrador recorre «Día» y «Mes» y exporta la cuadrícula a CSV
- **THEN** ve los retoques de cada pantalla y el fichero descargado contiene a Marta y a Pablo con sus días
