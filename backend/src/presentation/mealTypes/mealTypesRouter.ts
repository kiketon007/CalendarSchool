import { Router } from 'express';
import { z } from 'zod';
import type { AuthenticateRequest } from '../../application/authentication/authenticateRequest.js';
import type { ChangeMealTypeColor } from '../../application/mealTypes/changeMealTypeColor.js';
import type { CreateMealType } from '../../application/mealTypes/createMealType.js';
import type { ListMealTypes } from '../../application/mealTypes/listMealTypes.js';
import { MealTypeNotFound } from '../../domain/mealType/mealTypeErrors.js';
import type { Logger } from '../../infrastructure/logger.js';
import { getAuthenticatedUser, requireAuthentication } from '../http/requireAuthentication.js';
import { requireRole } from '../http/requireRole.js';
import { sendSuccess } from '../http/responses.js';

const mealTypeIdSchema = z.uuid();

/**
 * Lee el `id` de la ruta. Un valor que no es un UUID se trata como un tipo de comida que no existe (`404`),
 * igual que el de otro colegio, y no llega al caso de uso ni a la base de datos.
 */
function parseMealTypeId(value: unknown): string {
  const parsed = mealTypeIdSchema.safeParse(value);
  if (!parsed.success) {
    throw new MealTypeNotFound();
  }
  return parsed.data;
}

export interface MealTypesRouterDependencies {
  authenticateRequest: Pick<AuthenticateRequest, 'execute'>;
  createMealType: Pick<CreateMealType, 'execute'>;
  listMealTypes: Pick<ListMealTypes, 'execute'>;
  changeMealTypeColor: Pick<ChangeMealTypeColor, 'execute'>;
  logger: Logger;
}

/**
 * Rutas de los tipos de comida del colegio bajo `/api/meal-types`: listarlos, dar de alta uno
 * (US-CONFIG-MEALS) y cambiar su color (US-CONFIG-MEALS_b). **Solo para `ADMIN`, también la lectura**:
 * `requireRole('ADMIN')` responde `403 FORBIDDEN` a un `MEMBER` antes de validar nada, ni siquiera el `id`.
 * Abrir el `GET` a los miembros es un cambio aditivo para la historia que use el catálogo en la ficha del
 * alumno. Se autentican con el access token y no con cookies, así que no usan `requireAllowedOrigin`. El
 * colegio y quien actúa salen siempre de la identidad leída de la base de datos, nunca de la petición.
 */
export function mealTypesRouter({
  authenticateRequest,
  createMealType,
  listMealTypes,
  changeMealTypeColor,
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

  router.patch('/:id', requireRole('ADMIN', logger), async (req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    // Rol → id → cuerpo: un valor que no es UUID es un `404` y no se mira el cuerpo; el caso de uso lo valida.
    const mealType = await changeMealTypeColor.execute({
      schoolId,
      actorId,
      id: parseMealTypeId(req.params.id),
      body: req.body,
    });
    sendSuccess(res, { mealType });
  });

  return router;
}
