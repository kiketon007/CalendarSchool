import type { Clock } from '../../domain/time/clock.js';
import type { IsoDate } from '../../domain/time/isoDate.js';
import type { UserRole } from '../../domain/user/user.js';
import { Forbidden } from '../authentication/forbidden.js';
import { ValidationError, type FieldError } from '../validationError.js';
import { parseIsoDateField } from './diningFields.js';

/**
 * Lee la fecha de la ruta (`400` con `REQUIRED` o `INVALID_FORMAT` en `date` si no es una fecha real
 * `AAAA-MM-DD`) y aplica la regla de quién puede pasar lista qué día: un `MEMBER` solo trabaja con el día
 * de hoy en hora de Madrid (`Forbidden` con otro), un `ADMIN` con cualquiera.
 */
export function authorizeAttendanceDate(date: unknown, role: UserRole, clock: Clock): IsoDate {
  const details: FieldError[] = [];
  const parsed = parseIsoDateField(date, 'date', details);
  if (parsed === undefined) {
    throw new ValidationError(details);
  }
  if (role === 'MEMBER' && parsed !== clock.today()) {
    throw new Forbidden(role, 'ADMIN');
  }
  return parsed;
}
