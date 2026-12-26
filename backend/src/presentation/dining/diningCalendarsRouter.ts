import { Router } from 'express';
import { z } from 'zod';
import type { AuthenticateRequest } from '../../application/authentication/authenticateRequest.js';
import type { ArchiveDiningCalendar } from '../../application/dining/archiveDiningCalendar.js';
import type { ChangeDiningPrice } from '../../application/dining/changeDiningPrice.js';
import type { CreateDiningCalendar } from '../../application/dining/createDiningCalendar.js';
import type { ExportDiningDayToGoogleDrive } from '../../application/dining/exportDiningDayToGoogleDrive.js';
import type { GetDiningCalendar } from '../../application/dining/getDiningCalendar.js';
import type { GetDiningClassList } from '../../application/dining/getDiningClassList.js';
import type { GetDiningClassMonth } from '../../application/dining/getDiningClassMonth.js';
import type { GetDiningReport } from '../../application/dining/getDiningReport.js';
import type { ListDiningCalendars } from '../../application/dining/listDiningCalendars.js';
import type { ReplaceDiningClosedDays } from '../../application/dining/replaceDiningClosedDays.js';
import type { UpdateDiningCalendar } from '../../application/dining/updateDiningCalendar.js';
import { DiningCalendarNotFound, DiningClassNotFound } from '../../domain/dining/diningErrors.js';
import type { Logger } from '../../infrastructure/logger.js';
import { getAuthenticatedUser, requireAuthentication } from '../http/requireAuthentication.js';
import { requireRole } from '../http/requireRole.js';
import { sendSuccess } from '../http/responses.js';

const calendarIdSchema = z.uuid();
const classIdSchema = z.uuid();

/**
 * Lee el `id` de la ruta. Un valor que no es un UUID se trata como un calendario que no existe (`404`), igual
 * que el de otro colegio, y no llega al caso de uso ni a la base de datos.
 */
function parseCalendarId(value: unknown): string {
  const parsed = calendarIdSchema.safeParse(value);
  if (!parsed.success) {
    throw new DiningCalendarNotFound();
  }
  return parsed.data;
}

/** Lee el `classId` de la ruta: un valor que no es un UUID es una clase que no existe (`404`). */
function parseClassId(value: unknown): string {
  const parsed = classIdSchema.safeParse(value);
  if (!parsed.success) {
    throw new DiningClassNotFound();
  }
  return parsed.data;
}

export interface DiningCalendarsRouterDependencies {
  authenticateRequest: Pick<AuthenticateRequest, 'execute'>;
  createDiningCalendar: Pick<CreateDiningCalendar, 'execute'>;
  listDiningCalendars: Pick<ListDiningCalendars, 'execute'>;
  getDiningCalendar: Pick<GetDiningCalendar, 'execute'>;
  getDiningReport: Pick<GetDiningReport, 'execute'>;
  getDiningClassList: Pick<GetDiningClassList, 'execute'>;
  getDiningClassMonth: Pick<GetDiningClassMonth, 'execute'>;
  exportDiningDayToGoogleDrive: Pick<ExportDiningDayToGoogleDrive, 'execute'>;
  updateDiningCalendar: Pick<UpdateDiningCalendar, 'execute'>;
  replaceDiningClosedDays: Pick<ReplaceDiningClosedDays, 'execute'>;
  changeDiningPrice: Pick<ChangeDiningPrice, 'execute'>;
  archiveDiningCalendar: Pick<ArchiveDiningCalendar, 'execute'>;
  logger: Logger;
}

/**
 * Rutas del calendario del comedor bajo `/api/dining/calendars` (US-COMEDOR-1): listar, crear, leer, editar el
 * nombre y el periodo, dejar los días sin comedor, cambiar el precio y archivar. **Todas son solo para
 * `ADMIN`**: `requireRole` va a nivel del router, después de la sesión y antes de leer el `id` o validar el
 * cuerpo, así un `MEMBER` recibe `403` aunque la petición sea inválida y no se revela si el calendario existe.
 * Se autentican con el access token y no usan `requireAllowedOrigin`. El colegio y quien actúa salen siempre
 * de la identidad leída de la base de datos, nunca de la petición.
 */
