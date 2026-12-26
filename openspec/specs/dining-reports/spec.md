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
`docs/api-spec.yml` MUST documentar `GET /api/dining/calendars/{id}/report` (`getDiningReport`) con los parámetros `from` y `to`, seguridad Bearer, `Cache-Control: no-store`, las respuestas `200`, `400`, `401`, `403`, `404`, `500` y `503`, y los esquemas `DiningReport`, `DiningReportDay` (con `mealTypes`, requerido y nulable), `DiningReportDayClass`, `DiningReportDayMealType` (`mealType`: `StudentMealType` o `null`, y `attendees`), `DiningReportClass`, `DiningReportTotals` y `DiningReportDayStatus`.

#### Scenario: Contrato al día
- **WHEN** se ejecuta `npm run api:types:check -w frontend`
- **THEN** los tipos generados coinciden con el contrato y contienen la operación del informe, con `mealTypes` en el día

### Requirement: Página del informe
`/comedor/calendarios/:id/informe` (`DiningReportPage`, bajo `RequireRole role="ADMIN"`) MUST titularse «Informes» (`dining.report.title`; «Reports» en inglés), con el sobretítulo «Comedor», y MUST tener pestañas «Día», «Mes» y «Calendario»:
- **«Día»:** un campo de fecha dentro del periodo; por defecto hoy, o el último día del periodo si ya terminó.
- **«Mes»:** los meses del periodo; por defecto el actual o el último.
- **«Calendario»:** el periodo completo.

Cada vista pide su informe (una petición por cambio, con «Reintentar» y la vista «no existe» ante un `404`) y MUST mostrar:
- tarjetas con los asistentes, el «coste registrado» en euros con 2 decimales y el aviso «{n} días de comedor pasados sin lista no suman» si los hay, y «Cifras hasta hoy» si `upToToday`;
- en «Día», una fila por clase con sus asistentes y su coste, y «Sin lista» en las que no tienen, con el día señalado como «Incompleto» si es `INCOMPLETE`;
- en «Mes», primero la tabla de clases (curso · clase, asistentes y coste, con el botón «Asistencia» de cada una) y después la tabla de días (fecha, estado como texto, asistentes, precio y coste);
- en «Calendario», los días de comedor agrupados por meses (ver «Días de comedor por meses en la pestaña "Calendario"») y después la tabla de clases;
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

#### Scenario: Orden de las secciones en «Mes»
- **GIVEN** la pestaña «Mes» de un calendario
- **WHEN** el administrador recorre la página de arriba abajo, en pantalla ancha o a 360 px
- **THEN** ve las tarjetas de totales, «Clases» y «Días de comedor», en ese orden también en el DOM
- **AND** en «Calendario» sigue viendo «Días de comedor» por meses y después «Clases», y el documento exportado del mes conserva el orden de sus tablas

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

### Requirement: Accesibilidad, responsive e i18n del informe
La página MUST cumplir WCAG 2.1 AA (sin violaciones de `axe`), funcionar a 360 px sin desplazamiento horizontal (las tablas pasan a tarjetas) y tener sus textos en `es.json` y `en.json` (`dining.report.*`). El estado de un día MUST darse como texto, no solo con color. Los importes MUST mostrarse en euros con 2 decimales y el formato del idioma.

#### Scenario: Informe a 360 px
- **GIVEN** un viewport de 360 px
- **WHEN** se abre el informe del calendario
- **THEN** la página no se desplaza en horizontal y cada día y cada clase se leen como tarjeta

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

### Requirement: Alumnos de una clase en un día del informe
El sistema MUST ofrecer `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students`, de solo lectura y **solo para el rol `ADMIN`**. Devuelve `200` con `data.classList`, que contiene:
- `calendarId` y `date`;
- `classId`, `className` y `courseName`, con los nombres guardados en la lista de ese día;
- `attendees`;
- `students`, con los alumnos que constan como asistentes (`attended`) en la lista de esa clase y ese día de ese calendario, incluidos los añadidos a mano.

De cada alumno da `studentId`, `added` y los datos que constan hoy en su ficha: `lastName`, `firstName`, `mealType` y `observations`, con `deleted: false`. Si la ficha ya no existe, el alumno sale con `deleted: true` y esos cuatro campos a `null`, y cuenta en `attendees`. `mealType` MUST ser el tipo de comida del catálogo que tiene hoy el alumno en su ficha (`{ id, name, color }`, el esquema `StudentMealType`), o `null` si no tiene, también si hoy no tiene comedor. La respuesta MUST NOT incluir la beca (`scholarship`) ni `foodType`, y el backend MUST NOT leer la beca para esta respuesta (US-COMEDOR-12).

El orden MUST ser por apellidos y después por nombre, con la comparación del castellano, y los alumnos borrados al final.

La respuesta MUST llevar `Cache-Control: no-store`. Los nombres, el tipo de comida y las observaciones MUST NOT escribirse en el log.

Errores:
- MUST responder `401` sin sesión, y `403` a un `MEMBER` antes de leer los parámetros.
- MUST responder `404` `NOT_FOUND`, sin revelar el motivo, cuando el calendario no existe o es de otro colegio, cuando `id` o `classId` no son UUID, o cuando no hay lista de esa clase ese día en ese calendario.
- MUST responder `400` `VALIDATION_ERROR` (`INVALID_FORMAT` en `date`) con una fecha que no existe.

Con 30 asistentes, la respuesta MUST tardar menos de 1 segundo.

#### Scenario: Asistentes de una clase con lista
- **GIVEN** la lista de «1º A» del lunes en el calendario vigente, con 10 alumnos con `attended` y 2 sin él
- **WHEN** un administrador pide sus alumnos
- **THEN** recibe `200` con `attendees: 10` y los 10 alumnos por apellidos y nombre, con su tipo de comida, sus observaciones y `added`
- **AND** ningún alumno lleva `scholarship` ni `foodType`

#### Scenario: Alumno borrado y alumno que cambió de clase
- **GIVEN** Ana asistió el lunes a «1º A» y después se borró su ficha, y Luis asistió a «1º A» y el martes pasó a «1º B»
- **WHEN** un administrador pide los alumnos de «1º A» del lunes
- **THEN** Luis aparece con sus datos actuales
- **AND** Ana aparece al final con `deleted: true` y sin nombre, tipo de comida ni observaciones, y cuenta en `attendees`

#### Scenario: Tipo de comida del catálogo con su color
- **GIVEN** Luis asistió el lunes a «1º A» y tiene en su ficha el tipo «Sin gluten», de color naranja, y Eva asistió sin tipo de comida
- **WHEN** un administrador pide los alumnos de «1º A» del lunes
- **THEN** Luis aparece con `mealType` `{ id, name: "Sin gluten", color: "orange" }` y Eva con `mealType: null`

#### Scenario: Añadido sin comedor con su tipo conservado
- **GIVEN** Pablo no tiene comedor, conserva «Vegetariana» en su ficha y se le añadió a mano a la lista del lunes
- **WHEN** un administrador pide los alumnos de esa clase del lunes
- **THEN** Pablo aparece con `added: true` y `mealType` «Vegetariana» con su color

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
- «Apellidos, Nombre» y, **a continuación en la misma línea**, su tipo de comida como el chip de pasar lista (`MealTypeChip`: el nombre escrito sobre el fondo de su color, con contraste AA), o solo el nombre si no tiene tipo;
- las observaciones, o nada si no tiene;
- la marca «Añadido» si se añadió a mano ese día, con texto y no solo con color;
- «Alumno borrado», sin más datos, si su ficha ya no existe.

