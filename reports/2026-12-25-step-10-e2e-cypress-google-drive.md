# Paso 10: E2E con Cypress (us-config-drive-conexion-google)

Fecha: 2026-12-25. Rama: `feature/us-config-drive-conexion-google`.

## Spec nueva

`frontend/cypress/e2e/settings.cy.ts` gana el bloque «settings: Google Drive connection» (5 tests), con la pasarela falsa del backend (el script de E2E quita ahora de su entorno las tres variables de Google, para no usar nunca el cliente real):

- conectar, volver con la cuenta y la carpeta, cancelar la desconexión y desconectar tras confirmarla;
- cambiar la carpeta de una cuenta conectada;
- aviso de enlace caducado al repetir el retorno (`?googleDrive=expired`) y limpieza del parámetro;
- un `MEMBER` es llevado a `/onboarding` y la API no le responde;
- la sección a 360 px sin desplazamiento horizontal.

## Hallazgo

El primer intento falló en 4 tests: la pasarela falsa devuelve una URL `http://` del propio origen y `googleDriveService.authorize` solo admitía `https`, así que la sección mostraba «No se ha podido iniciar la conexión». Los tests unitarios no podían verlo. Corregido tras actualizar spec, diseño y `tasks.md` (§7): se admite `https` o el propio origen, y se rechaza `javascript:` y cualquier `http` ajeno (con su test).

## Resultados

| Ejecución | Resultado |
| --- | --- |
| `settings.cy.ts` | 19 de 19 |
| `npm run test:e2e` completo | 37 specs, 482 tests: 481 en verde y 1 fallo en `scheduleConfirmation.cy.ts` («discards a draft, which disappears while the official stays»: esperaba `/horarios/oficial` y estaba en `/horarios/borrador`) |
| `scheduleConfirmation.cy.ts` sola, dos veces | 5 de 5 las dos veces |

El fallo es del flujo de confirmación de horarios, sin relación con este cambio, y no se repite en aislado: se anota como intermitente al correr toda la suite (9 min 42 s).