export function diningCalendarsRouter({
  authenticateRequest,
  createDiningCalendar,
  listDiningCalendars,
  getDiningCalendar,
  getDiningReport,
  getDiningClassList,
  getDiningClassMonth,
  exportDiningDayToGoogleDrive,
  updateDiningCalendar,
  replaceDiningClosedDays,
  changeDiningPrice,
  archiveDiningCalendar,
  logger,
}: DiningCalendarsRouterDependencies): Router {
  const router = Router();

  router.use(requireAuthentication(authenticateRequest, logger));
  router.use(requireRole('ADMIN', logger));

  router.get('/', async (_req, res) => {
    const { schoolId } = getAuthenticatedUser(res);
    sendSuccess(res, { calendars: await listDiningCalendars.execute({ schoolId }) });
  });

  router.post('/', async (req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    // El caso de uso valida el cuerpo; aquí solo se reenvía tal como llegó.
    const calendar = await createDiningCalendar.execute({ schoolId, actorId, body: req.body });
    sendSuccess(res, { calendar }, 201);
  });

  router.get('/:id', async (req, res) => {
    const { schoolId } = getAuthenticatedUser(res);
    const calendar = await getDiningCalendar.execute({
      schoolId,
      calendarId: parseCalendarId(req.params.id),
    });
    sendSuccess(res, { calendar });
  });

  router.get('/:id/report', async (req, res) => {
    const { schoolId } = getAuthenticatedUser(res);
    // El `id` se valida antes que el rango; el caso de uso valida `from` y `to`.
    const report = await getDiningReport.execute({
      schoolId,
      calendarId: parseCalendarId(req.params.id),
      query: req.query,
    });
    sendSuccess(res, { report });
  });

  // Los alumnos de una clase en un día del informe (US-COMEDOR-6): datos de menores, nunca al log. Los
  // identificadores se validan antes que la fecha, que valida el caso de uso.
  router.get('/:id/report/classes/:classId/days/:date/students', async (req, res) => {
    const { schoolId } = getAuthenticatedUser(res);
    const classList = await getDiningClassList.execute({
      schoolId,
      calendarId: parseCalendarId(req.params.id),
      classId: parseClassId(req.params.classId),
      date: req.params.date,
    });
    sendSuccess(res, { classList });
  });

  // La asistencia de una clase en un mes del informe (US-COMEDOR-13): datos de menores, nunca al log. Los
  // identificadores se validan antes que el mes, que valida el caso de uso.
  router.get('/:id/report/classes/:classId/months/:month', async (req, res) => {
    const { schoolId } = getAuthenticatedUser(res);
    const classMonth = await getDiningClassMonth.execute({
      schoolId,
      calendarId: parseCalendarId(req.params.id),
      classId: parseClassId(req.params.classId),
      month: req.params.month,
    });
    sendSuccess(res, { classMonth });
  });

  // Exportar el informe de un día a la hoja de Google del colegio (US-COMEDOR-20). El `id` se valida antes que
  // la fecha, que valida el caso de uso (antes de mirar la conexión con Google). El enlace de la hoja es lo
  // único que sale de Google y solo hacia el `ADMIN`.
  router.post('/:id/report/days/:date/google-drive-export', async (req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    const result = await exportDiningDayToGoogleDrive.execute({
      schoolId,
      actorId,
      calendarId: parseCalendarId(req.params.id),
      date: req.params.date,
    });
    sendSuccess(res, { export: result });
  });

  router.patch('/:id', async (req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    // El id se valida antes que el cuerpo; el caso de uso valida el cuerpo.
    const calendar = await updateDiningCalendar.execute({
      schoolId,
      actorId,
      calendarId: parseCalendarId(req.params.id),
      body: req.body,
    });
    sendSuccess(res, { calendar });
  });

  router.put('/:id/days', async (req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    const calendar = await replaceDiningClosedDays.execute({
      schoolId,
      actorId,
      calendarId: parseCalendarId(req.params.id),
      body: req.body,
    });
    sendSuccess(res, { calendar });
  });

  router.put('/:id/price', async (req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    const calendar = await changeDiningPrice.execute({
      schoolId,
      actorId,
      calendarId: parseCalendarId(req.params.id),
      body: req.body,
    });
    sendSuccess(res, { calendar });
  });

  router.post('/:id/archive', async (req, res) => {
    const { schoolId, userId: actorId } = getAuthenticatedUser(res);
    const calendar = await archiveDiningCalendar.execute({
      schoolId,
      actorId,
      calendarId: parseCalendarId(req.params.id),
      body: req.body,
    });
    sendSuccess(res, { calendar });
  });

  return router;
}
