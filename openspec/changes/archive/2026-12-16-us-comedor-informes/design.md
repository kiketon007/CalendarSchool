## Context

US-COMEDOR-1 y 2 dejaron en producción el calendario del comedor (`dining_calendars`, `dining_closed_days`, `dining_prices`) y las listas diarias (`dining_attendance_lists` y `dining_attendances`, sin clave ajena a la clase ni al alumno para conservar el historial). Cada lista guarda `class_id` pero no el nombre de la clase. El calendario ya calcula `daysWithoutList` (días de comedor pasados sin ninguna lista) y el dominio tiene `priceOn` (precio de un día) y `diningDayStatus`. El frontend exporta los horarios a HTML en el navegador (`utils/scheduleExport.ts`, `utils/download.ts`).

La exploración del 2026-12-16 fijó con la persona usuaria las decisiones que siguen. Restricciones: contrato primero, TDD, importes en céntimos, «hoy» del `Clock`, aislamiento por colegio y menos de 1 segundo para el calendario completo de 1.000 alumnos.

## Goals / Non-Goals

**Goals:**
- Recuentos y coste por día, mes y calendario, vigente o archivado, coherentes con las listas y los precios ya guardados.
- Que el informe no cambie con lo que pasa después: cambios de clase, bajas, alumnos borrados, clases renombradas o cursos borrados.
- Un total de hoy para el `MEMBER` sin abrirle nada más.

**Non-Goals:**
- Informe por alumno, PDF o Excel, gráficos, previsiones de días futuros y comparativas entre calendarios.

## Decisions

### 1. Nombres de la clase y del curso guardados en la lista

`dining_attendance_lists` gana `class_name VARCHAR(10)` y `course_name VARCHAR(100)` `NOT NULL`. `PrismaDiningAttendanceRepository.save` ya lee la clase con su curso para comprobarla; el `INSERT … ON CONFLICT` de la lista los escribe y el `DO UPDATE` no los toca, así que quedan los del día en que se creó la lista. La migración `add_dining_list_names` añade las columnas nulas, las rellena con un `UPDATE … FROM classes JOIN courses`, pone «(borrada)» y «(clase borrada)» a las que no encuentran clase y las hace `NOT NULL`.

Alternativa descartada: una tabla histórica de nombres de clases (versiones con fechas). Es más general, pero el informe solo necesita el nombre del día de la lista y la tabla añade un join por fecha en cada consulta.

### 2. Clases esperadas: las que existían ese día más las que tienen lista

Una clase se espera un día D si se creó en D o antes (`(created_at AT TIME ZONE 'Europe/Madrid')::date <= D`) o si tiene lista en D. Así, una clase creada en febrero no deja incompletos los días de enero, y una clase borrada con listas sigue apareciendo con su nombre guardado. Una clase borrada sin ninguna lista desaparece del histórico: no hay de dónde saber que existió, y se acepta.

Alternativa descartada: las clases que existen hoy, que volvería incompletos días pasados al crear una clase nueva.

### 3. Estados de un día y totales en el dominio

Función pura `buildDiningReport({ calendar, from, to, today, lists, classes })` en `domain/dining/`:
- recorre los días de comedor del rango (laborables y no cerrados);
- para cada día cuenta los asistentes de sus listas y le asigna `PENDING` (≥ hoy), `NO_LIST`, `INCOMPLETE` o `COMPLETE`;
- calcula el coste con `priceOn` (en céntimos);
- suma por clase (con el nombre guardado, o el actual para las esperadas sin lista);
- calcula los totales.

`daysWithoutList` del rango es el número de días `NO_LIST`, el mismo criterio que el del calendario (que no cuenta hoy). `INCOMPLETE` solo se da en días pasados: hoy siempre es `PENDING`.

### 4. Una sola consulta agregada

