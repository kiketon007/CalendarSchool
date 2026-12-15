## Context

- **El nombre `Calendar` ya está ocupado:** `calendars`, `/api/calendars`, `/calendarios` y `calendars.*` son el calendario base (la jornada semanal, sin fechas). El calendario del comedor es otro concepto y en el código se llama `dining` (decisión de la persona usuaria, 2026-12-14); «Comedor» es solo el nombre visible y la ruta del frontend. `students.cafeteria` (US14) no cambia.
- **Primeras fechas sin hora y primer importe:** todo el esquema usa `Timestamptz` y ningún caso de uso necesita hoy saber qué día es. La única fecha de negocio del frontend es `utils/longDate.ts`, en la hora local del navegador.
- **Patrones que se reutilizan:** escritura solo `ADMIN` con `requireRole` (US-BASE); estado final con `PUT` (disponibilidad de profesores, asignaciones); índice único parcial (`access_links_pending_reset_user_key`); traducción de índices únicos por nombre (`violatedUniqueIndex`); reglas de nombre de un curso (`cleanName`/`normalizeName`); tabla de casos compartida por backend y frontend en `test-fixtures/`.
- **Decisiones de producto** (sesión de exploración del 2026-12-14, recogidas en `docs/new_issues/US-COMEDOR_asistencia_diaria.md`): un vigente por colegio y archivado manual; fines de semana siempre sin comedor; precio inmutable por día, que cambia desde mañana y cuyo primer tramo cubre desde el inicio; Europe/Madrid fija; periodo propuesto según la fecha; nombre de 1 a 50 caracteres; 12 meses como mucho; precio de 0,00 a 99,99 €; las reglas que dependen de las listas pasan a US-COMEDOR-2; el PRD §3.7 se sustituye.

## Goals / Non-Goals

**Goals:**

- Que el administrador defina el curso escolar del comedor, sus días sin comedor y su precio, con el precio de cada día fijado de forma que nadie pueda cambiar el pasado.
- Un «hoy» de servidor único y probable con un reloj inyectado.
- Dejar a US-COMEDOR-2 y US-COMEDOR-3 lo que necesitan: saber si un día es de comedor y su precio.

**Non-Goals:**

- Listas de asistencia y sus reglas sobre el calendario, el estado del día para el `MEMBER`, recuentos y costes (US-COMEDOR-2 y 3); borrar o desarchivar; etapas; festivos precargados.

## Decisions

### 1. Modelo: días cerrados sueltos, fines de semana calculados y precios por tramos

Tres tablas (spec `dining-calendar`, «Modelo»). Se guardan **solo las excepciones**: los días laborables sin comedor, uno por fila, y los **tramos de precio** (`effective_from`, `price_cents`). Los sábados y domingos no se guardan (un `CHECK` con `EXTRACT(ISODOW FROM date) < 6` lo garantiza): «no se pueden desmarcar» deja de ser una regla y pasa a ser imposible, y ampliar el periodo no escribe nada.

- **Un día por fila y no rangos:** marcar es una unión y desmarcar una resta; desmarcar un día en mitad de Navidad no parte ningún tramo (el problema que obligó a `addRange`/`subtractRange` en la disponibilidad de profesores). Navidad son 13 filas.
- **Precio por tramos y no por día:** el precio de D es el del mayor `effective_from <= D`. «Grabado por día e inmutable» equivale a que **las filas con `effective_from <= hoy` nunca cambian**: el pasado queda fijado por construcción. La única fila que se reescribe es la de mañana, lo que da gratis «dos cambios el mismo día, vale el último» (`upsert` sobre (`calendar_id`, `effective_from`)).
- **Invariante del primer tramo:** la fila más antigua tiene siempre `effective_from <= start_date`. Al crear, `effective_from = start_date`; al adelantar el inicio, esa fila pasa al nuevo inicio. Moverla hacia atrás no cambia el precio de ningún día que ya estaba en el periodo, así que no rompe la inmutabilidad.
- **Céntimos en un `INTEGER`** (`CHECK` de 0 a 9999) y no `Decimal`: Prisma devuelve `Decimal` como objeto y obliga a convertir en cada capa; los céntimos se suman sin redondeos (US-COMEDOR-3).
- **Fechas como `DATE` y `AAAA-MM-DD` en la API:** Prisma mapea `@db.Date` a un `Date` a medianoche UTC; el repositorio convierte en sus bordes a `IsoDate` (texto `AAAA-MM-DD`) y el dominio solo trabaja con ese texto, que se compara y se ordena como cadena.

