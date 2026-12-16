## Context

`utils/diningReportExport.ts` (`diningReportFile(report, t, locale)`, US-COMEDOR-3) construye el HTML como texto y siempre une, tras los totales y los avisos, «Clases del día» (solo si `report.days.length === 1` y ese día trae `classes`), «Días de comedor» y «Clases». La función no sabe qué pestaña la llama; la pantalla (`DiningReportPage`, `single`) sí, y en un día sin comedor muestra solo `dining.report.tables.noDays`. El servidor añade `classes` a un día solo cuando `from === to` (requisito «Informe de recuentos y coste de un calendario»).

Es un cambio de la capa de presentación del frontend (una utilidad pura del navegador): sin backend, sin contrato, sin modelo de datos, sin impacto en rendimiento ni en autenticación o aislamiento por colegio (el informe ya llega filtrado por el servidor).

## Goals / Non-Goals

**Goals:**
- Quitar la tabla «Clases» del documento de un día.
- Exportar un día sin comedor con el mismo texto que la pantalla, sin tablas vacías.
- Conservar las cifras y el resto del documento.

**Non-Goals:**
- Cambiar la pantalla o el documento de «Mes» y «Calendario» (tampoco cuando no tienen días de comedor).
- Cambiar la firma de `diningReportFile` o su llamada en `DiningReportPage`.
- Claves de i18n nuevas.

## Decisions

1. **Un documento es de un día si `report.from === report.to`.** Es la condición del servidor para añadir `classes`, así que el documento y los datos coinciden, y no depende de que haya un día de comedor (un sábado da `days: []`).
   - *Descartado:* pasar un `single` desde la página: cambia la firma y la llamada para obtener lo mismo.
   - *Descartado:* seguir con `days.length === 1`: en un día sin comedor no hay día y la tabla «Clases» seguiría saliendo; y un mes con un único día de comedor se confundiría con un día.
2. **Tres formas del cuerpo**, elegidas con esa condición y con `report.days.length`:
   - rango de varios días: «Días de comedor» + «Clases» (como hoy);
   - un día de comedor: «Clases del día» + «Días de comedor»;
   - un día sin comedor: un párrafo con `dining.report.tables.noDays`.
   «Clases del día» sigue apareciendo solo cuando el día trae `classes`.
3. **Reutilizar `dining.report.tables.noDays`**, escapado como el resto del texto, para que el documento diga lo mismo que la pantalla.

## Risks / Trade-offs

- [Un test de la exportación buscando «Clases» encontraría «Clases del día»] → las aserciones buscan la etiqueta exacta `<caption>Clases</caption>`.
- [El criterio 11 de US-COMEDOR-3 pedía las dos tablas] → se mantiene en las cifras; la historia y la spec documentan el cambio.

## Migration Plan

Despliegue normal del frontend (CI y CloudFront). Sin datos que migrar; la vuelta atrás es revertir el commit.

## Open Questions

Ninguna.