El repositorio (`DiningReportRepository`, implementado por `PrismaDiningReportRepository`) hace, para un calendario del colegio y un rango, tres lecturas:
1. el calendario con sus días cerrados y sus tramos;
2. `SELECT l.date, l.class_id, l.class_name, l.course_name, count(a.*) FILTER (WHERE a.attended) AS attendees FROM dining_attendance_lists l LEFT JOIN dining_attendances a ON a.list_id = l.id WHERE l.calendar_id = $1 AND l.date BETWEEN $2 AND $3 GROUP BY l.id`;
3. las clases del colegio con su curso y la fecha de creación en Madrid.

La agregación por lista usa el índice (`calendar_id`, `date`) y la clave primaria de `dining_attendances`. Con 40 clases y 180 días son 7.200 filas agregadas: la aplicación nunca lee asistencias una a una. Un test de integración genera unas 180.000 asistencias con `generate_series` y mide el tiempo.

### 5. Contrato

`GET /api/dining/calendars/{id}/report?from=&to=` en `diningCalendarsRouter`, así que hereda el `requireRole('ADMIN')` del router (un `MEMBER` recibe `403` antes de validar nada) y el `404` del `id` que no es UUID. El rango se valida en el caso de uso (`REQUIRED`, `INVALID_FORMAT`, `INVALID_RANGE`, `OUT_OF_RANGE`), sin códigos de error nuevos. Solo el informe de un día lleva el desglose clase × día (`days[0].classes`); los de un mes o del calendario dan las clases sumadas, para no devolver 7.200 celdas que la página no pinta.

`GET /api/dining/today` gana `attendees`: `GetDiningToday` lo pide al repositorio de asistencia (suma de `attended` de las listas del colegio de hoy). El `MEMBER` no ve nada más.

### 6. Frontend

- **Página:** `pages/DiningReportPage.tsx` en `/comedor/calendarios/:id/informe`, bajo `RequireRole role="ADMIN"`. Lleva pestañas Día, Mes y Calendario; el estado de la pestaña y del día o del mes vive en la URL (`?vista=dia&fecha=` / `?vista=mes&mes=AAAA-MM`), para que recargar o compartir conserve la vista.
- **Datos:** `services/diningReportsService.ts` (nunca lanza) y `utils/diningReportRanges.ts` (los meses del periodo y el rango de un mes recortado al periodo, con el «hoy» del calendario de la respuesta).
- **Exportación:** `utils/diningReportExport.ts` construye el HTML A4 como texto escapado, con los estilos dentro del documento, y lo descarga con `utils/download.ts`, como `scheduleExport`.
- **Total de hoy:** `DiningAttendanceSection` muestra `attendees` un día de comedor.
- **Enlace:** `DiningCalendarPage` enlaza «Recuentos y coste» también en los archivados.

## Risks / Trade-offs

- [`created_at` de la clase como fecha de Madrid] → la conversión se hace en SQL con `AT TIME ZONE 'Europe/Madrid'`; un test cubre una clase creada a las 23:30 UTC (ya el día siguiente en Madrid).
- [Listas antiguas de clases borradas antes de la migración] → «(borrada)» y «(clase borrada)»; en producción no se espera ninguna (US-COMEDOR-2 lleva un día desplegada).
- [Clases esperadas que ya no existen y nunca tuvieron lista] → no aparecen; se documenta en la spec.
- [Un informe de calendario grande en el móvil] → las tablas pasan a tarjetas a 360 px; el desglose por clase y día solo existe en la pestaña «Día».
- [Precio de un día sin tramo] → no ocurre: el primer tramo siempre empieza en o antes del inicio del periodo (US-COMEDOR-1); si faltara, el dominio usaría 0 y un test lo deja fijado.

## Migration Plan

1. Migración `add_dining_list_names`: columnas nulas, `UPDATE` con `JOIN`, «(clase borrada)» para las huérfanas y `SET NOT NULL`. Es aditiva y no bloquea las escrituras más de un instante.
2. Despliegue normal: `deploy.yml` aplica la migración antes de publicar la Lambda.
3. Vuelta atrás: borrar las dos columnas. No se prevé.

## Open Questions

Ninguna: la exploración cerró las decisiones de alcance, modelo, API y página.
