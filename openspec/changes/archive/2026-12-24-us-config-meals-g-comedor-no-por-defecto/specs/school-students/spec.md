## MODIFIED Requirements

### Requirement: Página de creación de un alumno
`/alumnos/nuevo` MUST colgar de `AuthenticatedLayout` sin restricción de rol y pedir los cursos (`GET /api/courses`) y los tipos de comida (`GET /api/meal-types`) una sola vez. El formulario (`StudentForm`) MUST tener:
- «Nombre» y «Apellidos»;
- «Curso», un desplegable obligatorio con los cursos en el orden del servidor;
- «Clase», con «Sin clase» y las clases del curso elegido; se desactiva sin curso y vuelve a «Sin clase» al cambiar el curso;
- «¿Come en el comedor?», con dos opciones «Sí» y «No» en un grupo con leyenda y «No» marcada al empezar (US-CONFIG-MEALS_g);
- solo con «Sí», «Beca de comedor», una casilla desmarcada al empezar;
- siempre, «Tipo de comida», el desplegable de «Tipo de comida del alumno en el formulario», con «Sin tipo de comida» elegido al empezar y el predeterminado propuesto al elegir «Sí» (ver «Tipo de comida predeterminado en el formulario»);
- «Observaciones», con un contador de caracteres.

Al pasar a «No», la beca MUST descartarse y no enviarse; el tipo de comida se conserva y se envía.

Validación y envío:
- MUST validar al salir de cada campo y al enviar, con los errores bajo su campo (`aria-invalid`, `aria-describedby`), llevar el foco al primer campo inválido y no enviar nada con errores.
- MUST enviar un único `POST` aunque se pulse dos veces, y mostrar «Guardando…».
- Con el `201`, MUST navegar a `/alumnos` con `replace` y el aviso.

Errores del servidor:
- Un `400` MUST marcar sus campos.
- `courseId` o `classId` `NOT_FOUND` MUST volver a pedir los cursos, marcar su desplegable («Ese curso ya no existe. Elige otro» o «Esa clase ya no existe. Elige otra»), darle el foco y conservar lo demás.
- `mealTypeId` `NOT_FOUND` MUST volver a pedir los tipos de comida, marcar «Tipo de comida» con «Ese tipo de comida ya no existe. Elige otro», darle el foco y conservar lo demás.
- `mealTypeId` `REQUIRED` MUST marcar «Tipo de comida» con «Elige el tipo de comida».
- Cualquier otro fallo MUST mostrar «No se pudo crear el alumno. Inténtalo de nuevo» con `role="alert"` y conservar lo escrito.

Si los cursos no cargan, «Curso» y «Clase» MUST desactivarse con un aviso y «Reintentar», y el formulario no MUST poder enviarse. Sin cursos en el colegio, se muestra un texto con enlace a «Crear curso».

#### Scenario: Clases según el curso
- **GIVEN** «1º Primaria» con «A» y «B» y «2º Primaria» con «A»
- **WHEN** se elige «1º Primaria», la clase «B» y después «2º Primaria»
- **THEN** la clase vuelve a «Sin clase» y solo ofrece la «A» de 2º

#### Scenario: Comedor
- **WHEN** se elige «Sí», se marca la beca y se elige «Vegetariana», y después se elige «No» y se guarda
- **THEN** la beca desaparece, «Tipo de comida» sigue con «Vegetariana» y el `POST` lleva `cafeteria: false`, el `mealTypeId` de «Vegetariana» y ninguna `scholarship`

#### Scenario: Alta con tipo de comida
- **WHEN** se elige «Sí», se deja la beca sin marcar, se elige «Sin gluten» y se guarda
- **THEN** el `POST` lleva `cafeteria: true`, `scholarship: false` y el `mealTypeId` de «Sin gluten»

#### Scenario: Validación antes de enviar
- **WHEN** se pulsa «Guardar» con todo vacío
- **THEN** se ven los errores de nombre, apellidos y curso, el foco está en «Nombre», no hay error de comedor y no se envía nada

#### Scenario: Curso borrado antes de guardar
- **GIVEN** que el `POST` responde `400` con `courseId: NOT_FOUND`
- **THEN** los cursos se vuelven a pedir, «Curso» muestra «Ese curso ya no existe. Elige otro» con el foco y el nombre escrito se conserva

#### Scenario: Tipo de comida que ya no existe
- **GIVEN** que el `POST` responde `400` con `mealTypeId: NOT_FOUND`
- **THEN** los tipos de comida se vuelven a pedir, «Tipo de comida» muestra «Ese tipo de comida ya no existe. Elige otro» con el foco y el nombre escrito se conserva

## ADDED Requirements

### Requirement: Comedor en «No» por defecto en el alta
Al abrir `/alumnos/nuevo`, «¿Come en el comedor?» MUST tener «No» marcado, sin «Beca de comedor» visible y con «Tipo de comida» en «Sin tipo de comida» aunque el colegio tenga un tipo predeterminado, que solo se propone al elegir «Sí» (US-CONFIG-MEALS_g). Guardar sin tocar el comedor MUST enviar `cafeteria: false`. Elegir «Sí» MUST mostrar la beca y proponer el predeterminado como hasta ahora, y volver a «No» MUST conservar el tipo. La edición de un alumno MUST seguir mostrando el valor guardado, nunca «No» por defecto. El servidor MUST seguir exigiendo `cafeteria` en `POST /api/students` (`400` `REQUIRED` si falta). La opción «No» MUST anunciarse como marcada y no cambia el orden de tabulación.

#### Scenario: Valor inicial
- **GIVEN** un colegio con «Normal» predeterminado
- **WHEN** se abre el alta
- **THEN** «No» está marcada, no hay «Beca de comedor» y «Tipo de comida» está en «Sin tipo de comida»

#### Scenario: Guardar sin tocar el comedor
- **WHEN** se rellenan nombre, apellidos y curso y se guarda
- **THEN** el `POST` lleva `cafeteria: false` y no se muestra ningún error de comedor

#### Scenario: Elegir «Sí»
- **GIVEN** un colegio con «Normal» predeterminado
- **WHEN** en el alta se elige «Sí»
- **THEN** aparece «Beca de comedor» desmarcada y «Tipo de comida» tiene elegido «Normal»

#### Scenario: La edición muestra lo guardado
- **GIVEN** un alumno con comedor
- **WHEN** se abre su edición
- **THEN** «Sí» está marcada

#### Scenario: Sin cafeteria en la API
- **WHEN** un cliente envía `POST /api/students` sin `cafeteria`
- **THEN** la respuesta es `400` con `cafeteria: REQUIRED`

### Requirement: Comedor por defecto de extremo a extremo
El E2E de alumnos MUST cubrir con Cypress, contra el build servido con `vite preview` y un backend real, que al abrir el alta «No» está marcada, que un alumno se crea sin tocar el comedor y que, al reabrirlo, «¿Come en el comedor?» sigue en «No».

#### Scenario: Recorrido del valor por defecto
- **WHEN** se ejecuta la spec de alumnos
- **THEN** el alta empieza en «No» y el alumno creado sin tocarla se guarda sin comedor
