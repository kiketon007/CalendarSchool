# Paso 12: producción (us-comedor-20-exportar-drive)

Fecha: 2026-12-26. PR #242 integrada en `main` (`1f442b4`).

## 12.1 Despliegue

La ejecución de CI del `push` a `main` (`1f442b4`) terminó en verde, con el despliegue incluido:

| Trabajo                 | Resultado                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Lint, tests y build     | correcto                                                                                                               |
| E2E con Cypress         | correcto (la suite completa, también `scheduleConfirmation.cy.ts`)                                                     |
| Desplegar en producción | correcto: build, migraciones (ninguna nueva), CDK, publicación del frontend, invalidación de `index.html` y smoke test |

Comprobaciones directas: `GET /api/health` → `200` y `POST …/google-drive-export` sin sesión → `401`, así que la ruta nueva está desplegada.

## 12.2 Exportación real

Antes de probar, la persona usuaria habilitó la API de Google Sheets en el proyecto de Google Cloud (era el único paso manual; no hubo que reconectar la cuenta ni tocar parámetros de SSM, porque el permiso `drive.file` no cambia).

Con la cuenta del colegio ya conectada en producción:

| Paso                                                              | Resultado                                                                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| «Exportar a Google Drive» en la pestaña «Día» de un día con lista | Aviso «Informe del … exportado a Google Drive» con «Abrir la hoja»; la hoja se crea en la carpeta del colegio |
| Contenido de la hoja                                              | Correcto: fecha, clases, tipos de comida y totales coinciden con el informe de la pantalla                    |
| Exportar otro día                                                 | Se abre la misma hoja con el contenido del día nuevo                                                          |

## 12.3 Observaciones

- No hubo incidencias en el despliegue ni en la primera exportación.
- La persona usuaria no vio ningún mensaje de error por plazo agotado; los tiempos de la exportación en producción no se han medido (con la cuenta real en local, la primera exportación, que crea la hoja, tardó unos 4,5 s y las siguientes unos 3 s).
- Los datos del informe de producción no se han copiado a este informe: solo consta que coinciden.
