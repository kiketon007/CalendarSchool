## MODIFIED Requirements

### Requirement: Página del informe
`/comedor/calendarios/:id/informe` (`DiningReportPage`, bajo `RequireRole role="ADMIN"`) MUST tener pestañas «Día», «Mes» y «Calendario»:
- **«Día»:** un campo de fecha dentro del periodo; por defecto hoy, o el último día del periodo si ya terminó.
- **«Mes»:** los meses del periodo; por defecto el actual o el último.
- **«Calendario»:** el periodo completo.

Cada vista pide su informe (una petición por cambio, con «Reintentar» y la vista «no existe» ante un `404`) y MUST mostrar:
- tarjetas con los asistentes, el «coste registrado» en euros con 2 decimales y el aviso «{n} días de comedor pasados sin lista no suman» si los hay, y «Cifras hasta hoy» si `upToToday`;
- en «Día», una fila por clase con sus asistentes y su coste, y «Sin lista» en las que no tienen, con el día señalado como «Incompleto» si es `INCOMPLETE`;
- en «Mes», una tabla de días (fecha, estado como texto, asistentes, precio y coste);
- en «Calendario», los días de comedor agrupados por meses (ver «Días de comedor por meses en la pestaña "Calendario"»);
- en «Mes» y «Calendario», una tabla de clases (curso · clase, asistentes y coste);
- «Exportar a HTML».

Cada calendario, vigente o archivado, MUST ofrecer en `/comedor/calendarios/:id` el enlace «Recuentos y coste» a su informe. Además, el calendario vigente MUST ofrecerlo en `/comedor` (ver «Enlace al informe en el calendario vigente de `/comedor`»).

#### Scenario: Mes con días sin lista
- **GIVEN** un mes con 2 días pasados sin lista
- **WHEN** el administrador abre la pestaña «Mes»
- **THEN** ve el coste registrado, el aviso de los 2 días y esos días con el estado «Sin lista», sin agrupar

#### Scenario: Calendario archivado
- **GIVEN** un calendario archivado
- **WHEN** el administrador pulsa «Recuentos y coste»
- **THEN** ve su informe con las mismas cifras

### Requirement: Exportar el informe a HTML A4
«Exportar a HTML» MUST descargar un documento HTML construido en el navegador con las mismas cifras de la vista abierta (título con el calendario y el rango, totales, días o meses y clases). El documento:
- está preparado para imprimir en A4 (`@page { size: A4 }`);
- no lleva menús, botones ni recursos externos;
- tiene todo el texto escapado.

El nombre del fichero lleva el calendario y el rango.

El documento es «de un día» cuando el informe cubre un solo día (`from` igual a `to`), sin depender de cuántos días de comedor traiga ni de la pestaña que lo pide:
- **Un día de comedor:**
  - MUST NOT incluir la tabla «Clases»;
  - MUST conservar el título, el periodo, las cifras de asistentes y de coste, los avisos, la tabla «Días de comedor» con ese día y la tabla «Clases del día» con cada clase, su estado, sus asistentes y su coste, también si el día es `NO_LIST` o `PENDING`.
- **Un día sin comedor** (fin de semana o día marcado sin comedor, sin días en el informe):
  - MUST llevar el título, el periodo, las cifras a cero y el texto «No hay días de comedor en este periodo.» (`dining.report.tables.noDays`);
  - MUST NOT incluir la tabla «Días de comedor» vacía, «Clases del día» ni «Clases».

Los documentos de los rangos de más de un día MUST seguir incluyendo la tabla «Clases» con el total de cada clase:
- **«Mes»:** MUST llevar la tabla «Días de comedor» con sus días.
- **«Calendario»:** la página MUST indicar a la exportación que es esa pestaña, sin deducirlo del rango, para que un calendario de un solo mes no se confunda con «Mes». El documento:
  - MUST llevar, en lugar de la tabla de días, una tabla de meses con el mes, los días, los asistentes, el coste y los avisos de cada uno;
  - MUST NOT llevar las filas de los días, estén los meses expandidos o no en pantalla;
  - MUST conservar el título, las tarjetas, los avisos y, si procede, «Calendario archivado».

Las cifras de cualquier documento MUST NOT cambiar.

#### Scenario: Exportar un mes
- **GIVEN** la pestaña «Mes» de noviembre abierta
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** descarga un HTML con las mismas cifras, sin botones, que se imprime en A4, con las tablas «Días de comedor» (con sus días) y «Clases»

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

