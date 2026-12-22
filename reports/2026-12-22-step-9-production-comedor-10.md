# Paso 9 · Comprobación en producción · US-COMEDOR-10

Fecha: 2026-12-22 · PR #225 integrada en `main` (`bea0156`).

## Despliegue

- Run de CI de `main` (51148177798): **success** (14 min), con el job de despliegue completo: «Invalidar index.html en CloudFront» y «Smoke test» en verde.

## Bundle de producción

`https://app.calendarschools.es/assets/index-DNbx2rU3.js` (el que referencia el `index.html` servido):

| Texto | Apariciones |
| --- | --- |
| `Informes de {{name}}` | 1 |
| `{{name}} reports` | 1 |
| `Informe del comedor · ` | 1 |
| `Canteen report · ` | 1 |
| `Recuentos y coste` | 0 |
| `Counts and cost` | 0 |

## Comprobación visual

Confirmado por la persona usuaria (2026-12-22), con un navegador real: ver «Informes» en la pastilla del calendario vigente de `/comedor` y en el título del informe (recargando una pestaña que estuviera abierta).
