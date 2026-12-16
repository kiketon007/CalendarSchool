## Why

US-COMEDOR-4 (`docs/User_Stories_MVP.md`, módulo «Gestión del comedor»; PRD §3.7): el informe de recuentos y coste (US-COMEDOR-3) solo se alcanza abriendo antes el calendario, desde su enlace «Recuentos y coste» de `DiningCalendarPage`. El administrador consulta casi siempre el informe del calendario vigente, así que un enlace directo en `/comedor` le ahorra un paso. La exploración del 2026-12-16 fijó con la persona usuaria la forma del enlace (botón con icono), la altura táctil de 44 px para los dos botones del bloque y la clave de i18n del nombre accesible.

## What Changes

- **Enlace «Recuentos y coste» en el calendario vigente de `/comedor`:** botón con un icono decorativo, junto a «Ver calendario», que lleva a `/comedor/calendarios/<id>/informe` con la vista por defecto del informe. Su nombre accesible incluye el nombre del calendario («Recuentos y coste de 2026-2027»).
- **Solo para el vigente y solo para el `ADMIN`:** los archivados no lo ganan (siguen llegando desde su pantalla), sin calendario vigente no hay enlace y el `MEMBER` no ve el bloque del calendario.
- **Altura táctil de 44 px:** «Recuentos y coste» y «Ver calendario» del bloque del vigente miden al menos 44 px de alto y pasan debajo de los datos a 360 px sin desplazamiento horizontal.
- **i18n:** el texto visible reutiliza `dining.report.link` y se añade `dining.report.linkNamed` («Recuentos y coste de {{name}}») en `es` y `en`.
- **Icono:** `ChartColumnIcon` (Lucide `chart-column`), nuevo en `components/icons/`, en línea como los demás.

**Fuera de alcance:** el enlace en los calendarios archivados de `/comedor`; cambiar el enlace «Recuentos y coste» de `DiningCalendarPage` (no gana icono ni altura); un icono para «Ver calendario»; cualquier cambio de la API, del contrato, del modelo de datos o del backend.

## Capabilities

### New Capabilities

<!-- Ninguna. -->

### Modified Capabilities

- `dining-reports`: el requisito «Página del informe» añade el acceso desde el calendario vigente de `/comedor` (además del de `/comedor/calendarios/:id`), y «Accesibilidad, responsive e i18n del informe» el nombre accesible del enlace y su altura táctil.

## Impact

- **Módulos:** solo `frontend/`. Sin cambios en `backend/` ni en `infrastructure/`; no altera `docs/api-spec.yml` ni el modelo de datos.
- **Frontend:** `pages/DiningPage.tsx` (enlace y agrupación de los botones), `components/icons/ChartColumnIcon.tsx`, `styles/_dining.scss` (altura mínima de los botones), `i18n/es.json` y `en.json`, `pages/DiningPage.test.tsx` y `cypress/e2e/diningReports.cy.ts`.
- **Documentación:** `frontend/CLAUDE.md` (comedor) y el estado de la historia en `docs/User_Stories_MVP.md`.