Ningún alumno MUST mostrar la marca «Beca».

Si la lista no tiene asistentes, MUST decir «Ningún alumno ha comido», sin lista de alumnos y sin «Exportar».

A 360 px, los alumnos MUST leerse sin desplazamiento horizontal, también con un nombre de tipo largo; el chip MUST pasar a la línea siguiente solo si no cabe junto al nombre. Todos los textos MUST salir de i18n (`es`, `en`). La lista MUST cumplir WCAG 2.1 AA con los 12 colores de tipo (sin violaciones de `axe`; el tipo se lee como texto y el color nunca es la única pista).

#### Scenario: Expandir y plegar una clase
- **GIVEN** un administrador en la pestaña «Día», con «1º A» con lista y 10 asistentes
- **WHEN** pulsa «Ver alumnos de 1º Primaria A»
- **THEN** el botón pasa a `aria-expanded="true"` y ve «10 asistentes» con los 10 alumnos en orden
- **AND** al pulsarlo de nuevo la clase se pliega

#### Scenario: Tipo de comida con su color
- **GIVEN** una clase expandida en la que Luis tiene «Vegetariana», que es verde, y Eva no tiene tipo
- **WHEN** el administrador mira sus filas
- **THEN** la de Luis muestra «Vegetariana» escrito sobre el fondo verde
- **AND** la de Eva no muestra ningún tipo de comida
- **AND** el chip de Luis está en la misma línea que su nombre, a continuación de él, y las observaciones y «Añadido» siguen en líneas propias debajo

#### Scenario: Nombre o tipo largos a 360 px
- **GIVEN** un alumno con un nombre largo y un tipo de 60 caracteres, y una pantalla de 360 px
- **WHEN** el administrador despliega la clase
- **THEN** el chip pasa a la línea siguiente solo si no cabe, ningún texto se corta y no hay desplazamiento horizontal

#### Scenario: Marcas y alumno borrado
- **GIVEN** una clase expandida con un alumno con beca, uno añadido a mano y uno cuya ficha se borró
- **WHEN** el administrador mira las filas
- **THEN** ve «Añadido» como texto en el alumno añadido, ninguna fila dice «Beca», y «Alumno borrado» sale al final sin nombre ni datos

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
- **THEN** los alumnos y sus chips se leen en una lista sin desplazamiento horizontal y los botones miden al menos 44 px de alto

### Requirement: Exportar la lista de una clase a HTML A4
Una clase expandida con al menos un asistente MUST tener un botón «Exportar». No hay botón de exportar en una clase plegada, sin lista o sin asistentes.

El botón descarga, generado en el navegador, un HTML autónomo para imprimir en A4 (`@page { size: A4 }`) solo de esa clase, con:
- el nombre del calendario;
- el curso y la clase con los nombres del día;
- la fecha;
- el total de asistentes;
- la tabla de alumnos en el mismo orden que la pantalla, con las columnas Alumno, Tipo de comida, Observaciones y Marcas.

En la tabla:
- el tipo de comida MUST ir escrito sobre el fondo de su color (el mismo chip en línea que el documento del informe de un día), que también sale al imprimir (`print-color-adjust: exact`); sin tipo, la celda queda vacía;
- «Marcas» MUST llevar solo «Añadido», en los alumnos añadidos a mano; el documento MUST NOT llevar la beca.

Requisitos del documento:
- Los alumnos borrados salen al final como «Alumno borrado».
- MUST NOT llevar menús, botones, scripts ni recursos externos, y todo el texto MUST ir escapado, también el nombre del tipo.
- Las observaciones largas MUST partirse en varias líneas.
- El fichero MUST llamarse `lista-comedor-<curso-clase>-<fecha>.html`, sin tildes ni identificadores.

#### Scenario: Exportar una clase
- **GIVEN** «1º A» del 14 de diciembre de 2026 expandida, con 10 asistentes en el calendario «Comedor 2026-2027»
- **WHEN** el administrador pulsa «Exportar» en esa clase
- **THEN** descarga `lista-comedor-1o-primaria-a-2026-12-14.html`, con «Comedor 2026-2027», «1º Primaria A», la fecha, «10 asistentes» y los 10 alumnos en el mismo orden con sus datos
- **AND** el documento no tiene scripts, botones ni recursos externos

#### Scenario: Tipo de comida con su color y sin beca
- **GIVEN** una clase con Luis, con «Vegetariana» (verde) y beca, Eva sin tipo y Pablo añadido a mano
- **WHEN** el administrador exporta la clase
- **THEN** la fila de Luis lleva «Vegetariana» sobre el fondo verde de la paleta y sin «Beca», la celda de tipo de Eva está vacía y la de Pablo dice «Añadido» en «Marcas»
- **AND** el documento no contiene «Beca»

#### Scenario: Solo la clase exportada
- **GIVEN** dos clases expandidas
- **WHEN** el administrador exporta una
- **THEN** el documento contiene solo los alumnos de esa clase

#### Scenario: Texto escapado y observaciones largas
- **GIVEN** un alumno con `<script>` en las observaciones y un texto de 2000 caracteres, y un tipo de comida llamado «Sin <b>gluten</b> & lactosa»
- **WHEN** se exporta su clase
- **THEN** el documento muestra los textos escapados y parte las observaciones en varias líneas dentro del A4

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

### Requirement: Tipos de comida en el documento exportado de un día
El documento exportado de un día de comedor MUST incluir, tras las cifras y antes de «Días de comedor», la tabla «Totales por tipo de comida» con el tipo y sus asistentes:
- las mismas filas y en el mismo orden que la pantalla;
- el nombre de cada tipo sobre su color, que también sale al imprimir;
- «Sin tipo de comida» sin color;
- el texto escapado.

Sin filas, la tabla se sustituye por «Ningún asistente este día». El documento de un día sin comedor y los de «Mes» y «Calendario» MUST NOT llevarla. Las demás tablas y cifras MUST NOT cambiar.

#### Scenario: Exportar los tipos de un día
- **GIVEN** la pestaña «Día» de un lunes con 4 «Sin gluten», 3 «Vegetariana» y 18 sin tipo
- **WHEN** el administrador pulsa «Exportar a HTML»
- **THEN** el documento lleva la tabla «Totales por tipo de comida» con esas tres filas, «Sin gluten» y «Vegetariana» con el color de su tipo, y conserva «Días de comedor» y «Clases del día»

#### Scenario: Nombre de tipo con caracteres especiales
- **GIVEN** un tipo de comida llamado «Sin <b>gluten</b> & lactosa» con asistentes ese día
- **WHEN** el administrador exporta el día
- **THEN** el documento muestra el nombre como texto, escapado

#### Scenario: Título en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el administrador exporta un día con asistentes
- **THEN** la tabla se titula «Totals by meal type» y el texto «Por tipo de comida» no aparece

#### Scenario: Exportar un mes o un día sin comedor
- **WHEN** el administrador exporta «Mes», «Calendario» o un sábado
- **THEN** el documento no lleva la tabla «Totales por tipo de comida»

### Requirement: Asistentes por tipo de comida de extremo a extremo
Los tests E2E MUST cubrir que un `ADMIN`, con alumnos de dos tipos de comida y otro sin tipo que asistieron un día:
- abre «Día», ve la sección «Totales por tipo de comida» con las cifras y los colores, y comprueba que suman los asistentes del día;
- exporta y el documento lleva la misma tabla;
- en «Mes» no ve la sección;
- a 360 px la página no se desplaza en horizontal (la ausencia de violaciones de `axe` con los 12 colores la cubren los tests de componente).

