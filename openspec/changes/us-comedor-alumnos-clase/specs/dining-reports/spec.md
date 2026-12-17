## ADDED Requirements

### Requirement: Alumnos de una clase en un día del informe
El sistema MUST ofrecer `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students`, de solo lectura y **solo para el rol `ADMIN`**. Devuelve `200` con `data.classList`, que contiene:
- `calendarId` y `date`;
- `classId`, `className` y `courseName`, con los nombres guardados en la lista de ese día;
- `attendees`;
- `students`, con los alumnos que constan como asistentes (`attended`) en la lista de esa clase y ese día de ese calendario, incluidos los añadidos a mano.

De cada alumno da `studentId`, `added` y los datos que constan hoy en su ficha: `lastName`, `firstName`, `foodType`, `observations` y `scholarship`, con `deleted: false`. Si la ficha ya no existe, el alumno sale con `deleted: true` y esos cinco campos a `null`, y cuenta en `attendees`.

El orden MUST ser por apellidos y después por nombre, con la comparación del castellano, y los alumnos borrados al final.

La respuesta MUST llevar `Cache-Control: no-store`. Los nombres, el tipo de comida, las observaciones y la beca MUST NOT escribirse en el log.

Errores:
- MUST responder `401` sin sesión, y `403` a un `MEMBER` antes de leer los parámetros.
- MUST responder `404` `NOT_FOUND`, sin revelar el motivo, cuando el calendario no existe o es de otro colegio, cuando `id` o `classId` no son UUID, o cuando no hay lista de esa clase ese día en ese calendario.
- MUST responder `400` `VALIDATION_ERROR` (`INVALID_FORMAT` en `date`) con una fecha que no existe.

Con 30 asistentes, la respuesta MUST tardar menos de 1 segundo.

#### Scenario: Asistentes de una clase con lista
- **GIVEN** la lista de «1º A» del lunes en el calendario vigente, con 10 alumnos con `attended` y 2 sin él
- **WHEN** un administrador pide sus alumnos
- **THEN** recibe `200` con `attendees: 10` y los 10 alumnos por apellidos y nombre, con su tipo de comida, sus observaciones, su beca y `added`

#### Scenario: Alumno borrado y alumno que cambió de clase
- **GIVEN** Ana asistió el lunes a «1º A» y después se borró su ficha, y Luis asistió a «1º A» y el martes pasó a «1º B»
- **WHEN** un administrador pide los alumnos de «1º A» del lunes
- **THEN** Luis aparece con sus datos actuales
- **AND** Ana aparece al final con `deleted: true` y sin nombre, tipo de comida, observaciones ni beca, y cuenta en `attendees`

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
- «Apellidos, Nombre», el tipo de comida y las observaciones, vacíos si no tiene;
- la marca «Beca» si la tiene y la marca «Añadido» si se añadió a mano ese día, las dos con texto y no solo con color;
- «Alumno borrado», sin más datos, si su ficha ya no existe.

Si la lista no tiene asistentes, MUST decir «Ningún alumno ha comido», sin lista de alumnos y sin «Exportar».

A 360 px, los alumnos MUST leerse sin desplazamiento horizontal. Todos los textos MUST salir de i18n (`es`, `en`).

#### Scenario: Expandir y plegar una clase
- **GIVEN** un administrador en la pestaña «Día», con «1º A» con lista y 10 asistentes
- **WHEN** pulsa «Ver alumnos de 1º Primaria A»
- **THEN** el botón pasa a `aria-expanded="true"` y ve «10 asistentes» con los 10 alumnos en orden
- **AND** al pulsarlo de nuevo la clase se pliega

#### Scenario: Marcas y alumno borrado
- **GIVEN** una clase expandida con un alumno con beca, uno añadido a mano y uno cuya ficha se borró
- **WHEN** el administrador mira las filas
- **THEN** ve «Beca» y «Añadido» como texto en sus alumnos, y «Alumno borrado» al final sin nombre ni datos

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
- **THEN** los alumnos se leen en una lista sin desplazamiento horizontal y los botones miden al menos 44 px de alto

### Requirement: Exportar la lista de una clase a HTML A4
Una clase expandida con al menos un asistente MUST tener un botón «Exportar». No hay botón de exportar en una clase plegada, sin lista o sin asistentes.

El botón descarga, generado en el navegador, un HTML autónomo para imprimir en A4 (`@page { size: A4 }`) solo de esa clase, con:
- el nombre del calendario;
- el curso y la clase con los nombres del día;
- la fecha;
- el total de asistentes;
- la tabla de alumnos en el mismo orden que la pantalla, con el tipo de comida, las observaciones y las marcas «Beca» y «Añadido».

Requisitos del documento:
- Los alumnos borrados salen al final como «Alumno borrado».
- MUST NOT llevar menús, botones, scripts ni recursos externos, y todo el texto MUST ir escapado.
- Las observaciones largas MUST partirse en varias líneas.
- El fichero MUST llamarse `lista-comedor-<curso-clase>-<fecha>.html`, sin tildes ni identificadores.

#### Scenario: Exportar una clase
- **GIVEN** «1º A» del 14 de diciembre de 2026 expandida, con 10 asistentes en el calendario «Comedor 2026-2027»
- **WHEN** el administrador pulsa «Exportar» en esa clase
- **THEN** descarga `lista-comedor-1o-primaria-a-2026-12-14.html`, con «Comedor 2026-2027», «1º Primaria A», la fecha, «10 asistentes» y los 10 alumnos en el mismo orden con sus datos
- **AND** el documento no tiene scripts, botones ni recursos externos

#### Scenario: Solo la clase exportada
- **GIVEN** dos clases expandidas
- **WHEN** el administrador exporta una
- **THEN** el documento contiene solo los alumnos de esa clase

#### Scenario: Texto escapado y observaciones largas
- **GIVEN** un alumno con `<script>` en las observaciones y un texto de 2000 caracteres
- **WHEN** se exporta su clase
- **THEN** el documento muestra el texto escapado y lo parte en varias líneas dentro del A4
