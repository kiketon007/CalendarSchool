import { Router, type Request } from 'express';
import type { AuthenticateRequest } from '../../application/authentication/authenticateRequest.js';
import type { CompleteGoogleDriveAuthorization } from '../../application/googleDrive/completeGoogleDriveAuthorization.js';
import type { DisconnectGoogleDrive } from '../../application/googleDrive/disconnectGoogleDrive.js';
import type { GetGoogleDriveConnection } from '../../application/googleDrive/getGoogleDriveConnection.js';
import type { StartGoogleDriveAuthorization } from '../../application/googleDrive/startGoogleDriveAuthorization.js';
import type { Logger } from '../../infrastructure/logger.js';
import { getAuthenticatedUser, requireAuthentication } from '../http/requireAuthentication.js';
import { requireRole } from '../http/requireRole.js';
import { sendSuccess } from '../http/responses.js';

export interface GoogleDriveRouterDependencies {
  authenticateRequest: Pick<AuthenticateRequest, 'execute'>;
  getGoogleDriveConnection: Pick<GetGoogleDriveConnection, 'execute'>;
  startGoogleDriveAuthorization: Pick<StartGoogleDriveAuthorization, 'execute'>;
  completeGoogleDriveAuthorization: Pick<CompleteGoogleDriveAuthorization, 'execute'>;
  disconnectGoogleDrive: Pick<DisconnectGoogleDrive, 'execute'>;
  /** Origen de la aplicación: el retorno redirige a su pantalla de configuración. */
  appOrigin: string;
  logger: Logger;
}

/** Un parámetro de la URL solo vale si es un único texto: repetido o anidado se ignora. */
function queryText(req: Request, name: string): string | undefined {
  const value: unknown = req.query[name];
  return typeof value === 'string' ? value : undefined;
}

/**
 * Rutas de la conexión del colegio con Google Drive bajo `/api/google-drive` (US-CONFIG-DRIVE). **Todas son
 * solo para `ADMIN`** salvo el retorno de Google, que es público porque lo abre el navegador al volver de
 * Google sin cabecera `Authorization`: su identidad es el `state` de un solo uso, que consume el caso de uso.
 * El retorno **siempre** responde `303` a `/configuracion?googleDrive=<resultado>`, nunca JSON, y no deja
 * en la URL ningún dato de la cuenta; un error inesperado también termina en `failed`.
 */
export function googleDriveRouter({
  authenticateRequest,
  getGoogleDriveConnection,
  startGoogleDriveAuthorization,
  completeGoogleDriveAuthorization,
  disconnectGoogleDrive,
  appOrigin,
  logger,
}: GoogleDriveRouterDependencies): Router {
  const router = Router();

  // El retorno va antes del `requireAuthentication` del resto, como las rutas públicas de las invitaciones.
  router.get('/oauth/callback', async (req, res) => {
    let result;
    try {
      result = await completeGoogleDriveAuthorization.execute({
        state: queryText(req, 'state'),
        code: queryText(req, 'code'),
        error: queryText(req, 'error'),
        pickedFileIds: queryText(req, 'picked_file_ids'),
      });
    } catch (error) {
      // Sin datos de la petición ni de Google: solo qué falló.
      logger.error(
        {
          event: 'GOOGLE_DRIVE_CALLBACK_FAILED',
          error: error instanceof Error ? error.name : 'unknown',
        },
        'El retorno de Google Drive terminó con un error inesperado',
      );
      result = 'failed' as const;
    }
    res.redirect(303, `${appOrigin}/configuracion?googleDrive=${result}`);
  });

  router.use(requireAuthentication(authenticateRequest, logger));
  router.use(requireRole('ADMIN', logger));

  router.get('/', async (_req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    const connection = await getGoogleDriveConnection.execute({ schoolId, actorId });
    sendSuccess(res, {
      connection: { ...connection, connectedAt: connection.connectedAt?.toISOString() ?? null },
    });
  });

  router.post('/authorization', async (_req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    sendSuccess(res, await startGoogleDriveAuthorization.execute({ schoolId, actorId }));
  });

  router.delete('/', async (_req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    await disconnectGoogleDrive.execute({ schoolId, actorId });
    res.status(204).end();
  });

  return router;
}