#### Scenario: Exportar el calendario completo por meses
- **GIVEN** la pestaña «Calendario» abierta, con meses expandidos o no
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el documento lleva la tabla de meses con las mismas cifras y avisos de cada mes, los totales del calendario y la tabla «Clases»
- **AND** no lleva ninguna fila de día

#### Scenario: Calendario archivado exportado por meses
- **GIVEN** un calendario archivado en la pestaña «Calendario»
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el documento lleva los mismos meses y totales y la nota «Calendario archivado»

## ADDED Requirements

### Requirement: Días de comedor por meses en la pestaña «Calendario»
En la pestaña «Calendario», «Días de comedor» MUST mostrar una fila por mes natural con algún día de comedor, en orden cronológico, calculada en el navegador con los días del informe, sin peticiones nuevas. Los meses sin días de comedor MUST NOT aparecer, y el primer y el último mes cuentan solo los días del periodo.

Cada fila MUST llevar:
- el nombre del mes en el formato del idioma con mayúscula inicial («Septiembre de 2026»);
- el número de días de comedor;
- los asistentes;
- el coste registrado, en euros con 2 decimales;
- los avisos, siempre como texto.

Los avisos de un mes son:
- «Pendiente» si todos sus días están pendientes, con 0 asistentes;
- si no, los recuentos no nulos de días sin lista, incompletos y pendientes («3 sin lista · 1 incompleto»);
- «Completo» si no hay ninguno;
- además, «hasta hoy» en el mes en curso (el que contiene el «hoy» del servidor).

Los asistentes y el coste de los meses MUST sumar los totales del calendario, y los de cada mes, los de sus días.

Expandir:
- Todos los meses MUST empezar plegados, también al volver a la pestaña o recargar (no se guardan en la dirección).
- Cada mes MUST tener un botón con `aria-expanded`, `aria-controls` y el nombre «Ver los días de {mes}» («Ver los días de octubre de 2026»), que funciona con el teclado.
- Al expandirlo MUST mostrar debajo sus días con fecha, estado como texto, asistentes, precio y coste, por fecha.
- Se pueden abrir varios meses a la vez.

A 360 px, cada mes y cada día MUST verse como tarjeta, sin desplazamiento horizontal. Los textos MUST salir de i18n (`es`, `en`).

#### Scenario: Meses con sus totales
- **GIVEN** el calendario «2026-2027» con días de comedor de septiembre a junio
- **WHEN** el administrador abre la pestaña «Calendario»
- **THEN** ve una fila por mes, de «Septiembre de 2026» a «Junio de 2027», con sus días, asistentes, coste y avisos, y ninguna fila de día

#### Scenario: Los totales cuadran
- **GIVEN** un calendario con días en varios meses
- **WHEN** se suman los meses
- **THEN** sus asistentes y su coste son los de las tarjetas del calendario, y los de cada mes son la suma de sus días

#### Scenario: Avisos de los meses
- **GIVEN** «Noviembre de 2026» con 3 días sin lista y 1 incompleto, «Diciembre de 2026» en curso con días pendientes, «Enero de 2027» futuro y «Octubre de 2026» completo
- **WHEN** el administrador mira las filas
- **THEN** noviembre dice «3 sin lista · 1 incompleto»
- **AND** diciembre lleva sus pendientes y «hasta hoy»
- **AND** enero dice «Pendiente» con 0 asistentes, y octubre «Completo»

#### Scenario: Expandir y plegar meses
- **GIVEN** todos los meses plegados
- **WHEN** el administrador pulsa «Ver los días de octubre de 2026» y después «Ver los días de noviembre de 2026»
- **THEN** los dos meses quedan expandidos (`aria-expanded="true"`) con sus días debajo, por fecha
- **AND** al pulsar de nuevo octubre se pliega

#### Scenario: Meses parciales y sin comedor
- **GIVEN** un periodo del 15 de septiembre al 20 de junio, y un mes cuyos días laborables están todos marcados sin comedor
- **WHEN** el administrador mira la lista
- **THEN** septiembre y junio cuentan solo sus días del periodo, y el mes sin días de comedor no aparece

#### Scenario: Plegados al volver
- **GIVEN** dos meses expandidos
- **WHEN** el administrador cambia a «Mes» y vuelve a «Calendario», o recarga
- **THEN** la vista sigue siendo `?vista=calendario` y todos los meses están plegados

#### Scenario: Pantalla estrecha
- **WHEN** el administrador abre la pestaña a 360 px y expande un mes
- **THEN** los meses y sus días se leen como tarjetas, sin desplazamiento horizontal
