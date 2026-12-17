## Context

«Clases del día» (`DiningReportPage`, pestaña «Día», US-COMEDOR-3) es ya una lista (`<ul>`): cada clase trae `classId`, `className`, `courseName`, `listed`, `attendees` y `costCents` en `report.days[0].classes`, que el servidor solo añade cuando `from === to`. El informe nunca trae nombres de alumnos.

Lo que guarda la base de datos:

```
dining_attendance_lists  (school_id, calendar_id, class_id, date, class_name, course_name)   único (school_id, class_id, date)
        │ 1..n (ON DELETE CASCADE)
        ▼
dining_attendances       (list_id, student_id SIN clave ajena, attended, added)              PK (list_id, student_id)
        ┆ student_id
        ▼
students                 (first_name, last_name, scholarship, food_type, observations)       se puede borrar
```

- La lista conserva el nombre de la clase y del curso de ese día (criterio 9).
- Como `student_id` no tiene clave ajena, la asistencia de un alumno borrado sobrevive y sigue contando (criterio 4).

El panel de pasar lista (`GET /api/dining/attendance/...`) no sirve aquí, por cuatro motivos:
- lo pueden pedir los dos roles;
- trae a los que no comieron;
- quita a los borrados;
- nunca devuelve `foodType` ni `observations`.

`diningCalendarsRouter` ya exige `ADMIN` a nivel de router (`requireRole` antes de leer parámetros), y `noStore` se aplica a todo `/api`.

## Goals / Non-Goals

**Goals:**
- Una lectura solo `ADMIN` con los asistentes de una lista, con los datos de comedor de la ficha actual.
- Expandir y plegar las clases de «Clases del día», con carga perezosa por clase.
- Exportar la lista de una clase a un HTML A4 autónomo.

**Non-Goals:**
- Migraciones o una copia de los datos del alumno en la asistencia.
- Mostrar a los que no comieron.
- Los alumnos en «Mes» o «Calendario».
- Cambiar el panel de pasar lista, la política de privacidad o el PRD.

## Decisions

### 1. La ruta cuelga del informe del calendario

La operación es `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students` en `diningCalendarsRouter`. Así hereda `requireAuthentication` y `requireRole('ADMIN')` (criterio 5), y la lista solo se busca dentro del calendario y del colegio de la identidad.

- *Descartado:* ampliar el panel de asistencia con un parámetro. Mezcla un recurso de los dos roles con datos que solo ve el `ADMIN`, y cambia su regla de no devolver `foodType` ni `observations`.
- *Descartado:* identificar la lista por su `id`. El informe no lo expone, y `classId` + `date` ya es único por colegio.

### 2. Errores

| Caso | Respuesta |
|---|---|
| Sin token | `401` |
| `MEMBER` | `403`, antes de leer parámetros |
| `id` o `classId` que no es un UUID | `404` `NOT_FOUND`, como la clase inexistente del panel |
| Calendario de otro colegio o inexistente | `404` |
| Fecha que no existe | `400` `VALIDATION_ERROR` con `INVALID_FORMAT` en `date`, como el panel |
| Sin lista para esa clase y ese día en ese calendario | `404` `NOT_FOUND` |

El `404` es el mismo para los tres motivos de «no existe», para no revelar cuál es. No hay códigos de error nuevos.

### 3. Capas

- **Dominio:** el puerto `DiningClassListRepository.findAttendees(schoolId, calendarId, classId, date)`. Devuelve `null` si no hay lista, o la lista con la clase, el curso y sus asistentes en crudo: `studentId`, `added` y la ficha o `null`. También aloja la función pura `sortClassListStudents`: apellidos y luego nombre con `Intl.Collator('es')`, y los borrados al final, ordenados por `studentId` para que el orden sea estable. El orden vive en el dominio para probarlo sin base de datos.
- **Aplicación:** el caso de uso `GetDiningClassList`.
  - valida la fecha con la misma utilidad que la asistencia;
  - comprueba el calendario con `diningCalendarRepository.findById` y lanza `DiningCalendarNotFound`;
  - lee la lista y lanza `DiningAttendanceListNotFound` si no existe, que se traduce a `404 NOT_FOUND`;
  - ordena a los alumnos.
- **Infraestructura:** `PrismaDiningClassListRepository` hace dos lecturas indexadas. Primero la lista, por su índice único (colegio, clase y día) y el calendario, con sus asistencias `attended`. Después las fichas de esos alumnos por `id` y colegio, para que un identificador de otro colegio nunca devuelva datos. Un alumno sin ficha queda sin ella. Son decenas de filas, bastante por debajo del segundo del criterio 13.
- **Presentación:** una ruta en `diningCalendarsRouter`, que pasa los parámetros tal como llegan. El caso de uso se compone en `composeApp.ts`.

### 4. Forma de la respuesta

