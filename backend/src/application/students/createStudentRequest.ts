import { z } from 'zod';
import { cleanName } from '../../domain/course/courseNames.js';
import { USER_FIELD_SCHEMAS } from '../registration/userFields.js';
import type { FieldError, FieldErrorCode } from '../validationError.js';

/** Máximo de caracteres de las observaciones. */
export const OBSERVATIONS_MAX_LENGTH = 5000;

const UUID = z.uuid({ error: 'INVALID_FORMAT' });

/** Alumno nuevo ya validado: textos limpios, sin colegio ni estado (no los decide el cliente). */
export interface CreateStudentInput {
  firstName: string;
  lastName: string;
  courseId: string;
  classId: string | null;
  cafeteria: boolean;
  /** `null` si no come en el comedor; con comedor, siempre un booleano. */
  scholarship: boolean | null;
  /** Tipo de comida del catálogo (UUID), o `null` si no tiene (con comedor, siempre un UUID). */
  mealTypeId: string | null;
  observations: string | null;
}

/**
 * El cuerpo ya validado tal como llegó: igual que el alta, salvo que un tipo de comida ausente (`undefined`,
 * solo posible sin comedor) se distingue de `null`. La edición lo usa para conservar el tipo guardado.
 */
export type StudentBody = Omit<CreateStudentInput, 'mealTypeId'> & {
  mealTypeId: string | null | undefined;
};

export type ParseStudentBodyResult =
  { success: true; data: StudentBody } | { success: false; details: FieldError[] };

export type ParseCreateStudentResult =
  { success: true; data: CreateStudentInput } | { success: false; details: FieldError[] };

/**
 * Colapsa los espacios repetidos de un texto (y lo recorta, con la forma compuesta de los acentos) antes
 * de validarlo, como los nombres: la longitud se mide sobre lo que se guarda. Lo que no es texto pasa tal
 * cual y lo rechaza el esquema.
 */
const tidy = (value: unknown) => (typeof value === 'string' ? cleanName(value) : value);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Longitud en caracteres (puntos de código), como la mide el navegador con `Array.from`. */
const lengthOf = (text: string) => Array.from(text).length;

/**
 * Texto libre opcional con un máximo: ausente o `null` es «ninguno», un texto vacío tras recortarlo también
 * y cualquier otro tipo es `INVALID_FORMAT`. Solo se recorta (conserva los saltos de línea y los espacios
 * interiores).
 */
function optionalText(
  value: unknown,
  maxLength: number,
): { text: string | null } | { code: FieldErrorCode } {
  if (value === undefined || value === null) {
    return { text: null };
  }
  if (typeof value !== 'string') {
    return { code: 'INVALID_FORMAT' };
  }
  const text = value.trim();
  if (text === '') {
    return { text: null };
  }
  return lengthOf(text) > maxLength ? { code: 'INVALID_LENGTH' } : { text };
}

/**
 * Valida y limpia el cuerpo de `POST /api/students` con las reglas de la historia US14. El nombre y el
 * apellido siguen las mismas reglas que el registro (`USER_FIELD_SCHEMAS`); el curso y el comedor son
 * obligatorios y la clase, opcional. La beca es obligatoria con comedor; sin él, la del cuerpo se ignora. El
 * tipo de comida es el UUID de uno del catálogo del colegio (US-CONFIG-MEALS_c): obligatorio con comedor
 * (`REQUIRED`, US-CONFIG-MEALS_f) y opcional sin él, donde se valida y se guarda igual (US-CONFIG-MEALS_d). Aquí
 * solo se valida su formato, y que sea del colegio lo comprueba el repositorio. Un `foodType` de texto
 * libre del cuerpo se ignora como cualquier propiedad desconocida. Devuelve un `{ field, code }` por cada
 * campo inválido, sin detenerse en el primero y en el orden del formulario: `firstName`, `lastName`,
 * `courseId`, `classId`, `cafeteria`, `scholarship`, `mealTypeId` y `observations`; mientras `cafeteria` no
 * es válido no juzga la beca ni el tipo de comida. Ignora las propiedades desconocidas (el colegio y el estado no se
 * leen nunca del cuerpo).
 */
