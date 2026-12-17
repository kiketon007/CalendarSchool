import { beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const COURSE_ID = '0192f5a0-0000-7000-8000-000000000e01';
const CLASS_ID = '0192f5a0-0000-7000-8000-000000000c01';
const ANA_ID = '0192f5a0-0000-7000-8000-000000000a01';
const PABLO_ID = '0192f5a0-0000-7000-8000-000000000a02';

function user(id: string, email: string, defaultClassId: string | null) {
  return {
    id,
    schoolId: SCHOOL_ID,
    email,
    passwordHash: 'x'.repeat(60),
    firstName: 'Nombre',
    lastName: 'Apellido',
    role: 'MEMBER' as const,
    defaultClassId,
  };
}

describe('users.default_class_id', () => {
  beforeEach(async () => {
    await testPrisma.school.create({
      data: {
        id: SCHOOL_ID,
        name: 'ceipuno',
        normalizedName: 'ceipuno',
        municipalityCode: '46250',
      },
    });
    await testPrisma.course.create({
      data: {
        id: COURSE_ID,
        schoolId: SCHOOL_ID,
        name: '1º Primaria',
        normalizedName: '1primaria',
        classes: { create: [{ id: CLASS_ID, name: 'A', normalizedName: 'a' }] },
      },
    });
    await testPrisma.user.createMany({
      data: [
        user(ANA_ID, 'ana@example.com', CLASS_ID),
        user(PABLO_ID, 'pablo@example.com', CLASS_ID),
      ],
    });
  });

  const defaultClassOf = async (id: string) =>
    (await testPrisma.user.findUniqueOrThrow({ where: { id } })).defaultClassId;

  it('is optional: a user without a default class is valid', async () => {
    await testPrisma.user.update({ where: { id: ANA_ID }, data: { defaultClassId: null } });

    expect(await defaultClassOf(ANA_ID)).toBeNull();
  });

  it('empties the column of every user that had the class when the class is deleted, and keeps the users', async () => {
    await testPrisma.schoolClass.delete({ where: { id: CLASS_ID } });

    expect(await defaultClassOf(ANA_ID)).toBeNull();
    expect(await defaultClassOf(PABLO_ID)).toBeNull();
    expect(await testPrisma.user.count({ where: { schoolId: SCHOOL_ID } })).toBe(2);
  });

  it('empties the column when the course is deleted, through the cascade to its classes', async () => {
    await testPrisma.course.delete({ where: { id: COURSE_ID } });

    expect(await defaultClassOf(ANA_ID)).toBeNull();
    expect(await testPrisma.user.count({ where: { schoolId: SCHOOL_ID } })).toBe(2);
  });

  it('keeps the reference when the class is renamed', async () => {
    await testPrisma.schoolClass.update({
      where: { id: CLASS_ID },
      data: { name: 'B', normalizedName: 'b' },
    });

    expect(await defaultClassOf(ANA_ID)).toBe(CLASS_ID);
  });

  it('rejects a default class that does not exist, by the foreign key', async () => {
    await expect(
      testPrisma.user.update({
        where: { id: ANA_ID },
        data: { defaultClassId: '0192f5a0-0000-7000-8000-00000000ffff' },
      }),
    ).rejects.toThrow();
  });
});
