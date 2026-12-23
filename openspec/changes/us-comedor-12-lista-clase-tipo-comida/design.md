## Context

La lista de alumnos de una clase en un día del informe (US-COMEDOR-6) se sirve en `GET …/report/classes/{classId}/days/{date}/students`. El camino del dato es este:
- `PrismaDiningClassListRepository` lee las asistencias `attended` de la lista con la ficha actual de cada alumno, incluidos `mealType { name }` y `scholarship`.
- `sortClassListStudents` (dominio, puro) las ordena y da `foodType: string | null` y `scholarship`.
- El frontend lo pinta en `DiningClassStudents` (un `<li>` por alumno, con el tipo como texto y las insignias «Beca» y «Añadido»).
- `diningClassListExport` lo exporta en una tabla con las columnas Alumno, Tipo de comida, Observaciones y Marcas.

Pasar lista ya hizo este mismo cambio en US-COMEDOR-9: `mealType` como `StudentMealType`, `MealTypeChip` y sin beca. El informe del día (US-COMEDOR-11) ya pinta el chip en su documento con `SUBJECT_COLOR_STYLES` en línea y `print-color-adjust: exact`.

## Goals / Non-Goals

**Goals:**
- Que la lista desplegada y su documento muestren el tipo de comida sobre su color y no muestren la beca.
- Que el contrato use la misma forma del tipo que pasar lista y que el recuento por tipo.
- No duplicar el HTML del chip entre documentos.

**Non-Goals:**
- Cambiar el orden, las observaciones, «Añadido» o «Alumno borrado».
- Cambiar pasar lista, el recuento por tipo o la cuadrícula del mes (US-COMEDOR-13).
- Migraciones, índices, permisos, eventos o códigos de error nuevos.

## Decisions

- **Sustituir en el contrato, no añadir.**
  - En `DiningClassListStudent`, `foodType` pasa a ser `mealType` (`$ref` a `StudentMealType`, nulable y requerido) y se quita `scholarship`, también de `required`.
  - El único consumidor es el frontend, que se despliega en el mismo job.
  - *Descartado:* mantener `foodType` junto a `mealType` durante una transición. Dejaría un campo duplicado sin consumidor, contra el precedente de US-COMEDOR-9.
  - *Riesgo asumido:* una pestaña abierta con el bundle anterior verá «Reintentar» al desplegar una clase hasta recargar, porque su guarda exige `foodType`.
- **Capas:**
  - *Dominio:*
    - `ClassListStudentRecord` y `DiningClassListStudent` cambian `foodType: string | null` por `mealType: StudentMealType | null`, el tipo de dominio que ya usa la asistencia (US-COMEDOR-9), y pierden `scholarship`.
    - Con la ficha borrada, `mealType` es `null`.
    - El orden no cambia.
  - *Infraestructura:* el `select` de `PrismaDiningClassListRepository` pasa a `mealType: { select: { id, name, color } }`, sin `scholarship`, y mapea igual que el repositorio de asistencia.
  - *Aplicación:* `GetDiningClassList` no cambia salvo los tipos.
  - *Presentación (API):* el router serializa el resultado tal cual. El log de la petición sigue sin datos de alumnos.
  - *Frontend:*
    - `diningReportsService` valida `mealType` con `isStudentMealType`, que ya existe, y deja de exigir `foodType` y `scholarship`.
    - `StudentItem` pinta `<MealTypeChip>` donde estaba el texto, solo si no es `null`, y deja solo la insignia «Añadido».
  - *Exportación:*
    - Se extrae de `diningReportExport.ts` un helper `mealTypeChipHtml(mealType)` (por ejemplo, `utils/mealTypeChipHtml.ts`) con el CSS `.meal-type`. Devuelve el `<span>` escapado con el fondo, el texto y el borde de `SUBJECT_COLOR_STYLES`.
    - `HTML_STYLES` lleva la regla `.meal-type`, y las dos exportaciones lo usan.
    - En la lista de una clase, la celda «Tipo de comida» lleva el chip o queda vacía. «Marcas» solo lleva «Añadido».
- **Se quita la clave `dining.report.classList.scholarship`** de `es.json` y `en.json`. Se comprueba con `grep` que nadie más la usa.
- **Rendimiento y seguridad:**
  - La consulta es la misma, con dos columnas de `meal_types` más por la relación que ya se leía y una de `students` menos.
  - Sigue siendo solo `ADMIN`, con el colegio de la identidad, `no-store` y sin datos de alumnos en el log.
  - Deja de salir del servidor un dato personal (la beca) que la pantalla no necesita.

## Risks / Trade-offs

- [Pestaña abierta con el bundle anterior] → La lista de una clase da «Reintentar» hasta recargar. El resto del informe no se ve afectado.
- [Un nombre largo en el chip a 360 px] → `MealTypeChip` ya parte el texto (`text-break`). El E2E comprueba que no hay desplazamiento horizontal.
- [El chip del documento y el de pantalla divergen] → Los dos salen de `SUBJECT_COLOR_STYLES`. Un test de la exportación comprueba el color en línea.
