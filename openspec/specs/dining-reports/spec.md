# dining-reports Specification

## Purpose
TBD - created by archiving change us-comedor-informes. Update Purpose after archive.
## Requirements
### Requirement: Informe de recuentos y coste de un calendario
`GET /api/dining/calendars/{id}/report` MUST responder `200` con `{ report }` y `Cache-Control: no-store` para el calendario del colegio de la identidad, vigente o archivado, y en solo lectura. Con `from` y `to` (`AAAA-MM-DD`) el informe cubre ese rango; sin ninguno de los dos, el periodo completo del calendario. El informe MUST contener:
- `calendar` (`id`, `name`, `startDate`, `endDate`, `archivedAt`), `from`, `to` y `today` (hoy en hora de Madrid);
- `upToToday`: cierto si el rango incluye hoy (las cifras llegan «hasta hoy»);
- `days`: un elemento por día de comedor del rango (laborable y no marcado sin comedor), en orden, con `date`, `status`, `attendees`, `priceCents` y `costCents`; los días sin comedor y los fines de semana MUST NOT aparecer;
- `classes`: un elemento por clase con alguna lista en el rango o esperada en algún día del rango, con `classId`, `className`, `courseName`, `attendees` y `costCents`, ordenado por curso y clase con la comparación del castellano;
- `totals`: `attendees`, `costCents`, `daysWithoutList` (días pasados `NO_LIST`), `incompleteDays` y `pendingDays`.

Un día de un rango de un solo día (`from` = `to`) MUST llevar además `classes` con cada clase esperada o con lista ese día: `classId`, `className`, `courseName`, `listed` (si tiene lista), `attendees` y `costCents`.

#### Scenario: Recuento de un día
- **GIVEN** que el lunes «1º A» pasó lista con 10 asistentes y «1º B» con 8, a 6,50 €
- **WHEN** un `ADMIN` pide el informe de ese lunes
- **THEN** el día tiene `attendees` 18 y `costCents` 11700, y sus clases dicen 10 y 8, contando también a los alumnos añadidos

#### Scenario: Recuento del calendario completo
- **WHEN** un `ADMIN` pide el informe sin `from` ni `to`
- **THEN** cubre del inicio al fin del periodo, con los totales y la suma por clase

### Requirement: Rango del informe
`from` y `to` MUST venir los dos o ninguno (`400` con `REQUIRED` en el que falta), ser fechas reales `AAAA-MM-DD` (`INVALID_FORMAT`), con `to` no anterior a `from` (`INVALID_RANGE` en `to`) y dentro del periodo del calendario (`OUT_OF_RANGE` en el que quede fuera). El informe de un mes natural es el rango de su primer a su último día recortado al periodo; lo calcula el cliente.

#### Scenario: Mes recortado al periodo
- **GIVEN** un calendario que empieza el 8 de septiembre
- **WHEN** el cliente pide septiembre
- **THEN** envía del 8 al 30 de septiembre y recibe solo esos días

#### Scenario: Rango fuera del periodo
- **WHEN** se pide un `to` posterior al fin del periodo
- **THEN** la respuesta es `400` con `OUT_OF_RANGE` en `to`

### Requirement: Estados de los días y clases esperadas
Cada día de comedor del informe MUST tener uno de estos estados:
- `PENDING`: hoy o un día futuro; hoy suma los asistentes que ya lleve.
- `NO_LIST`: día pasado sin ninguna lista.
- `INCOMPLETE`: día pasado con lista de alguna clase pero no de todas las esperadas.
- `COMPLETE`: día pasado con lista de todas las clases esperadas.

Las clases esperadas un día MUST ser las clases del colegio creadas ese día o antes (su `created_at` en hora de Madrid) más las que tienen lista ese día; una clase sin alumnos de comedor también se espera. Una lista con 0 asistentes cuenta como lista. Una clase con lista se muestra con el `class_name` y el `course_name` guardados en ella; una clase esperada sin lista, con su nombre actual.

#### Scenario: Días de un mes
- **GIVEN** un día de comedor pasado sin ninguna lista, otro con todas sus listas y 0 asistentes, y hoy sin lista todavía
- **WHEN** un `ADMIN` pide el informe del mes
- **THEN** el primero es `NO_LIST`, el segundo `COMPLETE` con 0 asistentes y hoy y los días siguientes `PENDING`, y los días sin comedor no aparecen

#### Scenario: Clases sin lista en un día
- **GIVEN** que el lunes «1º A» pasó lista, «1º B» no, y «1º C» no tiene alumnos de comedor
- **WHEN** un `ADMIN` pide el informe de ese lunes
- **THEN** el día es `INCOMPLETE` y sus clases dicen `listed: false` para «1º B» y «1º C»
- **AND** cuando alguien guarda la lista de «1º C» con 0 asistentes, «1º C» pasa a `listed: true`

#### Scenario: Clase creada a mitad de curso
- **GIVEN** la clase «1º D» creada el 1 de febrero
- **WHEN** un `ADMIN` pide el informe de enero
- **THEN** «1º D» no se espera en ningún día de enero