#### Scenario: Recorrido del administrador
- **GIVEN** un día con asistentes de «Sin gluten», de «Vegetariana» y sin tipo
- **WHEN** el administrador abre «Día», exporta y cambia a «Mes»
- **THEN** ve y descarga los recuentos por tipo, que suman los asistentes, y en «Mes» la sección no está

### Requirement: Lista de una clase con su tipo de comida de extremo a extremo
Los tests E2E MUST cubrir que un `ADMIN`, con una clase con lista en la que asistieron un alumno con un tipo de comida y beca, otro sin tipo y otro añadido a mano:
- despliega la clase en «Día» y ve el tipo sobre su color, sin «Beca», con «Añadido» en el añadido;
- exporta la clase y el documento lleva el tipo con su color y no lleva «Beca»;
- a 360 px la lista desplegada no se desplaza en horizontal.

La ausencia de violaciones de `axe` con los 12 colores la cubren los tests de componente.

#### Scenario: Recorrido del administrador
- **GIVEN** una clase con lista con un alumno «Vegetariana» con beca, uno sin tipo y uno añadido
- **WHEN** el administrador despliega la clase y la exporta
- **THEN** ve y descarga el tipo con su color, sin beca, y con «Añadido» en el alumno añadido

### Requirement: Asistencia de una clase en un mes del informe
El sistema MUST ofrecer `GET /api/dining/calendars/{id}/report/classes/{classId}/months/{month}` (`getDiningClassMonth`), de solo lectura y **solo para el rol `ADMIN`**, para un calendario del colegio vigente o archivado. `month` es un mes `AAAA-MM` y el rango es su primer y su último día recortados al periodo del calendario, el mismo que pide el cliente para el informe del mes.

Devuelve `200` con `data.classMonth`, que contiene:
- `calendarId`, `month`, `from` y `to` (el rango recortado);
- `classId`, `className` y `courseName`: los nombres guardados en la última lista de la clase en el rango, o los actuales si no tiene ninguna;
- `attendees`: la suma de los asistentes de los días, igual a los `attendees` de esa clase en `classes` del informe del mismo rango;
- `days`: un elemento por día de comedor del rango (laborable y no marcado sin comedor), en orden, con `date`, `status` y `attendees`;
- `students`: un elemento por alumno con `attended` en alguna lista de la clase en el rango (también los añadidos a mano).

El `status` de un día es uno de estos:
- `LISTED`: la clase tiene lista ese día (también hoy, y también con 0 asistentes);
- `NO_LIST`: un día pasado en que la clase se esperaba (creada ese día o antes, en hora de Madrid) y no tiene lista;
- `PENDING`: hoy o un día futuro, sin lista, en que la clase se espera;
- `NOT_EXPECTED`: un día sin lista en que la clase no se esperaba, porque se creó después o porque ya no existe.

Un día sin lista lleva `attendees: 0`.

De cada alumno da `studentId`, `attendedDates` (las fechas en que asistió, en orden) y los datos que constan hoy en su ficha: `lastName`, `firstName` y `mealType` (`StudentMealType` `{ id, name, color }` o `null`, también si hoy no tiene comedor), con `deleted: false`. Si la ficha ya no existe, o es de otro colegio, sale con `deleted: true` y esos tres campos a `null`, y sus fechas cuentan. Un alumno que cambió de clase sale en cada clase con las fechas de sus listas.

El orden de los alumnos es el de la lista de una clase en un día: por apellidos y después por nombre, con la comparación del castellano, y los borrados al final por `studentId`.

La respuesta MUST llevar `Cache-Control: no-store`, y los nombres y los tipos de comida MUST NOT escribirse en el log. Se resuelve con un número fijo de consultas (la clase, las listas del rango con sus asistencias `attended` y las fichas de esos alumnos), sin una consulta por alumno ni por día, y con 30 alumnos y 23 días MUST responder en menos de 1 segundo.

Errores:
- `401` sin sesión, y `403` a un `MEMBER` antes de leer los parámetros.
- `404` `NOT_FOUND`, sin revelar el motivo, cuando:
  - el calendario no existe o es de otro colegio;
  - `id` o `classId` no son UUID;
  - la clase no es del colegio y no tiene ninguna lista en el rango de ese calendario (una clase borrada con listas en el mes sí responde `200`).
- `400` `VALIDATION_ERROR` con `INVALID_FORMAT` en `month` si no es un mes `AAAA-MM` real, y con `OUT_OF_RANGE` en `month` si ningún día del mes cae en el periodo.

`docs/api-spec.yml` MUST documentar la operación con seguridad Bearer, `Cache-Control: no-store`, las respuestas `200`, `400`, `401`, `403`, `404`, `500` y `503`, el parámetro `DiningReportMonth` y los esquemas `DiningClassMonthResponse`, `DiningClassMonth`, `DiningClassMonthDay`, `DiningClassMonthDayStatus` y `DiningClassMonthStudent`.

#### Scenario: Asistencia de una clase en un mes
- **GIVEN** «1º A», que el 3 y el 5 de diciembre pasó lista con Marcos asistiendo los dos días y Eva solo el 3
- **WHEN** un administrador pide la asistencia de «1º A» en `2026-12`
- **THEN** recibe `200` con un día por día de comedor de diciembre, el 3 con `attendees: 2` y el 5 con `attendees: 1`, ambos `LISTED`
- **AND** Eva y Marcos, por apellidos, con `attendedDates` `["2026-12-03"]` y `["2026-12-03", "2026-12-05"]`, y `attendees: 3`

#### Scenario: Estados de los días para la clase
- **GIVEN** hoy es el 18 de diciembre, «1º A» no pasó lista el 4 y aún no ha pasado la de hoy
- **WHEN** un administrador pide la asistencia de «1º A» en `2026-12`
- **THEN** el 4 es `NO_LIST`, el 18 y los días siguientes son `PENDING`, y los fines de semana y los días sin comedor no aparecen

#### Scenario: Clase creada a mitad de mes
- **GIVEN** «1º D», creada el 15 de diciembre
- **WHEN** un administrador pide su asistencia en `2026-12`
- **THEN** los días de comedor del 1 al 14 son `NOT_EXPECTED` y los siguientes, `NO_LIST`, `LISTED` o `PENDING` según corresponda

#### Scenario: Total igual al del informe del mes
- **GIVEN** un mes con varias listas de «1º A», alumnos añadidos y un alumno borrado
- **WHEN** un administrador pide la asistencia de «1º A» en ese mes y el informe del mismo rango
- **THEN** `attendees` de la asistencia es el de «1º A» en `classes` del informe
- **AND** la suma de las fechas de todos los alumnos es ese mismo total

#### Scenario: Tipo de comida de hoy, alumno borrado y alumno que cambió de clase
- **GIVEN** Luis comió en «1º A» el 3, tiene hoy «Sin gluten» (naranja) y el 10 pasó a «1º B»; Ana comió en «1º A» el 4 y después se borró su ficha
- **WHEN** un administrador pide la asistencia de «1º A» en `2026-12`
- **THEN** Luis sale con `mealType` `{ name: "Sin gluten", color: "orange" }` y `attendedDates` `["2026-12-03"]`
- **AND** Ana sale al final con `deleted: true`, sin nombre ni tipo, y su fecha cuenta en el día y en `attendees`

#### Scenario: Nombres guardados y clase borrada
- **GIVEN** «1º A» pasó lista el 3 y el 5 y después se renombró a «1º Primaria A» y se borró
- **WHEN** un administrador pide su asistencia en `2026-12`
- **THEN** recibe `200` con `className` y `courseName` de la lista del 5, y los días sin lista son `NOT_EXPECTED`

