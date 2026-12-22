## MODIFIED Requirements

### Requirement: Alumnos de una clase en un día del informe
El sistema MUST ofrecer `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students`, de solo lectura y **solo para el rol `ADMIN`**. Devuelve `200` con `data.classList`, que contiene:
- `calendarId` y `date`;
- `classId`, `className` y `courseName`, con los nombres guardados en la lista de ese día;
- `attendees`;
- `students`, con los alumnos que constan como asistentes (`attended`) en la lista de esa clase y ese día de ese calendario, incluidos los añadidos a mano.

De cada alumno da `studentId`, `added` y los datos que constan hoy en su ficha: `lastName`, `firstName`, `foodType`, `observations` y `scholarship`, con `deleted: false`. Si la ficha ya no existe, el alumno sale con `deleted: true` y esos cinco campos a `null`, y cuenta en `attendees`. `foodType` MUST ser el nombre actual del tipo de comida del catálogo que tiene el alumno en su ficha (US-CONFIG-MEALS_c), o `null` si no tiene; el campo conserva su nombre y su forma de texto (el color lo añadirán US-COMEDOR-12 y 13).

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

#### Scenario: Tipo de comida del catálogo
- **GIVEN** Luis asistió el lunes a «1º A» y tiene en su ficha el tipo «Sin gluten», y Eva asistió sin tipo de comida
- **WHEN** un administrador pide los alumnos de «1º A» del lunes
- **THEN** Luis aparece con `foodType: "Sin gluten"` y Eva con `foodType: null`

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
