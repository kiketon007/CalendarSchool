-- US-COMEDOR-3: cada lista guarda el nombre de la clase y del curso del día en que se crea, para que el informe
-- los muestre aunque después se renombre la clase o se borre su curso. Escrita a mano: las columnas son
-- `NOT NULL` y las listas que ya existen se rellenan antes de exigirlo.

-- AlterTable
ALTER TABLE "dining_attendance_lists" ADD COLUMN "class_name" VARCHAR(10),
ADD COLUMN "course_name" VARCHAR(100);

-- Las listas existentes toman el nombre actual de su clase y de su curso.
UPDATE "dining_attendance_lists" AS l
SET "class_name" = c."name",
    "course_name" = co."name"
FROM "classes" AS c
JOIN "courses" AS co ON co."id" = c."course_id"
WHERE c."id" = l."class_id";

-- Las de una clase que ya no existe (la lista conserva su `class_id` sin clave ajena) se marcan como borradas;
-- `class_name` solo admite 10 caracteres.
UPDATE "dining_attendance_lists"
SET "class_name" = '(borrada)',
    "course_name" = '(clase borrada)'
WHERE "class_name" IS NULL;

ALTER TABLE "dining_attendance_lists" ALTER COLUMN "class_name" SET NOT NULL,
ALTER COLUMN "course_name" SET NOT NULL;
