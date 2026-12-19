# Paso 9: comprobación en producción (us-users-modal)

- Fecha: 2026-12-19
- Cambio: us-users-modal
- Agente: Claude Sonnet 5.5 / Opus 5.5

## Despliegue

- PR #210 integrada en `main` (merge `7fb55e8`, commit del cambio `80bb88a`).
- CI de `main` (run 50464207816): «Lint, tests y build», «E2E con Cypress» y «Desplegar en producción» en verde, con el smoke test incluido. No hay migraciones (solo frontend).

## Comprobaciones HTTP (`https://app.calendarschools.es`)

| Comprobación                           | Resultado                                         |
| -------------------------------------- | ------------------------------------------------- |
| `GET /api/health`                      | `200`                                             |
| `GET /usuarios`                        | `200`, con `Content-Security-Policy`              |
| `PUT /api/users/{id}/role` sin token   | `401`                                             |
| Bundle `assets/index-QPtxhOIj.js`      | contiene `users.edit`, `edit-user-role` y `classSaved` |

## Comprobación manual (persona usuaria, navegador real, rol `ADMIN`)

- Editó un usuario desde el modal «Editar» de `/usuarios` (rol, clase por defecto y restablecimiento de contraseña).
- Resultado comunicado por la persona usuaria: «La prueba en el navegador real ha ido bien».

## Incidencias

- El `curl` de Git Bash falló al principio con el código 35 (comprobación de revocación del certificado de Schannel en Windows); con `--ssl-no-revoke` las comprobaciones pasaron. No hubo fallo del entorno.

## Resultado

- Paso 9: PASS
