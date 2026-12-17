-- AlterTable
ALTER TABLE "users" ADD COLUMN     "default_class_id" UUID;

-- CreateIndex
CREATE INDEX "users_default_class_id_idx" ON "users"("default_class_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_default_class_id_fkey" FOREIGN KEY ("default_class_id") REFERENCES "classes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
