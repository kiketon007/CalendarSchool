## Context

`/comedor` (`frontend/src/pages/DiningPage.tsx`) pinta para el `ADMIN` un `ListSection` «Calendario vigente» con un bloque `d-flex flex-wrap justify-content-between`: a la izquierda el nombre con la insignia «Vigente», el periodo y el precio de hoy; a la derecha un único `Link` «Ver calendario» (`btn btn-primary`, `aria-label` de `dining.list.viewNamed`). El informe (US-COMEDOR-3) vive en `/comedor/calendarios/:id/informe` bajo `RequireRole role="ADMIN"` y hoy solo se enlaza desde la cabecera de `DiningCalendarPage` (`btn btn-outline-primary btn-sm`, texto `dining.report.link`, sin `aria-label`).

El cambio es solo de presentación en el frontend: no hay capas DDD del backend implicadas, ni contrato, ni modelo de datos, ni impacto en rendimiento o seguridad (la autorización del informe ya la deciden `RequireRole` y la API con su `403`; el aislamiento por colegio no cambia porque el `id` sale de la lista del propio colegio).

## Goals / Non-Goals

**Goals:**
- Llegar al informe del calendario vigente desde `/comedor` con un solo clic.
- Que los dos botones del bloque tengan al menos 44 px de alto y se reordenen bien a 360 px.
- Un nombre accesible que diga a qué calendario se refiere el enlace.

**Non-Goals:**
- Tocar los archivados de `/comedor`, el enlace de `DiningCalendarPage` o «Ver calendario» más allá de su altura.
- Hacer genérica la altura táctil para otras pantallas.

## Decisions

### 1. Un `Link` con clases de botón, no `Button as={Link}`

Se sigue el patrón del resto de la página (`<Link className="btn …">`), porque `Button as={Link}` no tipa (ver `frontend/CLAUDE.md`, cursos). Es navegación, así que debe ser un enlace (`<a href>`) que se activa con Intro, no un botón.

### 2. Estilo `btn-outline-primary` para «Recuentos y coste»

«Ver calendario» sigue siendo la acción principal (`btn-primary`); «Recuentos y coste» es secundaria y usa `btn-outline-primary`, igual que en `DiningCalendarPage`. La forma de botón (borde) más el texto y el icono cumplen «no depende del color». El contraste AA de `btn-outline-primary` ya lo cubre el tema (`theme.test.ts`). Alternativa descartada: un enlace de texto subrayado, que junto a un botón primario no se lee como una acción del mismo nivel.

### 3. Icono `ChartColumnIcon` en línea

Se añade `components/icons/ChartColumnIcon.tsx` con los trazos de Lucide `chart-column`, siguiendo `CalendarDaysIcon` (SVG en línea, `aria-hidden`, `focusable="false"`, `IconProps`, licencia ISC ya incluida). Se pinta a 16 px dentro del enlace con `d-inline-flex align-items-center gap-2`, como «Generar horarios» en `ScheduleGenerationPanel`. Alternativas descartadas: `lucide-react` (el proyecto no la usa: iconos en línea sin dependencias) y reutilizar `UtensilsIcon` (ya significa «Comedor» en la barra lateral; un gráfico dice «recuentos»).

### 4. La altura de 44 px con una clase propia del comedor

Se añade `.cs-dining-action { min-height: 2.75rem; }` en `styles/_dining.scss`, junto a `.cs-attendance-row`, que ya usa ese valor. Los dos enlaces llevan además `d-inline-flex align-items-center justify-content-center` para que el texto quede centrado al crecer la altura. Alternativas descartadas: `btn-lg` (cambia también la letra y el relleno y no garantiza 44 px exactos) y una utilidad global (fuera de alcance: ninguna otra pantalla la pide). El aumento del CSS compilado es despreciable frente al límite de 33,75 kB en gzip.

### 5. Agrupación de los botones

Los dos enlaces van en un `div className="d-flex flex-wrap gap-2"` que sustituye al enlace suelto como segundo hijo del bloque. El bloque ya es `flex-wrap`, así que a 360 px el grupo pasa debajo de los datos y, si los dos botones no caben en una línea, el segundo baja. Orden: «Ver calendario» primero (la acción principal, la que ya estaba) y «Recuentos y coste» después, que es también el orden de tabulación.

### 6. i18n: reutilizar el texto y añadir el nombre accesible

El texto visible reutiliza `dining.report.link`. El `aria-label` usa la clave nueva `dining.report.linkNamed` («Recuentos y coste de {{name}}» / «Counts and cost of {{name}}»), como el par `dining.list.view` y `dining.list.viewNamed`; contiene el texto visible (WCAG 2.5.3, nombre en la etiqueta). El nombre del calendario se pasa tal cual: React escapa el atributo, pero la interpolación de i18next también lo haría, así que se usa `interpolation: { escapeValue: false }` como en los avisos de la página para no mostrar entidades.

### 7. Pruebas

- Unitarias en `pages/DiningPage.test.tsx` (TDD, antes del código): el enlace con su `href` y su nombre accesible en el vigente, su ausencia en el archivado, sin vigente y para un `MEMBER`, y `axe` sin violaciones (`testSupport/wcag.ts`). El icono no tiene nombre accesible.
- La redirección del `MEMBER` a `/onboarding` al abrir el informe a mano ya la cubren los tests de `RequireRole` y el E2E de US-COMEDOR-3; se comprueba que siguen pasando, sin duplicarlos.
- E2E en `cypress/e2e/diningReports.cy.ts`: desde `/comedor`, pulsar «Recuentos y coste» lleva al informe del vigente; a 360 px los dos botones miden al menos 44 px (`getBoundingClientRect().height`) y la página no se desplaza en horizontal. jsdom no calcula estilos, así que la altura solo se mide aquí.

## Risks / Trade-offs

- [Un nombre de calendario largo hace crecer el bloque] → los botones no llevan el nombre (solo el `aria-label`), y el nombre ya usa `text-break`.
- [«Ver calendario» cambia de altura en `/comedor` y deja de coincidir con el botón homólogo de los archivados (`btn-sm`)] → es el alcance acordado: la historia solo pide los dos botones del vigente; se documenta en «Impacto en lo existente» de la historia.
- [`aria-label` distinto del texto visible] → contiene el texto visible al principio, de modo que el control por voz («pulsa Recuentos y coste») sigue funcionando.
