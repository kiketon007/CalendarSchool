import { Router } from 'express';
import { z } from 'zod';
import type { AuthenticateRequest } from '../../application/authentication/authenticateRequest.js';
import type { GetDiningAttendance } from '../../application/dining/getDiningAttendance.js';
import type { GetDiningToday } from '../../application/dining/getDiningToday.js';
import type { SaveDiningAttendance } from '../../application/dining/saveDiningAttendance.js';
import { DiningClassNotFound } from '../../domain/dining/diningErrors.js';
import type { Logger } from '../../infrastructure/logger.js';
import { getAuthenticatedUser, requireAuthentication } from '../http/requireAuthentication.js';
import { sendSuccess } from '../http/responses.js';

const classIdSchema = z.uuid();

/**
 * Lee el `classId` de la ruta. Un valor que no es un UUID se trata como una clase que no existe (`404`),
 * igual que la de otro colegio, y no llega al caso de uso ni a la base de datos.
 */
function parseClassId(value: unknown): string {
  const parsed = classIdSchema.safeParse(value);
  if (!parsed.success) {
    throw new DiningClassNotFound();
  }
  return parsed.data;
}

export interface DiningAttendanceRouterDependencies {
  authenticateRequest: Pick<AuthenticateRequest, 'execute'>;
  getDiningToday: Pick<GetDiningToday, 'execute'>;
  getDiningAttendance: Pick<GetDiningAttendance, 'execute'>;
  saveDiningAttendance: Pick<SaveDiningAttendance, 'execute'>;
  logger: Logger;
}

/**
 * Rutas de la asistencia diaria del comedor bajo `/api/dining` (US-COMEDOR-2): el estado de hoy y el panel y
 * el guardado de la lista de una clase en un día. Las pueden usar los dos roles, así que solo exigen sesión
 * (sin `requireRole`): la regla de que un `MEMBER` solo trabaje con el día de hoy la aplica cada caso de uso,
 * con el rol de la identidad leída de la base de datos. El colegio, el rol y quien actúa salen siempre de esa
 * identidad, nunca de la petición. Se autentican con el access token y no usan `requireAllowedOrigin`.
 */
export function diningAttendanceRouter({
  authenticateRequest,
  getDiningToday,
  getDiningAttendance,
  saveDiningAttendance,
  logger,
}: DiningAttendanceRouterDependencies): Router {
  const router = Router();

  router.use(requireAuthentication(authenticateRequest, logger));

  router.get('/today', async (_req, res) => {
    const { schoolId } = getAuthenticatedUser(res);
    sendSuccess(res, { today: await getDiningToday.execute({ schoolId }) });
  });

  router.get('/attendance/classes/:classId/days/:date', async (req, res) => {
    const { schoolId, role } = getAuthenticatedUser(res);
    const attendance = await getDiningAttendance.execute({
      schoolId,
      role,
      classId: parseClassId(req.params.classId),
      date: req.params.date,
    });
    sendSuccess(res, { attendance });
  });

  router.put('/attendance/classes/:classId/days/:date', async (req, res) => {
    const { schoolId, userId: actorId, role } = getAuthenticatedUser(res);
    // El caso de uso valida la fecha, el rol y el cuerpo; aquí solo se reenvían tal como llegaron.
    const attendance = await saveDiningAttendance.execute({
      schoolId,
      actorId,
      role,
      classId: parseClassId(req.params.classId),
      date: req.params.date,
      body: req.body,
    });
    sendSuccess(res, { attendance });
  });

  return router;
}
