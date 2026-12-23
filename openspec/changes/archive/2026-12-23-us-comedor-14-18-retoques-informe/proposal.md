## Why

Tras usar el informe del comedor en producción (US-COMEDOR-11 a 13), el administrador pide cinco retoques pequeños y relacionados: leer cada cifra junto a su tipo de comida, ver el tipo en la línea del nombre de cada alumno, distinguir mejor las celdas de la cuadrícula del mes, llevarse esa cuadrícula a una hoja de cálculo y llegar antes a las clases en «Mes». US-COMEDOR-14 a 18 (`docs/User_Stories_MVP.md`) los recogen; corresponden a la sección del comedor del PRD (`docs/PRD_CalendarSchool.md`, «Gestión de comedor»). Son cambios de presentación y de exportación sobre datos que ya devuelve la API, así que se hacen en un solo cambio.

## What Changes

- **US-COMEDOR-14, «Día»:** la sección «Por tipo de comida» pasa a titularse «Totales por tipo de comida» («Totals by meal type» en inglés) y cada cifra queda pegada a su tipo, en la misma línea, sin repartir el espacio de la fila. El título nuevo también sale en el documento exportado del día.
- **US-COMEDOR-15, «Día»:** en la lista desplegable de alumnos de una clase, el chip del tipo de comida va en la misma línea que el nombre. Las observaciones y «Añadido» siguen debajo.
- **US-COMEDOR-16, «Mes»:** la cuadrícula de asistencia lleva los cuatro bordes en todas sus celdas, y el color del tipo rellena solo la celda del nombre y las celdas con «x». Los demás días y el total quedan sin color. Sustituye el criterio «la fila entera de color» de US-COMEDOR-13.
- **US-COMEDOR-17, «Mes»:** botón «Exportar a CSV» en cada cuadrícula desplegada, que descarga en el navegador `asistencia-comedor-<curso-clase>-<AAAA-MM>.csv` (UTF-8 con BOM, punto y coma, protegido frente a fórmulas).
- **US-COMEDOR-18, «Mes»:** la sección «Clases» pasa a ir antes que «Días de comedor». «Calendario» y el documento exportado conservan su orden.

**Fuera de alcance:**
- API, modelo de datos y migraciones: no cambian.
- La lista exportada de una clase y el documento HTML del mes, que no cambian de disposición.
- El orden de las secciones en «Calendario» y «Día».
- Exportar a CSV otras vistas del informe.

## Capabilities

### New Capabilities

_Ninguna._

### Modified Capabilities

- `dining-reports`:
  - la sección de totales por tipo de comida de «Día» cambia de título y de disposición (el requisito se renombra a «Sección "Totales por tipo de comida" en la pestaña "Día"»), y lo mismo su tabla del documento exportado;
  - la lista de alumnos de una clase lleva el tipo en la línea del nombre;
  - la cuadrícula de «Mes» cambia de bordes y de color;
  - «Mes» ordena sus secciones de otra manera;
  - nuevos requisitos: la exportación de la cuadrícula a CSV y el E2E de los retoques.

## Impact

- **Frontend** (todo el cambio):
  - `pages/DiningReportPage.tsx`: la fila de totales por tipo y el orden de las secciones de «Mes».
  - `components/DiningClassStudents.tsx` (`StudentItem`).
  - `components/DiningClassMonthAttendance.tsx`: el color de las celdas y el botón.
  - `styles/_dining.scss`: bordes de la cuadrícula.
  - `utils/diningClassMonthCsv.ts` (nuevo, puro) y el título del documento en `utils/diningReportExport.ts`.
  - `i18n/es.json` y `en.json`.
  - Sus tests y el E2E `diningReports.cy.ts`.
- **Backend, contrato y datos:** sin cambios, sin migración.
- **Seguridad:** el CSV contiene nombres y tipos de comida de menores. Se genera en el navegador con datos ya cargados, no se envía ni se guarda y no hay logs. Se neutralizan las celdas que empiezan por `=`, `+`, `-` o `@` para evitar la inyección de fórmulas en la hoja de cálculo.
