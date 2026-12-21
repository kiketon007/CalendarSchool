import type { MealType } from '../../domain/mealType/mealType.js';
import { MealTypeAlreadyExists, MealTypeColorInUse } from '../../domain/mealType/mealTypeErrors.js';
import type {
  MealTypeColorChange,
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
const MEAL_TYPE_FIELDS = { id: true, name: true, color: true, createdAt: true } as const;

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

  async updateColor(
    schoolId: string,
    id: string,
    color: SubjectColor,
  ): Promise<MealTypeColorChange | null> {
    try {
      return await translateDatabaseErrors(() =>
        this.prisma.$transaction(async (transaction): Promise<MealTypeColorChange | null> => {
          // Se filtra por colegio: el tipo de otro colegio no existe. El color nuevo no se comprueba antes: lo
          // garantiza el índice único, así que dos cambios simultáneos al mismo color no pueden ganar los dos.
          const current = await transaction.mealType.findFirst({
            where: { id, schoolId },
            select: { color: true },
          });
          if (!current) {
            return null;
          }
          const mealType = await transaction.mealType.update({
            where: { id },
            data: { color },
            select: MEAL_TYPE_FIELDS,
          });
          return { mealType, previousColor: current.color };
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
