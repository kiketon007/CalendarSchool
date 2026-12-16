## Why

US-COMEDOR-5 (`docs/User_Stories_MVP.md`, módulo «Gestión del comedor»; PRD §3.7): el HTML que se exporta desde la pestaña «Día» del informe (US-COMEDOR-3) repite en la tabla «Clases» lo que ya dice «Clases del día», y en un día sin comedor lleva una tabla de días vacía y la tabla «Clases» mientras la pantalla solo dice «No hay días de comedor en este periodo.». La exploración del 2026-12-16 fijó con la persona usuaria que el documento es «de un día» cuando el informe cubre un solo día (`from` igual a `to`) y que el día sin comedor entra en la historia.

## What Changes

- **El documento de un día no lleva la tabla «Clases»:** conserva el título, el periodo, las cifras, los avisos, «Días de comedor» con ese día y «Clases del día»; las cifras no cambian. También en un día `NO_LIST` o `PENDING`.
- **Un día sin comedor se exporta como en pantalla:** título, periodo, cifras a cero y «No hay días de comedor en este periodo.» (`dining.report.tables.noDays`), sin tabla de días vacía, sin «Clases del día» y sin «Clases».
- **Cómo se reconoce un día:** `report.from === report.to`, la misma condición con la que el servidor añade las clases del día; sin depender de cuántos días de comedor traiga ni de la pestaña, y sin cambiar la firma de `diningReportFile`.
- **«Mes» y «Calendario» no cambian**, ni siquiera con un periodo sin días de comedor; la pantalla tampoco cambia.

**Fuera de alcance:** cambios en la pantalla del informe; el documento de «Mes» y «Calendario» (también sin días de comedor); cualquier cambio de la API, del contrato, del modelo de datos o del backend; las historias US-COMEDOR-6 a 8.

## Capabilities

### New Capabilities

<!-- Ninguna. -->

### Modified Capabilities

- `dining-reports`: el requisito «Exportar el informe a HTML A4» distingue el documento de un día (sin tabla «Clases») y el de un día sin comedor (solo el texto de que no hay días de comedor).

## Impact

- **Módulos:** solo `frontend/`. Sin cambios en `backend/` ni en `infrastructure/`; no altera `docs/api-spec.yml` ni el modelo de datos; sin claves de i18n nuevas (reutiliza `dining.report.tables.noDays`).
- **Frontend:** `utils/diningReportExport.ts` y `utils/diningReportExport.test.ts`.
- **Documentación:** `frontend/CLAUDE.md` (informe del comedor) y el estado de la historia en `docs/User_Stories_MVP.md`.
