# Paso 11: pruebas manuales con curl (us-comedor-calendario)

Fecha: 2026-12-14. Backend local en `:3000` con la base de desarrollo y el captcha falso (sin claves de reCAPTCHA) y sin límite de registros. Administrador creado por `POST /api/auth/register` y `POST /api/auth/refresh`; los tokens no se reproducen aquí. La respuesta `403` de un `MEMBER`, el aislamiento entre colegios y que el log no lleva nombres ni importes los cubre `diningCalendars.int.test.ts`; el log de esta ejecución se comprobó además: sin el nombre «2027-2028» ni importes, con los eventos `DINING_CALENDAR_CREATED` (2), `_UPDATED` (4), `_ARCHIVED` (1), `_CREATION_REJECTED` (2) y `_UPDATE_REJECTED` (1).

Hoy (reloj de Madrid) es el 14 de diciembre de 2026, de ahí que el precio nuevo empiece el 2026-12-15.

Recorrido (script con `curl -s`, respuestas recortadas a 360 caracteres):

```
### 201 crear
HTTP/1.1 201 Created
Cache-Control: no-store
id=01a27689-e411-7296-9793-162298a0b4d5
--- listar
{"success":true,"data":{"calendars":[{"id":"01a27689-e411-7296-9793-162298a0b4d5","name":"2026-2027","startDate":"2026-09-01","endDate":"2027-06-30","archivedAt":null}]}}
[200] cache-control=no-store
--- consultar
{"success":true,"data":{"calendar":{"id":"01a27689-e411-7296-9793-162298a0b4d5","name":"2026-2027","startDate":"2026-09-01","endDate":"2027-06-30","archivedAt":null,"closedDays":[],"prices":[{"effectiveFrom":"2026-09-01","priceCents":650}]}}}
[200] cache-control=no-store
--- marcar días (fin de semana y repetido)
{"success":true,"data":{"calendar":{"id":"01a27689-e411-7296-9793-162298a0b4d5","name":"2026-2027","startDate":"2026-09-01","endDate":"2027-06-30","archivedAt":null,"closedDays":["2026-10-12","2026-12-24"],"prices":[{"effectiveFrom":"2026-09-01","priceCents":650}]}}}
[200] cache-control=no-store
--- precio 1
{"success":true,"data":{"calendar":{"id":"01a27689-e411-7296-9793-162298a0b4d5","name":"2026-2027","startDate":"2026-09-01","endDate":"2027-06-30","archivedAt":null,"closedDays":["2026-10-12","2026-12-24"],"prices":[{"effectiveFrom":"2026-09-01","priceCents":650},{"effectiveFrom":"2026-12-15","priceCents":700}]}}}
[200] cache-control=no-store
--- precio 2 (mismo día)
{"success":true,"data":{"calendar":{"id":"01a27689-e411-7296-9793-162298a0b4d5","name":"2026-2027","startDate":"2026-09-01","endDate":"2027-06-30","archivedAt":null,"closedDays":["2026-10-12","2026-12-24"],"prices":[{"effectiveFrom":"2026-09-01","priceCents":650},{"effectiveFrom":"2026-12-15","priceCents":720}]}}}
[200] cache-control=no-store
--- adelantar inicio
{"success":true,"data":{"calendar":{"id":"01a27689-e411-7296-9793-162298a0b4d5","name":"2026-2027","startDate":"2026-08-25","endDate":"2027-06-30","archivedAt":null,"closedDays":["2026-10-12","2026-12-24"],"prices":[{"effectiveFrom":"2026-08-25","priceCents":650},{"effectiveFrom":"2026-12-15","priceCents":720}]}}}
[200] cache-control=no-store
### 400
--- nombre vacío / periodo / precio
{"success":false,"error":{"code":"VALIDATION_ERROR","message":"La petición contiene campos no válidos","details":[{"field":"name","code":"REQUIRED"},{"field":"endDate","code":"INVALID_RANGE"},{"field":"priceCents","code":"OUT_OF_RANGE"}]}}
[400] cache-control=no-store
--- día fuera del periodo
{"success":false,"error":{"code":"VALIDATION_ERROR","message":"La petición contiene campos no válidos","details":[{"field":"closedDays[0]","code":"OUT_OF_RANGE"}]}}
[400] cache-control=no-store
### 409
--- segundo vigente
{"success":false,"error":{"code":"DINING_CALENDAR_ALREADY_ACTIVE","message":"El colegio ya tiene un calendario del comedor vigente"}}
[409] cache-control=no-store
--- archivar
{"success":true,"data":{"calendar":{"id":"01a27689-e411-7296-9793-162298a0b4d5","name":"2026-2027","startDate":"2026-08-25","endDate":"2027-06-30","archivedAt":"2026-12-14T21:51:18.855Z","closedDays":["2026-10-12","2026-12-24"],"prices":[{"effectiveFrom":"2026-08-25","priceCents":650},{"effectiveFrom":"2026-12-15","priceCents":720}]}}}
[200] cache-control=no-store
--- archivar otra vez
{"success":false,"error":{"code":"DINING_CALENDAR_ARCHIVED","message":"El calendario del comedor está archivado"}}
[409] cache-control=no-store
--- editar archivado
{"success":false,"error":{"code":"DINING_CALENDAR_ARCHIVED","message":"El calendario del comedor está archivado"}}
[409] cache-control=no-store
--- nombre repetido
{"success":false,"error":{"code":"DINING_CALENDAR_ALREADY_EXISTS","message":"Ya existe un calendario del comedor con ese nombre en el colegio"}}
[409] cache-control=no-store
--- crear siguiente
{"success":true,"data":{"calendar":{"id":"01a27689-e82c-76f4-b88a-dc0a022185a5","name":"2027-2028","startDate":"2027-09-01","endDate":"2028-06-30","archivedAt":null,"closedDays":[],"prices":[{"effectiveFrom":"2027-09-01","priceCents":650}]}}}
[201] cache-control=no-store
### 404/401
--- id no UUID
{"success":false,"error":{"code":"NOT_FOUND","message":"El calendario del comedor no existe"}}
[404] cache-control=no-store
--- UUID inexistente
{"success":false,"error":{"code":"NOT_FOUND","message":"El calendario del comedor no existe"}}
[404] cache-control=no-store
--- sin token
{"success":false,"error":{"code":"INVALID_SESSION","message":"La sesión no es válida"}}
[401] cache-control=no-store
TOKEN_SAVED
```

Resultado: todas las respuestas son las esperadas (`201`, `200` con `Cache-Control: no-store`, `400` con campos, tres `409`, `404` y `401`).

Limpieza: se borraron el colegio, los usuarios, los tokens y los calendarios creados (recuentos de colegios, usuarios y las tres tablas del comedor: 0, como antes). Backend parado y puerto 3000 libre.