#### Scenario: Clase sin asistentes en el mes
- **GIVEN** «1º C», que existe y no tiene ninguna lista con asistentes en diciembre
- **WHEN** un administrador pide su asistencia en `2026-12`
- **THEN** recibe `200` con `students` vacío, `attendees: 0` y sus días con su estado

#### Scenario: Mes recortado al periodo
- **GIVEN** un calendario que empieza el 8 de septiembre
- **WHEN** un administrador pide `2026-09`
- **THEN** `from` es el 8 de septiembre y `days` solo tiene días desde el 8

#### Scenario: Mes inválido o fuera del periodo
- **WHEN** un administrador pide el mes `2026-13`, o un mes sin ningún día en el periodo del calendario
- **THEN** recibe `400` con `VALIDATION_ERROR` e `INVALID_FORMAT` u `OUT_OF_RANGE` en `month`

#### Scenario: Otra clase, otro calendario u otro colegio
- **GIVEN** una clase o un calendario de otro colegio, un `classId` que no es UUID, o una clase borrada sin listas en el mes
- **WHEN** un administrador pide su asistencia
- **THEN** recibe `404` con `NOT_FOUND` y sin datos

#### Scenario: Un miembro o una petición sin sesión
- **WHEN** un `MEMBER` pide la asistencia de una clase en un mes, o se pide sin token
- **THEN** recibe `403` o `401` respectivamente, sin revelar si la clase existe

#### Scenario: Sin datos de alumnos en el log
- **WHEN** un administrador pide la asistencia de una clase con alumnos con tipo de comida
- **THEN** la respuesta lleva `Cache-Control: no-store` y el log no contiene sus nombres ni los nombres de sus tipos

### Requirement: Cuadrícula de asistencia de una clase en la pestaña «Mes»
En la pestaña «Mes» del informe, cada clase de la tabla «Clases» MUST tener un botón «Asistencia» para desplegar y plegar su cuadrícula del mes. En pantalla ancha la cuadrícula va en una fila de la tabla debajo de la clase, y en pantalla estrecha, debajo de su tarjeta. El botón:
- MUST llevar `aria-expanded` y `aria-controls`;
- MUST tener el nombre «Ver la asistencia de {curso} {clase}»;
- MUST funcionar con el teclado y medir al menos 44 px de alto.

Todas las clases MUST tener el botón, también las que tienen 0 asistentes. La pestaña «Calendario» MUST NOT tener el botón ni cuadrículas. Al entrar en «Mes» y al cambiar de mes, todas las clases MUST estar plegadas. Varias MAY estar abiertas a la vez.

Carga:
- La asistencia MUST pedirse al desplegar, una vez por clase y mes; plegar y volver a desplegar MUST NOT repetir la petición.
- Mientras se pide, MUST verse «Cargando…» con `role="status"`.
- Si falla, MUST verse un aviso con «Reintentar» dentro de la fila, sin afectar al resto del informe.

Con asistentes, la cuadrícula MUST ser una tabla con:
- el título «{curso} · {clase}: asistencia de {mes}» (`caption`);
- una columna por día de `days`, con el número del día y la inicial del día de la semana (`th scope="col"`), y una última columna «Días»;
- en la cabecera de cada día, su estado:
  - «s/l» en `NO_LIST`, con el texto oculto «Sin lista»;
  - «p» en `PENDING`, con el texto oculto «Pendiente»;
  - «—» en `NOT_EXPECTED`, con el texto oculto «La clase no existía»;
  - nada en `LISTED`;
- una leyenda bajo la tabla con esas tres marcas;
- una fila por alumno, en el orden de la respuesta, con «Apellidos, Nombre» y su tipo de comida como texto (`th scope="row"`), o «Alumno borrado» al final;
- en cada celda de día una «x» decorativa con el texto oculto «Asistió» si el alumno comió ese día, o vacía;
- en «Días», los días que comió el alumno;
- una última fila «Asistentes» con los asistentes de cada día y, en «Días», el total, que coincide con el de la clase en la tabla «Clases».

Los bordes: todas las celdas (cabeceras, alumnos, días, «Días» y «Asistentes») MUST llevar sus cuatro bordes de 1 px, colapsados para que entre dos celdas contiguas se vea una sola línea, también los de la columna fija al desplazarse.

El color: de un alumno con tipo de comida, la celda de su nombre y las celdas de los días en que comió (las de la «x») MUST llevar el fondo de su color de la paleta (`SUBJECT_COLOR_STYLES`) y el texto en el color de texto de la paleta (contraste AA). Los demás días de su fila y la celda del total MUST NOT llevar color, y tampoco ninguna celda de un alumno sin tipo ni la de «Alumno borrado». El tipo se lee siempre como texto: el color nunca es la única pista.

Sin asistentes, MUST verse «Ningún alumno de esta clase comió en el comedor este mes» en lugar de la tabla.

A 360 px, la cuadrícula MUST desplazarse en horizontal dentro de su contenedor, con la columna de los alumnos fija (`position: sticky`, fondo opaco) y la página sin desplazamiento horizontal. Todos los textos MUST salir de i18n (`es`, `en`) y la cuadrícula MUST cumplir WCAG 2.1 AA con los 12 colores de tipo (sin violaciones de `axe`). El documento exportado del mes MUST NOT incluir las cuadrículas.

#### Scenario: Desplegar y plegar una clase
- **GIVEN** un administrador en la pestaña «Mes» de diciembre, con «1º A» con 14 alumnos que comieron algún día
- **WHEN** pulsa «Ver la asistencia de 1º Primaria A»
- **THEN** el botón pasa a `aria-expanded="true"` y ve la tabla «1º Primaria · A: asistencia de diciembre de 2026» con una columna por día de comedor y 14 filas
- **AND** al pulsarlo de nuevo se pliega

#### Scenario: Marcas, color y totales
- **GIVEN** Marcos tiene «Sin gluten» (naranja) y comió el 3 y el 5, y Eva no tiene tipo y comió el 3
- **WHEN** el administrador mira la cuadrícula de su clase
- **THEN** la fila de Marcos tiene «x» en el 3 y el 5, «Sin gluten» escrito bajo su nombre y 2 en «Días»
- **AND** el fondo naranja solo está en la celda de su nombre y en las del 3 y el 5; los demás días y su total no tienen color
- **AND** ni el nombre ni las «x» de Eva tienen color
- **AND** la fila «Asistentes» dice 2 el 3 y 1 el 5, y su total coincide con el de la clase en la tabla «Clases»

#### Scenario: Todos los bordes
- **WHEN** el administrador despliega una cuadrícula
- **THEN** cada celda, también las de la cabecera, la columna «Días», la fila «Asistentes» y la columna fija, tiene sus cuatro bordes de 1 px visibles y entre dos celdas se ve una sola línea

#### Scenario: Estados de los días en la cabecera
- **GIVEN** un día pasado sin lista de la clase, hoy sin lista y días anteriores a la creación de la clase
- **WHEN** el administrador despliega la clase
- **THEN** sus cabeceras dicen «s/l», «p» y «—», cada una con su texto completo para el lector de pantalla, y la leyenda las explica

#### Scenario: Alumno borrado
- **GIVEN** un alumno de la clase cuya ficha se borró
- **WHEN** el administrador despliega la clase
- **THEN** «Alumno borrado» sale en la última fila de alumnos, con sus «x» y sin ningún color

