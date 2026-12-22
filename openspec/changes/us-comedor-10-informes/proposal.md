## Why

El administrador busca el informe del comedor como «Informes», pero la aplicación lo llama «Recuentos y coste», un nombre que no reconoce y que, además, se queda corto ahora que el informe va a ganar más contenido (US-COMEDOR-11 a 13). US-COMEDOR-10 (`docs/User_Stories_MVP.md`) lo renombra; corresponde a la sección del comedor del PRD (`docs/PRD_CalendarSchool.md`, «Recuentos y coste por clase, curso y periodo», que describe la capacidad y no cambia).

## What Changes

- El título de la página del informe (`/comedor/calendarios/:id/informe`) pasa de «Recuentos y coste» a «Informes»; el sobretítulo «Comedor» no cambia.
- El enlace al informe pasa a «Informes», tanto en la pastilla del calendario vigente de `/comedor` como en el detalle de cada calendario (`/comedor/calendarios/:id`), con el nombre accesible «Informes de {calendario}».
- El documento HTML exportado se titula «Informe del comedor · {calendario}», en singular: es un informe.
- En inglés: «Reports», con el nombre accesible «{calendario} reports» y el documento «Canteen report · {calendario}».
- El `summary` de `getDiningReport` en `docs/api-spec.yml` pasa a «Informe del comedor de un calendario» (solo documentación; se regeneran los tipos del frontend).
- Los comentarios del frontend que nombran el enlace (`DiningPage`, `ChartColumnIcon`) usan el nombre nuevo.

**Fuera de alcance:**
- Las rutas (`/comedor/calendarios/:id/informe`), la API, los permisos y el modelo de datos no cambian; tampoco los nombres de los ficheros exportados (`informe-comedor-…`, `lista-comedor-…`).
- El PRD, los comentarios del dominio del backend (`getDiningReport.ts`, `diningReport.ts`), donde «recuentos y coste» describe qué se calcula, los informes históricos de `reports/` y los cambios archivados.
- El título de la lista de una clase exportada (US-COMEDOR-6) no cambia.
- No se añade una entrada «Informes» al menú.

## Capabilities

### New Capabilities

_Ninguna._

### Modified Capabilities

- `dining-reports`: el nombre visible del informe pasa a «Informes» en el título de la página, los enlaces y su nombre accesible, y el documento exportado se titula «Informe del comedor · {calendario}».

## Impact

- **Frontend:** `i18n/es.json` y `en.json` (`dining.report.title`, `link`, `linkNamed`, `export.docTitle`), los tests que escriben el texto (`DiningPage.test.tsx`, `DiningReportPage.test.tsx`, `diningReportExport.test.ts`) y dos comentarios. Los componentes no cambian: leen las claves de i18n. El E2E (`diningReports.cy.ts`) lee el texto de i18n.
- **Contrato:** `docs/api-spec.yml` (solo el `summary`) y `frontend/src/api/generated/schema.ts` regenerado. Sin cambios de comportamiento de la API.
- **Backend, infraestructura y modelo de datos:** sin cambios.
- **Documentación:** `openspec/specs/dining-reports`, `frontend/CLAUDE.md` y la línea del comedor de `CLAUDE.md`.
