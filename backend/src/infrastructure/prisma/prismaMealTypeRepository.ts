import type { MealType } from '../../domain/mealType/mealType.js';
import { MealTypeAlreadyExists } from '../../domain/mealType/mealTypeErrors.js';
import type { MealTypeRepository, NewMealType } from '../../domain/mealType/mealTypeRepository.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';
import { MEAL_TYPE_NAME_UNIQUE_INDEX, violatedUniqueIndex } from './uniqueViolation.js';

/** Lo que muestra un tipo de comida: nunca el nombre normalizado, el colegio ni la fecha de actualización. */
const MEAL_TYPE_FIELDS = { id: true, name: true, createdAt: true } as const;

/** Tipos de comida de un colegio, en PostgreSQL. */
export class PrismaMealTypeRepository implements MealTypeRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(schoolId: string, mealType: NewMealType): Promise<MealType> {
    try {
      // La unicidad del nombre la garantiza el índice, no una consulta previa, para que dos altas
      // simultáneas del mismo nombre no creen dos filas: la segunda falla con `P2002`.
      return await translateDatabaseErrors(() =>
        this.prisma.mealType.create({
          data: {
            id: mealType.id,
            schoolId,
            name: mealType.name,
            normalizedName: mealType.normalizedName,
          },
          select: MEAL_TYPE_FIELDS,
        }),
      );
    } catch (error) {
      if (violatedUniqueIndex(error) === MEAL_TYPE_NAME_UNIQUE_INDEX) {
        throw new MealTypeAlreadyExists();
      }
      throw error;
    }
  }

  async listBySchool(schoolId: string): Promise<MealType[]> {
    return translateDatabaseErrors(() =>
      this.prisma.mealType.findMany({ where: { schoolId }, select: MEAL_TYPE_FIELDS }),
    );
  }
}
