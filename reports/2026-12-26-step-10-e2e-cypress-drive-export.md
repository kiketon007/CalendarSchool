# Paso 10: E2E con Cypress (us-comedor-20-exportar-drive)

Fecha: 2026-12-26. Rama: `feature/us-comedor-20-exportar-drive`.

## Tests nuevos

Tres tests en `frontend/cypress/e2e/diningReports.cy.ts` («export to Google Drive (US-COMEDOR-20)»), con la pasarela falsa del backend:

| Test                                   | Qué recorre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Botón sin conexión y exportar dos días | «Exportar a Google Drive» deshabilitado junto a «Exportar a HTML» con «Conecta Google Drive en Configuración para exportar» y el enlace a `/configuracion`; conectar en «Configuración»; volver al informe; la ayuda ligada por `aria-describedby`; exportar (`200`, `rowCount` 2, `createdSpreadsheet: true`) y ver el `role="status"` con «Abrir la hoja» (`target="_blank"`, `rel="noopener noreferrer"`); cambiar de día, ver que el aviso desaparece, exportar otro día (`createdSpreadsheet: false`) y comprobar que el enlace es el mismo |
| «Mes» y día sin comedor                | «Exportar a Google Drive» no existe en «Mes»; un sábado lo deja deshabilitado                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 360 px                                 | Los dos botones miden al menos 44 px y la página no se desplaza en horizontal con el resultado a la vista                                                                                                                                                                                                                                                                                                                                                                                                                                        |

El E2E no usa `axe` en ningún spec del proyecto: las violaciones de `axe` de la pestaña «Día» (con el botón, el aviso de conexión, el resultado y el error) las comprueban los tests de `DriveExportAction` y de `DiningReportPage` (jsdom).

## Resultados

| Ejecución                                  | Resultado                                                                                                                                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `diningReports.cy.ts` en modo headless     | 29 tests, 29 en verde (34 s)                                                                                                                                                                                        |
| `npm run test:e2e` completo                | 37 specs, 485 tests: 484 en verde y 1 fallo en `scheduleConfirmation.cy.ts` («discards a draft, which disappears while the official stays»: esperaba `/horarios/oficial` y seguía en `/horarios/borrador` tras 4 s) |
| `scheduleConfirmation.cy.ts` repetido solo | 5 tests, 5 en verde (28 s)                                                                                                                                                                                          |

El fallo es de otra funcionalidad (la confirmación de horarios no toca nada de este cambio) y no se reproduce al repetir el spec: es una espera de 4 s que se agotó con la máquina cargada (la suite entera tarda unos 10 minutos). No se ha modificado nada para taparlo.