```json
{ "success": true, "data": { "classList": {
  "calendarId": "…", "date": "2026-12-14", "classId": "…", "className": "A", "courseName": "1º Primaria",
  "attendees": 2,
  "students": [
    { "studentId": "…", "deleted": false, "lastName": "García López", "firstName": "Ana",
      "foodType": "Sin gluten", "observations": null, "scholarship": true, "added": false },
    { "studentId": "…", "deleted": true, "lastName": null, "firstName": null,
      "foodType": null, "observations": null, "scholarship": null, "added": true }
  ] } } }
```

- Se usa un solo esquema con campos que pueden ser nulos, en lugar de un `oneOf`, porque `openapi-typescript` genera tipos más cómodos.
- `studentId` se expone porque es la clave de React y no es un dato personal.
- `attendees` es `students.length`; se envía para que la pantalla no lo calcule.
- `scholarship` puede ser nulo porque la ficha lo admite cuando el alumno no tiene comedor.

### 5. Frontend: estado por clase en la página

- Cada clase de «Clases del día» es un componente (`DiningClassStudents`) que guarda su propio estado (plegada o expandida, y la carga: sin pedir, cargando, fallo o cargada) y se identifica con `key` = clase + día. Al cambiar de día la `key` cambia, el componente se vuelve a montar y todas las clases quedan plegadas y sin pedir (criterios 1 y 6); al plegar y volver a expandir la misma clase el estado se conserva y no se repite la petición.
- El componente pinta una clase expandida: «Cargando…» con `role="status"`, el error con «Reintentar», «Ningún alumno ha comido» o la lista con «Exportar».
- El botón de expandir es un `<button>` con `aria-expanded`, `aria-controls` hacia el `id` del panel y el nombre «Ver alumnos de {{course}} {{class}}». Mide 44 px y solo existe si la clase tiene lista.
- A 360 px los alumnos se ven como una lista apilada, no como tabla, y el texto se parte (`text-break`).
- Una clase ya cargada no se vuelve a pedir al plegarla y desplegarla.
- *Descartado:* pedir todos los alumnos con el informe. Cargaría de golpe los nombres de todo el colegio aunque nadie expanda (asumido en el criterio 6).
- *Descartado:* una tabla anidada con `colspan`. «Clases del día» ya es una lista, y una tabla no cabe a 360 px.

### 6. Exportación: una función pura nueva

`utils/diningClassListExport.ts` define `diningClassListFile(calendarName, classList, t, locale)` y devuelve un `ExportedFile`, como `diningReportFile`.

- Reutiliza `escapeHtml` de `scheduleExport`.
- `slugOf` ya estaba copiado, idéntico, en `scheduleExport.ts` y en `diningReportExport.ts`: se exporta desde `scheduleExport.ts`, donde ya viven `escapeHtml` y `ExportedFile`, y se borra la copia del informe. No se crea una tercera.
- El documento lleva el nombre del calendario, el curso y la clase del día, la fecha, el total y la tabla de alumnos con las columnas alumno, tipo de comida, observaciones y marcas.
- Las observaciones llevan `white-space: pre-wrap; overflow-wrap: anywhere` para partirse en A4. La página lleva `@page { size: A4 }` y nada de scripts ni recursos externos.
- El fichero se llama `lista-comedor-${slugOf(course + ' ' + class)}-${date}.html`.
- La descarga usa el mismo mecanismo que «Exportar a HTML» del informe.

### 7. Privacidad en el log

- Ni el caso de uso ni el adaptador registran la respuesta.
- La ruta solo lleva identificadores en la URL.
- Los errores llegan al `errorHandler` sin datos del alumno.
- Un test de la ruta comprueba que el logger no recibe nombres ni observaciones.

## Risks / Trade-offs

- [El tipo de comida, la beca y las observaciones son los de hoy, no los de ese día] → La historia lo acepta (criterio 2). La pantalla no promete otra cosa.
- [Un alumno que cambió de clase aparece en la lista de la clase de ese día] → Es lo correcto (criterio 4): se lee de la lista, no de la clase actual del alumno.
- [Datos de menores y posiblemente de salud en un fichero descargado] → Solo los ve el `ADMIN`; la respuesta lleva `no-store` y no se registran. La custodia del fichero es del colegio, y la política no se cambia, por decisión de la persona usuaria.
- [Muchas clases expandidas a la vez generan varias peticiones] → Cada una es pequeña y se pide una sola vez por día.
- [`slugOf` deja de ser privado] → Se exporta desde `scheduleExport.ts` con sus propios tests.

## Migration Plan

- No hay migración. Se despliega con el flujo habitual: PR, CI y despliegue automático.
- Para volver atrás basta revertir el commit. La ruta nueva no la usa nadie más.

## Open Questions

Ninguna: las cuatro decisiones de la exploración ya están en la historia.
