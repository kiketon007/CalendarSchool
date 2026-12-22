-- US-CONFIG-MEALS_c: el tipo de comida de un alumno deja de ser un texto libre ("food_type") y pasa a ser una
-- referencia al catálogo de tipos de comida de su colegio ("meal_type_id").
--
-- Escrita a mano: Prisma no mueve datos. Prisma aplica el fichero entero en una transacción: si algún paso
-- falla, la migración se cancela y la tabla queda como estaba. Los mensajes de error no llevan textos de
-- alumnos (son datos sensibles).

-- 1. La columna nueva, con su índice y su clave ajena. `RESTRICT`: un tipo en uso no se puede borrar.
ALTER TABLE "students" ADD COLUMN "meal_type_id" UUID;

-- CreateIndex
CREATE INDEX "students_meal_type_id_idx" ON "students"("meal_type_id");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_meal_type_id_fkey" FOREIGN KEY ("meal_type_id") REFERENCES "meal_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 2. El alumno cuyo texto coincide con un tipo de su mismo colegio queda enlazado a él. La comparación es la
--    de los duplicados del catálogo (`normalized_name`): sin distinguir mayúsculas ni espacios sobrantes
--    (cada tramo de espacios cuenta como uno y se recortan los extremos); las tildes distinguen. Se aplica
--    también a los alumnos sin comedor que conservan su tipo.
UPDATE "students" AS student
SET "meal_type_id" = meal_type."id"
FROM "meal_types" AS meal_type
WHERE meal_type."school_id" = student."school_id"
  AND student."food_type" IS NOT NULL
  AND meal_type."normalized_name" = lower(btrim(regexp_replace(normalize(student."food_type", NFC), '\s+', ' ', 'g')));

-- 3. Los textos que no coinciden con ningún tipo no se pierden ni se convierten en un nombre del catálogo (es
--    un dato sensible): se añaden al final de las observaciones. Si con ello alguna observación superase los
--    5000 caracteres que admite la aplicación, el alumno no podría guardarse después: se detiene la migración
--    indicando cuántos son, sin ningún texto, para resolverlo a mano antes de desplegar.
DO $$
DECLARE
  too_long INTEGER;
BEGIN
  SELECT count(*) INTO too_long
  FROM "students"
  WHERE "meal_type_id" IS NULL
    AND "food_type" ~ '\S'
    AND char_length(coalesce(nullif("observations", '') || E'\n', '') || 'Tipo de comida anterior: ' || "food_type") > 5000;

  IF too_long > 0 THEN
    RAISE EXCEPTION 'Hay % alumnos cuyas observaciones superarían los 5000 caracteres al conservar su tipo de comida anterior', too_long;
  END IF;
END $$;

-- 4. Se añade el texto al final de las observaciones, en una línea nueva si ya había observaciones.
UPDATE "students"
SET "observations" = coalesce(nullif("observations", '') || E'\n', '') || 'Tipo de comida anterior: ' || "food_type"
WHERE "meal_type_id" IS NULL
  AND "food_type" ~ '\S';

-- 5. Ya no hace falta el texto libre.
ALTER TABLE "students" DROP COLUMN "food_type";