*Alternativas descartadas:* materializar una fila por día del periodo con su estado y su precio (~300 filas por calendario; cambiar el precio sería un `UPDATE` de N filas futuras y ampliar el periodo, generar filas); guardar rangos de días sin comedor (partir tramos al desmarcar); columna `Decimal` o `NUMERIC(4,2)`.

### 2. Un vigente por colegio con `archived_at` y un índice único parcial

`archived_at` nulo = vigente. `CREATE UNIQUE INDEX dining_calendars_active_school_key ON dining_calendars (school_id) WHERE archived_at IS NULL`, escrito a mano en la migración como el de `access_links`. El repositorio traduce su violación a `DiningCalendarAlreadyActive` y la de `dining_calendars_school_id_normalized_name_key` a `DiningCalendarAlreadyExists`, por el nombre del índice: dos altas simultáneas quedan resueltas por la base de datos. El nombre es único **también frente a los archivados** (el índice no es parcial), como pidió la persona usuaria.

*Alternativa descartada:* preparar ya las etapas con `stage_id` nulo y `NULLS NOT DISTINCT` en el índice. Es una columna que nada usa; el día que lleguen las etapas, cambiar el índice es una migración barata.

### 3. Reloj de negocio: puerto `Clock` con Europe/Madrid

`domain/time/clock.ts` define `Clock { today(): IsoDate }` y las operaciones puras sobre `IsoDate` (`addDays`, `addYears` con el 29 de febrero, día de la semana ISO, días entre dos fechas). El adaptador de producción (`infrastructure/time/madridClock.ts`) formatea `new Date()` con `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' })`; `createApp()` lo recibe como el resto de dependencias (`server.ts` y `lambda.ts` lo construyen) y los tests inyectan uno fijo. Es la primera dependencia de tiempo de negocio: los casos de uso nunca llaman a `new Date()` para decidir el día.

En el frontend, `utils/madridDate.ts` (`madridToday()`, con la misma técnica de `Intl`) solo sirve para proponer el periodo y el nombre y para la ayuda «Se aplicará desde el {fecha}»; la fecha que manda es la del servidor.

*Alternativas descartadas:* la zona horaria por colegio (una columna y una decisión de interfaz sin ningún colegio fuera de la península, decisión de producto); una librería de fechas (las operaciones son pocas y `Intl` con ICU completo viene en Node 24 y en los navegadores).

### 4. Contrato

Todas bajo `/api/dining/calendars`, `Bearer` y `Cache-Control: no-store`:

| Operación | Ruta | Cuerpo | Éxito | Errores |
|---|---|---|---|---|
| `listDiningCalendars` | `GET /` | — | `200 { calendars: DiningCalendarSummary[] }` | 401, 403, 500, 503 |
| `createDiningCalendar` | `POST /` | `{ name, startDate, endDate, priceCents }` | `201 { calendar }` | 400, 401, 403, 409 (`ALREADY_EXISTS`, `ALREADY_ACTIVE`), 500, 503 |
| `getDiningCalendar` | `GET /{id}` | — | `200 { calendar }` | 401, 403, 404, 500, 503 |
| `updateDiningCalendar` | `PATCH /{id}` | `{ name?, startDate?, endDate? }` (al menos uno) | `200 { calendar }` | 400, 401, 403, 404, 409 (`ALREADY_EXISTS`, `ARCHIVED`), 500, 503 |
| `replaceDiningClosedDays` | `PUT /{id}/days` | `{ closedDays: IsoDate[] }` (como mucho 366) | `200 { calendar }` | 400, 401, 403, 404, 409 (`ARCHIVED`), 500, 503 |
| `changeDiningPrice` | `PUT /{id}/price` | `{ priceCents }` | `200 { calendar }` | 400, 401, 403, 404, 409 (`ARCHIVED`), 500, 503 |
| `archiveDiningCalendar` | `POST /{id}/archive` | — | `200 { calendar }` | 401, 403, 404, 409 (`ARCHIVED`), 500, 503 |

