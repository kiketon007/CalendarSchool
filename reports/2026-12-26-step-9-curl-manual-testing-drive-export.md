# Paso 9: pruebas manuales con curl (us-comedor-20-exportar-drive)

Fecha: 2026-12-26. Rama: `feature/us-comedor-20-exportar-drive`.

Backend en :3011 contra `calendarschool_test`, sin variables de Google (pasarela falsa) en 9.2 y con el cliente real de `backend/.env` en 9.3. Colegio de prueba con un `ADMIN`, un `MEMBER`, dos tipos de comida, un curso con dos clases, cuatro alumnos con tipo y uno de comedor anterior sin tipo, un calendario y las listas del jueves 17 y el viernes 18 de diciembre de 2026 (5 asistentes el viernes, según el informe).

## 9.2 Pasarela falsa

| Escenario                                                               | Resultado                                                                                                                                  |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Exportar sin conectar                                                   | `409 GOOGLE_DRIVE_NOT_CONNECTED`                                                                                                           |
| Conectar y exportar el viernes 18                                       | `200`, `rowCount` 2, `createdSpreadsheet: true`, `Cache-Control: no-store`                                                                 |
| Repetir; exportar el jueves 17                                          | `200`, `createdSpreadsheet: false`, la misma hoja                                                                                          |
| Sábado, domingo                                                         | `400` `NOT_ALLOWED` en `date`                                                                                                              |
| Antes o después del periodo                                             | `400` `OUT_OF_RANGE`                                                                                                                       |
| Fecha inexistente, otro formato                                         | `400` `INVALID_FORMAT`                                                                                                                     |
| `id` que no es UUID, calendario de otro colegio, calendario inexistente | `404 NOT_FOUND`                                                                                                                            |
| `MEMBER` (también con una fecha inválida)                               | `403 FORBIDDEN`                                                                                                                            |
| Sin token                                                               | `401`                                                                                                                                      |
| Conectar con `fake-revoked`, exportar                                   | `409 GOOGLE_DRIVE_CONNECTION_INVALID`, `GET /api/google-drive` pasa a `INVALID` y las siguientes exportaciones siguen dando el mismo `409` |
| Carpeta `fake-folder-missing`                                           | `409 GOOGLE_DRIVE_FOLDER_UNAVAILABLE`                                                                                                      |
| Carpeta `fake-folder-unavailable`                                       | `503 GOOGLE_DRIVE_UNAVAILABLE`                                                                                                             |
| Volver a conectar bien y exportar                                       | `200` con `createdSpreadsheet: true` (la conexión olvidó la hoja anterior)                                                                 |
| Otro colegio sin conexión                                               | `409 GOOGLE_DRIVE_NOT_CONNECTED`                                                                                                           |

Log: 5 `DINING_REPORT_DRIVE_EXPORTED` y 6 `DINING_REPORT_DRIVE_EXPORT_REJECTED`; ninguno de los dos lleva nombres de clases, de tipos, del colegio, de la cuenta ni identificadores de Google (las dos únicas apariciones de «Normal» y «Vegetariana» son las del evento `MEAL_TYPE_CREATED` del catálogo).

## 9.3 Cliente de Google real

Con la cuenta de la persona usuaria y una carpeta elegida en el selector:

| Paso                                           | Resultado                                                                                                                                                                                                  |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conectar desde el navegador                    | `?googleDrive=connected`; `GET` → `CONNECTED` con carpeta                                                                                                                                                  |
| Exportar el viernes 18                         | `200`, hoja creada                                                                                                                                                                                         |
| Exportar el jueves 17 y el viernes 18 otra vez | `200`, `createdSpreadsheet: false` en las dos                                                                                                                                                              |
| Abrir la hoja (la persona usuaria)             | **Correcta**: título «Comedor · {colegio}», A1 con la fecha, cabecera con los tres tipos (el llamado `=SUMA(A1)` como texto, no como fórmula) y «Sin tipo de comida», filas de las dos clases y fila TOTAL |
| Enviar la hoja a la papelera y exportar        | `200` con `createdSpreadsheet: true` y otro enlace; la exportación siguiente la reutiliza                                                                                                                  |
| `DELETE /api/google-drive`                     | `204`; `GET` → `DISCONNECTED`                                                                                                                                                                              |

El log del backend con el cliente real no contiene nombres, enlaces de Google, identificadores de la hoja ni tokens (búsqueda de `refresh_token`, `access_token`, `ya29`, `1//`, `docs.google.com` y los nombres del colegio y las clases: 0 coincidencias).

## 9.4 Limpieza

Backend de :3011 parado y puerto libre; el :3000 es el de desarrollo de la persona usuaria y no se ha tocado. Los datos de prueba quedan en `calendarschool_test` (se vacían al ejecutar los tests). Las hojas de prueba de Drive las borra a mano la persona usuaria.

## Incidencias

- `curl` en Git Bash no manda UTF-8 en los argumentos: los nombres con tilde se guardaron mal en la primera preparación. Se rehízo con escapes JSON (`ú`).
- Con la base de test, el límite de altas de colegio (5 por IP cada 15 minutos) bloqueó la preparación tras varios intentos; se vació la tabla `rate_limit_attempts` de `calendarschool_test`.
