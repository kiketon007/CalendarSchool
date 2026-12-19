import { Router } from 'express';
import type { AuthenticateRequest } from '../../application/authentication/authenticateRequest.js';
import type { CreateMealType } from '../../application/mealTypes/createMealType.js';
import type { ListMealTypes } from '../../application/mealTypes/listMealTypes.js';
import type { Logger } from '../../infrastructure/logger.js';
import { getAuthenticatedUser, requireAuthentication } from '../http/requireAuthentication.js';
import { requireRole } from '../http/requireRole.js';
import { sendSuccess } from '../http/responses.js';

export interface MealTypesRouterDependencies {
  authenticateRequest: Pick<AuthenticateRequest, 'execute'>;
  createMealType: Pick<CreateMealType, 'execute'>;
  listMealTypes: Pick<ListMealTypes, 'execute'>;
  logger: Logger;
}

/**
 * Rutas de los tipos de comida del colegio bajo `/api/meal-types` (US-CONFIG-MEALS): listarlos y dar de alta
 * uno. **Solo para `ADMIN`, también la lectura**: `requireRole('ADMIN')` responde `403 FORBIDDEN` a un
 * `MEMBER` antes de validar nada. Abrir el `GET` a los miembros es un cambio aditivo para la historia que use
 * el catálogo en la ficha del alumno. Se autentican con el access token y no con cookies, así que no usan
 * `requireAllowedOrigin`. El colegio y quien actúa salen siempre de la identidad leída de la base de datos,
 * nunca de la petición.
 */
export function mealTypesRouter({
  authenticateRequest,
  createMealType,
  listMealTypes,
  logger,
}: MealTypesRouterDependencies): Router {
  const router = Router();

  router.use(requireAuthentication(authenticateRequest, logger));

  router.get('/', requireRole('ADMIN', logger), async (_req, res) => {
    const { schoolId } = getAuthenticatedUser(res);
    const mealTypes = await listMealTypes.execute({ schoolId });
    sendSuccess(res, { mealTypes });
  });

  router.post('/', requireRole('ADMIN', logger), async (req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    // El caso de uso valida el cuerpo; aquí solo se reenvía tal como llegó.
    const mealType = await createMealType.execute({ schoolId, actorId, body: req.body });
    sendSuccess(res, { mealType }, 201);
  });

  return router;
}
