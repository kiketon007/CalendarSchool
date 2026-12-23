## MODIFIED Requirements

### Requirement: Alumnos de una clase en un día del informe
El sistema MUST ofrecer `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students`, de solo lectura y **solo para el rol `ADMIN`**. Devuelve `200` con `data.classList`, que contiene:
- `calendarId` y `date`;
- `classId`, `className` y `courseName`, con los nombres guardados en la lista de ese día;
- `attendees`;
- `students`, con los alumnos que constan como asistentes (`attended`) en la lista de esa clase y ese día de ese calendario, incluidos los añadidos a mano.

De cada alumno da `studentId`, `added` y los datos que constan hoy en su ficha: `lastName`, `firstName`, `mealType` y `observations`, con `deleted: false`. Si la ficha ya no existe, el alumno sale con `deleted: true` y esos cuatro campos a `null`, y cuenta en `attendees`. `mealType` MUST ser el tipo de comida del catálogo que tiene hoy el alumno en su ficha (`{ id, name, color }`, el esquema `StudentMealType`), o `null` si no tiene, también si hoy no tiene comedor. La respuesta MUST NOT incluir la beca (`scholarship`) ni `foodType`, y el backend MUST NOT leer la beca para esta respuesta (US-COMEDOR-12).

El orden MUST ser por apellidos y después por nombre, con la comparación del castellano, y los alumnos borrados al final.

La respuesta MUST llevar `Cache-Control: no-store`. Los nombres, el tipo de comida y las observaciones MUST NOT escribirse en el log.

Errores:
- MUST responder `401` sin sesión, y `403` a un `MEMBER` antes de leer los parámetros.
- MUST responder `404` `NOT_FOUND`, sin revelar el motivo, cuando el calendario no existe o es de otro colegio, cuando `id` o `classId` no son UUID, o cuando no hay lista de esa clase ese día en ese calendario.
- MUST responder `400` `VALIDATION_ERROR` (`INVALID_FORMAT` en `date`) con una fecha que no existe.

Con 30 asistentes, la respuesta MUST tardar menos de 1 segundo.

#### Scenario: Asistentes de una clase con lista
- **GIVEN** la lista de «1º A» del lunes en el calendario vigente, con 10 alumnos con `attended` y 2 sin él
- **WHEN** un administrador pide sus alumnos
- **THEN** recibe `200` con `attendees: 10` y los 10 alumnos por apellidos y nombre, con su tipo de comida, sus observaciones y `added`
- **AND** ningún alumno lleva `scholarship` ni `foodType`

#### Scenario: Alumno borrado y alumno que cambió de clase
- **GIVEN** Ana asistió el lunes a «1º A» y después se borró su ficha, y Luis asistió a «1º A» y el martes pasó a «1º B»
- **WHEN** un administrador pide los alumnos de «1º A» del lunes
- **THEN** Luis aparece con sus datos actuales
- **AND** Ana aparece al final con `deleted: true` y sin nombre, tipo de comida ni observaciones, y cuenta en `attendees`

#### Scenario: Tipo de comida del catálogo con su color
- **GIVEN** Luis asistió el lunes a «1º A» y tiene en su ficha el tipo «Sin gluten», de color naranja, y Eva asistió sin tipo de comida
- **WHEN** un administrador pide los alumnos de «1º A» del lunes
- **THEN** Luis aparece con `mealType` `{ id, name: "Sin gluten", color: "orange" }` y Eva con `mealType: null`

#### Scenario: Añadido sin comedor con su tipo conservado
- **GIVEN** Pablo no tiene comedor, conserva «Vegetariana» en su ficha y se le añadió a mano a la lista del lunes
- **WHEN** un administrador pide los alumnos de esa clase del lunes
- **THEN** Pablo aparece con `added: true` y `mealType` «Vegetariana» con su color

#### Scenario: Lista con cero asistentes
- **GIVEN** «1º C» guardó la lista del lunes sin ningún asistente
- **WHEN** un administrador pide sus alumnos
- **THEN** recibe `200` con `attendees: 0` y `students` vacío

#### Scenario: Nombres del día en que se pasó lista
- **GIVEN** la clase se renombró a «1º Primaria A» después del lunes
- **WHEN** un administrador pide los alumnos del lunes
- **THEN** `className` y `courseName` son los guardados en la lista de ese lunes

#### Scenario: Calendario archivado
- **GIVEN** un calendario archivado con la lista de «1º A» de un día
- **WHEN** un administrador pide sus alumnos
- **THEN** recibe `200` con los asistentes tal como constan hoy en su lista

#### Scenario: Sin lista, otro calendario u otro colegio
- **GIVEN** «1º B» no tiene lista el lunes, o la clase o el calendario son de otro colegio, o el `classId` no es un UUID
- **WHEN** un administrador pide sus alumnos
- **THEN** recibe `404` con `NOT_FOUND` y sin datos

#### Scenario: Fecha que no existe
- **WHEN** un administrador pide los alumnos del día `2026-02-30`
- **THEN** recibe `400` con `VALIDATION_ERROR` e `INVALID_FORMAT` en `date`

