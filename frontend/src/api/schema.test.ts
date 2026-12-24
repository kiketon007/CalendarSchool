import { describe, expectTypeOf, it } from 'vitest';
import type { components, paths } from './generated/schema';

// Comprobaciones de tipos: fallan en `npm run typecheck` si los tipos generados desde
// docs/api-spec.yml dejan de reflejar el contrato del registro.
type Schemas = components['schemas'];

describe('generated API types', () => {
  it('describe the registration request', () => {
    expectTypeOf<Schemas['RegisterRequest']>().toEqualTypeOf<{
      schoolName: string;
      municipalityCode: string;
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      privacyPolicyAccepted: true;
      captcha: Schemas['CaptchaToken'];
    }>();
    expectTypeOf<Schemas['CaptchaToken']['version']>().toEqualTypeOf<'v3' | 'v2'>();
  });

  it('describe the registration response without credentials', () => {
    expectTypeOf<Schemas['RegisterResponse']['data']['user']>().toEqualTypeOf<{
      id: string;
      email: string;
      firstName: string;
      lastName: string;
    }>();
    expectTypeOf<Schemas['RegisterResponse']['data']['school']>().toEqualTypeOf<{
      id: string;
      name: string;
      municipality: Schemas['Municipality'];
    }>();
  });

  it('include the registration error codes', () => {
    expectTypeOf<
      | 'VALIDATION_ERROR'
      | 'EMAIL_ALREADY_REGISTERED'
      | 'SCHOOL_ALREADY_REGISTERED'
      | 'CAPTCHA_CHALLENGE_REQUIRED'
      | 'CAPTCHA_FAILED'
      | 'TOO_MANY_REQUESTS'
    >().toExtend<Schemas['ErrorCode']>();
  });

  it('require the Retry-After header on 429 responses', () => {
    // Una cabecera opcional se tiparía como `number | undefined`.
    expectTypeOf<
      components['responses']['TooManyRequests']['headers']['Retry-After']
    >().toEqualTypeOf<number>();
  });

  it('describe field errors as { field, code }', () => {
    expectTypeOf<Schemas['FieldError']>().toEqualTypeOf<{
      field: string;
      code: Schemas['FieldErrorCode'];
    }>();
    expectTypeOf<Schemas['FieldErrorCode']>().toEqualTypeOf<
      | 'REQUIRED'
      | 'INVALID_LENGTH'
      | 'INVALID_FORMAT'
      | 'INVALID_CHARACTERS'
      | 'WEAK_PASSWORD'
      | 'DUPLICATE'
      | 'NOT_FOUND'
      | 'NOT_ALLOWED'
      | 'INVALID_RANGE'
      | 'TOO_LONG'
      | 'OVERLAP'
      | 'OUT_OF_RANGE'
    >();
  });

  it('keep the registration response body without tokens', () => {
    expectTypeOf<keyof Schemas['RegisterResponse']['data']>().toEqualTypeOf<'user' | 'school'>();
  });

  it('describe the refresh response with session, user and school', () => {
    expectTypeOf<Schemas['SessionResponse']['data']>().toEqualTypeOf<{
      session: Schemas['Session'];
      user: Schemas['SessionUser'];
      school: Schemas['SessionSchool'];
    }>();
    expectTypeOf<Schemas['Session']>().toEqualTypeOf<{ accessToken: string; expiresIn: 900 }>();
    expectTypeOf<Schemas['SessionUser']>().toEqualTypeOf<{
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      role: 'ADMIN' | 'MEMBER';
      defaultClassId: string | null;
    }>();
    expectTypeOf<Schemas['SessionSchool']>().toEqualTypeOf<{ id: string; name: string }>();
  });

  it('describe the login request', () => {
    expectTypeOf<Schemas['LoginRequest']>().toEqualTypeOf<{
      email: string;
      password: string;
      captcha: Schemas['CaptchaToken'];
    }>();
  });

  it('include the login error codes', () => {
    expectTypeOf<'INVALID_CREDENTIALS' | 'ACCOUNT_SUSPENDED'>().toExtend<Schemas['ErrorCode']>();
  });

  it('include the captcha unavailable code', () => {
    expectTypeOf<'CAPTCHA_UNAVAILABLE'>().toExtend<Schemas['ErrorCode']>();
  });

  it('include the session error codes', () => {
    expectTypeOf<'INVALID_SESSION' | 'ORIGIN_NOT_ALLOWED'>().toExtend<Schemas['ErrorCode']>();
  });

  it('describe the logout operation without a body and with the cookie header on 204', () => {
    type Logout = paths['/api/auth/logout']['post'];
    expectTypeOf<Logout['requestBody']>().toEqualTypeOf<undefined>();
    expectTypeOf<keyof Logout['responses']>().toEqualTypeOf<204 | 403 | 500 | 503>();
    // Una cabecera opcional se tiparía como `string | undefined`.
    expectTypeOf<Logout['responses'][204]['headers']['Set-Cookie']>().toEqualTypeOf<string>();
    expectTypeOf<
      Logout['responses'][204]['headers']['Cache-Control']
    >().toEqualTypeOf<'no-store'>();
  });

  it('describe the school users list as a protected operation without personal secrets', () => {
    type ListUsers = paths['/api/users']['get'];
    expectTypeOf<keyof ListUsers['responses']>().toEqualTypeOf<200 | 401 | 403 | 500 | 503>();
    expectTypeOf<Schemas['SchoolUser']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      role: 'ADMIN' | 'MEMBER';
      status: 'ACTIVE' | 'SUSPENDED';
      passwordResetPending: boolean;
      defaultClass: { id: string; name: string; courseName: string } | null;
      createdAt: string;
    }>();
    expectTypeOf<Schemas['SchoolUserListResponse']['data']>().toEqualTypeOf<
      Schemas['SchoolUser'][]
    >();
    expectTypeOf<'FORBIDDEN' | 'INVALID_SESSION'>().toExtend<Schemas['ErrorCode']>();
    // Una cabecera opcional se tiparía como `string | undefined`.
    expectTypeOf<
      components['responses']['Unauthorized']['headers']['WWW-Authenticate']
    >().toEqualTypeOf<'Bearer'>();
  });

  it('describe the user management operations as protected and one per action', () => {
    type ChangeRole = paths['/api/users/{id}/role']['put'];
    type Suspend = paths['/api/users/{id}/suspend']['post'];
    type Reactivate = paths['/api/users/{id}/reactivate']['post'];
    expectTypeOf<keyof ChangeRole['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<keyof Suspend['responses']>().toEqualTypeOf<
      200 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    // Reactivar nunca reduce los administradores: no tiene `409`.
    expectTypeOf<keyof Reactivate['responses']>().toEqualTypeOf<
      200 | 401 | 403 | 404 | 500 | 503
    >();
    expectTypeOf<Schemas['ChangeUserRoleRequest']>().toEqualTypeOf<{
      role: 'ADMIN' | 'MEMBER';
    }>();
    expectTypeOf<Schemas['SchoolUserResponse']['data']>().toEqualTypeOf<Schemas['SchoolUser']>();
    expectTypeOf<ChangeRole['parameters']['path']['id']>().toEqualTypeOf<string>();
    expectTypeOf<Suspend['requestBody']>().toEqualTypeOf<undefined>();
    expectTypeOf<Reactivate['requestBody']>().toEqualTypeOf<undefined>();
  });

  it('include the user management error codes', () => {
    expectTypeOf<'LAST_ADMIN_REQUIRED' | 'CANNOT_SUSPEND_SELF' | 'USER_NOT_ACTIVE'>().toExtend<
      Schemas['ErrorCode']
    >();
  });

  it('describe the invitations as protected operations that return the link only on creation', () => {
    type Create = paths['/api/invitations']['post'];
    type List = paths['/api/invitations']['get'];
    type Revoke = paths['/api/invitations/{id}/revoke']['post'];
    expectTypeOf<keyof Create['responses']>().toEqualTypeOf<201 | 400 | 401 | 403 | 500 | 503>();
    expectTypeOf<keyof List['responses']>().toEqualTypeOf<200 | 401 | 403 | 500 | 503>();
    expectTypeOf<keyof Revoke['responses']>().toEqualTypeOf<204 | 401 | 403 | 404 | 500 | 503>();
    expectTypeOf<Schemas['CreateInvitationRequest']>().toEqualTypeOf<{
      role: 'ADMIN' | 'MEMBER';
    }>();
    // La invitación nunca lleva el enlace ni el token: solo la respuesta de la creación trae `url`.
    expectTypeOf<Schemas['Invitation']>().toEqualTypeOf<{
      id: string;
      role: 'ADMIN' | 'MEMBER';
      createdBy: { id: string; firstName: string; lastName: string };
      createdAt: string;
      expiresAt: string;
    }>();
    expectTypeOf<Schemas['InvitationCreatedResponse']['data']>().toEqualTypeOf<{
      invitation: Schemas['Invitation'];
      url: string;
    }>();
    expectTypeOf<Schemas['InvitationListResponse']['data']>().toEqualTypeOf<
      Schemas['Invitation'][]
    >();
    expectTypeOf<Revoke['parameters']['path']['id']>().toEqualTypeOf<string>();
    expectTypeOf<Revoke['requestBody']>().toEqualTypeOf<undefined>();
  });

  it('include the invalid access link error code', () => {
    expectTypeOf<'ACCESS_LINK_INVALID'>().toExtend<Schemas['ErrorCode']>();
  });

  it('describe the public invitation operations, which need no session and never create one', () => {
    type Lookup = paths['/api/invitations/lookup']['post'];
    type Accept = paths['/api/invitations/accept']['post'];
    expectTypeOf<keyof Lookup['responses']>().toEqualTypeOf<
      200 | 410 | 413 | 415 | 429 | 500 | 503
    >();
    expectTypeOf<keyof Accept['responses']>().toEqualTypeOf<
      201 | 400 | 409 | 410 | 413 | 415 | 429 | 500 | 503
    >();
    expectTypeOf<Schemas['InvitationLookupRequest']>().toEqualTypeOf<{ token: string }>();
    expectTypeOf<Schemas['InvitationLookupResponse']['data']>().toEqualTypeOf<{
      school: { name: string };
      role: 'ADMIN' | 'MEMBER';
    }>();
    // El colegio y el rol salen de la invitación: el cuerpo no los declara.
    expectTypeOf<Schemas['AcceptInvitationRequest']>().toEqualTypeOf<{
      token: string;
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      privacyPolicyAccepted: true;
    }>();
    expectTypeOf<Schemas['InvitationAcceptedResponse']['data']>().toEqualTypeOf<{
      user: {
        id: string;
        firstName: string;
        lastName: string;
        email: string;
        role: 'ADMIN' | 'MEMBER';
      };
      school: { id: string; name: string };
    }>();
    // Aceptar no inicia sesión: la respuesta 201 no declara cabeceras de cookie.
    expectTypeOf<Accept['responses'][201]['headers']>().toEqualTypeOf<{
      'Cache-Control': 'no-store';
      [name: string]: unknown;
    }>();
  });

  it('describe the password reset as protected operations that return the link only on creation', () => {
    type Create = paths['/api/users/{id}/password-reset']['post'];
    type Revoke = paths['/api/users/{id}/password-reset/revoke']['post'];
    expectTypeOf<keyof Create['responses']>().toEqualTypeOf<
      201 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<keyof Revoke['responses']>().toEqualTypeOf<204 | 401 | 403 | 404 | 500 | 503>();
    // El restablecimiento nunca lleva el enlace ni el token: solo la respuesta de la creación trae `url`.
    expectTypeOf<Schemas['PasswordReset']>().toEqualTypeOf<{
      userId: string;
      createdAt: string;
      expiresAt: string;
    }>();
    expectTypeOf<Schemas['PasswordResetCreatedResponse']['data']>().toEqualTypeOf<{
      passwordReset: Schemas['PasswordReset'];
      url: string;
    }>();
    expectTypeOf<Create['parameters']['path']['id']>().toEqualTypeOf<string>();
    expectTypeOf<Create['requestBody']>().toEqualTypeOf<undefined>();
    expectTypeOf<Revoke['requestBody']>().toEqualTypeOf<undefined>();
  });

  it('describe the public password reset operations, which need no session and never create one', () => {
    type Lookup = paths['/api/password-resets/lookup']['post'];
    type Confirm = paths['/api/password-resets/confirm']['post'];
    expectTypeOf<keyof Lookup['responses']>().toEqualTypeOf<
      200 | 410 | 413 | 415 | 429 | 500 | 503
    >();
    expectTypeOf<keyof Confirm['responses']>().toEqualTypeOf<
      204 | 400 | 410 | 413 | 415 | 429 | 500 | 503
    >();
    expectTypeOf<Schemas['PasswordResetLookupRequest']>().toEqualTypeOf<{ token: string }>();
    expectTypeOf<Schemas['PasswordResetLookupResponse']['data']>().toEqualTypeOf<{
      school: { name: string };
      email: string;
    }>();
    // La cuenta sale del enlace: el cuerpo solo declara el token y la contraseña.
    expectTypeOf<Schemas['ConfirmPasswordResetRequest']>().toEqualTypeOf<{
      token: string;
      password: string;
    }>();
    // Confirmar no inicia sesión: la respuesta 204 no declara cabeceras de cookie.
    expectTypeOf<Confirm['responses'][204]['headers']>().toEqualTypeOf<{
      'Cache-Control': 'no-store';
      [name: string]: unknown;
    }>();
  });

  it('describe the courses as protected operations whose classes carry their tutor', () => {
    type Create = paths['/api/courses']['post'];
    type List = paths['/api/courses']['get'];
    expectTypeOf<keyof Create['responses']>().toEqualTypeOf<201 | 400 | 401 | 409 | 500 | 503>();
    expectTypeOf<keyof List['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<'COURSE_ALREADY_EXISTS'>().toExtend<Schemas['ErrorCode']>();
    // El cuerpo solo declara el nombre y las clases: ni el colegio ni el tutor los decide el cliente.
    expectTypeOf<Schemas['CreateCourseRequest']>().toEqualTypeOf<{
      name: string;
      classes: Schemas['CreateClassRequest'][];
    }>();
    expectTypeOf<Schemas['CreateClassRequest']>().toEqualTypeOf<{ name: string }>();
    // El tutor de una clase es el profesor que la tutoriza o `null` si no tiene.
    expectTypeOf<Schemas['SchoolClass']>().toEqualTypeOf<{
      id: string;
      name: string;
      tutor: Schemas['TutorSummary'] | null;
      studentCount: number;
      assignmentCount: number;
    }>();
    // Los alumnos del curso sin clase no viajan: son `Course.studentCount` menos la suma de las clases.
    expectTypeOf<Schemas['Course']>().toEqualTypeOf<{
      id: string;
      name: string;
      createdAt: string;
      classes: Schemas['SchoolClass'][];
      studentCount: number;
    }>();
    expectTypeOf<Schemas['CourseCreatedResponse']['data']>().toEqualTypeOf<{
      course: Schemas['Course'];
    }>();
    expectTypeOf<Schemas['CourseListResponse']['data']>().toEqualTypeOf<{
      courses: Schemas['Course'][];
    }>();
  });

  it('describe reading and editing a course, whose classes keep their id', () => {
    type Get = paths['/api/courses/{id}']['get'];
    type Put = paths['/api/courses/{id}']['put'];
    expectTypeOf<keyof Get['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Put['responses']>().toEqualTypeOf<200 | 400 | 401 | 404 | 409 | 500 | 503>();
    expectTypeOf<'COURSE_CHANGED'>().toExtend<Schemas['ErrorCode']>();
    expectTypeOf<'PROFESSOR_ALREADY_TUTOR'>().toExtend<Schemas['ErrorCode']>();
    // Una clase con `id` se conserva (renombrada); sin `id` se crea. El colegio no viaja. El `tutorId`
    // es opcional: omitido no cambia el tutor, `null` lo quita y un UUID lo asigna.
    expectTypeOf<Schemas['UpdateCourseRequest']>().toEqualTypeOf<{
      name: string;
      classes: Schemas['UpdateClassRequest'][];
    }>();
    expectTypeOf<Schemas['UpdateClassRequest']>().toEqualTypeOf<{
      id?: string;
      name: string;
      tutorId?: string | null;
    }>();
    expectTypeOf<Schemas['CourseResponse']['data']>().toEqualTypeOf<{
      course: Schemas['Course'];
    }>();
  });

  it('describe the impact of deleting a course and the delete itself', () => {
    type Impact = paths['/api/courses/{id}/impact']['get'];
    type Delete = paths['/api/courses/{id}']['delete'];
    expectTypeOf<keyof Impact['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Delete['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    // `studentCount` está en el contrato desde ya, siempre 0 hasta que existan los alumnos.
    expectTypeOf<Schemas['CourseImpact']>().toEqualTypeOf<{
      classCount: number;
      studentCount: number;
      constraintCount: number;
      assignmentCount: number;
    }>();
    expectTypeOf<Schemas['CourseImpactResponse']['data']>().toEqualTypeOf<{
      impact: Schemas['CourseImpact'];
    }>();
    expectTypeOf<Schemas['CourseDeletedResponse']['data']>().toEqualTypeOf<{
      deleted: Schemas['CourseImpact'];
    }>();
  });

  it('describe the professors as protected operations, with the subjects prepared but empty', () => {
    type Create = paths['/api/professors']['post'];
    type List = paths['/api/professors']['get'];
    expectTypeOf<keyof Create['responses']>().toEqualTypeOf<201 | 400 | 401 | 409 | 500 | 503>();
    expectTypeOf<keyof List['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<'CLASS_ALREADY_HAS_TUTOR'>().toExtend<Schemas['ErrorCode']>();
    expectTypeOf<'NOT_FOUND'>().toExtend<Schemas['FieldErrorCode']>();
    expectTypeOf<Schemas['ProfessorPosition']>().toEqualTypeOf<'DIRECTOR' | 'JEFE_ESTUDIOS'>();
    // El cuerpo solo declara lo que el cliente decide: ni el colegio ni las asignaturas.
    expectTypeOf<Schemas['CreateProfessorRequest']>().toEqualTypeOf<{
      firstName: string;
      lastName: string;
      position?: Schemas['ProfessorPosition'] | null;
      classId?: string | null;
    }>();
    expectTypeOf<Schemas['TutorSummary']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
    }>();
    expectTypeOf<Schemas['TutoredClass']>().toEqualTypeOf<{
      id: string;
      name: string;
      courseId: string;
      courseName: string;
    }>();
    // `subjects` lleva las asignaciones del profesor (US-PROF-ASSIGN).
    expectTypeOf<Schemas['Professor']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
      position: Schemas['ProfessorPosition'] | null;
      subjects: Schemas['ProfessorSubject'][];
      unavailableCount: number;
      tutoredClass: Schemas['TutoredClass'] | null;
    }>();
    expectTypeOf<Schemas['ProfessorResponse']['data']>().toEqualTypeOf<{
      professor: Schemas['Professor'];
    }>();
    expectTypeOf<Schemas['ProfessorListResponse']['data']>().toEqualTypeOf<{
      professors: Schemas['Professor'][];
    }>();
    // Editar un profesor (US12): `position` y `classId` admiten `null`, y `classId` ausente no toca la tutoría.
    expectTypeOf<Schemas['UpdateProfessorRequest']>().toEqualTypeOf<{
      firstName: string;
      lastName: string;
      position?: Schemas['ProfessorPosition'] | null;
      classId?: string | null;
    }>();
    expectTypeOf<Schemas['UpdateProfessorResponse']['data']>().toEqualTypeOf<{
      professor: Schemas['Professor'];
      replacedTutor: Schemas['TutorSummary'] | null;
    }>();
    type GetOne = paths['/api/professors/{id}']['get'];
    type Update = paths['/api/professors/{id}']['put'];
    expectTypeOf<keyof GetOne['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Update['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<'PROFESSOR_ALREADY_TUTOR'>().toExtend<Schemas['ErrorCode']>();
    // Borrar un profesor (US13): sin cuerpo; devuelve la clase que se quedó sin tutor, si tenía.
    type Delete = paths['/api/professors/{id}']['delete'];
    expectTypeOf<keyof Delete['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<Schemas['DeleteProfessorResponse']['data']>().toEqualTypeOf<{
      deleted: {
        freedClass: { id: string; name: string; courseName: string } | null;
      };
    }>();
  });

  it('describe the students as protected operations whose list leaves out the sensitive data', () => {
    type Create = paths['/api/students']['post'];
    type List = paths['/api/students']['get'];
    expectTypeOf<keyof Create['responses']>().toEqualTypeOf<201 | 400 | 401 | 500 | 503>();
    expectTypeOf<keyof List['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<'NOT_ALLOWED'>().toExtend<Schemas['FieldErrorCode']>();
    // El cuerpo solo declara lo que el cliente decide; la clase, la beca y los textos son opcionales.
    expectTypeOf<Schemas['CreateStudentRequest']>().toEqualTypeOf<{
      firstName: string;
      lastName: string;
      courseId: string;
      classId?: string | null;
      cafeteria: boolean;
      scholarship?: boolean | null;
      mealTypeId?: string | null;
      observations?: string | null;
    }>();
    // El curso y la clase pueden ser `null` (el curso se borró, o el alumno no tiene clase).
    expectTypeOf<Schemas['StudentSummary']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
      course: Schemas['StudentReference'] | null;
      class: Schemas['StudentReference'] | null;
      cafeteria: boolean;
      scholarship: boolean | null;
    }>();
    // Los datos sensibles solo salen en la respuesta del alta, nunca en el listado.
    expectTypeOf<keyof Schemas['StudentSummary']>().not.toExtend<'mealType' | 'observations'>();
    expectTypeOf<Schemas['Student']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
      course: Schemas['StudentReference'] | null;
      class: Schemas['StudentReference'] | null;
      cafeteria: boolean;
      scholarship: boolean | null;
      mealType: Schemas['StudentMealType'] | null;
      observations: string | null;
    }>();
    // El tipo de comida se lee con su nombre y su color actuales, el de la paleta de las asignaturas.
    expectTypeOf<Schemas['StudentMealType']>().toEqualTypeOf<{
      id: string;
      name: string;
      color: Schemas['SubjectColor'];
    }>();
    expectTypeOf<Schemas['StudentResponse']['data']>().toEqualTypeOf<{
      student: Schemas['Student'];
    }>();
    expectTypeOf<Schemas['StudentListResponse']['data']>().toEqualTypeOf<{
      students: Schemas['StudentSummary'][];
    }>();
  });

  it('describe reading and editing a student, whose body is the final state of the creation one', () => {
    type GetOne = paths['/api/students/{id}']['get'];
    type Update = paths['/api/students/{id}']['put'];
    expectTypeOf<keyof GetOne['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Update['responses']>().toEqualTypeOf<200 | 400 | 401 | 404 | 500 | 503>();
    // Mismos campos y reglas que el alta: lo que falta o es `null` deja el campo vacío.
    expectTypeOf<Schemas['UpdateStudentRequest']>().toEqualTypeOf<
      Schemas['CreateStudentRequest']
    >();
    // Los dos devuelven el alumno completo, con los datos sensibles que el listado no trae.
    expectTypeOf<GetOne['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['StudentResponse']
    >();
    expectTypeOf<Update['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['StudentResponse']
    >();
  });

  it('describe deleting a student, which takes no body and answers with the deleted id', () => {
    type Delete = paths['/api/students/{id}']['delete'];
    expectTypeOf<keyof Delete['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<Delete['requestBody']>().toEqualTypeOf<undefined>();
    expectTypeOf<Schemas['DeleteStudentResponse']['data']>().toEqualTypeOf<{
      deleted: { id: string };
    }>();
  });

  it('describe the calendars as operations that anyone reads and only an administrator creates', () => {
    type Create = paths['/api/calendars']['post'];
    type List = paths['/api/calendars']['get'];
    expectTypeOf<keyof Create['responses']>().toEqualTypeOf<
      201 | 400 | 401 | 403 | 409 | 500 | 503
    >();
    expectTypeOf<keyof List['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<'CALENDAR_ALREADY_EXISTS'>().toExtend<Schemas['ErrorCode']>();
    expectTypeOf<Schemas['CalendarPeriod']>().toEqualTypeOf<{
      type: 'SESSION' | 'BREAK';
      startTime: string;
      endTime: string;
    }>();
    expectTypeOf<Schemas['CreateCalendarRequest']>().toEqualTypeOf<{
      name: string;
      periods: Schemas['CalendarPeriod'][];
      courseIds?: string[];
    }>();
    expectTypeOf<Schemas['Calendar']>().toEqualTypeOf<{
      id: string;
      name: string;
      periods: Schemas['CalendarPeriod'][];
      courses: { id: string; name: string }[];
      createdAt: string;
    }>();
    expectTypeOf<Schemas['CalendarResponse']['data']>().toEqualTypeOf<{
      calendar: Schemas['Calendar'];
    }>();
    expectTypeOf<Schemas['CalendarListResponse']['data']>().toEqualTypeOf<{
      calendars: Schemas['Calendar'][];
    }>();
  });

  it('describe reading and editing one calendar, which only an administrator edits', () => {
    type Get = paths['/api/calendars/{id}']['get'];
    type Update = paths['/api/calendars/{id}']['put'];
    expectTypeOf<keyof Get['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Update['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<Update['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['UpdateCalendarRequest']
    >();
    expectTypeOf<Schemas['UpdateCalendarRequest']>().toEqualTypeOf<{
      name: string;
      periods: Schemas['CalendarPeriod'][];
      courseIds?: string[];
    }>();
    expectTypeOf<Get['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['CalendarResponse']
    >();
    expectTypeOf<Update['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['CalendarResponse']
    >();
  });

  it('describe deleting a calendar, which takes no body and answers with the deleted id and the freed courses', () => {
    type Delete = paths['/api/calendars/{id}']['delete'];
    expectTypeOf<keyof Delete['responses']>().toEqualTypeOf<200 | 401 | 403 | 404 | 500 | 503>();
    expectTypeOf<Delete['requestBody']>().toEqualTypeOf<undefined>();
    expectTypeOf<Schemas['DeleteCalendarResponse']['data']>().toEqualTypeOf<{
      deleted: { id: string; courseCount: number };
    }>();
  });

  it('describe the subjects as operations that anyone reads and only an administrator creates', () => {
    type Create = paths['/api/subjects']['post'];
    type List = paths['/api/subjects']['get'];
    expectTypeOf<keyof Create['responses']>().toEqualTypeOf<
      201 | 400 | 401 | 403 | 409 | 500 | 503
    >();
    expectTypeOf<keyof List['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<'SUBJECT_ALREADY_EXISTS'>().toExtend<Schemas['ErrorCode']>();
    expectTypeOf<'SUBJECT_CODE_ALREADY_EXISTS'>().toExtend<Schemas['ErrorCode']>();
    expectTypeOf<Schemas['SubjectType']>().toEqualTypeOf<'CORE' | 'ELECTIVE' | 'CUSTOM'>();
    expectTypeOf<Schemas['SubjectStatus']>().toEqualTypeOf<'ACTIVE' | 'INACTIVE'>();
    expectTypeOf<Schemas['SubjectColor']>().toEqualTypeOf<
      | 'blue'
      | 'indigo'
      | 'purple'
      | 'pink'
      | 'red'
      | 'orange'
      | 'yellow'
      | 'green'
      | 'teal'
      | 'cyan'
      | 'brown'
      | 'gray'
    >();
    // El cuerpo solo declara lo que el cliente decide: ni el colegio ni la fecha de alta.
    expectTypeOf<Schemas['CreateSubjectRequest']>().toEqualTypeOf<{
      name: string;
      code?: string | null;
      type: Schemas['SubjectType'];
      status: Schemas['SubjectStatus'];
      description?: string | null;
      color: Schemas['SubjectColor'];
      courses: { courseId: string; sessionsPerWeek: number }[];
    }>();
    expectTypeOf<Schemas['SubjectCourse']>().toEqualTypeOf<{
      id: string;
      name: string;
      sessionsPerWeek: number;
      constraintCount: number;
      assignmentCount: number;
    }>();
    expectTypeOf<Schemas['Subject']>().toEqualTypeOf<{
      id: string;
      name: string;
      code: string | null;
      type: Schemas['SubjectType'];
      status: Schemas['SubjectStatus'];
      description: string | null;
      color: Schemas['SubjectColor'];
      courses: Schemas['SubjectCourse'][];
      createdAt: string;
    }>();
    expectTypeOf<Schemas['SubjectResponse']['data']>().toEqualTypeOf<{
      subject: Schemas['Subject'];
    }>();
    expectTypeOf<Schemas['SubjectListResponse']['data']>().toEqualTypeOf<{
      subjects: Schemas['Subject'][];
    }>();
  });

  it('describe reading and editing one subject, which only an administrator edits', () => {
    type Get = paths['/api/subjects/{id}']['get'];
    type Update = paths['/api/subjects/{id}']['put'];
    expectTypeOf<keyof Get['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Update['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<Update['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['UpdateSubjectRequest']
    >();
    // Es el estado final: la misma forma que el alta.
    expectTypeOf<Schemas['UpdateSubjectRequest']>().toEqualTypeOf<
      Schemas['CreateSubjectRequest']
    >();
    expectTypeOf<Get['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['SubjectResponse']
    >();
    expectTypeOf<Update['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['SubjectResponse']
    >();
  });

  it('describe deleting a subject, which takes no body and answers with the deleted id', () => {
    type Delete = paths['/api/subjects/{id}']['delete'];
    expectTypeOf<keyof Delete['responses']>().toEqualTypeOf<200 | 401 | 403 | 404 | 500 | 503>();
    expectTypeOf<Delete['requestBody']>().toEqualTypeOf<undefined>();
    expectTypeOf<Delete['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['DeleteSubjectResponse']
    >();
    expectTypeOf<Schemas['DeleteSubjectResponse']['data']>().toEqualTypeOf<{
      deleted: { id: string };
    }>();
  });

  it('describe the meal types of the school, which both roles read and only an administrator creates and recolors', () => {
    type List = paths['/api/meal-types']['get'];
    type Create = paths['/api/meal-types']['post'];
    expectTypeOf<keyof List['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<keyof Create['responses']>().toEqualTypeOf<
      201 | 400 | 401 | 403 | 409 | 500 | 503
    >();
    expectTypeOf<List['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['MealTypeListResponse']
    >();
    expectTypeOf<Create['responses'][201]['content']['application/json']>().toEqualTypeOf<
      Schemas['MealTypeResponse']
    >();
    expectTypeOf<Create['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['CreateMealTypeRequest']
    >();
    expectTypeOf<Schemas['CreateMealTypeRequest']>().toEqualTypeOf<{ name: string }>();
    expectTypeOf<Schemas['MealType']>().toEqualTypeOf<{
      id: string;
      name: string;
      color: Schemas['SubjectColor'];
      isDefault: boolean;
      createdAt: string;
    }>();
    type ChangeColor = paths['/api/meal-types/{id}']['patch'];
    expectTypeOf<keyof ChangeColor['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<ChangeColor['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['MealTypeResponse']
    >();
    expectTypeOf<ChangeColor['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['UpdateMealTypeRequest']
    >();
    expectTypeOf<NonNullable<Schemas['UpdateMealTypeRequest']['color']>>().toEqualTypeOf<
      Schemas['SubjectColor']
    >();
    expectTypeOf<
      NonNullable<Schemas['UpdateMealTypeRequest']['isDefault']>
    >().toEqualTypeOf<boolean>();
    expectTypeOf<Schemas['MealTypeResponse']['data']>().toEqualTypeOf<{
      mealType: Schemas['MealType'];
    }>();
    expectTypeOf<Schemas['MealTypeListResponse']['data']>().toEqualTypeOf<{
      mealTypes: Schemas['MealType'][];
    }>();
    expectTypeOf<'MEAL_TYPE_ALREADY_EXISTS'>().toExtend<Schemas['ErrorCode']>();
    expectTypeOf<'MEAL_TYPE_COLOR_IN_USE'>().toExtend<Schemas['ErrorCode']>();
    expectTypeOf<'MEAL_TYPE_LIMIT_REACHED'>().toExtend<Schemas['ErrorCode']>();
  });

  it('describe the workload of a course, which only an administrator changes', () => {
    type Get = paths['/api/courses/{id}/workload']['get'];
    type Patch = paths['/api/courses/{id}/workload']['patch'];
    expectTypeOf<keyof Get['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Patch['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 500 | 503
    >();
    expectTypeOf<Get['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['CourseWorkloadResponse']
    >();
    expectTypeOf<Patch['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['CourseWorkloadResponse']
    >();
    expectTypeOf<Patch['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['UpdateCourseWorkloadRequest']
    >();
    // Solo viajan las filas que cambian, enteras; `null` quita la asignatura (o la regla).
    expectTypeOf<Schemas['UpdateCourseWorkloadRequest']>().toEqualTypeOf<{
      changes: Schemas['CourseWorkloadChange'][];
    }>();
    expectTypeOf<Schemas['CourseWorkloadChange']>().toEqualTypeOf<{
      subjectId: string;
      sessionsPerWeek: number | null;
      maxPerDay: number | null;
      blockSize: number | null;
    }>();
    expectTypeOf<Schemas['CourseWorkloadSubject']['sessionsPerWeek']>().toEqualTypeOf<
      number | null
    >();
    expectTypeOf<Schemas['CourseWorkloadSubject']['maxPerDay']>().toEqualTypeOf<number | null>();
    expectTypeOf<Schemas['CourseWorkloadSubject']['blockSize']>().toEqualTypeOf<number | null>();
    expectTypeOf<Schemas['CourseWorkloadSubject']['constraintCount']>().toEqualTypeOf<number>();
    expectTypeOf<Schemas['CourseWorkloadSubject']['assignmentCount']>().toEqualTypeOf<number>();
    expectTypeOf<Schemas['CourseWorkloadSubject']['forbiddenSlots']>().toEqualTypeOf<
      Schemas['SlotCell'][]
    >();
    expectTypeOf<Schemas['CourseWorkloadSubject']['preferredSlotCount']>().toEqualTypeOf<number>();
    expectTypeOf<Schemas['CourseWorkloadSubject']['warnings']>().toEqualTypeOf<
      Schemas['WorkloadWarning'][]
    >();
    expectTypeOf<Schemas['CourseWorkload']['availableSessions']>().toEqualTypeOf<number | null>();
    expectTypeOf<Schemas['CourseWorkload']['calendar']>().toEqualTypeOf<{
      id: string;
      name: string;
      sessionsPerDay: number;
      maxConsecutiveSessions: number;
      sessionGroups: number[];
    } | null>();
    expectTypeOf<Schemas['WorkloadWarningCode']>().toEqualTypeOf<
      | 'COURSE_WITHOUT_CALENDAR'
      | 'WORKLOAD_EXCEEDS_SLOTS'
      | 'BLOCK_LARGER_THAN_LOAD'
      | 'SUBJECT_DOES_NOT_FIT'
      | 'SLOTS_OUTSIDE_CALENDAR'
      | 'PREFERRED_SLOTS_FORBIDDEN'
    >();
    expectTypeOf<Schemas['WorkloadWarning']>().toEqualTypeOf<{
      code: Schemas['WorkloadWarningCode'];
      assigned?: number;
      available?: number;
      count?: number;
    }>();
  });

  it('describe the forbidden slots of a subject in a course', () => {
    type Get = paths['/api/courses/{courseId}/subjects/{subjectId}/forbidden-slots']['get'];
    type Put = paths['/api/courses/{courseId}/subjects/{subjectId}/forbidden-slots']['put'];
    expectTypeOf<keyof Get['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Put['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<Get['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['SubjectSlotRuleResponse']
    >();
    expectTypeOf<Put['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['SubjectSlotRuleResponse']
    >();
    expectTypeOf<Put['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['UpdateSubjectSlotsRequest']
    >();
    expectTypeOf<Schemas['UpdateSubjectSlotsRequest']>().toEqualTypeOf<{
      slots: Schemas['SlotCell'][];
    }>();
    expectTypeOf<Schemas['SlotCell']>().toEqualTypeOf<{
      dayOfWeek: number;
      sessionNumber: number;
    }>();
    expectTypeOf<Schemas['SubjectSlotRuleResponse']['data']>().toEqualTypeOf<{
      slotRule: Schemas['SubjectSlotRule'];
    }>();
    expectTypeOf<Schemas['SubjectSlotRule']['slots']>().toEqualTypeOf<Schemas['SlotCell'][]>();
    expectTypeOf<Schemas['SubjectSlotRule']['outsideCalendarCount']>().toEqualTypeOf<number>();
    expectTypeOf<Schemas['SubjectSlotRule']['calendar']>().toEqualTypeOf<{
      id: string;
      name: string;
      periods: Schemas['CalendarPeriod'][];
    } | null>();
    expectTypeOf<Schemas['SubjectSlotRule']['subject']>().toEqualTypeOf<{
      id: string;
      name: string;
      code: string | null;
      color: Schemas['SubjectColor'];
      sessionsPerWeek: number;
      maxPerDay: number | null;
      blockSize: number | null;
    }>();
    expectTypeOf<'COURSE_HAS_NO_CALENDAR'>().toExtend<Schemas['ErrorCode']>();
    // Solo las respuestas de las preferidas llevan las prohibidas de la pareja.
    expectTypeOf<Schemas['SubjectSlotRule']['forbiddenSlots']>().toEqualTypeOf<
      Schemas['SlotCell'][] | undefined
    >();
  });

  it('describe the preferred slots of a subject in a course', () => {
    type Get = paths['/api/courses/{courseId}/subjects/{subjectId}/preferred-slots']['get'];
    type Put = paths['/api/courses/{courseId}/subjects/{subjectId}/preferred-slots']['put'];
    expectTypeOf<keyof Get['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Put['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<Get['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['SubjectSlotRuleResponse']
    >();
    expectTypeOf<Put['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['SubjectSlotRuleResponse']
    >();
    expectTypeOf<Put['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['UpdateSubjectSlotsRequest']
    >();
  });

  it('describe the list of scheduling constraints, which anyone reads', () => {
    type Get = paths['/api/constraints']['get'];
    expectTypeOf<keyof Get['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<Get['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['ListConstraintsResponse']
    >();
    expectTypeOf<Schemas['ListConstraintsResponse']['data']['constraints']>().toEqualTypeOf<
      Schemas['SchedulingConstraint'][]
    >();
    expectTypeOf<Schemas['ConstraintType']>().toEqualTypeOf<
      'MAX_PER_DAY' | 'BLOCK' | 'FORBIDDEN_SLOTS' | 'PREFERRED_SLOTS'
    >();
    expectTypeOf<Schemas['SchedulingConstraint']>().toEqualTypeOf<{
      id: string;
      type: Schemas['ConstraintType'];
      course: { id: string; name: string };
      subject: {
        id: string;
        name: string;
        code: string | null;
        color: Schemas['SubjectColor'];
        status: Schemas['SubjectStatus'];
      };
      maxPerDay: number | null;
      blockSize: number | null;
      slotCount: number | null;
      warnings: Schemas['WorkloadWarning'][];
    }>();
  });

  it('describe the availability of a professor, which anyone reads and writes', () => {
    type Path = paths['/api/professors/{id}/availability'];
    expectTypeOf<keyof Path['get']['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Path['put']['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 404 | 500 | 503
    >();
    expectTypeOf<Path['get']['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['ProfessorAvailabilityResponse']
    >();
    expectTypeOf<Path['put']['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['ProfessorAvailabilityResponse']
    >();
    expectTypeOf<Path['put']['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['UpdateProfessorAvailabilityRequest']
    >();
    expectTypeOf<Schemas['ProfessorUnavailability']>().toEqualTypeOf<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
    }>();
    expectTypeOf<Schemas['UpdateProfessorAvailabilityRequest']>().toEqualTypeOf<{
      unavailable: Schemas['ProfessorUnavailability'][];
    }>();
    expectTypeOf<Schemas['ProfessorAvailabilityResponse']['data']>().toEqualTypeOf<{
      availability: { professorId: string; unavailable: Schemas['ProfessorUnavailability'][] };
    }>();
  });

  it('describe the dining calendars, which only an administrator reads and writes', () => {
    type Collection = paths['/api/dining/calendars'];
    type One = paths['/api/dining/calendars/{id}'];
    type Days = paths['/api/dining/calendars/{id}/days'];
    type Price = paths['/api/dining/calendars/{id}/price'];
    type Archive = paths['/api/dining/calendars/{id}/archive'];
    expectTypeOf<keyof Collection['get']['responses']>().toEqualTypeOf<
      200 | 401 | 403 | 500 | 503
    >();
    expectTypeOf<keyof Collection['post']['responses']>().toEqualTypeOf<
      201 | 400 | 401 | 403 | 409 | 500 | 503
    >();
    expectTypeOf<keyof One['get']['responses']>().toEqualTypeOf<
      200 | 401 | 403 | 404 | 500 | 503
    >();
    expectTypeOf<keyof One['patch']['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<keyof Days['put']['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<keyof Price['put']['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<keyof Archive['post']['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<
      NonNullable<Archive['post']['requestBody']>['content']['application/json']
    >().toEqualTypeOf<Schemas['ArchiveDiningCalendarRequest']>();
    expectTypeOf<Schemas['ArchiveDiningCalendarRequest']>().toEqualTypeOf<{
      confirmDaysWithoutList?: boolean;
    }>();
    expectTypeOf<Schemas['DiningCalendar']['daysWithoutList']>().toEqualTypeOf<string[]>();
    expectTypeOf<
      Collection['get']['responses'][200]['content']['application/json']
    >().toEqualTypeOf<Schemas['DiningCalendarListResponse']>();
    expectTypeOf<Collection['post']['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['CreateDiningCalendarRequest']
    >();
    expectTypeOf<One['patch']['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['UpdateDiningCalendarRequest']
    >();
    expectTypeOf<Days['put']['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['ReplaceDiningClosedDaysRequest']
    >();
    expectTypeOf<Price['put']['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['ChangeDiningPriceRequest']
    >();
    expectTypeOf<Archive['post']['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['DiningCalendarResponse']
    >();
    expectTypeOf<
      | 'DINING_CALENDAR_ALREADY_EXISTS'
      | 'DINING_CALENDAR_ALREADY_ACTIVE'
      | 'DINING_CALENDAR_ARCHIVED'
    >().toExtend<Schemas['ErrorCode']>();
    expectTypeOf<Schemas['IsoDate']>().toEqualTypeOf<string>();
    expectTypeOf<Schemas['DiningPrice']>().toEqualTypeOf<{
      effectiveFrom: string;
      priceCents: number;
    }>();
    expectTypeOf<Schemas['DiningCalendarSummary']>().toEqualTypeOf<{
      id: string;
      name: string;
      startDate: string;
      endDate: string;
      archivedAt: string | null;
    }>();
    expectTypeOf<Schemas['DiningCalendar']>().toExtend<Schemas['DiningCalendarSummary']>();
    expectTypeOf<Schemas['DiningCalendar']['closedDays']>().toEqualTypeOf<string[]>();
    expectTypeOf<Schemas['DiningCalendar']['prices']>().toEqualTypeOf<Schemas['DiningPrice'][]>();
    expectTypeOf<Schemas['CreateDiningCalendarRequest']>().toEqualTypeOf<{
      name: string;
      startDate: string;
      endDate: string;
      priceCents: number;
    }>();
    expectTypeOf<Schemas['UpdateDiningCalendarRequest']>().toEqualTypeOf<{
      name?: string;
      startDate?: string;
      endDate?: string;
    }>();
    expectTypeOf<Schemas['ReplaceDiningClosedDaysRequest']>().toEqualTypeOf<{
      closedDays: string[];
    }>();
    expectTypeOf<Schemas['ChangeDiningPriceRequest']>().toEqualTypeOf<{ priceCents: number }>();
    expectTypeOf<Schemas['DiningCalendarListResponse']['data']>().toEqualTypeOf<{
      calendars: Schemas['DiningCalendarSummary'][];
    }>();
    expectTypeOf<Schemas['DiningCalendarResponse']['data']>().toEqualTypeOf<{
      calendar: Schemas['DiningCalendar'];
    }>();
  });

  it('describe the dining attendance, which an administrator and a member both write for today', () => {
    type Today = paths['/api/dining/today'];
    type Attendance = paths['/api/dining/attendance/classes/{classId}/days/{date}'];
    expectTypeOf<keyof Today['get']['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<keyof Attendance['get']['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 500 | 503
    >();
    expectTypeOf<keyof Attendance['put']['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<Today['get']['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['DiningTodayResponse']
    >();
    expectTypeOf<
      Attendance['put']['responses'][200]['content']['application/json']
    >().toEqualTypeOf<Schemas['DiningAttendanceResponse']>();
    expectTypeOf<Attendance['put']['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['SaveDiningAttendanceRequest']
    >();
    expectTypeOf<'DINING_DAY_NOT_OPEN' | 'DINING_CALENDAR_DAYS_WITHOUT_LIST'>().toExtend<
      Schemas['ErrorCode']
    >();
    expectTypeOf<Schemas['DiningDayStatus']>().toEqualTypeOf<
      'OPEN' | 'WEEKEND' | 'CLOSED' | 'FUTURE' | 'OUTSIDE_PERIOD' | 'NO_ACTIVE_CALENDAR'
    >();
    expectTypeOf<Schemas['DiningToday']>().toEqualTypeOf<{
      date: string;
      status: Schemas['DiningDayStatus'];
      attendees: number;
    }>();
    expectTypeOf<Schemas['DiningAttendanceStudent']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
      mealType: Schemas['StudentMealType'] | null;
      attended: boolean;
      added: boolean;
    }>();
    expectTypeOf<Schemas['DiningAddableStudent']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
      mealType: Schemas['StudentMealType'] | null;
    }>();
    expectTypeOf<Schemas['DiningAttendance']>().toEqualTypeOf<{
      date: string;
      status: Schemas['DiningDayStatus'];
      class: { id: string; name: string };
      course: { id: string; name: string };
      listSaved: boolean;
      savedAt: string | null;
      students: Schemas['DiningAttendanceStudent'][];
      addableStudents: Schemas['DiningAddableStudent'][];
    }>();
    expectTypeOf<Schemas['SaveDiningAttendanceRequest']>().toEqualTypeOf<{
      changes?: { studentId: string; attended: boolean; mealTypeId?: string }[];
      removals?: string[];
    }>();
  });

  it('describe the dining report, which only an administrator reads', () => {
    type Report = paths['/api/dining/calendars/{id}/report'];
    expectTypeOf<keyof Report['get']['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 403 | 404 | 500 | 503
    >();
    expectTypeOf<Report['get']['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['DiningReportResponse']
    >();
    expectTypeOf<Schemas['DiningReportDayStatus']>().toEqualTypeOf<
      'PENDING' | 'NO_LIST' | 'INCOMPLETE' | 'COMPLETE'
    >();
    expectTypeOf<Schemas['DiningReportTotals']>().toEqualTypeOf<{
      attendees: number;
      costCents: number;
      daysWithoutList: number;
      incompleteDays: number;
      pendingDays: number;
    }>();
    expectTypeOf<Schemas['DiningReportClass']>().toEqualTypeOf<{
      classId: string;
      className: string;
      courseName: string;
      attendees: number;
      costCents: number;
    }>();
    expectTypeOf<Schemas['DiningReportDay']['classes']>().toEqualTypeOf<
      Schemas['DiningReportDayClass'][] | null
    >();
    expectTypeOf<Schemas['DiningReport']['upToToday']>().toEqualTypeOf<boolean>();
    expectTypeOf<Schemas['DiningToday']['attendees']>().toEqualTypeOf<number>();
  });

  it('describe the assignments of the professors of a course, which anyone reads and writes', () => {
    type Path = paths['/api/courses/{id}/assignments'];
    expectTypeOf<keyof Path['get']['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof Path['put']['responses']>().toEqualTypeOf<
      200 | 400 | 401 | 404 | 500 | 503
    >();
    expectTypeOf<Path['get']['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['CourseAssignmentsResponse']
    >();
    expectTypeOf<Path['put']['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['CourseAssignmentsResponse']
    >();
    expectTypeOf<Path['put']['requestBody']['content']['application/json']>().toEqualTypeOf<
      Schemas['UpdateCourseAssignmentsRequest']
    >();
    expectTypeOf<Schemas['CourseAssignment']>().toEqualTypeOf<{
      subjectId: string;
      classId: string;
      professorId: string;
    }>();
    expectTypeOf<Schemas['UpdateCourseAssignmentsRequest']>().toEqualTypeOf<{
      assignments: Schemas['CourseAssignment'][];
    }>();
    expectTypeOf<Schemas['ProfessorSubject']>().toEqualTypeOf<{
      subjectId: string;
      subjectName: string;
      courseId: string;
      courseName: string;
      classId: string;
      className: string;
      sessionsPerWeek: number;
    }>();
    expectTypeOf<Schemas['CourseAssignments']['classes'][number]['tutor']>().toEqualTypeOf<
      Schemas['TutorSummary'] | null
    >();
    expectTypeOf<Schemas['CourseAssignments']['subjects'][number]>().toEqualTypeOf<{
      id: string;
      name: string;
      code: string | null;
      color: Schemas['SubjectColor'];
      status: Schemas['SubjectStatus'];
      sessionsPerWeek: number;
    }>();
    expectTypeOf<Schemas['CourseAssignmentsResponse']['data']>().toEqualTypeOf<{
      assignments: Schemas['CourseAssignments'];
    }>();
  });

  it('describe the municipality catalog', () => {
    expectTypeOf<Schemas['Municipality']>().toEqualTypeOf<{
      code: string;
      name: string;
      province: string;
    }>();
    expectTypeOf<Schemas['MunicipalityListResponse']['data']>().toEqualTypeOf<
      Schemas['Municipality'][]
    >();
  });

  it('describe the summary of the teaching load of the professors, which anyone reads', () => {
    type Get = paths['/api/professors/summary']['get'];
    expectTypeOf<keyof Get['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<Get['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['ProfessorsSummaryResponse']
    >();
    expectTypeOf<Schemas['ProfessorsSummaryResponse']['data']['summary']>().toEqualTypeOf<
      Schemas['ProfessorsSummary']
    >();
    expectTypeOf<Schemas['ProfessorsSummary']>().toEqualTypeOf<{
      maxTeachingMinutes: 1380;
      professors: Schemas['ProfessorLoad'][];
      unassigned: Schemas['UnassignedCourse'][];
    }>();
    expectTypeOf<Schemas['ProfessorLoad']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
      subjects: Schemas['ProfessorSubject'][];
      courses: Schemas['ProfessorLoadRef'][];
      calendars: Schemas['ProfessorLoadCalendar'][];
      sessionsPerWeek: number;
      minMinutes: number;
      maxMinutes: number;
      status: 'NO_LOAD' | 'FITS' | 'MAY_EXCEED' | 'EXCEEDS';
      warnings: Schemas['ProfessorLoadWarning'][];
    }>();
    expectTypeOf<Schemas['ProfessorLoadCalendar']>().toEqualTypeOf<{
      calendar: Schemas['ProfessorLoadRef'];
      sessions: number;
      available: number;
      minMinutes: number;
      maxMinutes: number;
    }>();
    expectTypeOf<Schemas['ProfessorLoadWarning']>().toEqualTypeOf<{
      code:
        | 'EXCEEDS_MAX_HOURS'
        | 'MAY_EXCEED_MAX_HOURS'
        | 'AVAILABILITY_INSUFFICIENT'
        | 'COURSE_WITHOUT_CALENDAR'
        | 'SEVERAL_CALENDARS';
      calendar?: Schemas['ProfessorLoadRef'];
      course?: Schemas['ProfessorLoadRef'];
      sessions?: number;
      available?: number;
      assignmentCount?: number;
      calendarCount?: number;
    }>();
    expectTypeOf<Schemas['UnassignedCourse']>().toEqualTypeOf<{
      courseId: string;
      courseName: string;
      missingCount: number;
    }>();
  });

  it('describe the readiness to generate the timetables, which anyone reads', () => {
    type Get = paths['/api/schedule/readiness']['get'];
    expectTypeOf<keyof Get['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<Get['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['ScheduleReadinessResponse']
    >();
    expectTypeOf<Schemas['ScheduleReadinessResponse']['data']['readiness']>().toEqualTypeOf<
      Schemas['ScheduleReadiness']
    >();
    expectTypeOf<Schemas['ScheduleReadiness']>().toEqualTypeOf<{
      ready: boolean;
      blocking: Schemas['ReadinessIssue'][];
      warnings: Schemas['ReadinessIssue'][];
    }>();
    expectTypeOf<Schemas['ReadinessIssueCode']>().toEqualTypeOf<
      | 'SCHOOL_WITHOUT_COURSES'
      | 'COURSE_WITHOUT_CALENDAR'
      | 'WORKLOAD_EXCEEDS_SLOTS'
      | 'BLOCK_LARGER_THAN_LOAD'
      | 'SUBJECT_DOES_NOT_FIT'
      | 'SUBJECT_DOES_NOT_FIT_WITH_PROFESSOR'
      | 'CLASSES_WITHOUT_PROFESSOR'
      | 'EXCEEDS_MAX_HOURS'
      | 'AVAILABILITY_INSUFFICIENT'
      | 'SUBJECT_INACTIVE'
      | 'COURSE_WITHOUT_CLASSES'
      | 'COURSE_WITHOUT_SUBJECTS'
      | 'WORKLOAD_BELOW_SLOTS'
      | 'MAY_EXCEED_MAX_HOURS'
      | 'SEVERAL_CALENDARS'
      | 'SLOTS_OUTSIDE_CALENDAR'
      | 'PREFERRED_SLOTS_FORBIDDEN'
    >();
    expectTypeOf<Schemas['ReadinessIssue']>().toEqualTypeOf<{
      code: Schemas['ReadinessIssueCode'];
      course?: Schemas['ReadinessRef'];
      subject?: Schemas['ReadinessRef'];
      schoolClass?: Schemas['ReadinessRef'];
      calendar?: Schemas['ReadinessRef'];
      professor?: Schemas['ReadinessProfessor'];
      classes?: Schemas['ReadinessRef'][];
      courses?: Schemas['ReadinessRef'][];
      assigned?: number;
      available?: number;
      sessions?: number;
      count?: number;
      missingCount?: number;
    }>();
    expectTypeOf<Schemas['ReadinessRef']>().toEqualTypeOf<{ id: string; name: string }>();
    expectTypeOf<Schemas['ReadinessProfessor']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
    }>();
  });

  it('describe the timetable generation, started by admins and read by anyone', () => {
    type Post = paths['/api/schedule/generate']['post'];
    type Current = paths['/api/schedule/generate']['get'];
    type ById = paths['/api/schedule/generate/{id}'];
    expectTypeOf<keyof Post['responses']>().toEqualTypeOf<
      202 | 400 | 401 | 403 | 409 | 500 | 503
    >();
    expectTypeOf<NonNullable<Post['requestBody']>['content']['application/json']>().toEqualTypeOf<
      Schemas['StartGenerationRequest']
    >();
    expectTypeOf<Post['responses'][202]['content']['application/json']>().toEqualTypeOf<
      Schemas['GenerationResponse']
    >();
    expectTypeOf<keyof Current['responses']>().toEqualTypeOf<200 | 401 | 500 | 503>();
    expectTypeOf<Current['responses'][200]['content']['application/json']>().toEqualTypeOf<
      Schemas['CurrentGenerationResponse']
    >();
    expectTypeOf<Schemas['CurrentGenerationResponse']['data']['generation']>().toEqualTypeOf<
      Schemas['Generation'] | null
    >();
    expectTypeOf<keyof ById['get']['responses']>().toEqualTypeOf<200 | 401 | 404 | 500 | 503>();
    expectTypeOf<keyof ById['delete']['responses']>().toEqualTypeOf<
      200 | 401 | 403 | 404 | 409 | 500 | 503
    >();
    expectTypeOf<Schemas['GenerationResponse']['data']['generation']>().toEqualTypeOf<
      Schemas['Generation']
    >();
    expectTypeOf<Schemas['Generation']>().toEqualTypeOf<{
      id: string;
      status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
      progress: number;
      placed: number;
      total: number;
      improve: boolean;
      phase: Schemas['GenerationPhase'];
      engine: Schemas['ScheduleEngine'];
      score: Schemas['ScheduleScore'] | null;
      improvementCancelled: boolean;
      errorCode: 'NOT_READY' | 'INFEASIBLE' | 'TIMEOUT' | 'INTERNAL' | null;
      errorMessage: string | null;
      errorDetails: Schemas['GenerationErrorDetails'] | null;
      scheduleId: string | null;
      createdAt: string;
      startedAt: string | null;
      finishedAt: string | null;
    }>();
    expectTypeOf<Schemas['GenerationPhase']>().toEqualTypeOf<'SEARCHING' | 'IMPROVING'>();
    expectTypeOf<Schemas['ScheduleEngine']>().toEqualTypeOf<'BACKTRACKING' | 'ORTOOLS'>();
    expectTypeOf<Schemas['StartGenerationRequest']>().toEqualTypeOf<{ improve?: boolean }>();
    expectTypeOf<Schemas['ScheduleScore']>().toEqualTypeOf<{
      total: number;
      preferredMisses: number;
      preferredTotal: number;
      professorGaps: number;
      consecutiveDays: number;
      initialTotal: number;
    }>();
    expectTypeOf<Schemas['GenerationErrorDetails']>().toEqualTypeOf<{
      reason: 'NO_FREE_CELLS' | 'CLASS_BUSY' | 'PROFESSOR_BUSY' | 'DAILY_RULE' | 'MAX_HOURS';
      lesson: Schemas['GenerationLesson'] | null;
    }>();
    expectTypeOf<Schemas['GenerationLesson']>().toEqualTypeOf<{
      course: Schemas['GenerationRef'];
      class: Schemas['GenerationRef'];
      subject: Schemas['GenerationRef'];
      professor: Schemas['GenerationRef'];
    }>();
    expectTypeOf<Schemas['GenerationRef']>().toEqualTypeOf<{ id: string; name: string }>();
    expectTypeOf<
      'SCHEDULE_NOT_READY' | 'GENERATION_IN_PROGRESS' | 'GENERATION_NOT_CANCELLABLE'
    >().toExtend<Schemas['ErrorCode']>();
  });

  it('defines the schedule confirmation (US-ALGO-CONFIRM)', () => {
    expectTypeOf<Schemas['ScheduleStatus']>().toEqualTypeOf<'DRAFT' | 'OFFICIAL'>();
    expectTypeOf<Schemas['ScheduleConfirmedBy']>().toEqualTypeOf<{
      firstName: string;
      lastName: string;
    }>();
    expectTypeOf<Schemas['ScheduleSummary']>().toEqualTypeOf<{
      id: string;
      status: Schemas['ScheduleStatus'];
      generatedAt: string;
      placedSessions: number;
      confirmedAt: string | null;
      confirmedBy: Schemas['ScheduleConfirmedBy'] | null;
      replacedAt: string | null;
      score: Schemas['ScheduleScore'] | null;
    }>();
    expectTypeOf<Schemas['ScheduleSummaryResponse']['data']['schedule']>().toEqualTypeOf<
      Schemas['ScheduleSummary']
    >();
    expectTypeOf<Schemas['ScheduleOverviewResponse']['data']>().toEqualTypeOf<{
      draft: Schemas['ScheduleSummary'] | null;
      official: Schemas['ScheduleSummary'] | null;
      previousCount: number;
    }>();
    expectTypeOf<Schemas['ErrorCode']>().toExtend<string>();
    expectTypeOf<'SCHEDULE_NOT_DRAFT'>().toExtend<Schemas['ErrorCode']>();
  });

  it('defines the previous schedules (US-ALGO-CONFIRM_b)', () => {
    expectTypeOf<Schemas['PreviousSchedulesResponse']['data']>().toEqualTypeOf<{
      schedules: Schemas['ScheduleSummary'][];
    }>();
    expectTypeOf<Schemas['ScheduleByIdResponse']['data']['schedule']>().toEqualTypeOf<
      Schemas['ScheduleDetail']
    >();
  });

  it('defines the schedule draft read (US-ALGO-VIEW)', () => {
    expectTypeOf<Schemas['ScheduleDetailResponse']['data']['schedule']>().toEqualTypeOf<
      Schemas['ScheduleDetail'] | null
    >();
    expectTypeOf<Schemas['ScheduleDetail']>().toEqualTypeOf<{
      id: string;
      status: Schemas['ScheduleStatus'];
      generatedAt: string;
      placedSessions: number;
      confirmedAt: string | null;
      confirmedBy: Schemas['ScheduleConfirmedBy'] | null;
      replacedAt: string | null;
      score: Schemas['ScheduleScore'] | null;
      courses: Schemas['ScheduleDraftCourse'][];
      subjects: Schemas['ScheduleDraftSubject'][];
      professors: Schemas['ScheduleDraftProfessor'][];
      entries: Schemas['ScheduleDraftEntry'][];
    }>();
    expectTypeOf<Schemas['ScheduleDraftCourse']>().toEqualTypeOf<{
      id: string;
      name: string;
      calendar: Schemas['ScheduleDraftCalendar'] | null;
      classes: Schemas['ScheduleDraftRef'][];
    }>();
    expectTypeOf<Schemas['ScheduleDraftCalendar']>().toEqualTypeOf<{
      id: string;
      name: string;
      periods: Schemas['CalendarPeriod'][];
    }>();
    expectTypeOf<Schemas['ScheduleDraftSubject']>().toEqualTypeOf<{
      id: string;
      name: string;
      code: string | null;
      color: Schemas['SubjectColor'];
    }>();
    expectTypeOf<Schemas['ScheduleDraftProfessor']>().toEqualTypeOf<{
      id: string;
      firstName: string;
      lastName: string;
    }>();
    expectTypeOf<Schemas['ScheduleDraftEntry']>().toEqualTypeOf<{
      courseId: string;
      classId: string;
      subjectId: string;
      professorId: string | null;
      dayOfWeek: number;
      sessionNumber: number;
      startTime: string;
      endTime: string;
    }>();
  });
});
