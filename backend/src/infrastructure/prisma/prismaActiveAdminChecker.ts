import type { ActiveAdminChecker } from '../../application/googleDrive/completeGoogleDriveAuthorization.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';

/** ¿Sigue siendo ese usuario administrador activo de ese colegio? Se lee con el estado actual. */
export class PrismaActiveAdminChecker implements ActiveAdminChecker {
  constructor(private readonly prisma: PrismaClient) {}

  async isActiveAdmin(schoolId: string, userId: string): Promise<boolean> {
    const count = await translateDatabaseErrors(() =>
      this.prisma.user.count({ where: { id: userId, schoolId, role: 'ADMIN', status: 'ACTIVE' } }),
    );
    return count > 0;
  }
}
