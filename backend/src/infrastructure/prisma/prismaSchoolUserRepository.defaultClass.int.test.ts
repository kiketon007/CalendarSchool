import { beforeEach, describe, expect, it } from 'vitest';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import type { UserStatus } from '../../domain/user/user.js';
import { testDatabaseUrl, testPrisma } from '../../../test/support/testPrisma.js';
import { createPrismaClient } from './createPrismaClient.js';
import { PrismaSchoolUserRepository } from './prismaSchoolUserRepository.js';

const repository = new PrismaSchoolUserRepository(testPrisma);

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const COURSE_ID = '0192f5a0-0000-7000-8000-000000000e01';
const CLASS_A_ID = '0192f5a0-0000-7000-8000-000000000c01';
const CLASS_B_ID = '0192f5a0-0000-7000-8000-000000000c02';
const OTHER_CLASS_ID = '0192f5a0-0000-7000-8000-000000000c03';
const NOW = new Date('2026-10-16T10:00:00Z');

let counter = 0;

async function insertUser(
  schoolId: string,
  overrides: { status?: UserStatus; defaultClassId?: string | null; lastName?: string } = {},
) {
  counter += 1;
  const id = `0192f5a0-0000-7000-8000-${String(counter).padStart(12, '0')}`;
  await testPrisma.user.create({
    data: {
      id,
      schoolId,
      email: `user${counter}@example.com`,
      passwordHash: '$2b$12$'.padEnd(60, 'x'),
      firstName: 'Nombre',
      lastName: overrides.lastName ?? 'Apellido',
      role: 'MEMBER',
      status: overrides.status ?? 'ACTIVE',
      defaultClassId: overrides.defaultClassId ?? null,
    },
  });
  return id;
}

const defaultClassOf = async (id: string) =>
  (await testPrisma.user.findUniqueOrThrow({ where: { id } })).defaultClassId;