#### Scenario: Clase sin asistentes
- **GIVEN** «1º C» sin ningún asistente en el mes
- **WHEN** el administrador pulsa «Ver la asistencia de 1º Primaria C»
- **THEN** ve «Ningún alumno de esta clase comió en el comedor este mes» y ninguna tabla

#### Scenario: Carga, error y reintento
- **GIVEN** que la petición de la asistencia tarda o falla
- **WHEN** el administrador despliega la clase
- **THEN** ve «Cargando…» con `role="status"`, o un aviso con «Reintentar» mientras el resto del informe sigue visible
- **AND** al pulsar «Reintentar» se vuelve a pedir

#### Scenario: Sin peticiones repetidas y plegado al cambiar de mes
- **GIVEN** «1º A» desplegada y cargada
- **WHEN** el administrador la pliega y la vuelve a desplegar
- **THEN** no se hace otra petición
- **AND** al cambiar de mes todas las clases aparecen plegadas

#### Scenario: Solo en «Mes»
- **WHEN** el administrador abre la pestaña «Calendario»
- **THEN** la tabla «Clases» no tiene botones «Asistencia»

#### Scenario: Pantalla estrecha
- **WHEN** el administrador despliega una clase con 23 días a 360 px
- **THEN** la cuadrícula se desplaza en horizontal con la columna de los alumnos fija, la página no se desplaza en horizontal y el botón mide al menos 44 px de alto

#### Scenario: Interfaz en inglés y accesibilidad
- **GIVEN** la interfaz en inglés y alumnos con cada uno de los 12 colores
- **WHEN** el administrador despliega una clase
- **THEN** los textos salen en inglés y `axe` no encuentra violaciones

### Requirement: Cuadrícula de asistencia del mes de extremo a extremo
Un test E2E con Cypress MUST recorrer, contra el build, la cuadrícula de una clase en la pestaña «Mes»:
- un administrador con un tipo de comida con color;
- una clase con alumnos con tipo y sin él, que pasaron lista algún día del mes;
- al desplegarla, las «x», el color de la fila y los totales;
- a 360 px, sin desplazamiento horizontal de la página.

#### Scenario: Cuadrícula de una clase
- **GIVEN** un administrador con «Vegetariana» y una clase con Marta (vegetariana) y Pablo (sin tipo), que comieron algún día del mes
- **WHEN** abre la pestaña «Mes» y despliega la clase
- **THEN** ve las «x» de cada uno, la fila de Marta con el color de «Vegetariana», la de Pablo sin color y los totales que coinciden con la tabla «Clases»
- **AND** a 360 px la página no se desplaza en horizontal

### Requirement: Sección «Totales por tipo de comida» en la pestaña «Día»
La pestaña «Día» del informe MUST mostrar, entre los totales y las clases del día, una sección «Totales por tipo de comida» (`dining.report.mealTypes.title`; «Totals by meal type» en inglés) con un título de sección y una lista:
- cada tipo con su nombre escrito sobre el fondo de su color (el chip de pasar lista) y su cifra como texto, **a continuación del tipo en la misma línea**, separada por un espacio pequeño y sin repartir el espacio de la fila entre los dos (la cifra no se alinea al borde derecho de la tarjeta);
- «Sin tipo de comida» (`dining.report.mealTypes.none`) sin color de tipo, al final;
- en el orden de `mealTypes`.

Sin filas, MUST decir «Ningún asistente este día» (`dining.report.mealTypes.empty`), también en un día pendiente. Un día sin comedor (sin días en el informe) MUST NOT mostrar la sección, y «Mes» y «Calendario» tampoco. La sección MUST cumplir WCAG 2.1 AA con los 12 colores (sin violaciones de `axe`; el color nunca es la única pista) y MUST verse a 360 px sin desplazamiento horizontal. El texto «Por tipo de comida» MUST NOT aparecer en ningún sitio de la interfaz. Con un nombre de tipo largo, el nombre MUST partirse en varias líneas y la cifra seguir a la última.

#### Scenario: Ver los tipos de un día
- **GIVEN** la pestaña «Día» de un lunes con 4 «Sin gluten», 3 «Vegetariana» y 18 sin tipo
- **WHEN** el administrador mira el informe
- **THEN** ve la sección «Totales por tipo de comida» con «Sin gluten» 4 y «Vegetariana» 3 sobre su color y «Sin tipo de comida» 18 sin color, y la tarjeta de asistentes dice 25

#### Scenario: Cifra pegada al tipo
- **GIVEN** la pestaña «Día» con 12 «Vegetariana» y 3 «Sin gluten»
- **WHEN** el administrador mira la sección
- **THEN** cada fila muestra el chip del tipo y, a continuación en la misma línea, su cifra, sin que la cifra quede en el borde derecho de la tarjeta
- **AND** la distancia entre el chip y la cifra es la misma en todas las filas, también la de «Sin tipo de comida»

#### Scenario: Nombre de tipo largo a 360 px
- **GIVEN** un tipo con un nombre de 60 caracteres y una pantalla de 360 px
- **WHEN** el administrador mira su fila
- **THEN** el nombre se parte en varias líneas, la cifra sigue a la última y la página no se desplaza en horizontal

#### Scenario: Día sin asistentes o pendiente
- **GIVEN** la pestaña «Día» de un día de comedor sin listas, o de un día futuro
- **WHEN** el administrador mira el informe
- **THEN** la sección dice «Ningún asistente este día» y no muestra filas

#### Scenario: Día sin comedor
- **GIVEN** la pestaña «Día» de un sábado o de un día marcado sin comedor
- **WHEN** el administrador mira el informe
- **THEN** no aparece la sección «Totales por tipo de comida»

#### Scenario: Solo en «Día»
- **WHEN** el administrador abre «Mes» o «Calendario»
- **THEN** no aparece la sección «Totales por tipo de comida»

#### Scenario: Interfaz en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el administrador abre «Día»
- **THEN** la sección se titula «Totals by meal type», la fila sin tipo dice «No meal type» y, sin filas, «No attendees this day»

### Requirement: Exportar a CSV la cuadrícula de asistencia de una clase
En el panel de una clase desplegada de la pestaña «Mes» con al menos un alumno en su cuadrícula, MUST haber un botón «Exportar a CSV» (`dining.report.classMonth.exportCsv`; «Export to CSV» en inglés) con el nombre accesible «Exportar la asistencia de {curso} {clase} a CSV», alcanzable con el teclado y de al menos 44 px de alto. MUST NOT haber botón con la clase plegada, cargando, con error o sin asistentes en el mes.

El botón descarga, generado en el navegador con los datos ya cargados y sin ninguna petición nueva, el fichero `asistencia-comedor-<curso-clase>-<AAAA-MM>.csv` (por ejemplo `asistencia-comedor-1o-primaria-a-2026-12.csv`). El fichero MUST:
- estar en UTF-8 con marca BOM, separar las columnas con punto y coma y terminar cada línea con CRLF;
- entrecomillar, duplicando las comillas, las celdas que contengan punto y coma, comillas, comas o saltos de línea;
- empezar con un apóstrofo las celdas de texto que empiecen por `=`, `+`, `-` o `@`, para que la hoja de cálculo no las ejecute como fórmulas;
- tener como cabecera «Alumno», «Tipo de comida», una columna por día de comedor con su fecha `AAAA-MM-DD`, y «Días», en el orden de la pantalla;
- seguir con una fila «Estado» que dice «Sin lista», «Pendiente» o «La clase no existía» en los días con ese estado y nada en los días con lista;
- tener una fila por alumno en el orden de la pantalla, con «Apellidos, Nombre» (o «Alumno borrado»), su tipo de comida (vacío si no tiene), una «x» en los días que comió, la celda vacía en los demás y el total de días;
- acabar con la fila «Asistentes», con una celda vacía para el tipo, los asistentes de cada día con lista y, en «Días», el total, igual al de la clase en la tabla «Clases».

