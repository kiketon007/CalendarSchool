## Context

El informe del comedor (US-COMEDOR-3) calcula los días de comedor de un rango, sus estados y las clases esperadas en `buildDiningReport`, una función pura que recibe las listas ya agregadas por `PrismaDiningReportRepository`. La lista de una clase en un día (US-COMEDOR-6 y US-COMEDOR-12) lee las asistencias `attended` de una lista y las fichas de esos alumnos con dos consultas indexadas (`PrismaDiningClassListRepository`), y las ordena con `sortClassListStudents`.

En el frontend, la tabla «Clases» de `DiningReportPage.tsx` la comparten «Mes» y «Calendario». Por encima de 768 px es una tabla (`th scope="row"` con `dining.report.tables.classOption`, asistentes y coste) y por debajo, una lista de tarjetas. `DiningClassStudents` es el patrón de desplegar y pedir una vez: botón con `aria-expanded`, panel con `hidden` y estado de carga propio.

Datos que condicionan el diseño:
- `dining_attendance_lists` guarda `class_name` y `course_name` y tiene `@@unique([schoolId, classId, date])` y `@@index([calendarId, date])`;
- ni `class_id` ni `dining_attendances.student_id` tienen clave ajena, así que el historial sobrevive al borrado de la clase o del alumno;
- una clase solo se espera desde el día de su creación en hora de Madrid.

## Goals / Non-Goals

**Goals:**
- Un endpoint `ADMIN` con la asistencia de una clase en un mes: días con su estado para esa clase, alumnos con sus fechas y su tipo de comida de hoy, y un total que coincide con el del informe del mismo rango.
- Reutilizar las reglas del informe (días de comedor, clase esperada, nombres guardados) sin duplicarlas.
- La cuadrícula accesible en «Mes», en la tabla y en las tarjetas, usable a 360 px.

**Non-Goals:**
- La pestaña «Calendario», la exportación HTML y la pestaña «Día».
- Cambios en el modelo de datos o en el endpoint del informe.

## Decisions

### 1. Un endpoint propio por clase y mes, no ampliar el informe

`GET /api/dining/calendars/{id}/report/classes/{classId}/months/{month}` en `diningCalendarsRouter`, junto a la ruta de los alumnos de un día. Hereda `requireRole('ADMIN')` del router, y `id` y `classId` que no son UUID dan `404` antes del caso de uso. El caso de uso valida el mes.

- **Alternativa descartada:** añadir los alumnos por día al informe del mes. Multiplicaría la respuesta por todas las clases cuando el administrador abre una o dos, y metería datos de menores en una respuesta que hoy no los lleva.
- **Alternativa descartada:** `from`/`to` libres. El caso de uso es un mes y `AAAA-MM` evita validar dos fechas; el recorte al periodo es el mismo que hace el cliente para el informe del mes, y así los totales coinciden.

Validación, en este orden (como `GetDiningReport`):
1. `month` con la forma `^\d{4}-(0[1-9]|1[0-2])$`; si no, `INVALID_FORMAT`.
2. El calendario con `findById`; si no, `DiningCalendarNotFound`.
3. El rango: el mes recortado al periodo; vacío, `OUT_OF_RANGE` en `month`.
4. Los datos del repositorio. Si la clase no es del colegio y no tiene listas en el rango, `DiningClassNotFound`, el error que ya existe.

### 2. Dominio: `buildDiningClassMonth` (pura) en `domain/dining/diningClassMonth.ts`

Recibe el calendario (`startDate`, `endDate`, `closedDays`), `from`, `to`, `today`, la clase actual (`{ name, courseName, createdOn } | null`), las listas del rango (`{ date, className, courseName, attendedStudentIds }`) y las fichas (`ClassListStudentRecord` de `diningClassList.ts`, que ya lleva `mealType`). Devuelve `DiningClassMonth`.

