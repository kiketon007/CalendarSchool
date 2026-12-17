import type { SchoolUser } from '../../domain/user/schoolUser.js';
import type { SchoolUserRepository } from '../../domain/user/schoolUserRepository.js';
import { UserNotFound } from '../../domain/user/userManagementErrors.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { ValidationError } from '../validationError.js';

export interface SetUserDefaultClassDependencies {
  schoolUserRepository: Pick<SchoolUserRepository, 'setDefaultClass'>;
  now: () => Date;
  logger: ApplicationLogger;
}

export interface SetUserDefaultClassInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  /** Usuario que actúa, de la identidad de la petición. */
  actorId: string;
  /** Usuario al que se asigna la clase. */
  userId: string;
  /** Clase que se asigna, o `null` para quitar la clase por defecto. */
  classId: string | null;
}

/**
 * Caso de uso (US-COMEDOR-8): asigna o quita la clase por defecto de un usuario del colegio, la que
 * `/comedor` le muestra elegida en «Pasar lista». La comprobación del colegio y el orden de bloqueos
 * viven en el repositorio. Registra `USER_DEFAULT_CLASS_CHANGED` solo si el valor cambió y
 * `USER_DEFAULT_CLASS_CHANGE_REJECTED` si la clase no existe; nunca nombres ni emails. Un fallo de la
 * base de datos (`DatabaseUnavailable`) se propaga sin registrarse como rechazo.
 *
 * @throws UserNotFound si el usuario no es de este colegio, no existe o está eliminado
 * @throws ValidationError con `NOT_FOUND` en `classId` si la clase no existe o es de otro colegio
 */
export class SetUserDefaultClass {
  constructor(private readonly dependencies: SetUserDefaultClassDependencies) {}

  async execute({
    schoolId,
    actorId,
    userId,
    classId,
  }: SetUserDefaultClassInput): Promise<SchoolUser> {
    const { schoolUserRepository, now, logger } = this.dependencies;
    const outcome = await schoolUserRepository.setDefaultClass({
      schoolId,
      userId,
      classId,
      now: now(),
    });
    const context = { school_id: schoolId, actor_id: actorId, user_id: userId };

    if (outcome.status === 'USER_NOT_FOUND') {
      throw new UserNotFound();
    }
    if (outcome.status === 'CLASS_NOT_FOUND') {
      logger.info(
        { event: 'USER_DEFAULT_CLASS_CHANGE_REJECTED', reason: 'CLASS_NOT_FOUND', ...context },
        'Clase por defecto rechazada: la clase no existe',
      );
      throw new ValidationError([{ field: 'classId', code: 'NOT_FOUND' }]);
    }
    if (outcome.changed) {
      logger.info(
        {
          event: 'USER_DEFAULT_CLASS_CHANGED',
          ...context,
          previous_class_id: outcome.previousClassId,
          class_id: classId,
        },
        'Clase por defecto de un usuario cambiada',
      );
    }
    return outcome.user;
  }
}