describe('PrismaSchoolUserRepository default class', () => {
  beforeEach(async () => {
    counter = 0;
    await testPrisma.school.createMany({
      data: [
        { id: SCHOOL_ID, name: 'CEIP Uno', normalizedName: 'ceipuno', municipalityCode: '46250' },
        {
          id: OTHER_SCHOOL_ID,
          name: 'CEIP Dos',
          normalizedName: 'ceipdos',
          municipalityCode: '46250',
        },
      ],
    });
    await testPrisma.course.create({
      data: {
        id: COURSE_ID,
        schoolId: SCHOOL_ID,
        name: '1º Primaria',
        normalizedName: '1primaria',
        classes: {
          create: [
            { id: CLASS_A_ID, name: 'A', normalizedName: 'a' },
            { id: CLASS_B_ID, name: 'B', normalizedName: 'b' },
          ],
        },
      },
    });
    await testPrisma.course.create({
      data: {
        id: '0192f5a0-0000-7000-8000-000000000e02',
        schoolId: OTHER_SCHOOL_ID,
        name: '1º Primaria',
        normalizedName: '1primaria',
        classes: { create: [{ id: OTHER_CLASS_ID, name: 'A', normalizedName: 'a' }] },
      },
    });
  });

  const set = (userId: string, classId: string | null, schoolId = SCHOOL_ID) =>
    repository.setDefaultClass({ schoolId, userId, classId, now: NOW });

  describe('listBySchool', () => {
    it('returns the default class with the current names of the class and its course', async () => {
      const withClass = await insertUser(SCHOOL_ID, { defaultClassId: CLASS_A_ID, lastName: 'A' });
      const without = await insertUser(SCHOOL_ID, { lastName: 'B' });

      const users = await repository.listBySchool(SCHOOL_ID, NOW);

      expect(users.find((user) => user.id === withClass)?.defaultClass).toEqual({
        id: CLASS_A_ID,
        name: 'A',
        courseName: '1º Primaria',
      });
      expect(users.find((user) => user.id === without)?.defaultClass).toBeNull();
    });

    it('shows the new names when the class and its course are renamed', async () => {
      const id = await insertUser(SCHOOL_ID, { defaultClassId: CLASS_A_ID });
      await testPrisma.schoolClass.update({
        where: { id: CLASS_A_ID },
        data: { name: 'C', normalizedName: 'c' },
      });
      await testPrisma.course.update({
        where: { id: COURSE_ID },
        data: { name: '2º Primaria', normalizedName: '2primaria' },
      });

      const [user] = await repository.listBySchool(SCHOOL_ID, NOW);

      expect(user?.id).toBe(id);
      expect(user?.defaultClass).toEqual({ id: CLASS_A_ID, name: 'C', courseName: '2º Primaria' });
    });

    it('shows no default class once the class is deleted', async () => {
      await insertUser(SCHOOL_ID, { defaultClassId: CLASS_A_ID });
      await testPrisma.schoolClass.delete({ where: { id: CLASS_A_ID } });

      const [user] = await repository.listBySchool(SCHOOL_ID, NOW);

      expect(user?.defaultClass).toBeNull();
    });
  });

  describe('setDefaultClass', () => {
    it('assigns a class and returns the user with the nine list fields and the previous class id', async () => {
      const id = await insertUser(SCHOOL_ID);

      const outcome = await set(id, CLASS_A_ID);

      expect(outcome).toMatchObject({ status: 'UPDATED', previousClassId: null, changed: true });
      expect(outcome.status === 'UPDATED' && outcome.user).toMatchObject({
        id,
        defaultClass: { id: CLASS_A_ID, name: 'A', courseName: '1º Primaria' },
        passwordResetPending: false,
      });
      expect(await defaultClassOf(id)).toBe(CLASS_A_ID);
    });

    it('changes the class and reports the previous one', async () => {
      const id = await insertUser(SCHOOL_ID, { defaultClassId: CLASS_A_ID });

      const outcome = await set(id, CLASS_B_ID);

      expect(outcome).toMatchObject({
        status: 'UPDATED',
        previousClassId: CLASS_A_ID,
        changed: true,
      });
      expect(await defaultClassOf(id)).toBe(CLASS_B_ID);
    });

    it('removes the class with null', async () => {
      const id = await insertUser(SCHOOL_ID, { defaultClassId: CLASS_A_ID });

      const outcome = await set(id, null);

      expect(outcome).toMatchObject({ status: 'UPDATED', previousClassId: CLASS_A_ID });
      expect(outcome.status === 'UPDATED' && outcome.user.defaultClass).toBeNull();
      expect(await defaultClassOf(id)).toBeNull();
    });

    it.each([
      ['assigning the same class', CLASS_A_ID, CLASS_A_ID],
      ['removing a class that is not set', null, null],
    ])('writes nothing when %s', async (_name, current, requested) => {
      const id = await insertUser(SCHOOL_ID, { defaultClassId: current });
      const before = await testPrisma.user.findUniqueOrThrow({ where: { id } });

      const outcome = await set(id, requested);

      expect(outcome).toMatchObject({ status: 'UPDATED', changed: false });
      const after = await testPrisma.user.findUniqueOrThrow({ where: { id } });
      expect(after.updatedAt).toEqual(before.updatedAt);
    });

    it('accepts the same class for several users', async () => {
      const first = await insertUser(SCHOOL_ID);
      const second = await insertUser(SCHOOL_ID);

      await set(first, CLASS_A_ID);
      await set(second, CLASS_A_ID);

      expect(await defaultClassOf(first)).toBe(CLASS_A_ID);
      expect(await defaultClassOf(second)).toBe(CLASS_A_ID);
    });

    it('accepts a SUSPENDED user and keeps the class on reactivation', async () => {
      const id = await insertUser(SCHOOL_ID, { status: 'SUSPENDED' });

      const outcome = await set(id, CLASS_A_ID);
      await repository.applyChange({
        schoolId: SCHOOL_ID,
        userId: id,
        now: NOW,
        plan: () => ({ status: 'ACTIVE' }),
      });

      expect(outcome).toMatchObject({ status: 'UPDATED', changed: true });
      expect(await defaultClassOf(id)).toBe(CLASS_A_ID);
    });

    it('reports CLASS_NOT_FOUND, without changes, for a class of another school or a missing one', async () => {
      const id = await insertUser(SCHOOL_ID, { defaultClassId: CLASS_A_ID });

      expect(await set(id, OTHER_CLASS_ID)).toEqual({ status: 'CLASS_NOT_FOUND' });
      expect(await set(id, '0192f5a0-0000-7000-8000-00000000ffff')).toEqual({
        status: 'CLASS_NOT_FOUND',
      });
      expect(await defaultClassOf(id)).toBe(CLASS_A_ID);
    });

    it('reports USER_NOT_FOUND for a user of another school, a missing one or a DELETED one', async () => {
      const foreign = await insertUser(OTHER_SCHOOL_ID);
      const deleted = await insertUser(SCHOOL_ID, { status: 'DELETED' });

      expect(await set(foreign, CLASS_A_ID)).toEqual({ status: 'USER_NOT_FOUND' });
      expect(await set('0192f5a0-0000-7000-8000-00000000fffe', CLASS_A_ID)).toEqual({
        status: 'USER_NOT_FOUND',
      });
      expect(await set(deleted, CLASS_A_ID)).toEqual({ status: 'USER_NOT_FOUND' });
      expect(await defaultClassOf(foreign)).toBeNull();
    });

    it('lets USER_NOT_FOUND win over a class that does not exist', async () => {
      const foreign = await insertUser(OTHER_SCHOOL_ID);

      expect(await set(foreign, '0192f5a0-0000-7000-8000-00000000ffff')).toEqual({
        status: 'USER_NOT_FOUND',
      });
    });

    it('keeps the default class in the responses of the role, suspension and reactivation changes', async () => {
      const id = await insertUser(SCHOOL_ID, { defaultClassId: CLASS_A_ID });

      const result = await repository.applyChange({
        schoolId: SCHOOL_ID,
        userId: id,
        now: NOW,
        plan: () => ({ role: 'ADMIN' }),
      });

      const expected = { id: CLASS_A_ID, name: 'A', courseName: '1º Primaria' };
      expect(result?.previous.defaultClass).toEqual(expected);
      expect(result?.user.defaultClass).toEqual(expected);
    });

    it('never fails with an unexpected error when the class is assigned while its course is deleted, in several rounds', async () => {
      for (let round = 0; round < 8; round += 1) {
        const courseId = `0192f5a0-0000-7000-8000-${String(5000 + round * 2).padStart(12, '0')}`;
        const classId = `0192f5a0-0000-7000-8000-${String(5001 + round * 2).padStart(12, '0')}`;
        await testPrisma.course.create({
          data: {
            id: courseId,
            schoolId: SCHOOL_ID,
            name: `Curso ${round}`,
            normalizedName: `curso${round}`,
            classes: { create: [{ id: classId, name: 'A', normalizedName: 'a' }] },
          },
        });
        const id = await insertUser(SCHOOL_ID);

        const [assigned] = await Promise.allSettled([
          set(id, classId),
          testPrisma.course.delete({ where: { id: courseId } }),
        ]);

        expect(assigned.status).toBe('fulfilled');
        if (assigned.status === 'fulfilled') {
          expect(['UPDATED', 'CLASS_NOT_FOUND']).toContain(assigned.value.status);
        }
        // Gane quien gane, el borrado deja la clase por defecto a nulo y el usuario sigue existiendo.
        expect(await defaultClassOf(id)).toBeNull();
      }
    });
  });

  it('setDefaultClass throws DatabaseUnavailable with an unreachable database', async () => {
    const wrongCredentials = new URL(testDatabaseUrl);
    wrongCredentials.password = 'wrong-password';
    const prisma = createPrismaClient({ connectionString: wrongCredentials.toString() });

    await expect(
      new PrismaSchoolUserRepository(prisma).setDefaultClass({
        schoolId: SCHOOL_ID,
        userId: '0192f5a0-0000-7000-8000-000000000099',
        classId: CLASS_A_ID,
        now: NOW,
      }),
    ).rejects.toBeInstanceOf(DatabaseUnavailable);

    await prisma.$disconnect();
  });
});
