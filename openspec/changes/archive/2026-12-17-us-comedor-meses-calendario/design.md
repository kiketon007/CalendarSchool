## Context

En la pestaña «Calendario», `DiningReportPage` pide el informe del periodo completo una sola vez (`diningReportsService.get` sin rango). Ese informe ya trae:
- en `days`, cada día de comedor con `date`, `status` (`PENDING`, `NO_LIST`, `INCOMPLETE`, `COMPLETE`), `attendees`, `priceCents` y `costCents`;
- en `totals`, los recuentos del calendario;
- en `today`, el «hoy» del servidor.

`ReportBody` pinta para «Mes» y «Calendario» la misma tabla de días (tarjetas por debajo de 768 px con `useMediaQuery`) y la de clases. `diningReportFile(report, t, locale)` elige el cuerpo del documento por el rango (`from === to`, US-COMEDOR-5), así que hoy no distingue «Mes» de «Calendario». El nombre del mes del selector se calcula dentro de la página con `Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' })`.

Es un cambio solo de la capa de presentación del frontend. No hay backend, contrato ni modelo de datos, y no afecta al rendimiento (no hay peticiones nuevas) ni a la autenticación o al aislamiento por colegio.

## Goals / Non-Goals

**Goals:**
- Agrupar por meses, con totales y avisos, los días de la pestaña «Calendario», con meses que se despliegan.
- Exportar el documento de «Calendario» con una tabla de meses.
- Que los totales de los meses cuadren con los del calendario.

**Non-Goals:**
- Cambiar «Día» o «Mes» (pantalla y documento).
- Recordar los meses abiertos.
- Tocar la API o las cifras.

## Decisions

### 1. Una función pura agrupa los días

`groupDaysByMonth(days, today)` (en `utils/diningReportMonths.ts`) recorre los días, que ya llegan ordenados por fecha. Devuelve un elemento por mes `AAAA-MM` que tenga días, con:
- `days` (los del informe, sin copiar datos);
- `attendees` (suma);
- `costCents` (suma de `costCents`: los `NO_LIST` ya valen 0);
- `daysWithoutList`, `incompleteDays` y `pendingDays`;
- `allPending`;
- `current` (si `today` cae en ese mes).

Los meses sin días no salen (criterio 5), y los meses parciales cuentan solo los días del periodo, porque el informe ya viene recortado. Se prueba con TDD, y un test comprueba que la suma de los meses es la de `report.totals` (criterio 3).
- *Descartado:* calcularlo en el servidor. Pide un endpoint o un campo nuevo para algo que el navegador ya tiene (criterio 11).

### 2. Avisos de un mes: un texto derivado

`monthNotes(month, t)` da la columna «Avisos»:
- «Pendiente» si `allPending`;
- si no, los recuentos no nulos («3 sin lista · 1 incompleto · 4 pendientes»), con las mismas palabras que las tarjetas en forma breve;
- «Completo» si no hay ninguno;
- y añade «hasta hoy» si `current` y no `allPending`.

Siempre es texto, nunca solo color.
- *Descartado:* una insignia con el estado del mes. No hay un estado de mes en el dominio, e inventarlo daría reglas nuevas.

### 3. El nombre del mes es una utilidad común

`monthLabel(key, locale)` sale de `DiningReportPage` a `utils/diningReportRanges.ts`, que ya tiene `monthOf` y `reportMonths`. El selector de «Mes» la sigue usando tal cual (no cambia). La fila del mes y el documento usan su versión con mayúscula inicial («Septiembre de 2026», «September 2026»).

### 4. Pantalla: un `<tbody>` por mes en ancho, tarjetas en estrecho

El componente nuevo `DiningReportMonths` sustituye a la tabla de días solo en «Calendario». «Mes» sigue con la tabla actual.
- **Desde 768 px:** una tabla con las columnas mes, días, asistentes, coste y avisos.
  - Cada mes es un `<tbody>` con su fila de cabecera. Esa fila lleva un `<button>` con `aria-expanded`, `aria-controls` hacia el `id` de la fila de sus días y el nombre «Ver los días de octubre de 2026».
  - Los días van en una fila siguiente (`<tr id>`, la que apunta `aria-controls`) con una celda `colspan` que contiene su propia tabla (fecha, estado, asistentes, precio y coste, igual que hoy). Una tabla anidada, y no filas sueltas, porque sus columnas no son las de los meses y una tabla con cabeceras distintas por fila no se lee bien con un lector de pantalla.
  - El nombre del mes es el texto visible del botón, y el nombre accesible lo amplía («Ver los días de octubre de 2026»), así que contiene el visible.
- **Por debajo de 768 px:** cada mes es una tarjeta con sus cifras y su botón, y sus días son tarjetas dentro.

El estado abierto o plegado es un `Set` de claves de mes local al componente. Empieza vacío, no va a la dirección, y la página lo vuelve a montar al cambiar de pestaña. Los días de un mes plegado no se pintan: un calendario son unas 180 filas.
- *Descartado:* `<details>/<summary>` dentro de una tabla, porque no es válido y su accesibilidad es irregular.
- La insignia de estado de un día pasa de la página a `components/DiningDayStatus.tsx`, porque la usan la página y el componente de meses.
- *Descartado:* pintar todos los días ocultos con CSS, que mete cientos de filas en el DOM sin necesidad.

### 5. El documento recibe la vista de forma explícita

`diningReportFile(report, t, locale, options?)` admite `options = { byMonth?: boolean }`, y la página pasa `{ byMonth: true }` solo en «Calendario». Las tres formas actuales (varios días, un día de comedor y un día sin comedor) no cambian. Con `byMonth`, la tabla «Días de comedor» se sustituye por la tabla de meses (mes, días, asistentes, coste y avisos), calculada con las mismas funciones `groupDaysByMonth` y `monthNotes`, y se conservan el título, las tarjetas, los avisos, «Calendario archivado» y la tabla «Clases».
- *Descartado:* deducirlo por los datos (`from`/`to` iguales al periodo del calendario). Un calendario de un solo mes confundiría «Mes» con «Calendario» (decisión de la exploración).

## Risks / Trade-offs

- [Un mes con días que el informe no trae, como los festivos y los fines de semana] → No cuentan, igual que hoy: el mes suma solo días de comedor.
- [El selector de «Mes» lista todos los meses del periodo y la tabla de «Calendario» omite los meses sin comedor] → Es lo que pide la historia (criterio 5). El selector no cambia.
- [El parámetro opcional de `diningReportFile` puede crecer] → Es un objeto de opciones con un solo campo. Las llamadas existentes no cambian.

## Migration Plan

Sin migración. Se despliega con el flujo habitual (PR, CI y despliegue automático), y se vuelve atrás revirtiendo el commit.

## Open Questions

Ninguna: las cuatro decisiones de la exploración están en la historia.