- **Días de comedor:** se extrae de `buildDiningReport` un helper `diningDaysBetween(calendar, from, to)` (laborables no cerrados dentro del periodo) y lo usan las dos funciones, sin cambiar el informe. Lo cubren los tests existentes del informe.
- **Estado por día:** `LISTED` si hay lista; si no, `NOT_EXPECTED` si la clase no existe o `createdOn > date`; si no, `PENDING` si `date >= today` y `NO_LIST` en otro caso. Es la misma regla de «clase esperada» que el informe: una lista hace esperada a la clase, y una clase actual se espera desde su creación.
- **Nombres:** los de la lista más reciente del rango; sin listas, los actuales. Es la regla de `classes` del informe, así el título coincide con la fila «Clases».
- **Alumnos:** se agrupan las fechas por `studentId` y cada uno se resuelve con su ficha (o `deleted: true` sin ella). El orden se generaliza: `sortClassListStudents` pasa a ser genérico sobre `{ studentId, deleted, lastName, firstName }`, así lo usan la lista de un día y el mes con el mismo comparador.
- **Totales:** `attendees` de cada día es el número de `attendedStudentIds` de su lista, y el total es su suma. Coincide con el `count(*) FILTER (WHERE attended)` del informe porque cuenta las mismas filas.

### 3. Puerto e infraestructura: `DiningClassMonthRepository.getData(schoolId, calendarId, classId, from, to)`

`PrismaDiningClassMonthRepository` hace tres lecturas, sin migración y sin bloqueos:
1. La clase actual, filtrada por colegio a través de su curso, con su nombre, el del curso y `created_at` convertido a día de Madrid, igual que el informe; el mismo SQL o helper que `PrismaDiningReportRepository`.
2. Las listas de la clase en el rango y en el calendario (`schoolId`, `calendarId`, `classId`, `date` entre `from` y `to`), con `select` de `date`, `className`, `courseName` y las asistencias `where: { attended: true }`, solo `studentId`. Lo cubre `@@unique([schoolId, classId, date])` y, como mucho, son 23 listas por 30 asistencias.
3. Las fichas de los `studentId` distintos (`id IN (…)` y `schoolId`) con `lastName`, `firstName` y `mealType { id, name, color }`, como en `PrismaDiningClassListRepository`.

La 1 y la 2 van en paralelo y la 3 después; todas pasan por `translateDatabaseErrors`. Un alumno de otro colegio con el mismo `id` no devuelve datos y sale como borrado, igual que en la lista de un día.

- **Alternativa descartada:** una consulta SQL con `GROUP BY student_id` y `array_agg(date)`. Ahorra filas, pero con 23 × 30 como máximo no compensa perder el `select` tipado de Prisma ni el mapeo compartido con la lista de un día.

### 4. Contrato

En `docs/api-spec.yml`:
- el parámetro `DiningReportMonth` (`string`, `pattern` de `AAAA-MM`);
- `DiningClassMonthDayStatus` (`LISTED`, `NO_LIST`, `PENDING`, `NOT_EXPECTED`), separado de `DiningReportDayStatus` porque es un estado por clase, no del colegio;
- `DiningClassMonthDay` (`date`, `status`, `attendees`);
- `DiningClassMonthStudent`: `studentId`, `deleted`, `lastName`, `firstName`, `mealType` (`anyOf` null o `StudentMealType`) y `attendedDates` (`IsoDate[]`), todos requeridos;
- `DiningClassMonth` y `DiningClassMonthResponse` (`data.classMonth`).

Las respuestas son `200`, `400`, `401`, `403`, `404`, `500` y `503`, con `components.responses`. Sin códigos de error nuevos. Después se regeneran los tipos del frontend.

### 5. Frontend

