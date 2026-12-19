## Context

Los cinco listados afectados ya tienen un enlace o un botón de edición por fila y pintan el nombre como texto:

| Página | Fichero | Nombre hoy | Acción de edición hoy | Quién edita |
|---|---|---|---|---|
| `/cursos` | `pages/CoursesPage.tsx` | `th scope="row"` (tabla) y `h3` (tarjeta) | `editLink(row)` → `/cursos/:id/editar` | los dos roles |
| `/profesores` | `pages/ProfessorsPage.tsx` | `th scope="row"` y `h3`, con columna y `dt`/`dd` «Cargo» | enlace → `/profesores/:id/editar` | los dos roles |
| `/alumnos` | `pages/StudentsPage.tsx` | `th scope="row"` y `h3` | enlace con `state={{ listSearch: location.search }}` | los dos roles |
| `/asignaturas` | `pages/SubjectsPage.tsx` (`SubjectItem`) | `h3` que nombra el `article`, junto a `SubjectColorSwatch` y el código | enlace solo si `canEdit` (`isAdmin`) | solo `ADMIN` |
| `/reglas` | `pages/ConstraintsPage.tsx` | curso en `th scope="row"`; en móvil, `dd` «Curso» (el `h3` es la asignatura) | `describe(rule).link`: `ruleLink(rule)`, «Editar»/«Ver» según `isAdmin` | `ADMIN` edita, `MEMBER` consulta |

Ningún permiso cambia: la ruta de edición de cursos, profesores y alumnos no tiene `RequireRole` y el backend no exige rol; las asignaturas solo las modifica el `ADMIN`. El tema usa Bootstrap 5.3 sin anular `$link-decoration`, así que un `<a>` se subraya por defecto, también dentro de `th` y de `h3`.

Solo cambia el frontend: no hay cambios de API, contrato, modelo de datos, rendimiento del motor ni infraestructura. El aislamiento por colegio y la autenticación no se tocan: el enlace solo navega a pantallas que ya validan la sesión y piden sus datos.

## Goals / Non-Goals

**Goals:**
- El nombre (o el curso, en `/reglas`) lleva a la misma pantalla que la acción de edición de su fila, con el mismo estado de navegación.
- Accesible: es un enlace nativo, con nombre accesible que contiene el texto visible (WCAG 2.5.3), subrayado (WCAG 1.4.1), y conserva la cabecera de fila y el encabezado.
- Quitar «Cargo» del listado de profesores.

**Non-Goals:**
- Quitar «Editar»/«Ver», hacer clicable la fila entera o tocar otros listados.
- Cambiar permisos, la API o el modelo (el cargo sigue en la API y en el formulario).

## Decisions

### D1. `<Link>` de React Router sin componente nuevo

Cada página pinta `<Link to={…}>{nombre}</Link>` dentro de su `th` o `h3`, sin clases de botón. Donde la página ya calcula el destino o el estado (`editLink` en cursos, el `state` de alumnos, `ruleLink` en reglas), el enlace del nombre reutiliza **ese mismo cálculo** para que los dos enlaces no puedan divergir: se extrae el destino a una variable o función local (por ejemplo `editPath(row)`) que usan el botón y el nombre.

*Alternativa descartada:* un componente `RowNameLink`. No ahorra lógica (el destino y el estado son distintos en cada página), añade una capa que hay que testear y documentar, y el estilo ya lo da Bootstrap. Si una sexta página repite el patrón con lógica común, se extrae entonces.

### D2. Estilo: el subrayado por defecto de Bootstrap

No se añade CSS. El subrayado cumple «distinguible sin depender solo del color» y el foco visible lo da el tema (`:focus-visible`). Un test unitario de cada página comprueba que el nombre es un `link` con su `href`; el subrayado lo comprueba un E2E por `getComputedStyle(...).textDecorationLine` en una página, porque jsdom no aplica la hoja de estilos de Bootstrap.

*Alternativa descartada:* una clase propia (`cs-name-link`) con subrayado explícito. Sería redundante mientras el tema no anule `$link-decoration`; si algún día lo anula, el E2E lo detecta.

