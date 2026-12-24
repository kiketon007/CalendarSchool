import type { MealType } from '../../domain/mealType/mealType.js';
import { MealTypeAlreadyExists, MealTypeColorInUse } from '../../domain/mealType/mealTypeErrors.js';
import type {
  MealTypeChange,
  MealTypeChanges,
  MealTypeRepository,
  NewMealType,
} from '../../domain/mealType/mealTypeRepository.js';
import type { SubjectColor } from '../../domain/subject/subject.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';
import {
  MEAL_TYPE_COLOR_UNIQUE_INDEX,
  MEAL_TYPE_NAME_UNIQUE_INDEX,
  violatedUniqueIndex,
} from './uniqueViolation.js';

/** Lo que muestra un tipo de comida: nunca el nombre normalizado, el colegio ni la fecha de actualización. */
const MEAL_TYPE_FIELDS = {
  id: true,
  name: true,
  color: true,
  isDefault: true,
  createdAt: true,
} as const;

/** Tipos de comida de un colegio, en PostgreSQL. */
export class PrismaMealTypeRepository implements MealTypeRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(schoolId: string, mealType: NewMealType): Promise<MealType> {
    try {
      // La unicidad del nombre y del color la garantizan los índices, no una consulta previa, para que dos
      // altas simultáneas no creen dos filas iguales: la segunda falla con `P2002`.
      return await translateDatabaseErrors(() =>
        this.prisma.mealType.create({
          data: {
            id: mealType.id,
            schoolId,
            name: mealType.name,
            normalizedName: mealType.normalizedName,
            color: mealType.color,
          },
          select: MEAL_TYPE_FIELDS,
        }),
      );
    } catch (error) {
      throw translateUniqueViolation(error);
    }
  }

  async listBySchool(schoolId: string): Promise<MealType[]> {
    return translateDatabaseErrors(() =>
      this.prisma.mealType.findMany({ where: { schoolId }, select: MEAL_TYPE_FIELDS }),
    );
  }

  async update(
    schoolId: string,
    id: string,
    changes: MealTypeChanges,
  ): Promise<MealTypeChange | null> {
    try {
      return await translateDatabaseErrors(() =>
        this.prisma.$transaction(async (transaction): Promise<MealTypeChange | null> => {
          // Bloquea todos los tipos del colegio (como mucho 12) en el mismo orden: dos cambios del
          // predeterminado se serializan y el segundo ve lo que dejó el primero, así que el índice único
          // parcial nunca llega a saltar. Se filtra por colegio: el tipo de otro colegio no existe. El color
          // nuevo no se comprueba antes: lo garantiza el índice único, así que dos cambios simultáneos al
          // mismo color no pueden ganar los dos.
          const locked = await transaction.$queryRaw<
            { id: string; color: SubjectColor; is_default: boolean }[]
          >`SELECT id, color, is_default FROM meal_types WHERE school_id = ${schoolId}::uuid ORDER BY id FOR UPDATE`;
          const current = locked.find((row) => row.id === id);
          if (!current) {
            return null;
          }
          const previousDefault = locked.find((row) => row.is_default && row.id !== id);

          // El anterior predeterminado se libera antes de marcar el nuevo: el índice parcial no admite dos.
          if (changes.isDefault === true && previousDefault) {
            await transaction.mealType.update({
              where: { id: previousDefault.id },
              data: { isDefault: false },
            });
          }
          const mealType = await transaction.mealType.update({
            where: { id },
            data: {
              ...(changes.color === undefined ? {} : { color: changes.color }),
              ...(changes.isDefault === undefined ? {} : { isDefault: changes.isDefault }),
            },
            select: MEAL_TYPE_FIELDS,
          });
          return {
            mealType,
            previousColor: current.color,
            previousIsDefault: current.is_default,
            previousDefaultId:
              changes.isDefault === true && previousDefault ? previousDefault.id : null,
          };
        }),
      );
    } catch (error) {
      throw translateUniqueViolation(error);
    }
  }
}

/** Convierte la violación de un índice único de los tipos de comida en su error de dominio; deja pasar el resto. */
function translateUniqueViolation(error: unknown): unknown {
  switch (violatedUniqueIndex(error)) {
    case MEAL_TYPE_NAME_UNIQUE_INDEX:
      return new MealTypeAlreadyExists();
    case MEAL_TYPE_COLOR_UNIQUE_INDEX:
      return new MealTypeColorInUse();
    default:
      return error;
  }
}
