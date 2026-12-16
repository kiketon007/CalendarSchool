## MODIFIED Requirements

### Requirement: Página del informe
`/comedor/calendarios/:id/informe` (`DiningReportPage`, bajo `RequireRole role="ADMIN"`) MUST tener pestañas «Día», «Mes» y «Calendario»: el día (un campo de fecha dentro del periodo; por defecto hoy, o el último día del periodo si ya terminó), el mes (los meses del periodo; por defecto el actual o el último) y el periodo completo. Cada vista pide su informe (una petición por cambio, con «Reintentar» y la vista «no existe» ante un `404`) y MUST mostrar:
- tarjetas con los asistentes, el «coste registrado» en euros con 2 decimales y el aviso «{n} días de comedor pasados sin lista no suman» si los hay, y «Cifras hasta hoy» si `upToToday`;
- en «Día», una fila por clase con sus asistentes y su coste, y «Sin lista» en las que no tienen, con el día señalado como «Incompleto» si es `INCOMPLETE`;
- en «Mes» y «Calendario», una tabla de días (fecha, estado como texto, asistentes, precio y coste) y otra de clases (curso · clase, asistentes y coste);
- «Exportar a HTML».

Cada calendario, vigente o archivado, MUST ofrecer en `/comedor/calendarios/:id` el enlace «Recuentos y coste» a su informe. Además, el calendario vigente MUST ofrecerlo en `/comedor` (ver «Enlace al informe en el calendario vigente de `/comedor`»).

#### Scenario: Mes con días sin lista
- **GIVEN** un mes con 2 días pasados sin lista
- **WHEN** el administrador abre la pestaña «Mes»
- **THEN** ve el coste registrado, el aviso de los 2 días y esos días con el estado «Sin lista»

#### Scenario: Calendario archivado
- **GIVEN** un calendario archivado
- **WHEN** el administrador pulsa «Recuentos y coste»
- **THEN** ve su informe con las mismas cifras

## ADDED Requirements

### Requirement: Enlace al informe en el calendario vigente de `/comedor`
En `/comedor` (`DiningPage`), el bloque del calendario vigente que ve el `ADMIN` (nombre, periodo y precio de hoy) MUST tener, junto a «Ver calendario», un enlace con forma de botón «Recuentos y coste» (texto de `dining.report.link`) con un icono decorativo (`aria-hidden`) que lleve a `/comedor/calendarios/<id>/informe` de ese calendario, sin parámetros, con la vista por defecto del informe. Su nombre accesible MUST contener el texto visible y el nombre del calendario (`dining.report.linkNamed`: «Recuentos y coste de {{name}}», en `es` y `en`), y MUST alcanzarse con Tab y activarse con Intro. Los calendarios archivados de `/comedor` MUST NOT tenerlo (siguen llegando a su informe desde `/comedor/calendarios/:id`). Sin calendario vigente MUST NOT haber enlace, y el `MEMBER` MUST NOT ver ni el bloque ni el enlace; si abre a mano la dirección del informe, `RequireRole` lo lleva a `/onboarding` y la API sigue respondiendo `403`.

Los dos botones del bloque del vigente («Recuentos y coste» y «Ver calendario») MUST medir al menos 44 px de alto y, a 360 px, MUST seguir visibles y pulsables, pasando debajo de los datos si no caben al lado, sin desplazamiento horizontal de la página ni tapar los demás datos del bloque. El enlace MUST NOT depender solo del color (forma de botón con texto e icono), MUST mantener el contraste AA y la página MUST seguir sin violaciones de `axe`.

#### Scenario: Enlace en el calendario vigente
- **GIVEN** un `ADMIN` cuyo colegio tiene vigente el calendario «2026-2027»
- **WHEN** abre `/comedor`
- **THEN** el bloque del vigente tiene el enlace «Recuentos y coste» hacia `/comedor/calendarios/<id>/informe` de ese calendario
- **AND** al pulsarlo ve el informe con su vista por defecto

#### Scenario: Nombre accesible con el calendario
- **GIVEN** el enlace «Recuentos y coste» del calendario vigente «2026-2027»
- **WHEN** se recorre con el teclado o un lector de pantalla
- **THEN** su nombre accesible es «Recuentos y coste de 2026-2027», se alcanza con Tab y se activa con Intro

#### Scenario: Solo en el vigente
- **GIVEN** un colegio con un calendario vigente y otro archivado
- **WHEN** el `ADMIN` abre `/comedor`
- **THEN** solo el bloque del vigente tiene «Recuentos y coste» y el archivado conserva solo «Ver calendario»

#### Scenario: Sin calendario vigente
- **GIVEN** un colegio sin calendario vigente
- **WHEN** el `ADMIN` abre `/comedor`
- **THEN** no hay enlace «Recuentos y coste» y se mantienen el texto y la acción «Crear calendario del comedor»

#### Scenario: El miembro no lo ve
- **GIVEN** un `MEMBER`
- **WHEN** abre `/comedor`
- **THEN** no ve el bloque del calendario ni el enlace, solo el texto de que lo configuran los administradores y la sección «Pasar lista»
- **AND** si abre a mano `/comedor/calendarios/<id>/informe`, vuelve a `/onboarding`

#### Scenario: Pantalla de 360 px
- **GIVEN** un viewport de 360 px y un calendario vigente
- **WHEN** el `ADMIN` abre `/comedor`
- **THEN** «Recuentos y coste» y «Ver calendario» se ven y miden al menos 44 px de alto, y la página no se desplaza en horizontal
