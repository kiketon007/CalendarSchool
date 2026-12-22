## MODIFIED Requirements

### Requirement: Página del informe
`/comedor/calendarios/:id/informe` (`DiningReportPage`, bajo `RequireRole role="ADMIN"`) MUST titularse «Informes» (`dining.report.title`; «Reports» en inglés), con el sobretítulo «Comedor», y MUST tener pestañas «Día», «Mes» y «Calendario»:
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

#### Scenario: Mes con días sin lista
- **GIVEN** un mes con 2 días pasados sin lista
- **WHEN** el administrador abre la pestaña «Mes»
- **THEN** ve el coste registrado, el aviso de los 2 días y esos días con el estado «Sin lista», sin agrupar

#### Scenario: Calendario archivado
- **GIVEN** un calendario archivado
- **WHEN** el administrador pulsa «Informes» en su detalle
- **THEN** ve su informe con las mismas cifras

### Requirement: Exportar el informe a HTML A4
«Exportar a HTML» MUST descargar un documento HTML construido en el navegador con las mismas cifras de la vista abierta (título con el calendario y el rango, totales, días o meses y clases). El documento:
- se titula «Informe del comedor · {calendario}» (`dining.report.export.docTitle`, en singular; «Canteen report · {calendario}» en inglés);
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

#### Scenario: Título del documento
- **GIVEN** el informe del calendario «2026-2027» en cualquier pestaña
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el título del documento es «Informe del comedor · 2026-2027» («Canteen report · 2026-2027» en inglés) y no contiene «Recuentos y coste»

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

### Requirement: Informe del comedor de extremo a extremo
Los tests E2E MUST cubrir: un `ADMIN` abre «Informes» desde el calendario y ve el día con sus clases (una sin lista), el mes con un día sin lista y el coste registrado, y el calendario completo; exporta a HTML; un `MEMBER` ve el total de hoy en `/comedor` y no puede abrir el informe; y el informe a 360 px.

#### Scenario: Recorrido del administrador
- **GIVEN** un calendario con listas de dos clases en días distintos
- **WHEN** el administrador recorre las tres pestañas y exporta
- **THEN** las cifras coinciden con las listas guardadas y el HTML descargado las contiene

### Requirement: Enlace al informe en el calendario vigente de `/comedor`
En `/comedor` (`DiningPage`), el bloque del calendario vigente que ve el `ADMIN` (nombre, periodo y precio de hoy) MUST tener, junto a «Ver calendario», un enlace con forma de botón «Informes» (texto de `dining.report.link`; «Reports» en inglés) con un icono decorativo (`aria-hidden`) que lleve a `/comedor/calendarios/<id>/informe` de ese calendario, sin parámetros, con la vista por defecto del informe. Su nombre accesible MUST contener el texto visible y el nombre del calendario (`dining.report.linkNamed`: «Informes de {{name}}» en `es` y «{{name}} reports» en `en`), y MUST alcanzarse con Tab y activarse con Intro. Los calendarios archivados de `/comedor` MUST NOT tenerlo (siguen llegando a su informe desde `/comedor/calendarios/:id`). Sin calendario vigente MUST NOT haber enlace, y el `MEMBER` MUST NOT ver ni el bloque ni el enlace; si abre a mano la dirección del informe, `RequireRole` lo lleva a `/onboarding` y la API sigue respondiendo `403`.

Los dos botones del bloque del vigente («Informes» y «Ver calendario») MUST medir al menos 44 px de alto y, a 360 px, MUST seguir visibles y pulsables, pasando debajo de los datos si no caben al lado, sin desplazamiento horizontal de la página ni tapar los demás datos del bloque. El enlace MUST NOT depender solo del color (forma de botón con texto e icono), MUST mantener el contraste AA y la página MUST seguir sin violaciones de `axe`.

#### Scenario: Enlace en el calendario vigente
- **GIVEN** un `ADMIN` cuyo colegio tiene vigente el calendario «2026-2027»
- **WHEN** abre `/comedor`
- **THEN** el bloque del vigente tiene el enlace «Informes» hacia `/comedor/calendarios/<id>/informe` de ese calendario
- **AND** al pulsarlo ve el informe con su vista por defecto

#### Scenario: Nombre accesible con el calendario
- **GIVEN** el enlace «Informes» del calendario vigente «2026-2027»
- **WHEN** se recorre con el teclado o un lector de pantalla
- **THEN** su nombre accesible es «Informes de 2026-2027» («2026-2027 reports» en inglés), se alcanza con Tab y se activa con Intro

#### Scenario: Solo en el vigente
- **GIVEN** un colegio con un calendario vigente y otro archivado
- **WHEN** el `ADMIN` abre `/comedor`
- **THEN** solo el bloque del vigente tiene «Informes» y el archivado conserva solo «Ver calendario»

#### Scenario: Sin calendario vigente
- **GIVEN** un colegio sin calendario vigente
- **WHEN** el `ADMIN` abre `/comedor`
- **THEN** no hay enlace «Informes» y se mantienen el texto y la acción «Crear calendario del comedor»

#### Scenario: El miembro no lo ve
- **GIVEN** un `MEMBER`
- **WHEN** abre `/comedor`
- **THEN** no ve el bloque del calendario ni el enlace, solo el texto de que lo configuran los administradores y la sección «Pasar lista»
- **AND** si abre a mano `/comedor/calendarios/<id>/informe`, vuelve a `/onboarding`

#### Scenario: Pantalla de 360 px
- **GIVEN** un viewport de 360 px y un calendario vigente
- **WHEN** el `ADMIN` abre `/comedor`
- **THEN** «Informes» y «Ver calendario» se ven y miden al menos 44 px de alto, y la página no se desplaza en horizontal
