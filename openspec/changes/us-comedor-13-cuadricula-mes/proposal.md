## Why

En la pestaña «Mes» del informe del comedor, la tabla «Clases» solo da los asistentes y el coste de cada clase en el mes. El administrador no puede ver qué alumnos comieron ni qué días sin abrir día a día la pestaña «Día». US-COMEDOR-13 (`docs/User_Stories_MVP.md`) despliega cada clase en una cuadrícula con los días de comedor en columnas y los alumnos en filas: una «x» en los días que comió y el fondo del color de su tipo de comida. Corresponde a la sección del comedor del PRD (`docs/PRD_CalendarSchool.md`, «Gestión de comedor»: asistencia diaria y recuentos mensuales).

## What Changes

- **Endpoint nuevo** `GET /api/dining/calendars/{id}/report/classes/{classId}/months/{month}` (`getDiningClassMonth`):
  - solo `ADMIN`, de solo lectura y con `Cache-Control: no-store`;
  - `month` va en formato `AAAA-MM` y se recorta al periodo del calendario;
  - devuelve `data.classMonth` con los nombres de la clase y el curso, los días de comedor del mes y los alumnos (detalle abajo);
  - se resuelve con consultas agregadas, sin una consulta por alumno ni por día, y sin migración.

  Cada día de comedor del mes lleva su estado para esa clase (`LISTED`, `NO_LIST`, `PENDING` o `NOT_EXPECTED`) y sus asistentes. Cada alumno que comió algún día lleva sus fechas, su tipo de comida de hoy (`StudentMealType` o `null`) y si su ficha se borró.

  Errores:
  - `400`: `INVALID_FORMAT` o `OUT_OF_RANGE` en `month`;
  - `404`: calendario o clase ajenos o inexistentes, o una clase borrada sin listas en el mes;
  - `401` sin sesión y `403` para un `MEMBER`.
- **Pestaña «Mes»:** cada clase de la tabla «Clases», y de sus tarjetas en pantallas estrechas, gana el botón «Asistencia», que despliega la cuadrícula de la clase debajo de su fila.
  - Columnas: un día de comedor por columna, con el estado marcado en la cabecera («s/l», «p», «—»), su texto completo para el lector de pantalla y una leyenda.
  - Filas: un alumno por fila, con «Apellidos, Nombre» y su tipo como texto, y la fila entera del color de su tipo; «Alumno borrado» va al final y sin color.
  - Totales: la columna «Días» y la fila «Asistentes». El total general coincide con el de la tabla «Clases».
  - Comportamiento: una petición por clase y mes, con «Cargando…» y «Reintentar». La cuadrícula se desplaza en horizontal con la columna de los alumnos fija.
- Textos nuevos en `es.json` y `en.json`.

**Fuera de alcance:**
- La pestaña «Calendario», que comparte la tabla «Clases» pero no tiene cuadrículas.
- Exportar las cuadrículas a HTML (criterio 14): el documento del mes no cambia.
- La pestaña «Día», pasar lista y el resto del informe, que no cambian.
- El modelo de datos: sin migración, sin tablas, columnas ni índices nuevos.

## Capabilities

### New Capabilities

_Ninguna._

### Modified Capabilities

- `dining-reports`: añade la asistencia de una clase en un mes (el endpoint y su contrato) y la cuadrícula que la despliega en la pestaña «Mes».

## Impact

- **Contrato:** `docs/api-spec.yml` gana:
  - la ruta;
  - el parámetro `DiningReportMonth`;
  - los esquemas `DiningClassMonthResponse`, `DiningClassMonth`, `DiningClassMonthDay`, `DiningClassMonthDayStatus` y `DiningClassMonthStudent`.

  Después se regeneran los tipos del frontend.
- **Backend:**
  - `domain/dining/diningClassMonth.ts`, con la función pura `buildDiningClassMonth` y el puerto `DiningClassMonthRepository`;
  - `application/dining/getDiningClassMonth.ts`;
  - `infrastructure/prisma/prismaDiningClassMonthRepository.ts`;
  - la ruta en `presentation/dining/diningCalendarsRouter.ts`;
  - el cableado en `composeApp.ts` y `app.ts`.
- **Frontend:**
  - `services/diningReportsService.ts` (`getClassMonth` y su guarda);
  - el componente nuevo `components/DiningClassMonthAttendance.tsx`;
  - la tabla y las tarjetas de «Clases» en `pages/DiningReportPage.tsx`, solo en «Mes»;
  - `i18n/es.json` y `en.json`;
  - sus tests y el E2E `diningReports.cy.ts`.
- **Datos:** sin migración. Lee las listas del mes, sus asistencias `attended` y las fichas de esos alumnos (nombre y tipo de comida).
- **Seguridad:**
  - solo `ADMIN` y aislado por colegio;
  - `no-store`, porque son datos de menores y posiblemente de salud;
  - ningún nombre ni tipo de comida en el log, y sin evento nuevo, porque es una lectura.
