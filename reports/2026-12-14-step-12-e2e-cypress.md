# Paso 12: E2E con Cypress (us-comedor-calendario)

Fecha: 2026-12-14. `npm run test:e2e` (compila, migra la base `calendarschool_test`, arranca el backend en `:3001` y `vite preview` en `:4173`).

## `diningCalendar.cy.ts` (5 tests, todos en verde)

1. Crea el calendario con el periodo y el nombre propuestos (calculados con la misma regla que la interfaz), marca un rango (Navidad) y un día suelto, guarda, recarga y comprueba que persisten, desmarca un día, cambia el precio (aviso «Se aplicará desde el…» y un tramo más) y adelanta el inicio (el número de tramos no cambia).
2. Con un calendario vigente, crear otro responde con el aviso de archivar antes, con enlace a `/comedor`.
3. Archiva (el foco inicial del diálogo está en «Cancelar»), lo ve entre los archivados en solo lectura (sin botones ni campos), comprueba que el nombre del archivado no se puede repetir y crea el siguiente.
4. Un `MEMBER` ve el texto de solo administradores en `/comedor` sin ninguna petición a `/api/dining/calendars` y `/comedor/calendarios/nuevo` lo lleva a `/onboarding`.
5. A 360 px la cuadrícula no se desplaza en horizontal y un día se puede pulsar.

## Suite completa

33 specs: tras actualizar `onboarding.cy.ts` (8 tarjetas más «Usuarios» para el administrador, 9 enlaces a 360 px) y `shell.cy.ts` (9 enlaces de «Espacio de trabajo»), todas en verde (la primera pasada falló solo en esos dos, por contar enlaces; se volvieron a ejecutar y pasan).

## Base de datos de test

La limpieza del E2E ocurre al empezar (nunca al terminar) y deja solo `_prisma_migrations` y `municipalities`; no hay nada que restaurar. Los tests usan datos únicos por ejecución.