- **`diningReportsService.getClassMonth(calendarId, classId, month)`:** guarda de tipos estricta (`isClassMonth`, con `isStudentMealType` para `mealType`). Una respuesta con otra forma es `unavailable`, como `getClassList`.
- **`components/DiningClassMonthAttendance.tsx`:**
  - un hook `useClassMonth` con el estado desplegado y la carga, que pide al primer despliegue y conserva el resultado;
  - `DiningClassMonthRow` (en pantalla ancha: la fila de la clase con su botón «Asistencia» y una segunda fila oculta con el panel) y `DiningClassMonthCard` (en pantalla estrecha: la tarjeta con su botón y el panel), que comparten el hook, el botón y el panel («Cargando…», error con «Reintentar», mensaje sin asistentes o la tabla).
- **`DiningReportPage.tsx`:** la tabla y las tarjetas de «Clases» reciben `classMonth: { calendarId, month } | null`, que solo se rellena en «Mes». Cada fila se monta con `key` `${classId}-${month}`, así al cambiar de mes todo se pliega y se descarta la caché. El nombre `DiningMonthGrid` ya existe (el calendario del comedor) y no se reutiliza.
- **Tabla:**
  - `caption`, `th scope="col"` con el día (`d` y la inicial con `Intl.DateTimeFormat(language, { weekday: 'narrow' })`) y la marca del estado con `visually-hidden`;
  - `th scope="row"` con el nombre y el tipo (el tipo como texto pequeño bajo el nombre);
  - celdas con una «x» `aria-hidden` y «Asistió» `visually-hidden`;
  - una fila y una columna de totales, y la leyenda en un `<p>` bajo la tabla.

  El fondo y el texto de la fila salen de `SUBJECT_COLOR_STYLES[color]` como estilo en línea, como `MealTypeChip`, porque Bootstrap no tiene clases para la paleta. La celda fija lleva el mismo fondo, que es opaco; en las filas sin color, el de `--bs-body-bg`.
- **Ancho:** la tabla va en un contenedor `.cs-month-grid` (`role="region"`, `tabIndex={0}` y `aria-labelledby` el `caption`, para desplazarlo con el teclado) con `overflow-x: auto`, y la primera columna es `position: sticky; left: 0` con fondo opaco. El contenedor lleva además `width: 0; min-width: 100%` (ocupa el ancho disponible sin aportar el de la tabla a la celda o a la tarjeta que lo contiene) y `position: relative` (así recorta los `.visually-hidden`, que son absolutos). Sin ellos la página se desplazaba en horizontal a 360 px: lo detectó el E2E. Las columnas de día son estrechas (`min-width` de 2,25 rem).

### 6. Seguridad y log

Solo `ADMIN` y siempre aislado por el `schoolId` de la identidad (calendario, clase, listas y fichas). `no-store` es el de todo `/api`. Ningún log ni evento lleva nombres ni tipos de comida, y no hay evento nuevo porque es una lectura. Lo prueban un test de la ruta y otro de integración.

### 7. Rendimiento

Tres consultas indexadas y acotadas (como mucho 23 listas y unos 700 registros de asistencia). La meta de menos de 1 s con 30 alumnos y 23 días la mide un test de integración. El informe del mes no cambia.

## Risks / Trade-offs

- **Divergencia con el informe:** si la regla de «clase esperada» cambia en `buildDiningReport` y no aquí, los estados dejarían de coincidir. *Mitigación:* el helper de días es compartido y hay un test de integración que compara el total y los días `NO_LIST` con el informe del mismo mes.
- **Tablas anchas en el lector de pantalla:** 23 columnas son pesadas de recorrer. *Mitigación:* cabeceras de fila y de columna correctas y el estado en la cabecera, no en cada celda.
- **El color en celdas con «x»:** se usa el par fondo y texto de la paleta, que ya cumple AA (`axe` con los 12 colores en el test del componente).
- **Mes con muchos alumnos borrados:** salen como filas «Alumno borrado» indistinguibles entre sí. Se acepta, como en la lista de un día; el orden por `studentId` las mantiene estables.

## Migration Plan

Sin migración. El endpoint es aditivo y el frontend se despliega a la vez. Volver atrás es revertir el cambio.

## Open Questions

_Ninguna._ Las decisiones de la exploración (1–7) están aceptadas.
