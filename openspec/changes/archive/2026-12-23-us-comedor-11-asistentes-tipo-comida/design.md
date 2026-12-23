## Context

El informe del comedor (US-COMEDOR-3) se calcula en dos piezas. `PrismaDiningReportRepository.getData` agrega en PostgreSQL los asistentes de cada lista (`count(*) FILTER (WHERE attended)`, con los añadidos y los alumnos borrados) y lee las clases del colegio. Después, `buildDiningReport` (dominio, puro) monta los días, sus estados y el coste; solo un rango de un día lleva el desglose `days[0].classes`. `dining_attendances.student_id` no tiene clave ajena: una asistencia sobrevive al borrado de la ficha. El tipo de comida vive en `students.meal_type_id` → `meal_types` (`name`, `color` del enum `SubjectColor`, único por colegio), y pasar lista ya lo muestra con `MealTypeChip` y el esquema `StudentMealType` del contrato (US-COMEDOR-9). La exportación (`utils/diningReportExport.ts`) ya fija `print-color-adjust: exact`.

## Goals / Non-Goals

**Goals:**
- Que el informe de un día dé los asistentes por tipo de comida, con su color, y que la suma sea siempre el total del día.
- Mostrarlo en la pestaña «Día» y en su documento exportado.
- Una sola consulta agregada más, y solo en el informe de un día.

**Non-Goals:**
- Guardar el tipo de comida del día de la asistencia (no hay historial: cuenta el de hoy).
- Mostrarlo en «Mes» o «Calendario», o cambiar la lista de alumnos de una clase (US-COMEDOR-12).
- Migraciones, índices, permisos, eventos o códigos de error nuevos.

## Decisions

- **El dato va en el día, como `classes`.** `DiningReportDay.mealTypes: DiningReportDayMealType[] | null`, requerido y nulable, con `{ mealType: StudentMealType | null, attendees }`. Es `null` cuando `from` ≠ `to`, igual que `classes`, y el frontend ya lee el desglose de `days[0]`. Un día sin comedor no está en `days`, así que tampoco hay bloque. *Descartado:* un campo `mealTypes` en la raíz del informe, que rompería el patrón y obligaría a explicar qué significa en un rango largo.
- **«Sin tipo» es la fila con `mealType: null`**, no un contador aparte. Así la lista se recorre igual en pantalla y en el documento, y la suma de `attendees` de todas las filas es el total del día. Se reutiliza `StudentMealType` para no duplicar el esquema del tipo.
- **Capas:**
  - *Infraestructura:* `PrismaDiningReportRepository.getData` lanza, solo si `from === to` y en el mismo `Promise.all`, una consulta `$queryRaw`:
    ```sql
    SELECT mt.id, mt.name, mt.color::text AS color, count(*)::int AS attendees
    FROM dining_attendance_lists l
    JOIN dining_attendances a ON a.list_id = l.id AND a.attended
    LEFT JOIN students s ON s.id = a.student_id AND s.school_id = l.school_id
    LEFT JOIN meal_types mt ON mt.id = s.meal_type_id AND mt.school_id = l.school_id
    WHERE l.school_id = $1 AND l.calendar_id = $2 AND l.date = $3
    GROUP BY mt.id, mt.name, mt.color
    ```
    Una ficha borrada (o con el mismo id en otro colegio) no encuentra fila y cae en el grupo nulo, igual que un alumno sin tipo. El colegio del tipo se filtra por defensa, aunque `assertMealTypeOfSchool` ya lo garantiza al escribir. Cuenta las mismas filas (`attended`, unidas a las listas del día y del calendario) que el recuento por lista, así que las sumas cuadran por construcción.
  - *Dominio:* `DiningReportData` gana `mealTypes: readonly ReportMealTypeCount[] | null` (`null` en rangos largos). `buildDiningReport` recibe ese dato y lo pone en el día del rango de un día: quita las filas a 0, ordena por nombre con el `collator` del módulo (desempate por `id`) y deja la nula al final. El orden vive en el dominio, porque es una regla del informe y la función ya ordena las clases.
  - *Aplicación:* `GetDiningReport` solo pasa `data.mealTypes` a `buildDiningReport`.
  - *Presentación (API):* el router no cambia, porque serializa el informe tal cual.
  - *Frontend:* `ReportBody` añade en «Día», entre la sección de totales y la de clases, una sección `cs-card` con `h2` «Por tipo de comida» y un `<ul>`. Cada `<li>` lleva el chip (`MealTypeChip`) y la cifra como texto, y «Sin tipo de comida» va sin chip. Sin filas, el texto es «Ningún asistente este día». Si `report.days` está vacío no se pinta.
  - *Exportación:* `diningReportFile` añade, en el documento de un día de comedor, la tabla «Por tipo de comida» (tipo y asistentes), tras las cifras y antes de «Días de comedor». El nombre va sobre su color con `SUBJECT_COLOR_STYLES` en línea, con el texto escapado.
- **El tipo de un añadido sin comedor cuenta.** US-COMEDOR-9 conserva y muestra el tipo aunque la ficha no tenga comedor. Si el alumno asistió, comió ese menú. No hay que filtrar por `cafeteria`.
- **Textos:** `dining.report.mealTypes.title` («Por tipo de comida» / «By meal type»), `.none` («Sin tipo de comida» / «No meal type») y `.empty` («Ningún asistente este día» / «No attendees this day»). La cabecera de la tabla reutiliza `dining.report.tables.attendees` y una clave nueva para la columna del tipo.
- **Rendimiento y seguridad:** un día son como mucho unas mil asistencias. La consulta usa el índice `(calendar_id, date)` de las listas, la clave primaria de `dining_attendances` y la de `students`, así que no hace falta migración. El informe sigue siendo solo `ADMIN`, con el colegio de la identidad y `no-store`, y no se registra ningún evento, porque es una lectura.

*Descartados:*
- Calcularlo en el navegador con la lista de alumnos de cada clase: una petición por clase y datos personales que el bloque no necesita.
- Un endpoint nuevo: otra petición por cambio de día, cuando el informe del día ya se pide.
- Leer las asistencias una a una y agrupar en la aplicación: contradice «una sola consulta agregada».

## Risks / Trade-offs

- [Un alumno cambió de tipo después de ese día] → Cuenta con el de hoy, como el resto de datos de los alumnos del informe (criterio 4 de la historia, aceptado).
- [Un tipo con 1 asistente identifica a un alumno] → El informe es solo para el `ADMIN`, que ya ve la lista de alumnos de cada clase con su tipo; el log no lleva tipos.
- [Campo nuevo en una respuesta que lee un bundle anterior] → El cliente ignora propiedades que no conoce; una pestaña abierta solo deja de ver el bloque hasta recargar.
- [Un nombre largo en el chip a 360 px] → `MealTypeChip` ya parte el texto (`text-break`); el E2E comprueba que no hay desplazamiento horizontal.
