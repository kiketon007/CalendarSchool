## Why

US-COMEDOR-1 (`docs/new_issues/US-COMEDOR_asistencia_diaria.md`, que este cambio incorpora a `docs/User_Stories_MVP.md`) abre el módulo de comedor del PRD (§3.7, «Gestión del comedor»). Para pasar lista (US-COMEDOR-2) y calcular el coste (US-COMEDOR-3) hace falta saber antes qué días hay comedor y cuánto cuesta cada día, y hoy el colegio no puede decirlo: el único «calendario» de la aplicación es la jornada semanal, sin fechas. La persona usuaria validó el 2026-12-14 que las tres historias US-COMEDOR **sustituyen** la §3.7 del PRD (vista mensual por curso, filtros e informe por alumno quedan fuera) y el permiso del `MEMBER` sobre el comedor.

## What Changes

- **Calendario del comedor por colegio:** un nombre (de 1 a 50 caracteres, único por colegio sin distinguir mayúsculas, también frente a los archivados) y un periodo de fechas (inicio ≤ fin, 12 meses como mucho). Un solo calendario **vigente** por colegio; los demás están **archivados** (solo lectura). Crear uno con otro vigente se rechaza; archivar es una acción manual.
- **Días sin comedor:** los sábados y domingos lo son siempre (se calculan, no se guardan y no se pueden desmarcar); el administrador marca y desmarca días sueltos y rangos dentro del periodo.
- **Precio por persona y día:** obligatorio al crear, de 0,00 a 99,99 €, guardado en céntimos. Un cambio se aplica desde el día siguiente (en hora de Madrid); el precio de hoy y de los días anteriores no se puede modificar nunca. El primer precio cubre siempre desde el inicio del periodo, también si se adelanta el inicio.
- **«Hoy» en el servidor:** primer uso de una fecha de negocio en el backend, siempre en Europe/Madrid, con un reloj inyectable.
- **API solo para `ADMIN`** bajo `/api/dining/calendars` (crear, listar, ver, editar nombre y periodo, guardar los días sin comedor, cambiar el precio y archivar); un `MEMBER` recibe `403`. Tres códigos de error nuevos: `DINING_CALENDAR_ALREADY_EXISTS`, `DINING_CALENDAR_ALREADY_ACTIVE` y `DINING_CALENDAR_ARCHIVED` (todos `409`). El código de campo `OUT_OF_RANGE` pasa a cubrir también fechas fuera de su intervalo.
- **Frontend:** «Comedor» en «Espacio de trabajo» de la barra lateral y su tarjeta en la bienvenida, para los dos roles. `/comedor` muestra al administrador el calendario vigente y los archivados, y al `MEMBER` un texto sin pedir nada al servidor; alta en `/comedor/calendarios/nuevo` (con el periodo y el nombre propuestos según la fecha de hoy) y el calendario en `/comedor/calendarios/:id`, con una cuadrícula por mes para marcar días.
- **Modelo de datos:** migración `add_dining_calendars` con tres tablas (`dining_calendars`, `dining_closed_days`, `dining_prices`); primeras columnas `DATE` y primer importe del esquema.
- **Documentación de producto:** la §3.7 y el rol `MEMBER` del PRD se reescriben con las US-COMEDOR, y las tres fichas pasan a `docs/User_Stories_MVP.md`.

**Fuera de alcance:** pasar lista y todo lo que depende de las listas (US-COMEDOR-2, que también recibe los criterios del calendario que las necesitan: no marcar un día con lista, no acortar el periodo por debajo de una lista y avisar al archivar de días sin lista), el estado del día para el `MEMBER` (US-COMEDOR-2), recuentos, costes e informes (US-COMEDOR-3), borrar un calendario, desarchivar, etapas (el modelo no las prepara), festivos precargados, otra zona horaria que Madrid y cualquier cambio en los alumnos (`students.cafeteria` no cambia).

## Capabilities

### New Capabilities

- `dining-calendar`: calendario del comedor del colegio (modelo, periodo, días sin comedor, precio por día e inmutabilidad, vigente y archivados, reloj de Madrid, contrato solo para `ADMIN`, eventos y las páginas de `/comedor`).

### Modified Capabilities

- `api-error-handling`: `OUT_OF_RANGE` cubre también una fecha fuera de su intervalo y se añaden los conflictos `DINING_CALENDAR_ALREADY_EXISTS`, `DINING_CALENDAR_ALREADY_ACTIVE` y `DINING_CALENDAR_ARCHIVED`.
- `app-shell`: «Comedor» (`/comedor`) se añade al final de «Espacio de trabajo».
- `welcome-screen`: la tarjeta «Comedor» se añade al final de las secciones y deja de estar prohibida.

## Impact

- **Contrato:** `docs/api-spec.yml` (operaciones de `/api/dining/calendars`, esquemas `DiningCalendar`, `DiningCalendarSummary`, `DiningPrice` y sus cuerpos, los tres códigos nuevos y la descripción de `OUT_OF_RANGE`). Tipos del frontend regenerados.
- **Modelo de datos:** migración aditiva `add_dining_calendars` (tres tablas, `CHECK` e índice único parcial escritos a mano). No toca las tablas existentes.
- **Backend:** puerto `Clock` y su adaptador de Madrid en la raíz de composición; dominio `dining`; casos de uso del calendario; `PrismaDiningCalendarRepository`; `diningCalendarsRouter` (todo bajo `requireRole('ADMIN')`); `appError.ts` y `errorHandler`.
- **Frontend:** `diningCalendarsService`, validación con la tabla compartida `test-fixtures/dining-calendar-fields.json`, utilidades de fechas de Madrid, la cuadrícula mensual, tres páginas, rutas, `navigation.ts`, `homeSections.ts`, i18n y E2E.
- **Documentación:** PRD (§3.7, roles y glosario), `docs/User_Stories_MVP.md`, `docs/new_issues/US-COMEDOR_asistencia_diaria.md`, `MODELO_DATOS.md` y su diagrama, `backend/CLAUDE.md`, `frontend/CLAUDE.md`, estándares, `README.md`, `CLAUDE.md` de la raíz y la arquitectura.
