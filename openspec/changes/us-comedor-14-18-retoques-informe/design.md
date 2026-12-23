## Context

Los cinco retoques tocan componentes que ya existen (US-COMEDOR-11, 12 y 13) y ningún dato nuevo: todo sale de las respuestas actuales de la API. El único código nuevo es el generador del CSV.

Estado actual (`frontend/src`):
- `DiningReportPage.tsx` pinta «Por tipo de comida» como una lista cuyas filas son `d-flex justify-content-between`, con el chip a la izquierda y la cifra en el borde derecho. Su título es `dining.report.mealTypes.title`, que también usa `utils/diningReportExport.ts` para el título de la tabla del documento.
- `DiningClassStudents.tsx` (`StudentItem`) pone el nombre, el chip, las observaciones y «Añadido» en un `li d-grid`, cada uno en su línea.
- `DiningClassMonthAttendance.tsx` colorea con `colorOf(student)` todas las celdas de la fila (nombre, días y total). `_dining.scss` da a `.cs-month-grid` solo `border-bottom` por celda y el borde derecho de la columna fija.
- En `ReportBody`, «Días de comedor» va antes que «Clases» en las dos disposiciones.

## Goals / Non-Goals

**Goals:**
- Los cinco retoques, con los textos de i18n y el documento exportado coherentes con la pantalla.
- Una exportación a CSV segura (sin inyección de fórmulas) y que Excel en castellano abra sin asistente.

**Non-Goals:**
- Cambios de API o de modelo de datos.
- Cambiar la disposición del documento HTML de la lista de una clase ni la del mes.
- CSV de otras vistas.

## Decisions

### 1. Totales por tipo: fila en línea, sin `space-between`

La fila pasa de `d-flex flex-wrap align-items-center justify-content-between gap-2` a `d-flex flex-wrap align-items-center gap-2`: el chip y la cifra quedan contiguos, separados por el `gap`. Con `flex-wrap`, un nombre largo se parte dentro del chip (`text-break` ya está) y la cifra sigue a la última línea porque el chip es un elemento flex con `max-width: 100%`. No hace falta CSS nuevo. El título cambia solo en `es.json` y `en.json` (`dining.report.mealTypes.title`), así que el documento exportado lo hereda sin tocar el código.

- **Alternativa descartada:** una clave nueva solo para el título de pantalla. Dejaría dos textos para lo mismo y el documento diría otra cosa que la pantalla.

### 2. Tipo en la línea del nombre

En `StudentItem`, el nombre y el chip pasan a un mismo contenedor `d-flex flex-wrap align-items-center gap-2` (el nombre `fw-semibold text-break`, el chip a continuación). Las observaciones y «Añadido» siguen como hijos del `li` en sus líneas. Con `flex-wrap`, el chip baja a la línea siguiente solo si no cabe, que es lo que pide la historia a 360 px. El orden de lectura del DOM no cambia (nombre y después tipo).

### 3. Cuadrícula: bordes y color

- **Bordes:** cada celda lleva su borde derecho e inferior de 1 px, la primera columna el izquierdo y las cabeceras el superior, con `border-collapse: separate; border-spacing: 0` (como hoy). Entre dos celdas se ve una sola línea y las cuatro caras de cada celda quedan dibujadas.
- **La columna fija:** con `border-collapse: collapse` los bordes los dibuja la tabla y una celda `position: sticky` los deja atrás al desplazarse. Con `separate` los bordes pertenecen a la celda y la columna fija los conserva. Se comprueba en el E2E a 360 px.
- **Alternativa descartada:** `border-collapse: collapse` con `box-shadow: inset` en las celdas fijas para repintar los bordes. Hay que repintar los cuatro lados de cada celda fija y se desajusta con el redondeo del zoom.
- **Color:** `colorOf` se aplica solo a la celda del nombre (`th scope="row"`) y a las celdas de día con «x». La celda de día vacía, la de total y todo lo de un alumno sin tipo o borrado no llevan estilo. El nombre sigue llevando el fondo opaco para la columna fija: el del tipo o el neutro de la página.

### 4. CSV: `utils/diningClassMonthCsv.ts`, puro

`diningClassMonthCsvFile(classMonth, t, language): DownloadFile` (el mismo `DownloadFile` de `utils/download` que usan los HTML) devuelve `{ fileName, mimeType: 'text/csv;charset=utf-8', content }`.

- **Formato:** BOM (`﻿`), separador `;` y `\r\n`, que Excel en castellano abre sin asistente. Una celda se entrecomilla, duplicando las comillas, si contiene `;`, `"`, `,`, `\r` o `\n`.
- **Inyección de fórmulas:** una celda de texto que empiece por `=`, `+`, `-` o `@` (también tras un espacio o un tabulador inicial) se escribe con un apóstrofo delante. Solo se aplica a los textos (nombres, tipos), no a las fechas ni a los números. Va antes del entrecomillado.
- **Filas:** cabecera (`Alumno;Tipo de comida;<AAAA-MM-DD>…;Días`), «Estado» (textos completos de i18n: «Sin lista», «Pendiente», «La clase no existía»), un alumno por fila en el orden de la respuesta y «Asistentes» al final, con la celda del tipo vacía.
- **Nombre del fichero:** `asistencia-comedor-<slug curso-clase>-<AAAA-MM>.csv`, con el `slugOf` de `scheduleExport` que ya usa la lista de una clase.
- **Botón:** en `ClassMonthPanel`, dentro de la cuadrícula cargada y con alumnos, junto al caption. Llama a `downloadFile`. Es `outline-primary`, `sm` y de 44 px, y su `aria-label` lleva el nombre de la clase.
- **Alternativa descartada:** una librería de CSV. Son unas veinte líneas y evita una dependencia con scripts de instalación.
- **Alternativa descartada:** pedir el CSV al servidor. Los datos ya están en el navegador y el servidor tendría que registrar o proteger una descarga más de datos de menores.

### 5. Orden de las secciones en «Mes»

`ReportBody` ya separa «Día» (una rama) del resto. En la rama común, el orden pasa a depender de `byMonth`: en «Mes» (`attendanceMonth !== undefined`) se pinta primero la sección de clases y después la de días, y «Calendario» conserva su orden. Para no duplicar el JSX de cada sección, cada una se extrae a una variable (`daysSection`, `classesSection`) y se ordenan en el `return`.

### 6. Seguridad y log

Sin endpoints nuevos, sin cambios de permisos y sin logs: el CSV se genera con datos ya en memoria. Los nombres y los tipos solo salen del navegador por la descarga que pide el administrador.

## Risks / Trade-offs

- **Bordes y columna fija:** `border-collapse: collapse` y `position: sticky` se llevan mal. *Mitigación:* los bordes van en las celdas (`separate`) y un test E2E a 360 px.
- **Excel y el separador:** otras hojas de cálculo (en inglés) esperan comas. *Mitigación:* el punto y coma es lo que abre Excel en castellano, el uso del colegio; si se necesita otro, sería otra historia.
- **Alcance del CSV:** solo lleva la cuadrícula de la clase, no los totales por tipo del día. Es lo pedido.
- **Texto antiguo:** «Por tipo de comida» está en tests, specs y documentos exportados. *Mitigación:* una búsqueda en el repositorio y un test que comprueba que el texto antiguo no aparece en la pantalla ni en el documento.

## Migration Plan

Sin migración ni cambios de contrato. Se despliega solo el frontend. Volver atrás es revertir el cambio.

## Open Questions

_Ninguna._ Las propuestas de las historias (incluidas las `[Asumido]`) están aceptadas.