`DiningCalendarSummary { id, name, startDate, endDate, archivedAt }` y `DiningCalendar` = resumen + `closedDays: IsoDate[]` + `prices: DiningPrice[]` (`{ effectiveFrom, priceCents }`). Cada escritura devuelve el calendario completo para que la página lo pinte sin otra petición. `OUT_OF_RANGE` amplía su descripción a fechas; no hace falta ningún código de campo nuevo.

- **Días como estado final (`PUT`)** y no `POST`/`DELETE` de rangos: el frontend ya trabaja con un conjunto (la cuadrícula y el formulario de rango lo modifican), el backend lo valida entero y lo sustituye en una transacción, y el patrón es el de la disponibilidad. Los fines de semana del cuerpo se ignoran y los repetidos se guardan una vez (normalización, no error), así un rango que pisa fines de semana o días ya marcados «no duplica nada».
- **El precio en su propio `PUT`** y no en el `PATCH`: cambiarlo no es editar un campo, es añadir un tramo desde mañana, con su regla y su error (`NOT_ALLOWED` si ya no queda ningún día del periodo).

*Alternativa descartada:* `POST /days` y `DELETE /days` con rangos (dos operaciones y la normalización de solapes en el servidor para lo que la interfaz ya resuelve).

### 5. Capas del backend

- **Dominio** `domain/dining/`: tipos (`DiningCalendar`, `DiningPrice`), errores (`DiningCalendarAlreadyExists`, `DiningCalendarAlreadyActive`, `DiningCalendarArchived`, `DiningCalendarNotFound`), el puerto `DiningCalendarRepository` y reglas puras: `periodErrors` (rango y 12 meses), `normalizeClosedDays` (quitar fines de semana y repetidos, ordenar, fechas fuera del periodo), `priceChangeDate(today, start, end)` (mañana o el inicio; `null` si ya no queda día) y `priceOn(prices, date)`.
- **Aplicación** `application/dining/`: parsers con Zod (`createDiningCalendarRequest.ts`, `updateDiningCalendarRequest.ts`, `closedDaysRequest.ts`, `priceRequest.ts`, sobre `test-fixtures/dining-calendar-fields.json`) y los casos de uso `CreateDiningCalendar`, `ListDiningCalendars`, `GetDiningCalendar`, `UpdateDiningCalendar`, `ReplaceDiningClosedDays`, `ChangeDiningPrice` y `ArchiveDiningCalendar`, que reciben el `Clock` y el colegio y el autor de la identidad, y registran los eventos.
- **Infraestructura** `PrismaDiningCalendarRepository`: cada escritura en un `$transaction` que primero toma el calendario `FOR UPDATE` filtrando por colegio (no existe → `DiningCalendarNotFound`; archivado → `DiningCalendarArchived`), después escribe y lo devuelve leído dentro de la transacción. El `PATCH` hace en la misma transacción el `UPDATE`, el borrado de los días fuera del nuevo periodo y, si se adelanta el inicio, el traslado del primer tramo. Dos escrituras sobre el mismo calendario se serializan por el bloqueo.
- **Presentación** `diningCalendarsRouter` con `requireAuthentication` y `requireRole('ADMIN', logger)` en todas las rutas (antes del handler y de validar el cuerpo); `id` que no es UUID → `404` sin consultar.

### 6. Frontend

