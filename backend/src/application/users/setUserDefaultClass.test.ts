import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { SchoolUser } from '../../domain/user/schoolUser.js';
import type { SchoolUserRepository } from '../../domain/user/schoolUserRepository.js';
import { UserNotFound } from '../../domain/user/userManagementErrors.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { DatabaseUnavailable } from '../databaseUnavailable.js';
import { ValidationError } from '../validationError.js';
import { SetUserDefaultClass } from './setUserDefaultClass.js';

const NOW = new Date('2026-10-16T10:00:00Z');
const SCHOOL_ID = 'school-1';
const ACTOR_ID = 'actor-1';
const USER_ID = 'user-1';
const CLASS_ID = 'class-1';

function schoolUser(defaultClass: SchoolUser['defaultClass'] = null): SchoolUser {
  return {
    id: USER_ID,
    firstName: 'José María',
    lastName: 'García-López',
    email: 'jose.garcia@example.com',
    role: 'MEMBER',
    status: 'ACTIVE',
    passwordResetPending: false,
    defaultClass,
    createdAt: new Date('2026-10-07T09:30:00Z'),
  };
}

type SetDefaultClass = SchoolUserRepository['setDefaultClass'];

describe('SetUserDefaultClass', () => {
  let setDefaultClass: Mock<SetDefaultClass>;
  let info: Mock<ApplicationLogger['info']>;
  let useCase: SetUserDefaultClass;

  beforeEach(() => {
    setDefaultClass = vi.fn<SetDefaultClass>();
    info = vi.fn<ApplicationLogger['info']>();
    useCase = new SetUserDefaultClass({
      schoolUserRepository: { setDefaultClass },
      now: () => NOW,
      logger: { info, warn: vi.fn(), error: vi.fn() } as unknown as ApplicationLogger,
    });
  });

  const run = (classId: string | null) =>
    useCase.execute({ schoolId: SCHOOL_ID, actorId: ACTOR_ID, userId: USER_ID, classId });

  it('assigns the class, returns the user and logs the change without personal data', async () => {
    const user = schoolUser({ id: CLASS_ID, name: 'A', courseName: '1º Primaria' });
    setDefaultClass.mockResolvedValue({
      status: 'UPDATED',
      user,
      previousClassId: null,
      changed: true,
    });

    await expect(run(CLASS_ID)).resolves.toBe(user);

    expect(setDefaultClass).toHaveBeenCalledWith({
      schoolId: SCHOOL_ID,
      userId: USER_ID,
      classId: CLASS_ID,
      now: NOW,
    });
    expect(info).toHaveBeenCalledTimes(1);
    expect(info.mock.calls[0]?.[0]).toEqual({
      event: 'USER_DEFAULT_CLASS_CHANGED',
      school_id: SCHOOL_ID,
      actor_id: ACTOR_ID,
      user_id: USER_ID,
      previous_class_id: null,
      class_id: CLASS_ID,
    });
    expect(JSON.stringify(info.mock.calls)).not.toMatch(/José|García|jose\.garcia|Primaria/);
  });

  it('logs the removal with class_id null', async () => {
    setDefaultClass.mockResolvedValue({
      status: 'UPDATED',
      user: schoolUser(),
      previousClassId: 'class-0',
      changed: true,
    });

    await run(null);

    expect(info.mock.calls[0]?.[0]).toMatchObject({
      event: 'USER_DEFAULT_CLASS_CHANGED',
      previous_class_id: 'class-0',
      class_id: null,
    });
  });

  it('does not log when the user already had that class', async () => {
    const user = schoolUser({ id: CLASS_ID, name: 'A', courseName: '1º Primaria' });
    setDefaultClass.mockResolvedValue({
      status: 'UPDATED',
      user,
      previousClassId: CLASS_ID,
      changed: false,
    });

    await expect(run(CLASS_ID)).resolves.toBe(user);
    expect(info).not.toHaveBeenCalled();
  });

  it('throws UserNotFound, without an event, when the user is not in the school', async () => {
    setDefaultClass.mockResolvedValue({ status: 'USER_NOT_FOUND' });

    await expect(run(CLASS_ID)).rejects.toBeInstanceOf(UserNotFound);
    expect(info).not.toHaveBeenCalled();
  });

  it('reports a missing class as NOT_FOUND in classId and logs the rejection', async () => {
    setDefaultClass.mockResolvedValue({ status: 'CLASS_NOT_FOUND' });

    const error = await run(CLASS_ID).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).details).toEqual([{ field: 'classId', code: 'NOT_FOUND' }]);
    expect(info).toHaveBeenCalledTimes(1);
    expect(info.mock.calls[0]?.[0]).toEqual({
      event: 'USER_DEFAULT_CLASS_CHANGE_REJECTED',
      reason: 'CLASS_NOT_FOUND',
      school_id: SCHOOL_ID,
      actor_id: ACTOR_ID,
      user_id: USER_ID,
    });
  });

  it('propagates a database failure without logging it as a rejection', async () => {
    setDefaultClass.mockRejectedValue(new DatabaseUnavailable(new Error('down')));

    await expect(run(CLASS_ID)).rejects.toBeInstanceOf(DatabaseUnavailable);
    expect(info).not.toHaveBeenCalled();
  });
});
