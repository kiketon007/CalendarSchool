-- US-CONFIG-MEALS_e: tipo de comida predeterminado de cada colegio. El formulario del alumno lo propone al
-- elegir comedor y pasar lista lo ofrece al añadir a un alumno sin comedor.
--
-- Escrita a mano porque Prisma no expresa los índices únicos parciales: como mucho un tipo por colegio es el
-- predeterminado. Los tipos que ya existen quedan sin marcar (`false`), así que ningún colegio tiene
-- predeterminado hasta que su administrador lo elija.

ALTER TABLE "meal_types" ADD COLUMN "is_default" BOOLEAN NOT NULL DEFAULT false;

-- Un colegio, un predeterminado como mucho: lo garantiza la base de datos, también ante dos cambios simultáneos.
CREATE UNIQUE INDEX "meal_types_school_default_key" ON "meal_types"("school_id") WHERE "is_default";
