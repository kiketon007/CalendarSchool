# Paso 11: pruebas manuales con curl (us-config-meals)

Fecha: 2026-12-19. Endpoints nuevos: `GET` y `POST /api/meal-types`, solo para `ADMIN`.

## Preparación

- Backend local en `:3000` contra la base de desarrollo (con la migración `meal_types` aplicada), arrancado con el `.env` sin los secretos de reCAPTCHA (verificador falso).
- Dos colegios nuevos, cada uno con su `ADMIN` (registro y `POST /api/auth/refresh` para obtener el access token); el colegio A, además, con un `MEMBER` creado por invitación (`POST /api/invitations` y `POST /api/invitations/accept`) y con sesión por `POST /api/auth/login`; un tercer colegio para las pruebas con tildes.
- Cabecera `Origin: http://localhost:5173` en todas las peticiones; las contraseñas y los tokens no se reproducen aquí.

## Comprobaciones y respuestas

| Petición                                                      | Respuesta                                                                               |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /api/meal-types` (A, sin tipos)                          | `200`, `mealTypes: []`                                                                  |
| `POST` «Vegetariana», «halal», «Normal»                       | `201` cada una                                                                          |
| `POST` « Sin gluten »                                         | `201`, nombre guardado y devuelto «Sin gluten»                                          |
| `GET` tras varias altas                                       | `200`, `Cache-Control: no-store`, orden «halal», «Normal», «Sin gluten», «Vegetariana»… |
| `POST` «vegetariana », «VEGETARIANA», «sin GLUTEN»            | `409 MEAL_TYPE_ALREADY_EXISTS`                                                          |
| `POST` «» y « » y sin `name`                                  | `400 VALIDATION_ERROR`, `name` `REQUIRED`                                               |
| `POST` de 101 caracteres                                      | `400`, `name` `INVALID_LENGTH`                                                          |
| `POST` de 100 caracteres                                      | `201`                                                                                   |
| `POST` con un carácter de control (`U+0007`)                  | `400`, `name` `INVALID_CHARACTERS`                                                      |
| `POST` con `name` numérico                                    | `400`, `name` `INVALID_FORMAT`                                                          |
| `MEMBER`: `GET`, `POST` y `POST` inválido                     | `403 FORBIDDEN` las tres (también con cuerpo no válido)                                 |
| Sin token: `GET` y `POST`                                     | `401 INVALID_SESSION`                                                                   |
| Colegio B: `GET`                                              | `200`, lista vacía (no ve los de A)                                                     |
| Colegio B: `POST` «Halal» (existe en A)                       | `201`                                                                                   |
| Colegio A: `POST` con `schoolId` de otro colegio en el cuerpo | `201`; el tipo queda en el colegio de la sesión                                         |

### Tildes y orden (con escapes JSON)

`curl.exe` de Windows no manda UTF-8 en los argumentos (una «Ñ» llega como carácter de sustitución), así que estos casos se enviaron con escapes JSON (`Ñ`); el cuerpo que recibe el servidor es UTF-8 correcto.

| Petición                                                   | Respuesta                                                                  |
| ---------------------------------------------------------- | -------------------------------------------------------------------------- |
| `POST` «Ñoquis», «Árabe», «Normal», «halal», «Vegetariana» | `201` cada una                                                             |
| `POST` «Vegetaríana» (otra tilde)                          | `201` (las tildes distinguen)                                              |
| `POST` «VEGETARÍANA» y «ñoquis»                            | `409` (las mayúsculas no distinguen, tampoco las de una letra con tilde)   |
| `POST` «Cafe» + tilde combinante (NFD)                     | `201`, guardado como «Café» (NFC)                                          |
| `POST` «Café» (NFC)                                        | `409` (el mismo nombre)                                                    |
| `GET`                                                      | «Árabe», «Café», «halal», «Normal», «Ñoquis», «Vegetariana», «Vegetaríana» |

## Limpieza

- Se vaciaron las tablas de `calendarschool` salvo `_prisma_migrations` y `municipalities` (los datos de las pruebas eran todos míos); los recuentos coinciden con la línea base (`_prisma_migrations` 26 y `municipalities` 542, el resto a 0) y `calendarschool_test` no cambió.
- Backend parado y puerto 3000 libre (comprobado con `netstat`).
