## Context

El panel de asistencia (US-COMEDOR-2) devuelve hoy, por alumno, `scholarship` (cierto solo con comedor y beca), y la pantalla pinta la fila con fondo de beca y la insignia «Beca». Desde US-CONFIG-MEALS_c el alumno tiene `students.meal_type_id` (clave ajena `RESTRICT` a `meal_types`, que tiene `name` y `color` único por colegio) y la ficha devuelve `mealType {id, name, color}` (esquema `StudentMealType`). `PrismaDiningAttendanceRepository.getPanel` ya lee a los alumnos con dos `findMany` (los de la clase y los que tienen fila en la lista aunque hoy estén en otra), y la página fabrica en el navegador la fila de un alumno añadido a mano a partir de `addableStudents`.

## Goals / Non-Goals

**Goals:**
- El panel devuelve el tipo de comida de cada alumno de `students` y de `addableStudents`, y no la beca.
- La fila muestra un chip con el nombre del tipo sobre su color, accesible y sin depender del color.
- Ni una consulta más ni un cambio de modelo.

**Non-Goals:**
- La lista de alumnos del informe (US-COMEDOR-6) y su exportación; los recuentos por tipo (US-COMEDOR-11 a 13).
- Cambios en el guardado (`PUT`), en el estado del día o en los eventos de log.

## Decisions

1. **El tipo viaja en el panel con la forma de la ficha (`StudentMealType`).** `AttendanceStudent` y `AddableStudent` (dominio, `domain/dining/diningAttendance.ts`) ganan `mealType: StudentMealType | null`, reutilizando el tipo de `domain/student/student.ts`; en el contrato, `DiningAttendanceStudent` y `DiningAddableStudent` referencian `#/components/schemas/StudentMealType` (anulable). *Alternativa descartada:* solo `mealTypeId` y que la pantalla pida `GET /api/meal-types` (una petición más y un fallo más que tratar; el color ya está en la fila del tipo).
2. **Se lee en el mismo `select` (infraestructura).** Las dos lecturas de alumnos de `getPanel` cambian `scholarship: true` por `mealType: { select: { id, name, color } }`: Prisma lo resuelve con la relación ya indexada (`students_meal_type_id_idx`), sin consultas nuevas por alumno. El tipo se mapea siempre que exista, **sin mirar `cafeteria`**: un añadido no tiene comedor por definición y el criterio 4 exige su chip, y el tipo se conserva sin comedor desde US-CONFIG-MEALS_c. El aislamiento por colegio no cambia: el tipo cuelga de un alumno ya filtrado por `schoolId`, y la clave ajena impide que apunte a un tipo inexistente (que sea del mismo colegio lo garantizó la escritura de la ficha).
3. **`scholarship` se quita de la respuesta ya (A1).** La historia lo pide y el único cliente es la SPA. *Alternativa descartada (A2):* mantenerlo una historia más para no romper una pestaña abierta durante el despliegue; el fallo se arregla recargando y mantener un campo muerto obligaría a otra historia solo para quitarlo.
4. **Chip en un componente propio (presentación).** `components/MealTypeChip.tsx` pinta un `span` con `id`, el nombre (`text-break`) y el fondo y el texto de `SUBJECT_COLOR_STYLES[color]` (contraste AA ya comprobado por el test de la paleta), más un borde del color para que se distinga del fondo blanco. La casilla del alumno lleva `aria-describedby` al `id` del chip (`attendance-<alumno>-meal-type`), de modo que el lector anuncia el nombre como etiqueta y el tipo como descripción. Lo podrá reutilizar US-COMEDOR-11 a 13. *Alternativa descartada:* reutilizar `Badge` de react-bootstrap con estilos en línea (sus variantes `bg` no cubren la paleta y el contraste ya está resuelto en `subjectColors`).
5. **El alumno añadido a mano toma el tipo de `addableStudents`.** La página copia `mealType` al construir la fila (`{ ...added, mealType: added.mealType, attended: true, added: true }`), así que el chip aparece antes de guardar y coincide con lo que devolverá el servidor.
6. **Estilos.** Se borra `.cs-attendance-row--scholarship` y la fila sigue con `flex-wrap` y `min-height: 2.75rem`; el chip lleva `max-width: 100%` y `text-break` para que un nombre de tipo largo (hasta 100 caracteres) no desborde a 360 px.

## Risks / Trade-offs

- [Una pestaña con el bundle anterior exige `scholarship` booleano y verá el panel como no disponible hasta recargar] → Ventana corta (S3 y Lambda en el mismo despliegue); se recarga y se resuelve. Se anota en el informe del paso 13.
- [El tipo es un dato posiblemente de salud] → Solo viaja en la respuesta (`no-store`, como todo `/api`), nunca en logs ni eventos; un test de integración busca el nombre del tipo en las líneas de `DINING_ATTENDANCE_*`.
- [Un tipo con color y nombre largos en una fila con «Añadido» y «Quitar»] → La fila ya envuelve (`flex-wrap`); el E2E mide 360 px con un nombre de tipo de 100 caracteres.

## Migration Plan

Sin migración de datos. Despliegue normal (CI → `deploy.yml`); rollback revirtiendo el merge, que solo vuelve a pedir la beca.

## Open Questions

Ninguna.
