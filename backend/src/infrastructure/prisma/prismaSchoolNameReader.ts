import type { SchoolNameReader } from '../../domain/school/schoolNameReader.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';

/** Nombre de un colegio, leído por clave primaria. */
export class PrismaSchoolNameReader implements SchoolNameReader {
  constructor(private readonly prisma: PrismaClient) {}

  async nameOf(schoolId: string): Promise<string | null> {
    const school = await translateDatabaseErrors(() =>
      this.prisma.school.findUnique({ where: { id: schoolId }, select: { name: true } }),
    );
    return school?.name ?? null;
  }
}
