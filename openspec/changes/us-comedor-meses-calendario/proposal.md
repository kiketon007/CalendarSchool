## Why

US-COMEDOR-7 (`docs/User_Stories_MVP.md`, módulo «Gestión del comedor»; PRD §3.7): la pestaña «Calendario» del informe (US-COMEDOR-3) lista cada día de comedor del curso, unas 180 filas, y su documento HTML también. El administrador no tiene una visión resumida por meses. La exploración del 2026-12-17 fijó con la persona usuaria cuatro decisiones, ya escritas en la historia:

- una columna «Avisos» con texto por mes: «Completo», «Pendiente» o los recuentos, y «hasta hoy» en el mes en curso;
- el nombre del mes en el formato del selector de «Mes», con mayúscula inicial («Septiembre de 2026»);
- el documento sabe que es «Calendario» porque la página se lo indica, no por el rango;
- «hasta hoy» se repite en la fila del mes en curso.

## What Changes

- **«Días de comedor» de la pestaña «Calendario» agrupado por meses:**
  - una fila por mes natural con días de comedor, con el nombre del mes, los días, los asistentes, el coste registrado y los avisos;
  - los meses sin días de comedor no aparecen;
  - todos empiezan plegados, y cada mes se despliega para ver sus días con los mismos datos de hoy;
  - se pueden abrir varios a la vez, y no se guardan en la dirección.
- **Los totales cuadran:** la suma de los meses es la del calendario, y la de los días de cada mes, la del mes. Se calcula en el navegador con los días que ya trae el informe, sin peticiones nuevas.
- **Accesibilidad y 360 px:** cada mes tiene un botón con `aria-expanded`, `aria-controls` y el nombre «Ver los días de octubre de 2026». A 360 px, meses y días se ven como tarjetas.
- **Documento de «Calendario» por meses:** lleva una tabla de meses con sus cifras y avisos, sin filas de días, y conserva el título, las tarjetas, los avisos, «Calendario archivado» y la tabla «Clases». La página le pasa la vista de forma explícita.
- **«Día» y «Mes» no cambian**, ni en pantalla ni en su documento.

**Fuera de alcance:**
- Endpoints, contrato, modelo de datos y backend.
- Recordar los meses abiertos.
- Agrupar la pestaña «Mes».
- Cambiar las cifras o los estados de los días.
- La historia US-COMEDOR-8.

## Capabilities

### New Capabilities

<!-- Ninguna. -->

### Modified Capabilities

- `dining-reports`:
  - **«Página del informe»:** en «Calendario», los días se agrupan por meses.
  - **«Exportar el informe a HTML A4»:** el documento de «Calendario» lleva una tabla de meses en lugar de la de días.
  - **Requisito nuevo, «Días de comedor por meses en la pestaña "Calendario"»:** los totales y los avisos de cada mes, expandir, accesibilidad y 360 px.

## Impact

- **Módulos:** solo `frontend/`. Sin cambios en `backend/` ni en `infrastructure/`; no altera `docs/api-spec.yml` ni el modelo de datos.
- **Frontend:**
  - una función pura que agrupa los días por mes (`utils/`);
  - el nombre del mes, que hoy está dentro de `DiningReportPage`, pasa a una utilidad común;
  - la tabla de meses en `DiningReportPage` (o un componente nuevo);
  - `utils/diningReportExport.ts` con la opción de la vista;
  - claves de i18n en `es.json` y `en.json`.
- **Tests:** unitarios del frontend y la ampliación de `cypress/e2e/diningReports.cy.ts`.
- **Documentación:** `frontend/CLAUDE.md` (informe del comedor) y el estado de la historia en `docs/User_Stories_MVP.md`.
