## MODIFIED Requirements

### Requirement: Exportar el informe a HTML A4
«Exportar a HTML» MUST descargar un documento HTML construido en el navegador con las mismas cifras de la vista abierta (título con el calendario y el rango, totales, días y clases), preparado para imprimir en A4 (`@page { size: A4 }`), sin menús, botones ni recursos externos, con todo el texto escapado. El nombre del fichero lleva el calendario y el rango.

El documento es «de un día» cuando el informe cubre un solo día (`from` igual a `to`), sin depender de cuántos días de comedor traiga ni de la pestaña que lo pide:
- el documento de un día de comedor MUST NOT incluir la tabla «Clases»; MUST conservar el título, el periodo, las cifras de asistentes y de coste, los avisos, la tabla «Días de comedor» con ese día y la tabla «Clases del día» con cada clase, su estado, sus asistentes y su coste, también si el día es `NO_LIST` o `PENDING`;
- el documento de un día sin comedor (fin de semana o día marcado sin comedor, sin días en el informe) MUST llevar el título, el periodo, las cifras a cero y el texto «No hay días de comedor en este periodo.» (`dining.report.tables.noDays`), y MUST NOT incluir la tabla «Días de comedor» vacía, «Clases del día» ni «Clases».

Los documentos de los rangos de más de un día («Mes» y «Calendario») MUST seguir incluyendo la tabla «Clases» con el total de cada clase. Las cifras de cualquier documento MUST NOT cambiar.

#### Scenario: Exportar un mes
- **GIVEN** la pestaña «Mes» de noviembre abierta
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** descarga un HTML con las mismas cifras, sin botones, que se imprime en A4, con las tablas «Días de comedor» y «Clases»

#### Scenario: Exportar un día sin repetir las clases
- **GIVEN** la pestaña «Día» de un día con lista de «1º A» (10 asistentes) y «1º B» (8), 18 asistentes y 117,00 € de coste
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el documento lleva el título, 18 asistentes, 117,00 €, los avisos, «Días de comedor» con ese día y «Clases del día» con las dos clases, su estado, sus asistentes y su coste
- **AND** no contiene ninguna tabla titulada «Clases»

#### Scenario: Exportar un día sin lista o pendiente
- **GIVEN** la pestaña «Día» de un día de comedor pasado sin ninguna lista, o de un día pendiente
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el documento se genera sin errores con sus cifras y el estado «Sin lista» o «Pendiente», y sin tabla «Clases»

#### Scenario: Exportar un día sin comedor
- **GIVEN** la pestaña «Día» de un sábado, o de un día marcado sin comedor
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el documento lleva el título, el periodo, las cifras a cero y «No hay días de comedor en este periodo.»
- **AND** no contiene la tabla «Días de comedor», ni «Clases del día», ni «Clases»

#### Scenario: Exportar el calendario completo
- **GIVEN** la pestaña «Calendario» abierta
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el documento sigue incluyendo la tabla «Clases» con el total de cada clase en el periodo
