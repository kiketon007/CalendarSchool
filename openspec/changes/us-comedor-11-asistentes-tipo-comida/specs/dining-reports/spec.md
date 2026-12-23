## ADDED Requirements

### Requirement: Asistentes por tipo de comida en el informe de un día
En un informe de un solo día (`from` = `to`), el día MUST llevar `mealTypes`:
- una fila por tipo de comida con algún asistente ese día, con `mealType` (`{ id, name, color }`, el esquema `StudentMealType`) y `attendees`, ordenadas por nombre con la comparación del castellano;
- al final, si hay alguno, una fila con `mealType: null` para los asistentes sin tipo;
- ninguna fila con 0 asistentes; un día de comedor sin listas o sin asistentes lleva `mealTypes: []`.

En los rangos de más de un día, `mealTypes` MUST ser `null`. Un día sin comedor no aparece en `days`, así que no hay `mealTypes`.

Cuenta lo siguiente:
- Los asistentes que cuentan MUST ser los mismos que suman `attendees` del día (asistencias `attended`, también los añadidos y los alumnos borrados), así que la suma de las filas MUST ser igual a `attendees` del día.
- Cada asistente MUST contar con el tipo que tiene hoy en su ficha, también si hoy no tiene comedor y se le añadió a mano.
- Un alumno cuya ficha se borró, o sin tipo, MUST contar en la fila nula.
- El recuento MUST salir de una sola consulta agregada en la base de datos, filtrada por el colegio de la identidad, sin leer cada asistencia en la aplicación.
- Ningún evento de log MUST llevar tipos de comida.

#### Scenario: Recuento por tipo de un día
- **GIVEN** que el lunes asistieron 25 alumnos: 4 con «Sin gluten», 3 con «Vegetariana» y 18 sin tipo
- **WHEN** un `ADMIN` pide el informe de ese lunes
- **THEN** el día tiene `attendees` 25 y `mealTypes` con «Sin gluten» 4, «Vegetariana» 3 (cada una con su `id` y su `color`) y la fila nula con 18, en ese orden

#### Scenario: Los añadidos y los borrados suman
- **GIVEN** que el lunes asistieron, entre otros, un alumno añadido a mano que hoy no tiene comedor y conserva «Vegetariana» en su ficha, y otro cuya ficha se borró después
- **WHEN** un `ADMIN` pide el informe de ese lunes
- **THEN** el añadido cuenta en «Vegetariana», el borrado en la fila nula, y la suma de `mealTypes` es igual a `attendees` del día

#### Scenario: Tipo de hoy
- **GIVEN** que un alumno asistió el lunes con «Sin gluten» y el martes se le cambia a «Vegetariana»
- **WHEN** un `ADMIN` pide el informe del lunes
- **THEN** ese alumno cuenta en «Vegetariana»

#### Scenario: Tipos sin asistentes
- **GIVEN** un colegio con «Halal», sin ningún asistente ese día
- **WHEN** un `ADMIN` pide el informe del día
- **THEN** `mealTypes` no lleva ninguna fila de «Halal»

#### Scenario: Día sin asistentes
- **GIVEN** un día de comedor sin listas, otro con listas de 0 asistentes y un día futuro
- **WHEN** un `ADMIN` pide el informe de cada uno
- **THEN** los tres llevan `mealTypes: []`

#### Scenario: Rango de más de un día
- **WHEN** un `ADMIN` pide el informe de un mes o del calendario completo
- **THEN** cada día lleva `mealTypes: null`

#### Scenario: Otro colegio
- **GIVEN** un alumno de otro colegio con el mismo identificador que una asistencia borrada de este colegio
- **WHEN** un `ADMIN` pide el informe del día
- **THEN** esa asistencia cuenta en la fila nula y nunca con el tipo del otro colegio

### Requirement: Sección «Por tipo de comida» en la pestaña «Día»
La pestaña «Día» del informe MUST mostrar, entre los totales y las clases del día, una sección «Por tipo de comida» (`dining.report.mealTypes.title`; «By meal type» en inglés) con un título de sección y una lista:
- cada tipo con su nombre escrito sobre el fondo de su color (el chip de pasar lista) y su cifra como texto;
- «Sin tipo de comida» (`dining.report.mealTypes.none`) sin color de tipo, al final;
- en el orden de `mealTypes`.

Sin filas, MUST decir «Ningún asistente este día» (`dining.report.mealTypes.empty`), también en un día pendiente. Un día sin comedor (sin días en el informe) MUST NOT mostrar la sección, y «Mes» y «Calendario» tampoco. La sección MUST cumplir WCAG 2.1 AA con los 12 colores (sin violaciones de `axe`; el color nunca es la única pista) y MUST verse a 360 px sin desplazamiento horizontal.

