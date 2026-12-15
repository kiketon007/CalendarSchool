## MODIFIED Requirements

### Requirement: Errores de validación por campo
Los errores de validación de la entrada MUST responder `400` con el código `VALIDATION_ERROR` y un elemento en `details` por cada campo inválido, con la forma `{ "field": "<nombre del campo>", "code": "<código de campo>" }`. Los códigos de campo MUST ser genéricos y reutilizables entre historias: `REQUIRED`, `INVALID_LENGTH`, `INVALID_FORMAT`, `INVALID_CHARACTERS`, `WEAK_PASSWORD`, `DUPLICATE` (un elemento repetido de una lista), `NOT_FOUND` (un campo que apunta a algo que no existe en el colegio), `NOT_ALLOWED` (un campo que no se admite por el valor de otro campo), `INVALID_RANGE` (el final de un intervalo no es posterior a su inicio), `TOO_LONG` (un intervalo que supera la duración máxima), `OVERLAP` (un intervalo que empieza antes de que acabe el anterior) y `OUT_OF_RANGE` (un número o una fecha fuera de su intervalo permitido). El frontend MUST traducir la pareja campo-código mediante i18n y mostrar el mensaje bajo el campo correspondiente. El contrato MUST definirlo como respuesta reutilizable `ValidationError` en `components.responses`.

#### Scenario: Error de validación documentado
- **GIVEN** `docs/api-spec.yml`
- **WHEN** se consulta la respuesta reutilizable `ValidationError`
- **THEN** su cuerpo usa el formato de error común con el código `VALIDATION_ERROR` y `details` como lista de objetos `{ field, code }`
- **AND** `code` solo admite `REQUIRED`, `INVALID_LENGTH`, `INVALID_FORMAT`, `INVALID_CHARACTERS`, `WEAK_PASSWORD`, `DUPLICATE`, `NOT_FOUND`, `NOT_ALLOWED`, `INVALID_RANGE`, `TOO_LONG`, `OVERLAP` y `OUT_OF_RANGE`

#### Scenario: Campo no admitido por el valor de otro
- **GIVEN** un cuerpo en el que un campo solo se admite según el valor de otro (p. ej. la beca de comedor de un alumno que no come en el comedor)
- **WHEN** se envía con ese campo
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `{ "field": "<campo>", "code": "NOT_ALLOWED" }`

#### Scenario: Intervalos de tiempo
- **GIVEN** un calendario con un periodo que acaba antes de empezar, otro de 100 minutos y otro que empieza antes de que acabe el anterior
- **WHEN** se envía
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `INVALID_RANGE`, `TOO_LONG` y `OVERLAP` en el campo de cada periodo

#### Scenario: Número fuera de su intervalo
- **GIVEN** una asignatura con un curso de 0 sesiones semanales y otro de 6
- **WHEN** se envía
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `OUT_OF_RANGE` en `courses[<i>].sessionsPerWeek` de cada uno

#### Scenario: Fecha fuera de su intervalo
- **GIVEN** un calendario del comedor que acaba el 2027-06-30
- **WHEN** se guardan sus días sin comedor con el 2027-07-15
- **THEN** la respuesta es `400 VALIDATION_ERROR` con `OUT_OF_RANGE` en `closedDays[<i>]`

## ADDED Requirements

### Requirement: Conflictos del calendario del comedor
La API MUST responder `409` con el formato de error común y:
- `DINING_CALENDAR_ALREADY_EXISTS` cuando se crea o se renombra un calendario del comedor con un nombre que ya usa otro calendario del comedor del mismo colegio, vigente o archivado (comparado sin mayúsculas ni espacios sobrantes);
- `DINING_CALENDAR_ALREADY_ACTIVE` cuando se crea un calendario del comedor y el colegio ya tiene uno vigente;
- `DINING_CALENDAR_ARCHIVED` cuando se intenta modificar o archivar un calendario del comedor archivado.

Los tres códigos MUST estar a la vez en el enum `ErrorCode` del contrato y en `ERROR_CODES` del backend, y el contrato MUST documentarlos en las respuestas `409` de sus operaciones. La traducción de las violaciones de los índices únicos a los dos primeros MUST hacerla el repositorio por el nombre del índice, y solo `errorHandler` MUST convertir los errores en la respuesta HTTP.

#### Scenario: Códigos alineados
- **WHEN** se ejecutan los tests de `appError`
- **THEN** `ERROR_CODES` y el enum `ErrorCode` del contrato contienen `DINING_CALENDAR_ALREADY_EXISTS`, `DINING_CALENDAR_ALREADY_ACTIVE` y `DINING_CALENDAR_ARCHIVED`

#### Scenario: Ya hay uno vigente
- **GIVEN** un colegio con un calendario del comedor vigente
- **WHEN** se crea otro
- **THEN** la respuesta es `409` con `success: false` y `error.code` igual a `DINING_CALENDAR_ALREADY_ACTIVE`