### Requirement: Coste con el precio de cada día
El coste de un día MUST ser sus asistentes por el precio grabado de ese día (el tramo de mayor `effective_from` menor o igual que el día), y los costes MUST sumarse en céntimos. Los alumnos con beca y los añadidos MUST contar igual que el resto. Los días `NO_LIST` no suman; el total es el «coste registrado» y `daysWithoutList` dice cuántos días pasados no suman. Una corrección de un día pasado MUST reflejarse en el siguiente informe con el precio de ese día.

#### Scenario: Dos precios
- **GIVEN** 3 asistentes el lunes a 6,50 € y 2 el martes a 7,00 €
- **WHEN** se pide el informe de esos dos días
- **THEN** `totals.costCents` es 3350

#### Scenario: Coste registrado con días sin lista
- **GIVEN** un calendario con 4 días de comedor pasados sin lista
- **WHEN** se pide el informe del calendario
- **THEN** `totals.daysWithoutList` es 4 y el coste solo suma los días con lista

### Requirement: Historial del informe
El informe MUST contar cada asistencia en la clase guardada en su lista, aunque el alumno haya cambiado de clase o se haya borrado su ficha, y MUST mostrar la clase y el curso con los nombres guardados en la lista, aunque se hayan renombrado o se haya borrado el curso (US-COMEDOR-3, criterios 6, 7 y 13).

#### Scenario: Alumno borrado y clase renombrada
- **GIVEN** que Ana asistió el lunes a «1º Primaria · A», después se borra su ficha y la clase se renombra a «A1»
- **WHEN** un `ADMIN` pide el informe de ese lunes
- **THEN** su asistencia cuenta en el total, en el coste y en la clase «1º Primaria · A»

### Requirement: Acceso al informe
El informe MUST exigir sesión (`401` sin ella) y el rol `ADMIN`: un `MEMBER` MUST recibir `403 FORBIDDEN`, también para un calendario archivado. Un calendario de otro colegio, inexistente o con un `id` que no es UUID MUST responder `404 NOT_FOUND`. El `MEMBER` solo conoce el total de asistentes de hoy (`GET /api/dining/today`).

#### Scenario: Miembro
- **GIVEN** un `MEMBER`
- **WHEN** pide el informe de un calendario, vigente o archivado
- **THEN** la respuesta es `403`

#### Scenario: Otro colegio
- **WHEN** un `ADMIN` pide el informe de un calendario de otro colegio
- **THEN** la respuesta es `404`

### Requirement: Rendimiento del informe
El informe del calendario completo de un colegio de 1.000 alumnos con todas sus listas MUST responder en menos de 1 segundo: los recuentos se agregan en la base de datos por día y clase en una sola consulta, sin leer cada asistencia en la aplicación.

#### Scenario: Calendario completo
- **GIVEN** 1.000 alumnos en 40 clases y 180 días de comedor con todas sus listas
- **WHEN** se pide el informe del calendario
- **THEN** el repositorio responde en menos de 1 segundo

### Requirement: Contrato del informe en OpenAPI
`docs/api-spec.yml` MUST documentar `GET /api/dining/calendars/{id}/report` (`getDiningReport`) con los parámetros `from` y `to`, seguridad Bearer, `Cache-Control: no-store`, las respuestas `200`, `400`, `401`, `403`, `404`, `500` y `503`, y los esquemas `DiningReport`, `DiningReportDay`, `DiningReportDayClass`, `DiningReportClass`, `DiningReportTotals` y `DiningReportDayStatus`.

#### Scenario: Contrato al día
- **WHEN** se ejecuta `npm run api:types:check -w frontend`
- **THEN** los tipos generados coinciden con el contrato y contienen la operación del informe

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

### Requirement: Accesibilidad, responsive e i18n del informe
La página MUST cumplir WCAG 2.1 AA (sin violaciones de `axe`), funcionar a 360 px sin desplazamiento horizontal (las tablas pasan a tarjetas) y tener sus textos en `es.json` y `en.json` (`dining.report.*`). El estado de un día MUST darse como texto, no solo con color. Los importes MUST mostrarse en euros con 2 decimales y el formato del idioma.

#### Scenario: Informe a 360 px
- **GIVEN** un viewport de 360 px
- **WHEN** se abre el informe del calendario
- **THEN** la página no se desplaza en horizontal y cada día y cada clase se leen como tarjeta

### Requirement: Informe del comedor de extremo a extremo
Los tests E2E MUST cubrir: un `ADMIN` abre «Recuentos y coste» desde el calendario y ve el día con sus clases (una sin lista), el mes con un día sin lista y el coste registrado, y el calendario completo; exporta a HTML; un `MEMBER` ve el total de hoy en `/comedor` y no puede abrir el informe; y el informe a 360 px.

#### Scenario: Recorrido del administrador
- **GIVEN** un calendario con listas de dos clases en días distintos
- **WHEN** el administrador recorre las tres pestañas y exporta
- **THEN** las cifras coinciden con las listas guardadas y el HTML descargado las contiene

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

