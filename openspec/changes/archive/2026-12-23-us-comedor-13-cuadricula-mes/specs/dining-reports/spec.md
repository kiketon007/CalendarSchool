## ADDED Requirements

### Requirement: Asistencia de una clase en un mes del informe
El sistema MUST ofrecer `GET /api/dining/calendars/{id}/report/classes/{classId}/months/{month}` (`getDiningClassMonth`), de solo lectura y **solo para el rol `ADMIN`**, para un calendario del colegio vigente o archivado. `month` es un mes `AAAA-MM` y el rango es su primer y su último día recortados al periodo del calendario, el mismo que pide el cliente para el informe del mes.

Devuelve `200` con `data.classMonth`, que contiene:
- `calendarId`, `month`, `from` y `to` (el rango recortado);
- `classId`, `className` y `courseName`: los nombres guardados en la última lista de la clase en el rango, o los actuales si no tiene ninguna;
- `attendees`: la suma de los asistentes de los días, igual a los `attendees` de esa clase en `classes` del informe del mismo rango;
- `days`: un elemento por día de comedor del rango (laborable y no marcado sin comedor), en orden, con `date`, `status` y `attendees`;
- `students`: un elemento por alumno con `attended` en alguna lista de la clase en el rango (también los añadidos a mano).

El `status` de un día es uno de estos:
- `LISTED`: la clase tiene lista ese día (también hoy, y también con 0 asistentes);
- `NO_LIST`: un día pasado en que la clase se esperaba (creada ese día o antes, en hora de Madrid) y no tiene lista;
- `PENDING`: hoy o un día futuro, sin lista, en que la clase se espera;
- `NOT_EXPECTED`: un día sin lista en que la clase no se esperaba, porque se creó después o porque ya no existe.

Un día sin lista lleva `attendees: 0`.

De cada alumno da `studentId`, `attendedDates` (las fechas en que asistió, en orden) y los datos que constan hoy en su ficha: `lastName`, `firstName` y `mealType` (`StudentMealType` `{ id, name, color }` o `null`, también si hoy no tiene comedor), con `deleted: false`. Si la ficha ya no existe, o es de otro colegio, sale con `deleted: true` y esos tres campos a `null`, y sus fechas cuentan. Un alumno que cambió de clase sale en cada clase con las fechas de sus listas.

El orden de los alumnos es el de la lista de una clase en un día: por apellidos y después por nombre, con la comparación del castellano, y los borrados al final por `studentId`.

La respuesta MUST llevar `Cache-Control: no-store`, y los nombres y los tipos de comida MUST NOT escribirse en el log. Se resuelve con un número fijo de consultas (la clase, las listas del rango con sus asistencias `attended` y las fichas de esos alumnos), sin una consulta por alumno ni por día, y con 30 alumnos y 23 días MUST responder en menos de 1 segundo.

Errores:
- `401` sin sesión, y `403` a un `MEMBER` antes de leer los parámetros.
- `404` `NOT_FOUND`, sin revelar el motivo, cuando:
  - el calendario no existe o es de otro colegio;
  - `id` o `classId` no son UUID;
  - la clase no es del colegio y no tiene ninguna lista en el rango de ese calendario (una clase borrada con listas en el mes sí responde `200`).
- `400` `VALIDATION_ERROR` con `INVALID_FORMAT` en `month` si no es un mes `AAAA-MM` real, y con `OUT_OF_RANGE` en `month` si ningún día del mes cae en el periodo.

`docs/api-spec.yml` MUST documentar la operación con seguridad Bearer, `Cache-Control: no-store`, las respuestas `200`, `400`, `401`, `403`, `404`, `500` y `503`, el parámetro `DiningReportMonth` y los esquemas `DiningClassMonthResponse`, `DiningClassMonth`, `DiningClassMonthDay`, `DiningClassMonthDayStatus` y `DiningClassMonthStudent`.