export function parseCreateStudentRequest(body: unknown): ParseCreateStudentResult {
  const parsed = parseStudentBody(body);
  if (!parsed.success) {
    return parsed;
  }
  return { success: true, data: { ...parsed.data, mealTypeId: parsed.data.mealTypeId ?? null } };
}

/**
 * Valida el cuerpo de un alumno (alta y edición comparten reglas y orden de errores) y devuelve el tipo de
 * comida tal como llegó: `undefined` si faltaba, `null` si llegó `null` y el UUID si lo trajo.
 */
export function parseStudentBody(body: unknown): ParseStudentBodyResult {
  const source = isRecord(body) ? body : {};
  const details: FieldError[] = [];

  const firstName = USER_FIELD_SCHEMAS.firstName.safeParse(tidy(source.firstName));
  if (!firstName.success) {
    details.push({
      field: 'firstName',
      code: firstName.error.issues[0]?.message as FieldErrorCode,
    });
  }
  const lastName = USER_FIELD_SCHEMAS.lastName.safeParse(tidy(source.lastName));
  if (!lastName.success) {
    details.push({ field: 'lastName', code: lastName.error.issues[0]?.message as FieldErrorCode });
  }

  let courseId = '';
  if (source.courseId === undefined || source.courseId === null) {
    details.push({ field: 'courseId', code: 'REQUIRED' });
  } else {
    const parsed = UUID.safeParse(source.courseId);
    if (parsed.success) {
      courseId = parsed.data;
    } else {
      details.push({ field: 'courseId', code: 'INVALID_FORMAT' });
    }
  }

  let classId: string | null = null;
  if (source.classId !== undefined && source.classId !== null) {
    const parsed = UUID.safeParse(source.classId);
    if (parsed.success) {
      classId = parsed.data;
    } else {
      details.push({ field: 'classId', code: 'INVALID_FORMAT' });
    }
  }

  let cafeteria: boolean | undefined;
  if (source.cafeteria === undefined || source.cafeteria === null) {
    details.push({ field: 'cafeteria', code: 'REQUIRED' });
  } else if (typeof source.cafeteria === 'boolean') {
    cafeteria = source.cafeteria;
  } else {
    details.push({ field: 'cafeteria', code: 'INVALID_FORMAT' });
  }

  let scholarship: boolean | null = null;
  let mealTypeId: string | null | undefined;
  if (cafeteria === true) {
    if (source.scholarship === undefined || source.scholarship === null) {
      details.push({ field: 'scholarship', code: 'REQUIRED' });
    } else if (typeof source.scholarship === 'boolean') {
      scholarship = source.scholarship;
    } else {
      details.push({ field: 'scholarship', code: 'INVALID_FORMAT' });
    }
  }
  // Sin comedor, la beca del cuerpo se ignora sin error (US-COMEDOR-2): en el alta queda nula y la edición
  // conserva la guardada. El tipo de comida, en cambio, se valida siempre que el comedor sea válido.
  if (cafeteria !== undefined) {
    if (source.mealTypeId === undefined) {
      mealTypeId = undefined;
    } else if (source.mealTypeId === null) {
      mealTypeId = null;
    } else {
      const parsed = UUID.safeParse(source.mealTypeId);
      if (parsed.success) {
        mealTypeId = parsed.data;
      } else {
        details.push({ field: 'mealTypeId', code: 'INVALID_FORMAT' });
      }
    }
    if (cafeteria && (source.mealTypeId === undefined || source.mealTypeId === null)) {
      details.push({ field: 'mealTypeId', code: 'REQUIRED' });
    }
  }

  const observations = optionalText(source.observations, OBSERVATIONS_MAX_LENGTH);
  if ('code' in observations) {
    details.push({ field: 'observations', code: observations.code });
  }

  if (
    details.length > 0 ||
    !firstName.success ||
    !lastName.success ||
    cafeteria === undefined ||
    'code' in observations
  ) {
    return { success: false, details };
  }
  return {
    success: true,
    data: {
      firstName: firstName.data,
      lastName: lastName.data,
      courseId,
      classId,
      cafeteria,
      scholarship,
      mealTypeId,
      observations: observations.text,
    },
  };
}
