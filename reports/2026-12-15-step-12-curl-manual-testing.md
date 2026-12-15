# Step 12 Report - Manual Endpoint Testing with curl (us-comedor-asistencia)

Fecha: 2026-12-15 (martes, con el reloj real de Madrid).

## Preparación

Backend local en `:3000` con un fichero de entorno temporal (sin reCAPTCHA, con los límites de intentos altos) sobre la base `calendarschool` migrada con `add_dining_attendance`. El recorrido (`curl2.sh`, en el directorio temporal de la sesión) registra un colegio, crea un curso con la clase «A», tres alumnos (Ana con comedor y beca, Luis con comedor, Pablo sin comedor, los tres con tipo de comida y observaciones), un `MEMBER` real (invitación aceptada y login) y un calendario del comedor del 16 de octubre de 2026 al 3 de julio de 2027.

## Resultados

| Caso | Respuesta |
|---|---|
| `GET /api/dining/today` sin calendario vigente (miembro) | `200`, `NO_ACTIVE_CALENDAR`, `no-store` |
| `PUT` de la lista sin calendario vigente | `409 DINING_DAY_NOT_OPEN` |
| `GET /api/dining/today` con calendario, miembro y administrador | `200`, `OPEN`, solo `{ date, status }` |
| El miembro pide `GET /api/dining/calendars/{id}` | `403 FORBIDDEN` |
| Panel de hoy del miembro | `200`, `listSaved: false`, alumnos con comedor por apellidos y Pablo en `addableStudents` |
| Guardar a Ana, después a Luis (otra petición) | `200` los dos; la lista suma a los dos |
| Añadir a Pablo (sin comedor) y quitarlo | `200`; consta como «añadido» y vuelve a `addableStudents` |
| Quitar a Ana, que tiene comedor | `400` `removals[0]: NOT_ALLOWED` |
| Alumno que no es de la clase | `400` `changes[0].studentId: NOT_FOUND` |
| Cuerpo inválido | `400` con `INVALID_FORMAT` y `REQUIRED` por posición |
| El miembro lee o guarda otro día | `403 FORBIDDEN` |
| El administrador corrige el día laborable anterior | `200` |
| Sábado: guardar / pedir el panel | `409 DINING_DAY_NOT_OPEN` / `200` con `WEEKEND` y sin alumnos |
| Mañana | `409 DINING_DAY_NOT_OPEN` |
| Fecha `2026-02-30` | `400` `date: INVALID_FORMAT` |
| Clase que no es UUID | `404 NOT_FOUND` |
| Sin token | `401` |
| Marcar sin comedor el día con lista | `400` `closedDays[0]: NOT_ALLOWED` |
| Mover el fin del periodo antes de la lista | `400` `endDate: NOT_ALLOWED` |
| Archivar con días sin lista y sin confirmar | `409 DINING_CALENDAR_DAYS_WITHOUT_LIST` |
| Archivar con `confirmDaysWithoutList: true` y después guardar la lista | `200` y `409 DINING_DAY_NOT_OPEN` |
| Editar a Ana con `cafeteria: false` y sin beca ni tipo de comida | `200`, conserva `scholarship: true` y `foodType` |
| Clase de otro colegio | `404 NOT_FOUND` |

El log contiene cinco eventos `DINING_ATTENDANCE_SAVED` con identificadores y recuentos y ningún nombre, tipo de comida ni observación de los alumnos (la única coincidencia de la búsqueda es la palabra «secretos» del aviso del verificador falso de reCAPTCHA).

## Limpieza

Las tablas de aplicación de `calendarschool` se vaciaron con `TRUNCATE … CASCADE` (se conservan `_prisma_migrations` y `municipalities`): `schools`, `users`, `students`, `dining_calendars`, `dining_attendance_lists` y `dining_attendances` vuelven a tener 0 filas. Se paró el backend y el puerto 3000 queda libre.

## Notes

- El primer intento falló por dos errores del propio script, no de la API: el nombre del colegio llevaba una «@» (`INVALID_CHARACTERS`) y Git Bash envía «º» con otra codificación que el JSON; se corrigieron en el script.