Los textos del fichero (cabeceras y estados) MUST salir de i18n (`es`, `en`). Son datos de menores y posiblemente de salud: el fichero MUST NOT guardarse ni enviarse a ningún sitio y ningún log ni evento MUST incluir sus datos. El documento HTML exportado del mes MUST NOT incluir las cuadrículas.

#### Scenario: Descargar la cuadrícula de una clase
- **GIVEN** la cuadrícula desplegada de «1º Primaria A» en diciembre de 2026, con Marcos (3 y 5) y Eva (3)
- **WHEN** el administrador pulsa «Exportar a CSV»
- **THEN** descarga `asistencia-comedor-1o-primaria-a-2026-12.csv` sin hacer ninguna petición al servidor
- **AND** su primera línea es la cabecera con los días, la segunda la fila «Estado», después una fila por alumno con sus «x» y su total de días, y la última «Asistentes»

#### Scenario: Formato para Excel en castellano
- **GIVEN** un alumno llamado «García López, Ana» y un tipo «Sin "gluten"; leve»
- **WHEN** el administrador exporta la clase
- **THEN** el fichero empieza por el BOM, separa con punto y coma y entrecomilla esas dos celdas, duplicando las comillas de la segunda
- **AND** las tildes se ven bien al abrirlo

#### Scenario: Celda que parece una fórmula
- **GIVEN** un tipo de comida llamado «=SUMA(A1)»
- **WHEN** el administrador exporta la clase
- **THEN** la celda del fichero empieza por un apóstrofo

#### Scenario: Sin cuadrícula no hay botón
- **GIVEN** una clase plegada, cargando, con error o sin ningún asistente en el mes
- **WHEN** el administrador mira su fila
- **THEN** no hay botón «Exportar a CSV»

#### Scenario: Interfaz en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el administrador exporta una clase con un día sin lista
- **THEN** el botón y las cabeceras salen en inglés y la fila de estado dice «No list»

### Requirement: Retoques del informe de extremo a extremo
Los tests E2E MUST cubrir que un `ADMIN`:
- en la pestaña «Día», ve «Totales por tipo de comida» con cada cifra pegada a su tipo, y en la lista desplegada de una clase el chip del tipo en la misma línea que el nombre del alumno;
- en «Mes», ve «Clases» antes que «Días de comedor», despliega una clase y ve los bordes de la cuadrícula, el color solo en el nombre y en las «x» de un alumno con tipo, y descarga su CSV con las filas esperadas;
- a 360 px, no tiene desplazamiento horizontal en ninguna de esas pantallas.

La ausencia de violaciones de `axe` con los 12 colores la cubren los tests de componente.

#### Scenario: Recorrido del administrador
- **GIVEN** una clase con Marta («Vegetariana») y Pablo (sin tipo) que comieron algún día del mes
- **WHEN** el administrador recorre «Día» y «Mes» y exporta la cuadrícula a CSV
- **THEN** ve los retoques de cada pantalla y el fichero descargado contiene a Marta y a Pablo con sus días

### Requirement: Exportar el informe de un día a la hoja de Google del colegio
El sistema MUST ofrecer `POST /api/dining/calendars/{id}/report/days/{date}/google-drive-export`, sin cuerpo, solo para `ADMIN` (un `MEMBER` recibe `403 FORBIDDEN` antes de cualquier validación). Un `id` que no es UUID, un calendario inexistente o de otro colegio MUST dar `404 NOT_FOUND`; un calendario archivado se puede exportar. La fecha MUST validarse antes de mirar la conexión: `400 VALIDATION_ERROR` con `INVALID_FORMAT` en `date` si no es `AAAA-MM-DD` válida, `OUT_OF_RANGE` si está fuera del periodo del calendario y `NOT_ALLOWED` si es sábado, domingo o un día marcado sin comedor. Hoy y los días futuros de comedor se pueden exportar.

Después, por este orden, la exportación MUST responder:
- `409 GOOGLE_DRIVE_NOT_CONFIGURED` si el despliegue no tiene la configuración de Google;
- `409 GOOGLE_DRIVE_NOT_CONNECTED` si el colegio no tiene conexión o no eligió carpeta;
- `409 GOOGLE_DRIVE_CONNECTION_INVALID` si la conexión ya está marcada como no válida, si el token guardado no se puede descifrar o si Google rechaza el permiso al renovarlo (en este caso la conexión queda marcada como no válida, igual que al leerla en «Configuración»);
- `409 GOOGLE_DRIVE_FOLDER_UNAVAILABLE` si la carpeta de destino no existe, está en la papelera o la cuenta ya no tiene acceso;
- `503 GOOGLE_DRIVE_UNAVAILABLE` si Google falla, responde con un error del servidor o el conjunto de llamadas a Google de la exportación supera 8 s.

Con éxito MUST responder `200` con `{ export: { date, spreadsheetUrl, rowCount, createdSpreadsheet } }`: `spreadsheetUrl` es `https://docs.google.com/spreadsheets/d/{id}/edit`, `rowCount` el número de filas de clase escritas y `createdSpreadsheet` si se creó una hoja nueva. La respuesta MUST ser `no-store`. MUST registrar `DINING_REPORT_DRIVE_EXPORTED` (`school_id`, `actor_id`, `calendar_id`, `date`, `row_count`, `created_spreadsheet`) o `DINING_REPORT_DRIVE_EXPORT_REJECTED` (`reason`: `not_configured`, `not_connected`, `connection_invalid`, `folder_unavailable` o `google_unavailable`), y ningún evento MUST llevar nombres de clases, de tipos de comida, del colegio, el correo de la cuenta, identificadores de Google ni tokens. Un `400` o un `404` no dejan evento.

#### Scenario: Exportar un día
- **GIVEN** un `ADMIN` con la cuenta de Google conectada y una carpeta elegida, y el 24/12/2026 como día de comedor del calendario
- **WHEN** envía `POST /api/dining/calendars/{id}/report/days/2026-12-24/google-drive-export`
- **THEN** recibe `200` con `date` `2026-12-24`, el enlace de la hoja, `rowCount` igual al número de clases del día y `createdSpreadsheet`
- **AND** el log tiene `DINING_REPORT_DRIVE_EXPORTED` con `row_count` y sin nombres ni identificadores de Google

#### Scenario: Un miembro no puede exportar
- **GIVEN** un usuario `MEMBER`
- **WHEN** envía la petición, incluso con una fecha inválida
- **THEN** recibe `403 FORBIDDEN`

#### Scenario: Calendario de otro colegio
- **WHEN** un `ADMIN` exporta con el `id` de un calendario de otro colegio o con un `id` que no es UUID
- **THEN** recibe `404 NOT_FOUND` y no se llama a Google

#### Scenario: Día sin comedor
- **WHEN** un `ADMIN` exporta un sábado, un día marcado sin comedor o un día fuera del periodo
- **THEN** recibe `400 VALIDATION_ERROR` con `NOT_ALLOWED` (o `OUT_OF_RANGE` fuera del periodo) en `date` y no se llama a Google

#### Scenario: Sin conexión o sin carpeta
- **GIVEN** un colegio que no ha conectado Google Drive, o que lo conectó sin elegir carpeta
- **WHEN** el `ADMIN` exporta un día de comedor
- **THEN** recibe `409 GOOGLE_DRIVE_NOT_CONNECTED` y el log tiene `DINING_REPORT_DRIVE_EXPORT_REJECTED` con `not_connected`