- `services/diningCalendarsService.ts`: una función por operación, con un resultado por caso (`loaded`, `created`, `updated`, `validationError`, `alreadyExists`, `alreadyActive`, `archived`, `notFound`, `forbidden`, `unauthenticated`, `unavailable`), validación de la forma y nunca lanza.
- `utils/madridDate.ts` (hoy en Madrid, periodo y nombre propuestos), `utils/diningMonths.ts` (meses del periodo y semanas de lunes a domingo; puro) y `utils/euros.ts` (`parseEuros` «6,5» → 650 y `formatEuros` con `Intl.NumberFormat` del idioma). `validation/diningCalendarValidation.ts` recorre la tabla compartida.
- `components/DiningMonthGrid.tsx`: una `table` por mes con `caption`, cabeceras de día abreviadas con el nombre completo oculto y un botón por día laborable del periodo (`aria-pressed`, nombre «martes, 22 de diciembre de 2026»); los fines de semana son texto con icono y «Fin de semana». No guarda estado: recibe el conjunto y avisa de cada pulsación.
- Páginas: `DiningPage` (`/comedor`, los dos roles), `CreateDiningCalendarPage` (`/comedor/calendarios/nuevo`) y `DiningCalendarPage` (`/comedor/calendarios/:id`), estas dos bajo `RequireRole role="ADMIN"`. `DiningCalendarPage` guarda el borrador de días como un `Set` y solo habilita «Guardar los días» con diferencias; el formulario de rango modifica el borrador; el precio, los datos y el archivado son secciones con su propio envío y su guarda síncrona; `components/ArchiveDiningCalendarModal` sigue el patrón de `ConfirmSuspendModal`.
- Navegación: «Comedor» (icono `utensils` de Lucide en SVG en línea) al final de `WORKSPACE_LINKS` y su tarjeta al final de `HOME_SECTIONS`; `homeSections.test.ts` ya obliga a que coincidan.

### 7. Documentación de producto

La §3.7 del PRD se reescribe con las US-COMEDOR (calendario del comedor, pasar lista por clase, recuentos y coste) y la línea del rol `MEMBER` deja de decir que «gestiona… comedor» sin matices: pasa lista y ve el total del día, pero no configura el calendario ni ve informes ni precios. Las tres fichas pasan de `docs/new_issues/` a `docs/User_Stories_MVP.md` (módulo «Comedor») y `docs/new_issues/US-COMEDOR_asistencia_diaria.md` queda como un puntero.

## Risks / Trade-offs

- **[Zona horaria]** El servidor corre en UTC (Lambda) → el «hoy» sale siempre del `Clock` de Madrid y hay tests de medianoche (23:30 UTC = 00:30 en Madrid) y del cambio de hora.
- **[`@db.Date` en Prisma]** se lee como `Date` a medianoche UTC y es fácil desplazarlo un día al convertir con la hora local → la conversión a `IsoDate` vive solo en el repositorio, usa los getters UTC y tiene tests propios.
- **[Inmutabilidad solo en la aplicación]** la base de datos no impide un `UPDATE` de un tramo pasado → todas las escrituras de precio pasan por un único método del repositorio, cubierto por tests de integración que intentan modificar un tramo pasado.
- **[Sustituir la §3.7 del PRD]** se pierden la vista mensual por curso, los filtros y el informe por alumno → decisión explícita de la persona usuaria, registrada en el PRD y en la propuesta.
- **[Cambio grande]** primeras fechas, primer importe y primer reloj → el orden de `tasks.md` construye primero el reloj y las reglas puras, después el modelo y la API, y la interfaz al final.
- **Seguridad:** todo `ADMIN`, comprobado en el backend aunque el frontend oculte los enlaces; el colegio sale de la identidad; los eventos no llevan nombres ni importes.
- **Rendimiento:** pocas filas por calendario (como mucho ~250 días cerrados y unos pocos tramos); cada lectura es una consulta con dos relaciones. Sin impacto en la generación de horarios.

## Migration Plan

La migración `add_dining_calendars` (tres tablas, los `CHECK` y el índice único parcial escritos a mano) se aplica en el despliegue con `prisma migrate deploy` antes de publicar el backend. Es aditiva y no toca tablas existentes. Rollback: desplegar el commit anterior; las tablas se quedan sin usar.

## Open Questions

Ninguna: las decisiones están validadas en la sesión de exploración y en la ficha de US-COMEDOR-1.