#### Scenario: Ver los tipos de un día
- **GIVEN** la pestaña «Día» de un lunes con 4 «Sin gluten», 3 «Vegetariana» y 18 sin tipo
- **WHEN** el administrador mira el informe
- **THEN** ve la sección «Por tipo de comida» con «Sin gluten» 4 y «Vegetariana» 3 sobre su color y «Sin tipo de comida» 18 sin color, y la tarjeta de asistentes dice 25

#### Scenario: Día sin asistentes o pendiente
- **GIVEN** la pestaña «Día» de un día de comedor sin listas, o de un día futuro
- **WHEN** el administrador mira el informe
- **THEN** la sección dice «Ningún asistente este día» y no muestra filas

#### Scenario: Día sin comedor
- **GIVEN** la pestaña «Día» de un sábado o de un día marcado sin comedor
- **WHEN** el administrador mira el informe
- **THEN** no aparece la sección «Por tipo de comida»

#### Scenario: Solo en «Día»
- **WHEN** el administrador abre «Mes» o «Calendario»
- **THEN** no aparece la sección «Por tipo de comida»

#### Scenario: Interfaz en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el administrador abre «Día»
- **THEN** la sección se titula «By meal type», la fila sin tipo dice «No meal type» y, sin filas, «No attendees this day»

### Requirement: Tipos de comida en el documento exportado de un día
El documento exportado de un día de comedor MUST incluir, tras las cifras y antes de «Días de comedor», la tabla «Por tipo de comida» con el tipo y sus asistentes:
- las mismas filas y en el mismo orden que la pantalla;
- el nombre de cada tipo sobre su color, que también sale al imprimir;
- «Sin tipo de comida» sin color;
- el texto escapado.

Sin filas, la tabla se sustituye por «Ningún asistente este día». El documento de un día sin comedor y los de «Mes» y «Calendario» MUST NOT llevarla. Las demás tablas y cifras MUST NOT cambiar.

#### Scenario: Exportar los tipos de un día
- **GIVEN** la pestaña «Día» de un lunes con 4 «Sin gluten», 3 «Vegetariana» y 18 sin tipo
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el documento lleva la tabla «Por tipo de comida» con esas tres filas, «Sin gluten» y «Vegetariana» con el color de su tipo, y conserva «Días de comedor» y «Clases del día»

#### Scenario: Nombre de tipo con caracteres especiales
- **GIVEN** un tipo de comida llamado «Sin <b>gluten</b> & lactosa» con asistentes ese día
- **WHEN** el administrador exporta el día
- **THEN** el documento muestra el nombre como texto, escapado

#### Scenario: Exportar un mes o un día sin comedor
- **WHEN** el administrador exporta «Mes», «Calendario» o un sábado
- **THEN** el documento no lleva la tabla «Por tipo de comida»

### Requirement: Asistentes por tipo de comida de extremo a extremo
Los tests E2E MUST cubrir que un `ADMIN`, con alumnos de dos tipos de comida y otro sin tipo que asistieron un día:
- abre «Día», ve la sección «Por tipo de comida» con las cifras y los colores, y comprueba que suman los asistentes del día;
- exporta y el documento lleva la misma tabla;
- en «Mes» no ve la sección;
- a 360 px la página no se desplaza en horizontal (la ausencia de violaciones de `axe` con los 12 colores la cubren los tests de componente).

#### Scenario: Recorrido del administrador
- **GIVEN** un día con asistentes de «Sin gluten», de «Vegetariana» y sin tipo
- **WHEN** el administrador abre «Día», exporta y cambia a «Mes»
- **THEN** ve y descarga los recuentos por tipo, que suman los asistentes, y en «Mes» la sección no está

## MODIFIED Requirements

### Requirement: Contrato del informe en OpenAPI
`docs/api-spec.yml` MUST documentar `GET /api/dining/calendars/{id}/report` (`getDiningReport`) con los parámetros `from` y `to`, seguridad Bearer, `Cache-Control: no-store`, las respuestas `200`, `400`, `401`, `403`, `404`, `500` y `503`, y los esquemas `DiningReport`, `DiningReportDay` (con `mealTypes`, requerido y nulable), `DiningReportDayClass`, `DiningReportDayMealType` (`mealType`: `StudentMealType` o `null`, y `attendees`), `DiningReportClass`, `DiningReportTotals` y `DiningReportDayStatus`.

#### Scenario: Contrato al día
- **WHEN** se ejecuta `npm run api:types:check -w frontend`
- **THEN** los tipos generados coinciden con el contrato y contienen la operación del informe, con `mealTypes` en el día