#### Scenario: Permiso revocado en Google
- **GIVEN** una conexión cuyo permiso se revocó desde la cuenta de Google
- **WHEN** el `ADMIN` exporta
- **THEN** recibe `409 GOOGLE_DRIVE_CONNECTION_INVALID`, la conexión queda marcada como no válida y `GET /api/google-drive` responde `INVALID`

#### Scenario: Carpeta borrada
- **GIVEN** una carpeta de destino que se envió a la papelera
- **WHEN** el `ADMIN` exporta
- **THEN** recibe `409 GOOGLE_DRIVE_FOLDER_UNAVAILABLE` y la hoja no se crea ni se modifica

#### Scenario: Google no responde
- **GIVEN** que Google tarda más de 8 s en el conjunto de llamadas o responde con un error del servidor
- **WHEN** el `ADMIN` exporta
- **THEN** recibe `503 GOOGLE_DRIVE_UNAVAILABLE` y la hoja queda como estaba o con el contenido completo del día, nunca a medias

#### Scenario: Despliegue sin configuración de Google
- **GIVEN** producción sin los parámetros de Google
- **WHEN** el `ADMIN` exporta
- **THEN** recibe `409 GOOGLE_DRIVE_NOT_CONFIGURED`

### Requirement: Contenido de la hoja del comedor
La exportación MUST sustituir el contenido entero de la primera pestaña de la hoja en **una sola operación** de la API de Sheets (si falla, la hoja queda como estaba), con lo escrito a mano incluido, y MUST escribir solo valores (sin tocar formatos). Los textos de la hoja MUST ir en castellano sea cual sea el idioma de la interfaz. El contenido MUST ser:
- **A1:** la fecha en `DD/MM/AAAA`, como texto; el resto de la fila 1, vacío.
- **Fila 2:** A2 vacía y, por cada tipo de comida del catálogo del colegio (todos, tengan o no asistentes ese día), una columna con su nombre seguida de una columna «Observaciones»; después, solo si algún asistente del día no tiene tipo de comida, «Sin tipo de comida» y su «Observaciones»; y al final «TOTAL». Los tipos MUST ir por nombre con la comparación del castellano y, a igual nombre, por `id` (el orden de `GET /api/meal-types`).
- **Una fila por clase:** en la columna A «{curso} {clase}», y las mismas clases y en el mismo orden que el desglose por clase del informe de ese día (también las que no tienen lista). En cada columna de tipo, el número de asistentes de esa clase con ese tipo de comida; las columnas «Observaciones» vacías; y en «TOTAL» los asistentes de la clase. Cuentan los alumnos con asistencia marcada, también los añadidos, con su tipo de comida de hoy; un alumno sin tipo, borrado o con un tipo de otro colegio cuenta como «Sin tipo de comida». Una cifra 0 MUST dejar la celda vacía, salvo en «TOTAL», que MUST decir 0.
- **Última fila:** «TOTAL» en A, la suma de cada columna de tipo (vacía si es 0), las «Observaciones» vacías y el total general, que MUST coincidir con los asistentes del día del informe.

Las cifras MUST escribirse como números y los nombres y la fecha como texto, sin que la hoja los interprete como fórmulas o fechas. La hoja MUST NOT contener nombres de alumnos, observaciones, becas ni ningún otro dato de los alumnos.

#### Scenario: Cabecera y recuentos
- **GIVEN** un colegio con los tipos «Menú general» y «Menú musulmán» y, el 24/12/2026, 9 «Menú general» y 4 «Menú musulmán» en «1º Primaria A»
- **WHEN** se exporta ese día
- **THEN** A1 dice «24/12/2026», la fila 2 dice «», «Menú general», «Observaciones», «Menú musulmán», «Observaciones», «TOTAL»
- **AND** la fila de «1º Primaria A» dice 9, vacío, 4, vacío y 13

#### Scenario: Clase sin lista
- **GIVEN** que «2º Primaria B» no tiene lista ese día
- **WHEN** se exporta
- **THEN** su fila aparece en el orden del informe con las columnas de tipo vacías y 0 en «TOTAL»

#### Scenario: Asistentes sin tipo de comida
- **GIVEN** que 2 asistentes del día no tienen tipo de comida
- **WHEN** se exporta
- **THEN** antes de «TOTAL» aparecen «Sin tipo de comida» y su «Observaciones», con esos 2 asistentes en la fila de su clase

#### Scenario: Todos con tipo
- **GIVEN** que todos los asistentes del día tienen tipo de comida
- **WHEN** se exporta
- **THEN** no aparece la columna «Sin tipo de comida»

#### Scenario: Tipo sin asistentes
- **GIVEN** un tipo «Sin gluten» sin asistentes ese día
- **WHEN** se exporta
- **THEN** su columna aparece en la cabecera con todas sus cifras vacías

#### Scenario: Fila TOTAL
- **GIVEN** un día con 120 asistentes en el informe
- **WHEN** se exporta
- **THEN** la última fila dice «TOTAL», la suma de cada tipo y 120 en la columna «TOTAL»

#### Scenario: Lo escrito a mano desaparece
- **GIVEN** una hoja con observaciones y filas escritas a mano tras la última exportación
- **WHEN** se vuelve a exportar
- **THEN** la hoja solo contiene la tabla del día exportado

#### Scenario: Nombres que parecen fórmulas
- **GIVEN** una clase llamada «=SUMA(A1)»
- **WHEN** se exporta
- **THEN** su celda contiene ese texto literal y no una fórmula

### Requirement: Una sola hoja reutilizada por colegio
La primera exportación de un colegio MUST crear, en su carpeta de destino, una hoja de cálculo de Google llamada «Comedor · {nombre del colegio}» y recordarla en la conexión; las siguientes MUST escribir en esa misma hoja sin crear otro fichero ni cambiarle el nombre. Si la hoja recordada ya no existe, está en la papelera o la aplicación ya no puede verla, la exportación MUST crear otra en la carpeta de destino y recordar la nueva. Volver a conectar la cuenta o cambiar de carpeta MUST olvidar la hoja (la siguiente exportación crea otra). Si dos exportaciones simultáneas crean una hoja cada una, MUST quedar recordada una sola, ambas MUST escribir en ella y la sobrante MUST borrarse (si el borrado falla, se registra y la exportación no falla).

#### Scenario: Primera exportación
- **GIVEN** un colegio «CEIP Les Arts» conectado con carpeta y sin hoja
- **WHEN** el `ADMIN` exporta el 24/12/2026
- **THEN** se crea en la carpeta la hoja «Comedor · CEIP Les Arts» con los datos del día, la respuesta lleva `createdSpreadsheet: true` y la conexión la recuerda

#### Scenario: Exportar otro día
- **GIVEN** que la hoja ya existe
- **WHEN** el `ADMIN` exporta el 25/12/2026, o el mismo día otra vez
- **THEN** se escribe en la misma hoja, sin crear otro fichero, y la respuesta lleva `createdSpreadsheet: false`

#### Scenario: Hoja enviada a la papelera
- **GIVEN** que alguien envió la hoja recordada a la papelera
- **WHEN** el `ADMIN` exporta
- **THEN** se crea otra hoja en la carpeta de destino y la conexión recuerda la nueva

#### Scenario: Cambio de carpeta
- **GIVEN** un colegio con hoja que vuelve a conectar la cuenta eligiendo otra carpeta
- **WHEN** el `ADMIN` exporta
- **THEN** se crea una hoja nueva en la carpeta nueva