### D3. Nombre accesible

- Cursos, profesores, alumnos y asignaturas: el contenido del enlace **es** el nombre, sin `aria-label`. Así el nombre accesible coincide con el visible y los lectores anuncian «1º Primaria, enlace». Convive con «Editar 1º Primaria», que tiene otro nombre accesible y el mismo destino; WCAG 2.4.4 lo admite y los E2E actuales, que buscan `a[aria-label="Editar …"]`, no se ven afectados.
- `/reglas`: varias reglas del mismo curso darían varios enlaces «1º Primaria» con destinos distintos, ambiguos fuera de contexto. El enlace lleva `aria-label` «{curso}: editar {regla} de {asignatura}» (`ADMIN`) o «{curso}: ver {regla} de {asignatura}» (`MEMBER`), que **empieza por el texto visible** (WCAG 2.5.3). Dos claves nuevas de i18n, `constraints.courseEditAria` y `constraints.courseViewAria`, en `es.json` y `en.json`, con los mismos `names` (`rule`, `subject`, `course`) que ya usa `describe(rule)`.

*Alternativa descartada para `/reglas`:* `aria-describedby` hacia la celda de la regla. Depende de identificadores por fila y de cómo cada lector lea las descripciones; el `aria-label` es más predecible y sigue el patrón de «Editar».

### D4. Asignaturas: enlace solo para el `ADMIN`

`SubjectItem` ya recibe `canEdit`. Con `canEdit` el `h3` contiene el `<Link>`; sin él, el texto como hoy. La muestra de color y el código siguen siendo hermanos del `h3`, fuera del enlace. El `h3` conserva su `id`, que nombra el `article`.

### D5. Alumnos: el mismo estado de navegación

El enlace del nombre lleva `state={{ listSearch: location.search }}`, igual que «Editar», para que `EditStudentPage` vuelva con los filtros y la página. El `href` solo tiene el `id`; el nombre del alumno no entra en la URL ni en ningún log (el frontend no registra navegación).

### D6. Reglas: curso en la tabla y en el `dd` de móvil

En la tabla, el `th scope="row"` con el curso contiene el enlace. En la lista de móvil, el `h3` es la asignatura y no cambia; el enlace va en el `dd` del curso. Mientras la sesión no está autenticada, `describe(rule).link` ya devuelve `false`; el curso se pinta como texto en ese caso, por la misma regla («no pintar nada que dependa del rol»).

### D7. Profesores: quitar «Cargo» del listado

Se quitan la columna (`th` y `td`) y el par `dt`/`dd` de la tarjeta, y el campo `position` de `ProfessorRow`. `professors.fields.position` y `professors.positions.none` solo los usa el listado (el formulario usa sus propias claves y `professors.positions.DIRECTOR`/`JEFE_ESTUDIOS`): se borran de `es.json` y `en.json`, tras comprobarlo con una búsqueda en `src/`. Los E2E que comprobaban el cargo en la fila (`professors.cy.ts`) lo comprueban en el formulario de edición.

## Risks / Trade-offs

- [Selectores de E2E o de tests unitarios por texto que ahora encuentran también el enlace del nombre, por ejemplo `cy.contains('1º Primaria').click()`] → se revisan los tests de las cinco páginas; los que buscan por `aria-label` no cambian.
- [Dos enlaces al mismo destino por fila: más paradas de Tab] → es lo que piden las historias; las acciones existentes se mantienen por decisión expresa (fuera de alcance quitarlas).
- [El nombre de una fila de tabla es más largo que la celda] → el `th` ya lleva `text-break` en profesores, alumnos y reglas; en cursos se añade si el E2E de 360 px o 1280 px detecta desbordamiento (hoy los nombres de curso son cortos y el `th` no lo lleva).
- [`aria-label` de `/reglas` largo] → es el mismo largo que el de «Editar», que ya existe.

## Migration Plan

Despliegue normal del frontend, sin migraciones. Para revertir basta con revertir el commit; ningún dato depende del cambio.

## Open Questions

Ninguna.
