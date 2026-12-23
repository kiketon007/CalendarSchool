## Why

El administrador necesita saber cuántos menús de cada tipo se sirvieron un día (sin gluten, vegetariano…), y hoy el informe del día solo da el total de asistentes y el desglose por clase. Desde US-CONFIG-MEALS_c cada alumno tiene un tipo de comida del catálogo del colegio con su color, así que el dato ya existe. US-COMEDOR-11 (`docs/User_Stories_MVP.md`) lo añade al informe de un día; corresponde a la sección del comedor del PRD (`docs/PRD_CalendarSchool.md`, «Gestión de comedor»: recuentos con el coste del servicio).

## What Changes

- El informe de un solo día (`GET /api/dining/calendars/{id}/report` con `from` = `to`) añade a su día `mealTypes`: una fila por tipo de comida con algún asistente (`mealType` `{ id, name, color }`, el esquema `StudentMealType` de pasar lista, y `attendees`), por orden alfabético en castellano, y al final una fila con `mealType: null` para los asistentes sin tipo, si hay alguno. En los rangos de más de un día es `null`, como ya pasa con `classes`.
- Cada asistente cuenta con el tipo que tiene hoy en su ficha, también si hoy no tiene comedor y se le añadió a mano; un alumno borrado cuenta sin tipo. La suma de las filas es siempre los asistentes del día.
- La pestaña «Día» del informe muestra una sección «Por tipo de comida», entre los totales y las clases del día: cada tipo con su chip de color (el de pasar lista) y su cifra, «Sin tipo de comida» sin color al final, y «Ningún asistente este día» si no hay ninguno. En un día sin comedor no aparece.
- El documento exportado de un día de comedor añade la tabla «Por tipo de comida» (tipo y asistentes) con los mismos colores, que también salen al imprimir.
- Textos nuevos en `es.json` y `en.json`.

**Fuera de alcance:**
- Las pestañas «Mes» y «Calendario» y sus documentos (no llevan el bloque).
- El tipo de comida que tenía el alumno el día de la asistencia: no se guarda historial, cuenta el de hoy.
- La lista de alumnos de una clase (US-COMEDOR-6), que sigue devolviendo `foodType`: el chip con color en esa lista es US-COMEDOR-12.
- Permisos, eventos de log, códigos de error y modelo de datos: no cambian (sin migración).

## Capabilities

### New Capabilities

_Ninguna._

### Modified Capabilities

- `dining-reports`: el informe de un día añade los asistentes por tipo de comida (API, pestaña «Día» y documento exportado de un día).

## Impact

- **Backend:** `domain/dining/diningReport.ts` (el día de un rango de un día lleva `mealTypes`, ordenado en el dominio), `diningReportRepository.ts` y `PrismaDiningReportRepository` (una consulta agregada más, solo si `from` = `to`), `GetDiningReport` (le pasa el recuento al dominio).
- **Contrato:** `docs/api-spec.yml` gana `DiningReportDayMealType` y el campo requerido y nulable `DiningReportDay.mealTypes` (aditivo para el cliente); se regeneran los tipos del frontend.
- **Frontend:** `DiningReportPage` (sección nueva en «Día», reutiliza `MealTypeChip`), `utils/diningReportExport.ts` (tabla con colores), `i18n/es.json` y `en.json`, y sus tests y el E2E `diningReports.cy.ts`.
- **Datos:** sin migración ni índices nuevos; la lectura usa la clave primaria de `students` y los índices de las listas.
- **Seguridad:** el informe sigue siendo solo `ADMIN`, aislado por colegio y `no-store`; ningún log lleva tipos de comida.
