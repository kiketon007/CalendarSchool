# Step 11 Report - Manual Endpoint Testing with curl (us-comedor-informes)

Fecha: 2026-12-16 (miércoles, con el reloj real de Madrid).

## Preparación

Backend local en `:3000` con un fichero de entorno temporal (sin reCAPTCHA y con los límites de intentos altos) sobre la base `calendarschool` migrada con `add_dining_list_names`. El recorrido (`curl3.sh`, en el directorio temporal de la sesión) registra un colegio, crea un curso con las clases A y B, tres alumnos (Ana con beca, Luis y Zoe), un `MEMBER` real (invitación aceptada y login) y un calendario de 60 días antes de hoy a 200 después, con un segundo tramo de precio (7,00 €) desde el día completo. El administrador guarda las listas de dos días laborables pasados (A con 2 asistentes y B con 1 en el primero, solo A con 1 en el segundo).

## Resultados

| Caso | Respuesta |
|---|---|
| Informe de un día con lista de A y B | `200`, `no-store`, `COMPLETE`, 3 asistentes a 7,00 € = 2100 céntimos, y desglose A 2 / B 1 con `listed: true` |
| Informe de un día sin lista | `200`, `NO_LIST`, 0 asistentes, coste 0, precio de ese día 6,50 € |
| Rango del último día sin lista a hoy | `200`, `upToToday: true`, hoy `PENDING`, y los precios de cada día (650 y 700) |
| Calendario completo, sin rango | `200` en 0,016 s; totales 4 asistentes y 2800 céntimos, 40 días sin lista, 143 pendientes; clases A (3, 2100) y B (1, 700) |
| Renombrar la clase A (`UPDATE classes`) y borrar a Ana (`DELETE /api/students`) | `200`; el informe sigue con 3 asistentes y 2100 céntimos, y la clase se llama «A» (el nombre guardado) |
| El miembro pide el informe | `403 FORBIDDEN` |
| El miembro pide `GET /api/dining/today` | `200` con `attendees` (y nada del calendario) |
| Solo `from` | `400` `to: REQUIRED` |
| `from` posterior a `to` | `400` `to: INVALID_RANGE` |
| Rango fuera del periodo | `400` `from` y `to: OUT_OF_RANGE` |
| Id que no es UUID | `404 NOT_FOUND` |
| Sin token | `401` |
| Calendario de otro colegio | `404 NOT_FOUND` |
| Calendario archivado (administrador / miembro) | `200` con las mismas cifras / `403` |

El log del backend no contiene nombres de alumnos.

## Limpieza

Las tablas de aplicación de `calendarschool` se vaciaron con `TRUNCATE … CASCADE` (se conservan `_prisma_migrations` y `municipalities`): `schools`, `users`, `students`, `dining_calendars`, `dining_attendance_lists` y `dining_attendances` vuelven a tener 0 filas. Se paró el backend y el puerto 3000 queda libre.

## Notes

- El día que el recorrido preveía «incompleto» salió `COMPLETE`: la clase B se creó hoy, así que no se esperaba el día anterior. Es la regla de las clases esperadas (las creadas ese día o antes); el caso incompleto lo cubren los tests de integración y el E2E.
- El nombre del curso sale como «100ba Primaria» por cómo Git Bash escapó la «º» al crearlo; no afecta a lo que se comprueba.
