## Context

El informe del comedor (US-COMEDOR-3) se llama «Recuentos y coste» en cuatro claves de i18n de `dining.report`: `title` (el `h1` de `DiningReportPage`), `link` (el texto del enlace en `DiningCalendarPage` y en la pastilla del vigente de `DiningPage`, US-COMEDOR-4), `linkNamed` (su nombre accesible en `DiningPage`) y `export.docTitle` (el `<title>` y la cabecera del HTML de `diningReportExport`). Ningún componente escribe el texto: todo sale de `es.json` y `en.json`. El E2E (`diningReports.cy.ts`) también lee `report.link` de i18n. Solo los tests unitarios escriben el texto a mano.

## Goals / Non-Goals

**Goals:**
- Que la página, los dos enlaces y el documento exportado usen el nombre nuevo en los dos idiomas.
- Que no quede «Recuentos y coste» ni «Counts and cost» en la interfaz ni en los documentos.

**Non-Goals:**
- Cambiar rutas, API, permisos, modelo de datos o nombres de fichero exportados.
- Tocar el dominio del backend, el PRD, `reports/` o los cambios archivados.
- Añadir «Informes» al menú lateral.

## Decisions

- **Cambiar los valores de las claves, no sus nombres.** `dining.report.title`, `link`, `linkNamed` y `export.docTitle` conservan su nombre y solo cambia su texto. Así los componentes y el E2E no se tocan, y `locales.test.ts` sigue exigiendo las mismas claves en los dos idiomas. Se descartó renombrarlas (`dining.reports.*`): movería mucho código sin cambiar nada visible.
- **Página en plural y documento en singular.** «Informes» es el nombre de la sección, pero un documento exportado es un informe: «Informe del comedor · {calendario}» y «Canteen report · {calendario}».
- **Nombre accesible en inglés: «{{name}} reports».** Es el orden natural en inglés y contiene el texto visible «Reports» sin distinguir mayúsculas (WCAG 2.5.3, «etiqueta en el nombre»). Se descartó «Reports of {{name}}» porque suena forzado. «Reports for {{name}}» habría empezado por el texto visible, pero se prefirió la forma natural.
- **El `summary` del contrato pasa a «Informe del comedor de un calendario».** Es documentación, pero cambia `schema.ts` (lleva el `summary` en un comentario) y `api:types:check` lo compara byte a byte: se regenera en el mismo paso. La `description` del endpoint sigue hablando de «recuentos de asistentes y coste», porque describe qué devuelve.
- **Capas:** solo el frontend (i18n y tests) y la documentación. Sin backend, sin migración y sin impacto en el rendimiento ni en la seguridad (el informe sigue siendo solo para `ADMIN`, aislado por colegio).

## Risks / Trade-offs

- [El nombre accesible en inglés no empieza por el texto visible] → Lo contiene sin distinguir mayúsculas, que es lo que piden WCAG 2.5.3 y `axe`. El test de `DiningPage` en inglés fija el nombre exacto.
- [Quedan menciones antiguas en tests o documentación] → Se busca «Recuentos y coste» y «Counts and cost» en `frontend/src`, `frontend/cypress`, `docs/api-spec.yml`, `openspec/specs` y los `CLAUDE.md`. Solo pueden quedar en `reports/`, el archivo de cambios, el PRD y los comentarios del dominio del backend.
- [Una pestaña abierta con el bundle anterior] → Sigue mostrando el nombre antiguo hasta recargar; no hay datos afectados.