#### Scenario: Asistencia de una clase en un mes
- **GIVEN** «1º A», que el 3 y el 5 de diciembre pasó lista con Marcos asistiendo los dos días y Eva solo el 3
- **WHEN** un administrador pide la asistencia de «1º A» en `2026-12`
- **THEN** recibe `200` con un día por día de comedor de diciembre, el 3 con `attendees: 2` y el 5 con `attendees: 1`, ambos `LISTED`
- **AND** Eva y Marcos, por apellidos, con `attendedDates` `["2026-12-03"]` y `["2026-12-03", "2026-12-05"]`, y `attendees: 3`

#### Scenario: Estados de los días para la clase
- **GIVEN** hoy es el 18 de diciembre, «1º A» no pasó lista el 4 y aún no ha pasado la de hoy
- **WHEN** un administrador pide la asistencia de «1º A» en `2026-12`
- **THEN** el 4 es `NO_LIST`, el 18 y los días siguientes son `PENDING`, y los fines de semana y los días sin comedor no aparecen

#### Scenario: Clase creada a mitad de mes
- **GIVEN** «1º D», creada el 15 de diciembre
- **WHEN** un administrador pide su asistencia en `2026-12`
- **THEN** los días de comedor del 1 al 14 son `NOT_EXPECTED` y los siguientes, `NO_LIST`, `LISTED` o `PENDING` según corresponda

#### Scenario: Total igual al del informe del mes
- **GIVEN** un mes con varias listas de «1º A», alumnos añadidos y un alumno borrado
- **WHEN** un administrador pide la asistencia de «1º A» en ese mes y el informe del mismo rango
- **THEN** `attendees` de la asistencia es el de «1º A» en `classes` del informe
- **AND** la suma de las fechas de todos los alumnos es ese mismo total

#### Scenario: Tipo de comida de hoy, alumno borrado y alumno que cambió de clase
- **GIVEN** Luis comió en «1º A» el 3, tiene hoy «Sin gluten» (naranja) y el 10 pasó a «1º B»; Ana comió en «1º A» el 4 y después se borró su ficha
- **WHEN** un administrador pide la asistencia de «1º A» en `2026-12`
- **THEN** Luis sale con `mealType` `{ name: "Sin gluten", color: "orange" }` y `attendedDates` `["2026-12-03"]`
- **AND** Ana sale al final con `deleted: true`, sin nombre ni tipo, y su fecha cuenta en el día y en `attendees`

#### Scenario: Nombres guardados y clase borrada
- **GIVEN** «1º A» pasó lista el 3 y el 5 y después se renombró a «1º Primaria A» y se borró
- **WHEN** un administrador pide su asistencia en `2026-12`
- **THEN** recibe `200` con `className` y `courseName` de la lista del 5, y los días sin lista son `NOT_EXPECTED`

#### Scenario: Clase sin asistentes en el mes
- **GIVEN** «1º C», que existe y no tiene ninguna lista con asistentes en diciembre
- **WHEN** un administrador pide su asistencia en `2026-12`
- **THEN** recibe `200` con `students` vacío, `attendees: 0` y sus días con su estado

#### Scenario: Mes recortado al periodo
- **GIVEN** un calendario que empieza el 8 de septiembre
- **WHEN** un administrador pide `2026-09`
- **THEN** `from` es el 8 de septiembre y `days` solo tiene días desde el 8

#### Scenario: Mes inválido o fuera del periodo
- **WHEN** un administrador pide el mes `2026-13`, o un mes sin ningún día en el periodo del calendario
- **THEN** recibe `400` con `VALIDATION_ERROR` e `INVALID_FORMAT` u `OUT_OF_RANGE` en `month`

#### Scenario: Otra clase, otro calendario u otro colegio
- **GIVEN** una clase o un calendario de otro colegio, un `classId` que no es UUID, o una clase borrada sin listas en el mes
- **WHEN** un administrador pide su asistencia
- **THEN** recibe `404` con `NOT_FOUND` y sin datos

#### Scenario: Un miembro o una petición sin sesión
- **WHEN** un `MEMBER` pide la asistencia de una clase en un mes, o se pide sin token
- **THEN** recibe `403` o `401` respectivamente, sin revelar si la clase existe