#### Scenario: Un miembro o una petición sin sesión
- **WHEN** un `MEMBER` pide los alumnos de una clase, o se piden sin token
- **THEN** recibe `403` o `401` respectivamente, sin revelar si la lista existe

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
- «Apellidos, Nombre»;
- su tipo de comida como el chip de pasar lista (`MealTypeChip`: el nombre escrito sobre el fondo de su color, con contraste AA), o nada si no tiene tipo;
- las observaciones, o nada si no tiene;
- la marca «Añadido» si se añadió a mano ese día, con texto y no solo con color;
- «Alumno borrado», sin más datos, si su ficha ya no existe.

Ningún alumno MUST mostrar la marca «Beca».

Si la lista no tiene asistentes, MUST decir «Ningún alumno ha comido», sin lista de alumnos y sin «Exportar».

A 360 px, los alumnos MUST leerse sin desplazamiento horizontal, también con un nombre de tipo largo. Todos los textos MUST salir de i18n (`es`, `en`). La lista MUST cumplir WCAG 2.1 AA con los 12 colores de tipo (sin violaciones de `axe`; el tipo se lee como texto y el color nunca es la única pista).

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

### Requirement: Exportar la lista de una clase a HTML A4
Una clase expandida con al menos un asistente MUST tener un botón «Exportar». No hay botón de exportar en una clase plegada, sin lista o sin asistentes.

El botón descarga, generado en el navegador, un HTML autónomo para imprimir en A4 (`@page { size: A4 }`) solo de esa clase, con:
- el nombre del calendario;
- el curso y la clase con los nombres del día;
- la fecha;
- el total de asistentes;
- la tabla de alumnos en el mismo orden que la pantalla, con las columnas Alumno, Tipo de comida, Observaciones y Marcas.

En la tabla:
- el tipo de comida MUST ir escrito sobre el fondo de su color (el mismo chip en línea que el documento del informe de un día), que también sale al imprimir (`print-color-adjust: exact`); sin tipo, la celda queda vacía;
- «Marcas» MUST llevar solo «Añadido», en los alumnos añadidos a mano; el documento MUST NOT llevar la beca.

Requisitos del documento:
- Los alumnos borrados salen al final como «Alumno borrado».
- MUST NOT llevar menús, botones, scripts ni recursos externos, y todo el texto MUST ir escapado, también el nombre del tipo.
- Las observaciones largas MUST partirse en varias líneas.
- El fichero MUST llamarse `lista-comedor-<curso-clase>-<fecha>.html`, sin tildes ni identificadores.

#### Scenario: Exportar una clase
- **GIVEN** «1º A» del 14 de diciembre de 2026 expandida, con 10 asistentes en el calendario «Comedor 2026-2027»
- **WHEN** el administrador pulsa «Exportar» en esa clase
- **THEN** descarga `lista-comedor-1o-primaria-a-2026-12-14.html`, con «Comedor 2026-2027», «1º Primaria A», la fecha, «10 asistentes» y los 10 alumnos en el mismo orden con sus datos
- **AND** el documento no tiene scripts, botones ni recursos externos

#### Scenario: Tipo de comida con su color y sin beca
- **GIVEN** una clase con Luis, con «Vegetariana» (verde) y beca, Eva sin tipo y Pablo añadido a mano
- **WHEN** el administrador exporta la clase
- **THEN** la fila de Luis lleva «Vegetariana» sobre el fondo verde de la paleta y sin «Beca», la celda de tipo de Eva está vacía y la de Pablo dice «Añadido» en «Marcas»
- **AND** el documento no contiene «Beca»

#### Scenario: Solo la clase exportada
- **GIVEN** dos clases expandidas
- **WHEN** el administrador exporta una
- **THEN** el documento contiene solo los alumnos de esa clase

#### Scenario: Texto escapado y observaciones largas
- **GIVEN** un alumno con `<script>` en las observaciones y un texto de 2000 caracteres, y un tipo de comida llamado «Sin <b>gluten</b> & lactosa»
- **WHEN** se exporta su clase
- **THEN** el documento muestra los textos escapados y parte las observaciones en varias líneas dentro del A4

## ADDED Requirements

### Requirement: Lista de una clase con su tipo de comida de extremo a extremo
Los tests E2E MUST cubrir que un `ADMIN`, con una clase con lista en la que asistieron un alumno con un tipo de comida y beca, otro sin tipo y otro añadido a mano:
- despliega la clase en «Día» y ve el tipo sobre su color, sin «Beca», con «Añadido» en el añadido;
- exporta la clase y el documento lleva el tipo con su color y no lleva «Beca»;
- a 360 px la lista desplegada no se desplaza en horizontal.

La ausencia de violaciones de `axe` con los 12 colores la cubren los tests de componente.

#### Scenario: Recorrido del administrador
- **GIVEN** una clase con lista con un alumno «Vegetariana» con beca, uno sin tipo y uno añadido
- **WHEN** el administrador despliega la clase y la exporta
- **THEN** ve y descarga el tipo con su color, sin beca, y con «Añadido» en el alumno añadido
