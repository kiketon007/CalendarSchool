# Paso 13 · Comprobación en producción · US-COMEDOR-12

Fecha: 2026-12-23 · PR #229 integrada en `main` (`0d33fe1`).

## Despliegue

- Run de CI de `main` (51288629972): **success**, con los tres jobs en verde: «Lint, tests y build», «E2E con Cypress» y «Desplegar en producción».
- Smoke test del despliegue: 4 comprobaciones OK (`GET /`, `POST /api/auth/login`, `GET <execute-api>/api/health` sin `X-Origin-Verify` y `GET /api/health`).

## Bundle de producción

El `index.html` servido referencia `/assets/index-fHb3vgz8.js`, un bundle nuevo (el de US-COMEDOR-11 era `index-BwH3qSIy.js`), y conserva «Por tipo de comida» y «Ningún asistente este día». La consulta se hizo con `curl --ssl-no-revoke` porque el cliente de Windows falló con `CRYPT_E_NO_REVOCATION_CHECK`; el certificado sí se validó.

«Beca» sigue en el bundle por la ficha del alumno, así que no sirve para comprobar el cambio.

## Comprobación visual

Confirmado por la persona usuaria (2026-12-23), con un navegador real: la lista desplegada de una clase en «Día» muestra el tipo de comida sobre su color y ninguna beca.