#### Scenario: Sin datos de alumnos en el log
- **WHEN** un administrador pide la asistencia de una clase con alumnos con tipo de comida
- **THEN** la respuesta lleva `Cache-Control: no-store` y el log no contiene sus nombres ni los nombres de sus tipos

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

El color: en la fila de un alumno con tipo de comida, todas sus celdas, también la del nombre y la del total, MUST llevar el fondo de su color de la paleta (`SUBJECT_COLOR_STYLES`) y el texto en el color de texto de la paleta (contraste AA). Las filas sin tipo y la de «Alumno borrado» MUST NOT llevar color. El tipo se lee siempre como texto: el color nunca es la única pista.

Sin asistentes, MUST verse «Ningún alumno de esta clase comió en el comedor este mes» en lugar de la tabla.

A 360 px, la cuadrícula MUST desplazarse en horizontal dentro de su contenedor, con la columna de los alumnos fija (`position: sticky`, fondo opaco) y la página sin desplazamiento horizontal. Todos los textos MUST salir de i18n (`es`, `en`) y la cuadrícula MUST cumplir WCAG 2.1 AA con los 12 colores de tipo (sin violaciones de `axe`). El documento exportado del mes MUST NOT incluir las cuadrículas.

#### Scenario: Desplegar y plegar una clase
- **GIVEN** un administrador en la pestaña «Mes» de diciembre, con «1º A» con 14 alumnos que comieron algún día
- **WHEN** pulsa «Ver la asistencia de 1º Primaria A»
- **THEN** el botón pasa a `aria-expanded="true"` y ve la tabla «1º Primaria · A: asistencia de diciembre de 2026» con una columna por día de comedor y 14 filas
- **AND** al pulsarlo de nuevo se pliega

#### Scenario: Marcas, color de la fila y totales
- **GIVEN** Marcos tiene «Sin gluten» (naranja) y comió el 3 y el 5, y Eva no tiene tipo y comió el 3
- **WHEN** el administrador mira la cuadrícula de su clase
- **THEN** la fila de Marcos tiene «x» en el 3 y el 5, «Sin gluten» escrito bajo su nombre, el fondo naranja en todas sus celdas y 2 en «Días»
- **AND** la fila de Eva no tiene color
- **AND** la fila «Asistentes» dice 2 el 3 y 1 el 5, y su total coincide con el de la clase en la tabla «Clases»

#### Scenario: Estados de los días en la cabecera
- **GIVEN** un día pasado sin lista de la clase, hoy sin lista y días anteriores a la creación de la clase
- **WHEN** el administrador despliega la clase
- **THEN** sus cabeceras dicen «s/l», «p» y «—», cada una con su texto completo para el lector de pantalla, y la leyenda las explica

#### Scenario: Alumno borrado
- **GIVEN** un alumno de la clase cuya ficha se borró
- **WHEN** el administrador despliega la clase
- **THEN** «Alumno borrado» sale en la última fila de alumnos, sin color, con sus «x»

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

### Requirement: Cuadrícula de asistencia del mes de extremo a extremo
Un test E2E con Cypress MUST recorrer, contra el build, la cuadrícula de una clase en la pestaña «Mes»:
- un administrador con un tipo de comida con color;
- una clase con alumnos con tipo y sin él, que pasaron lista algún día del mes;
- al desplegarla, las «x», el color de la fila y los totales;
- a 360 px, sin desplazamiento horizontal de la página.

#### Scenario: Cuadrícula de una clase
- **GIVEN** un administrador con «Vegetariana» y una clase con Marta (vegetariana) y Pablo (sin tipo), que comieron algún día del mes
- **WHEN** abre la pestaña «Mes» y despliega la clase
- **THEN** ve las «x» de cada uno, la fila de Marta con el color de «Vegetariana», la de Pablo sin color y los totales que coinciden con la tabla «Clases»
- **AND** a 360 px la página no se desplaza en horizontal