#### Scenario: Dos exportaciones a la vez sin hoja
- **GIVEN** un colegio sin hoja
- **WHEN** llegan dos exportaciones a la vez
- **THEN** la conexión recuerda una sola hoja, las dos respuestas llevan su enlace y no queda una segunda hoja en la carpeta

### Requirement: Botón «Exportar a Google Drive» en la pestaña «Día»
La pestaña «Día» del informe del comedor MUST mostrar, junto a «Exportar a HTML», el botón «Exportar a Google Drive» (`dining.report.drive.button`; «Export to Google Drive» en inglés) con la ayuda «Sustituye el contenido de la hoja» (`dining.report.drive.hint`; «Replaces the sheet's content») asociada por `aria-describedby`. «Mes» y «Calendario» MUST NOT mostrarlo. Al abrir la página, el estado de la conexión se lee una vez con `GET /api/google-drive`:
- `NOT_CONFIGURED`: el botón MUST NOT aparecer;
- `DISCONNECTED`, o `CONNECTED` sin carpeta: el botón MUST estar deshabilitado y debajo MUST decir «Conecta Google Drive en Configuración para exportar» con un enlace a `/configuracion`;
- `INVALID`: deshabilitado, con «La conexión con Google ya no es válida. Vuelve a conectarla en Configuración» y el enlace;
- si la lectura falla, el botón MUST estar habilitado y decide la exportación.

En un día sin comedor el botón MUST estar deshabilitado. Al pulsarlo MUST enviar una sola exportación, decir «Exportando…» y estar deshabilitado hasta la respuesta (una segunda pulsación no envía otra). Con éxito MUST anunciar en un `role="status"` «Informe del {DD/MM/AAAA} exportado a Google Drive» con el enlace «Abrir la hoja» (en otra pestaña, `rel="noopener noreferrer"`, solo si la URL es `https`). Los errores MUST mostrarse en lenguaje claro: `GOOGLE_DRIVE_NOT_CONNECTED` y `GOOGLE_DRIVE_NOT_CONFIGURED` con el texto de conexión y el enlace; `GOOGLE_DRIVE_FOLDER_UNAVAILABLE` con «La carpeta de destino ya no está disponible. Elige otra en Configuración» y el enlace; `GOOGLE_DRIVE_CONNECTION_INVALID` con «La conexión con Google ya no es válida. Vuelve a conectarla en Configuración» y el enlace (y el botón pasa a deshabilitado); y `GOOGLE_DRIVE_UNAVAILABLE`, un error de red o cualquier otro con «No se pudo exportar a Google Drive. Inténtalo de nuevo» en un `role="alert"`. Un `403` MUST tratarse como en el resto del informe. Cambiar de día MUST quitar el aviso anterior. Todos los textos MUST ir por i18n (es y en). El botón MUST medir al menos 44 px de alto, los botones de acciones MUST repartirse a 360 px sin desplazamiento horizontal y la pestaña MUST NOT tener violaciones de `axe`.

#### Scenario: Ver el botón
- **GIVEN** un `ADMIN` con la cuenta conectada y carpeta elegida
- **WHEN** abre la pestaña «Día» de un día de comedor
- **THEN** ve «Exportar a Google Drive» habilitado junto a «Exportar a HTML», con la ayuda «Sustituye el contenido de la hoja»

#### Scenario: Solo en «Día»
- **WHEN** el administrador abre «Mes» o «Calendario»
- **THEN** no aparece «Exportar a Google Drive»

#### Scenario: Sin conexión
- **GIVEN** un colegio sin conexión con Google Drive, o conectado sin carpeta
- **WHEN** el administrador abre «Día»
- **THEN** el botón está deshabilitado y debajo dice «Conecta Google Drive en Configuración para exportar» con un enlace a `/configuracion`

#### Scenario: Despliegue sin Google
- **GIVEN** `GET /api/google-drive` responde `NOT_CONFIGURED`
- **WHEN** el administrador abre «Día»
- **THEN** no aparece el botón

#### Scenario: Día sin comedor
- **WHEN** el administrador elige un sábado en «Día»
- **THEN** «Exportar a Google Drive» está deshabilitado

#### Scenario: Exportar con éxito
- **GIVEN** el día 24/12/2026 elegido
- **WHEN** el administrador pulsa «Exportar a Google Drive»
- **THEN** el botón dice «Exportando…» y está deshabilitado
- **AND** al responder, un `role="status"` dice «Informe del 24/12/2026 exportado a Google Drive» con el enlace «Abrir la hoja», que se abre en otra pestaña

#### Scenario: Doble pulsación
- **WHEN** el administrador pulsa el botón dos veces seguidas
- **THEN** se envía una sola exportación

#### Scenario: Carpeta no disponible
- **GIVEN** la exportación responde `409 GOOGLE_DRIVE_FOLDER_UNAVAILABLE`
- **WHEN** termina
- **THEN** se ve «La carpeta de destino ya no está disponible. Elige otra en Configuración» con el enlace a `/configuracion`

#### Scenario: Conexión no válida al exportar
- **GIVEN** la exportación responde `409 GOOGLE_DRIVE_CONNECTION_INVALID`
- **WHEN** termina
- **THEN** se ve «La conexión con Google ya no es válida. Vuelve a conectarla en Configuración» con el enlace y el botón queda deshabilitado

#### Scenario: Google no responde
- **GIVEN** la exportación responde `503 GOOGLE_DRIVE_UNAVAILABLE` o falla la red
- **WHEN** termina
- **THEN** un `role="alert"` dice «No se pudo exportar a Google Drive. Inténtalo de nuevo» y el botón vuelve a estar habilitado

#### Scenario: Cambiar de día
- **GIVEN** el aviso de una exportación terminada
- **WHEN** el administrador elige otro día
- **THEN** el aviso desaparece

#### Scenario: Interfaz en inglés
- **GIVEN** la interfaz en inglés
- **WHEN** el administrador exporta con éxito el 24/12/2026
- **THEN** el botón dice «Export to Google Drive» y el aviso «Report for 24/12/2026 exported to Google Drive» con el enlace «Open the sheet»

#### Scenario: Accesible a 360 px
- **GIVEN** una pantalla de 360 px
- **WHEN** el administrador mira las acciones de «Día»
- **THEN** «Exportar a HTML» y «Exportar a Google Drive» miden al menos 44 px, no hay desplazamiento horizontal y `axe` no encuentra violaciones

### Requirement: Exportación a Google Drive de extremo a extremo
El E2E con la pasarela falsa de Google MUST recorrer: conectar la cuenta en «Configuración», abrir la pestaña «Día» de un día con asistencia, exportar y ver la confirmación con el enlace; exportar otro día y comprobar (con la pasarela falsa) que se reutilizó la misma hoja; ver el botón deshabilitado con el aviso y el enlace sin conexión; y comprobar a 360 px que no hay desplazamiento horizontal ni violaciones de `axe`.

#### Scenario: Recorrido completo
- **GIVEN** un `ADMIN` que conecta la cuenta con la pasarela falsa y un día con lista
- **WHEN** abre «Día», pulsa «Exportar a Google Drive» y después exporta otro día
- **THEN** ve las dos confirmaciones con «Abrir la hoja» y las dos respuestas llevan el mismo enlace

#### Scenario: Sin conexión de extremo a extremo
- **GIVEN** un colegio nuevo sin conexión
- **WHEN** el `ADMIN` abre «Día»
- **THEN** el botón está deshabilitado con el aviso y el enlace a `/configuracion`

