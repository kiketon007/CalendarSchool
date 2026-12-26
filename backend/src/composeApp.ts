import { createHash } from 'node:crypto';
// Raíz de composición compartida por los puntos de entrada (`server.ts` y `lambda.ts`): construye
// el cliente Prisma, los repositorios, los casos de uso y la aplicación a partir de la configuración.
// Como ellos, conoce todas las capas y no pertenece a ninguna; la lógica de arranque (escuchar en
// un puerto o exportar el handler) se queda en cada punto de entrada.
import { LambdaClient } from '@aws-sdk/client-lambda';
import type { Express } from 'express';
import { AttemptLimiter } from './application/attempts/attemptLimiter.js';
import { AuthenticateRequest } from './application/authentication/authenticateRequest.js';
import { LOGIN_ATTEMPTS_WINDOW_MS, LogIn } from './application/login/logIn.js';
import { ListMunicipalities } from './application/municipality/listMunicipalities.js';
import type { CaptchaVerifier } from './application/registration/captchaVerifier.js';
import {
  LimitRegistrationAttempts,
  REGISTRATION_ATTEMPTS_WINDOW_MS,
} from './application/registration/limitRegistrationAttempts.js';
import { RegisterSchool } from './application/registration/registerSchool.js';
import { CreateSession } from './application/session/createSession.js';
import { LogOut } from './application/session/logOut.js';
import { RefreshSession } from './application/session/refreshSession.js';
import type { TokenIssuer } from './application/session/tokenIssuer.js';
import { ConfirmPasswordReset } from './application/passwordResets/confirmPasswordReset.js';
import { CreatePasswordReset } from './application/passwordResets/createPasswordReset.js';
import { LookupPasswordReset } from './application/passwordResets/lookupPasswordReset.js';
import { PASSWORD_RESET_ATTEMPTS_WINDOW_MS } from './application/passwordResets/passwordResetAttempts.js';
import { RevokePasswordReset } from './application/passwordResets/revokePasswordReset.js';
import { CreateCourse } from './application/courses/createCourse.js';
import { DeleteCourse } from './application/courses/deleteCourse.js';
import { GetCourse } from './application/courses/getCourse.js';
import { GetCourseDeletionImpact } from './application/courses/getCourseDeletionImpact.js';
import { ListCourses } from './application/courses/listCourses.js';
import { UpdateCourse } from './application/courses/updateCourse.js';
import { CreateProfessor } from './application/professors/createProfessor.js';
import { DeleteProfessor } from './application/professors/deleteProfessor.js';
import { GetProfessorAvailability } from './application/professors/getProfessorAvailability.js';
import { GetProfessorsSummary } from './application/professors/getProfessorsSummary.js';
import { UpdateProfessorAvailability } from './application/professors/updateProfessorAvailability.js';
import { GetCourseAssignments } from './application/assignments/getCourseAssignments.js';
import { UpdateCourseAssignments } from './application/assignments/updateCourseAssignments.js';
import { GetProfessor } from './application/professors/getProfessor.js';
import { ListProfessors } from './application/professors/listProfessors.js';
import { UpdateProfessor } from './application/professors/updateProfessor.js';
import { CreateStudent } from './application/students/createStudent.js';
import { GetStudent } from './application/students/getStudent.js';
import { ListStudents } from './application/students/listStudents.js';
import { UpdateStudent } from './application/students/updateStudent.js';
import { DeleteStudent } from './application/students/deleteStudent.js';
import { CreateCalendar } from './application/calendars/createCalendar.js';
import { GetCalendar } from './application/calendars/getCalendar.js';
import { ListCalendars } from './application/calendars/listCalendars.js';
import { UpdateCalendar } from './application/calendars/updateCalendar.js';
import { DeleteCalendar } from './application/calendars/deleteCalendar.js';
import { CreateDiningCalendar } from './application/dining/createDiningCalendar.js';
import { ListDiningCalendars } from './application/dining/listDiningCalendars.js';
import { GetDiningCalendar } from './application/dining/getDiningCalendar.js';
import { UpdateDiningCalendar } from './application/dining/updateDiningCalendar.js';
import { ReplaceDiningClosedDays } from './application/dining/replaceDiningClosedDays.js';
import { ChangeDiningPrice } from './application/dining/changeDiningPrice.js';
import { ArchiveDiningCalendar } from './application/dining/archiveDiningCalendar.js';
import { PrismaDiningCalendarRepository } from './infrastructure/prisma/prismaDiningCalendarRepository.js';
import { PrismaDiningAttendanceRepository } from './infrastructure/prisma/prismaDiningAttendanceRepository.js';
import { GetDiningToday } from './application/dining/getDiningToday.js';
import { GetDiningClassList } from './application/dining/getDiningClassList.js';
import { ExportDiningDayToGoogleDrive } from './application/dining/exportDiningDayToGoogleDrive.js';
import { PrismaSchoolNameReader } from './infrastructure/prisma/prismaSchoolNameReader.js';
import { GetDiningClassMonth } from './application/dining/getDiningClassMonth.js';
import { GetDiningReport } from './application/dining/getDiningReport.js';
import { PrismaDiningClassListRepository } from './infrastructure/prisma/prismaDiningClassListRepository.js';
import { PrismaDiningClassMonthRepository } from './infrastructure/prisma/prismaDiningClassMonthRepository.js';
import { PrismaDiningReportRepository } from './infrastructure/prisma/prismaDiningReportRepository.js';
import { GetDiningAttendance } from './application/dining/getDiningAttendance.js';
import { SaveDiningAttendance } from './application/dining/saveDiningAttendance.js';
import { createMadridClock } from './infrastructure/time/madridClock.js';
import type { Clock } from './domain/time/clock.js';
import { UpdateMealType } from './application/mealTypes/updateMealType.js';
import { CreateMealType } from './application/mealTypes/createMealType.js';
import { ListMealTypes } from './application/mealTypes/listMealTypes.js';
import { CreateSubject } from './application/subjects/createSubject.js';
import { GetSubject } from './application/subjects/getSubject.js';
import { ListSubjects } from './application/subjects/listSubjects.js';
import { ListConstraints } from './application/constraints/listConstraints.js';
import { GetScheduleReadiness } from './application/schedule/getScheduleReadiness.js';
import { CancelGeneration } from './application/schedule/cancelGeneration.js';
import { GetCurrentGeneration } from './application/schedule/getCurrentGeneration.js';
import { ConfirmSchedule } from './application/schedule/confirmSchedule.js';
import { DiscardScheduleDraft } from './application/schedule/discardScheduleDraft.js';
import { GetSchedule } from './application/schedule/getSchedule.js';
import { GetScheduleOverview } from './application/schedule/getScheduleOverview.js';
import { ListPreviousSchedules } from './application/schedule/listPreviousSchedules.js';
import { GetGeneration } from './application/schedule/getGeneration.js';
import { RunGeneration } from './application/schedule/runGeneration.js';
import { StartGeneration } from './application/schedule/startGeneration.js';
import { DeleteSubject } from './application/subjects/deleteSubject.js';
import { UpdateSubject } from './application/subjects/updateSubject.js';
import { GetSubjectSlots } from './application/slots/getSubjectSlots.js';
import { UpdateSubjectSlots } from './application/slots/updateSubjectSlots.js';
import { GetCourseWorkload } from './application/workload/getCourseWorkload.js';
import { UpdateCourseWorkload } from './application/workload/updateCourseWorkload.js';
import { AcceptInvitation } from './application/invitations/acceptInvitation.js';
import { CreateInvitation } from './application/invitations/createInvitation.js';
import { INVITATION_ATTEMPTS_WINDOW_MS } from './application/invitations/invitationAttempts.js';
import { ListPendingInvitations } from './application/invitations/listPendingInvitations.js';
import { LookupInvitation } from './application/invitations/lookupInvitation.js';
import { RevokeInvitation } from './application/invitations/revokeInvitation.js';
import { ListSchoolUsers } from './application/users/listSchoolUsers.js';
import { ManageSchoolUser } from './application/users/manageSchoolUser.js';
import { SetUserDefaultClass } from './application/users/setUserDefaultClass.js';
import { createApp } from './app.js';
import { BcryptPasswordHasher } from './infrastructure/bcryptPasswordHasher.js';
import type { AppConfig } from './infrastructure/config.js';
import { CryptoSecretTokenGenerator } from './infrastructure/cryptoSecretTokenGenerator.js';
import { createCaptchaVerifier } from './infrastructure/createCaptchaVerifier.js';
import type { GoogleDriveGateway } from './application/googleDrive/googleDriveGateway.js';
import { createGoogleDriveGateway } from './infrastructure/createGoogleDriveGateway.js';
import { AesGcmTokenCipher } from './infrastructure/aesGcmTokenCipher.js';
import { GetGoogleDriveConnection } from './application/googleDrive/getGoogleDriveConnection.js';
import { StartGoogleDriveAuthorization } from './application/googleDrive/startGoogleDriveAuthorization.js';
import { CompleteGoogleDriveAuthorization } from './application/googleDrive/completeGoogleDriveAuthorization.js';
import { DisconnectGoogleDrive } from './application/googleDrive/disconnectGoogleDrive.js';
import { PrismaGoogleDriveConnectionRepository } from './infrastructure/prisma/prismaGoogleDriveConnectionRepository.js';
import { PrismaGoogleOAuthStateRepository } from './infrastructure/prisma/prismaGoogleOAuthStateRepository.js';
import { PrismaActiveAdminChecker } from './infrastructure/prisma/prismaActiveAdminChecker.js';
import type { ScheduleSolver } from './domain/schedule/scheduleSolver.js';
import { createScheduleSolver } from './infrastructure/createScheduleSolver.js';
import { JoseTokenIssuer } from './infrastructure/joseTokenIssuer.js';
import type { Logger } from './infrastructure/logger.js';
import {
  createPrismaClient,
  type PrismaClient,
  type PrismaClientOptions,
} from './infrastructure/prisma/createPrismaClient.js';
import { PrismaAccessLinkRepository } from './infrastructure/prisma/prismaAccessLinkRepository.js';
import { PrismaCourseRepository } from './infrastructure/prisma/prismaCourseRepository.js';
import { PrismaCourseAssignmentsRepository } from './infrastructure/prisma/prismaCourseAssignmentsRepository.js';
import { PrismaProfessorAvailabilityRepository } from './infrastructure/prisma/prismaProfessorAvailabilityRepository.js';
import { PrismaProfessorRepository } from './infrastructure/prisma/prismaProfessorRepository.js';
import { PrismaStudentRepository } from './infrastructure/prisma/prismaStudentRepository.js';
import { PrismaCalendarRepository } from './infrastructure/prisma/prismaCalendarRepository.js';
import { PrismaConstraintListRepository } from './infrastructure/prisma/prismaConstraintListRepository.js';
import { PrismaProfessorsSummaryRepository } from './infrastructure/prisma/prismaProfessorsSummaryRepository.js';
import { PrismaSchedulingProblemRepository } from './infrastructure/prisma/prismaSchedulingProblemRepository.js';
import { PrismaCourseWorkloadRepository } from './infrastructure/prisma/prismaCourseWorkloadRepository.js';
import { PrismaSubjectSlotsRepository } from './infrastructure/prisma/prismaSubjectSlotsRepository.js';
import { PrismaMealTypeRepository } from './infrastructure/prisma/prismaMealTypeRepository.js';
import { PrismaSubjectRepository } from './infrastructure/prisma/prismaSubjectRepository.js';
import { PrismaAttemptRepository } from './infrastructure/prisma/prismaAttemptRepository.js';
import { PrismaDatabasePing } from './infrastructure/prisma/prismaDatabasePing.js';
import { PrismaMunicipalityRepository } from './infrastructure/prisma/prismaMunicipalityRepository.js';
import { PrismaRefreshTokenRepository } from './infrastructure/prisma/prismaRefreshTokenRepository.js';
import { PrismaSchoolUserRepository } from './infrastructure/prisma/prismaSchoolUserRepository.js';
import { PrismaRegistrationRepository } from './infrastructure/prisma/prismaRegistrationRepository.js';
import { PrismaUserCredentialsRepository } from './infrastructure/prisma/prismaUserCredentialsRepository.js';
import { InMemoryGenerationLauncher } from './infrastructure/inMemoryGenerationLauncher.js';
import { LambdaGenerationLauncher } from './infrastructure/aws/lambdaGenerationLauncher.js';
import { PrismaGenerationRepository } from './infrastructure/prisma/prismaGenerationRepository.js';
import { PrismaScheduleReadRepository } from './infrastructure/prisma/prismaScheduleReadRepository.js';
import { PrismaScheduleRepository } from './infrastructure/prisma/prismaScheduleRepository.js';
import { UuidV7IdGenerator } from './infrastructure/uuidV7IdGenerator.js';

/**
 * Clave de cifrado de la pasarela falsa (sin credenciales de Google): solo protege tokens ficticios, es
 * pública a propósito y nunca se usa con la real, que exige `GOOGLE_TOKEN_ENCRYPTION_KEY`.
 */
const FAKE_GOOGLE_TOKEN_KEY = createHash('sha256')
  .update('calendarschool-fake-google-token-key')
  .digest();

export interface ComposeAppOptions {
  logger: Logger;
  /** Conexiones máximas del pool: `lambda.ts` usa 2; `server.ts`, el valor por defecto de `pg`. */
  poolMax?: number;
  /** TLS hacia la base de datos: `lambda.ts` lo usa con la CA de Supabase. */
  ssl?: PrismaClientOptions['ssl'];
  /**
   * Solo para los tests de integración: un cliente ya creado (con su esquema de worker). Quien lo
   * pasa es responsable de cerrarlo; por defecto, `composeApp` crea el suyo con `DATABASE_URL`.
   */
  prisma?: PrismaClient;
  /** Reloj de los casos de uso; por defecto, la hora real. Los tests lo fijan. */
  now?: () => Date;
  /** Solo para los tests: sustituye al verificador que elegiría `createCaptchaVerifier`. */
  captchaVerifier?: CaptchaVerifier;
  /** Solo para los tests: sustituye al motor que elegiría `createScheduleSolver` según `SCHEDULE_ENGINE`. */
  scheduleSolver?: ScheduleSolver;
}

export interface ComposedApp {
  app: Express;
  /** Para cerrar el pool al terminar. */
  prisma: PrismaClient;
  /** Los tests de integración lo usan para emitir access tokens válidos. */
  tokenIssuer: TokenIssuer;
  /**
   * Ejecuta una generación de horarios (US-ALGO-RUN). Lo invoca el worker (`scheduleWorker.ts`) con el id de la
   * generación; en local y en los tests lo invoca el lanzador en memoria.
   */
  runGeneration: RunGeneration;
  /**
   * La pasarela de Google del despliegue (ausente en producción sin credenciales). Los tests de integración
   * leen de la falsa lo que escribió la exportación del comedor.
   */
  googleDriveGateway: GoogleDriveGateway | undefined;
}

/** Compone la aplicación real a partir de una configuración ya validada. */
export function composeApp(
  config: AppConfig,
  {
    logger,
    poolMax,
    ssl,
    prisma = createPrismaClient({ connectionString: config.databaseUrl, poolMax, ssl }),
    now = () => new Date(),
    captchaVerifier = createCaptchaVerifier({
      recaptcha: config.recaptcha,
      appOrigin: config.appOrigin,
      logger,
    }),
    scheduleSolver = createScheduleSolver({
      scheduleEngine: config.scheduleEngine,
      scheduleOrToolsPython: config.scheduleOrToolsPython,
      scheduleOrToolsScript: config.scheduleOrToolsScript,
      scheduleOrToolsFunctionName: config.scheduleOrToolsFunctionName,
      logger,
    }),
  }: ComposeAppOptions,
): ComposedApp {
  const municipalityRepository = new PrismaMunicipalityRepository(prisma);
  const idGenerator = new UuidV7IdGenerator();
  // Un solo generador para los refresh tokens de las sesiones y, después, los enlaces de acceso.
  const secretTokenGenerator = new CryptoSecretTokenGenerator();
  const tokenIssuer = new JoseTokenIssuer(config.jwtSecret, now);
  const passwordHasher = new BcryptPasswordHasher();
  const createSession = new CreateSession({
    idGenerator,
    refreshTokenGenerator: secretTokenGenerator,
    now,
  });
  const schoolUserRepository = new PrismaSchoolUserRepository(prisma);
  const refreshTokenRepository = new PrismaRefreshTokenRepository(prisma);
  const accessLinkRepository = new PrismaAccessLinkRepository(prisma);
  const courseRepository = new PrismaCourseRepository(prisma);
  const professorRepository = new PrismaProfessorRepository(prisma);
  const courseAssignmentsRepository = new PrismaCourseAssignmentsRepository(prisma, () =>
    idGenerator.generate(),
  );
  const professorAvailabilityRepository = new PrismaProfessorAvailabilityRepository(prisma, () =>
    idGenerator.generate(),
  );
  const studentRepository = new PrismaStudentRepository(prisma);
  const calendarRepository = new PrismaCalendarRepository(prisma, () => idGenerator.generate());
  // El «hoy» de las reglas del comedor es siempre el de Europe/Madrid, no la hora del servidor. Solo los E2E lo
  // fijan con `BUSINESS_DATE_OVERRIDE`, que la configuración rechaza en producción.
  const { businessDateOverride } = config;
  const clock: Clock =
    businessDateOverride === undefined
      ? createMadridClock(now)
      : { today: () => businessDateOverride, now };
  const diningCalendarRepository = new PrismaDiningCalendarRepository(prisma, clock);
  const diningAttendanceRepository = new PrismaDiningAttendanceRepository(prisma, () =>
    idGenerator.generate(),
  );
  const subjectRepository = new PrismaSubjectRepository(prisma);
  const mealTypeRepository = new PrismaMealTypeRepository(prisma);
  // Google Drive (US-CONFIG-DRIVE): la pasarela real con las tres variables, la falsa sin ellas fuera de
  // producción y ninguna en producción. El cifrado solo existe con credenciales: sin ellas no hay token que guardar.
  const diningReportRepository = new PrismaDiningReportRepository(prisma);
  const googleDriveGateway = createGoogleDriveGateway(config);
  const googleTokenCipher = new AesGcmTokenCipher(
    config.googleDrive?.encryptionKey ?? FAKE_GOOGLE_TOKEN_KEY,
  );
  const googleDriveConnectionRepository = new PrismaGoogleDriveConnectionRepository(prisma);
  const googleOAuthStateRepository = new PrismaGoogleOAuthStateRepository(prisma);
  const constraintListRepository = new PrismaConstraintListRepository(prisma);
  const professorsSummaryRepository = new PrismaProfessorsSummaryRepository(prisma);
  const schedulingProblemRepository = new PrismaSchedulingProblemRepository(prisma);
  const generationRepository = new PrismaGenerationRepository(prisma);
  const scheduleRepository = new PrismaScheduleRepository(prisma);
  const scheduleReadRepository = new PrismaScheduleReadRepository(prisma);
  // La ejecución (`RunGeneration`) y el lanzador que la usa en local se componen en este orden: el lanzador recibe el
  // caso de uso por referencia tardía, así que no hay dependencia circular.
  const runGeneration = new RunGeneration({
    generationRepository,
    scheduleRepository,
    schedulingProblemRepository,
    solver: scheduleSolver,
    idGenerator,
    logger,
    now,
    maxSeconds: config.scheduleMaxSeconds,
  });
  // Con la Lambda del worker configurada (AWS), la generación se lanza con una invocación asíncrona; sin ella (local,
  // tests y E2E), se ejecuta en el mismo proceso sin bloquear la respuesta.
  const generationLauncher =
    config.scheduleWorkerFunctionName === undefined
      ? new InMemoryGenerationLauncher(
          () => (generationId) => runGeneration.execute(generationId),
          logger,
        )
      : new LambdaGenerationLauncher(new LambdaClient({}), config.scheduleWorkerFunctionName);
  const courseWorkloadRepository = new PrismaCourseWorkloadRepository(prisma, () =>
    idGenerator.generate(),
  );
  const subjectSlotsRepository = new PrismaSubjectSlotsRepository(prisma, () =>
    idGenerator.generate(),
  );

  // Un limitador por operación, con su propia política, sobre la misma tabla de intentos.
  const attemptRepository = new PrismaAttemptRepository(prisma, idGenerator);
  const limitRegistrationAttempts = new LimitRegistrationAttempts({
    attemptLimiter: new AttemptLimiter({
      attemptRepository,
      policy: {
        maxAttempts: config.registrationAttemptsMax,
        windowMs: REGISTRATION_ATTEMPTS_WINDOW_MS,
      },
      now,
    }),
    logger,
  });
  const loginAttemptLimiter = new AttemptLimiter({
    attemptRepository,
    policy: { maxAttempts: config.loginAttemptsMax, windowMs: LOGIN_ATTEMPTS_WINDOW_MS },
    now,
  });

  const invitationAttemptLimiter = new AttemptLimiter({
    attemptRepository,
    policy: {
      maxAttempts: config.invitationAttemptsMax,
      windowMs: INVITATION_ATTEMPTS_WINDOW_MS,
    },
    now,
  });

  // Contador propio, independiente del de las invitaciones (clave `password-reset:<ip>`).
  const passwordResetAttemptLimiter = new AttemptLimiter({
    attemptRepository,
    policy: {
      maxAttempts: config.passwordResetAttemptsMax,
      windowMs: PASSWORD_RESET_ATTEMPTS_WINDOW_MS,
    },
    now,
  });

  const app = createApp({
    databasePing: new PrismaDatabasePing(prisma, logger),
    logger,
    limitRegistrationAttempts,
    registerSchool: new RegisterSchool({
      registrationRepository: new PrismaRegistrationRepository(prisma),
      municipalityRepository,
      passwordHasher,
      idGenerator,
      // El real con los secretos de reCAPTCHA y el falso sin ellos (que loadConfig exige en producción).
      captchaVerifier,
      createSession,
      now,
      logger,
    }),
    refreshSession: new RefreshSession({
      refreshTokenRepository,
      refreshTokenGenerator: secretTokenGenerator,
      tokenIssuer,
      now,
      logger,
    }),
    logIn: new LogIn({
      attemptLimiter: loginAttemptLimiter,
      captchaVerifier,
      userCredentialsRepository: new PrismaUserCredentialsRepository(prisma),
      passwordHasher,
      createSession,
      refreshTokenRepository,
      logger,
    }),
    logOut: new LogOut({
      refreshTokenRepository,
      refreshTokenGenerator: secretTokenGenerator,
      now,
      logger,
    }),
    listMunicipalities: new ListMunicipalities(municipalityRepository),
    authenticateRequest: new AuthenticateRequest({ tokenIssuer, refreshTokenRepository, now }),
    listSchoolUsers: new ListSchoolUsers({ schoolUserRepository, now }),
    manageSchoolUser: new ManageSchoolUser({ schoolUserRepository, now, logger }),
    setUserDefaultClass: new SetUserDefaultClass({ schoolUserRepository, now, logger }),
    createCourse: new CreateCourse({ courseRepository, idGenerator, logger }),
    listCourses: new ListCourses({ courseRepository }),
    getCourse: new GetCourse({ courseRepository }),
    updateCourse: new UpdateCourse({ courseRepository, idGenerator, logger }),
    getCourseDeletionImpact: new GetCourseDeletionImpact({ courseRepository }),
    deleteCourse: new DeleteCourse({ courseRepository, logger }),
    createProfessor: new CreateProfessor({ professorRepository, idGenerator, logger }),
    listProfessors: new ListProfessors({ professorRepository }),
    getProfessor: new GetProfessor({ professorRepository }),
    updateProfessor: new UpdateProfessor({ professorRepository, logger }),
    deleteProfessor: new DeleteProfessor({ professorRepository, logger }),
    getProfessorAvailability: new GetProfessorAvailability({
      availabilityRepository: professorAvailabilityRepository,
    }),
    getProfessorsSummary: new GetProfessorsSummary({ professorsSummaryRepository }),
    getCourseAssignments: new GetCourseAssignments({
      assignmentsRepository: courseAssignmentsRepository,
    }),
    updateCourseAssignments: new UpdateCourseAssignments({
      assignmentsRepository: courseAssignmentsRepository,
      logger,
    }),
    updateProfessorAvailability: new UpdateProfessorAvailability({
      availabilityRepository: professorAvailabilityRepository,
      logger,
    }),
    createStudent: new CreateStudent({ studentRepository, idGenerator, logger }),
    listStudents: new ListStudents({ studentRepository }),
    getStudent: new GetStudent({ studentRepository }),
    updateStudent: new UpdateStudent({ studentRepository, logger }),
    deleteStudent: new DeleteStudent({ studentRepository, logger }),
    createCalendar: new CreateCalendar({ calendarRepository, idGenerator, logger }),
    listCalendars: new ListCalendars({ calendarRepository }),
    getCalendar: new GetCalendar({ calendarRepository }),
    updateCalendar: new UpdateCalendar({ calendarRepository, logger }),
    deleteCalendar: new DeleteCalendar({ calendarRepository, logger }),
    createDiningCalendar: new CreateDiningCalendar({
      diningCalendarRepository,
      idGenerator,
      logger,
    }),
    listDiningCalendars: new ListDiningCalendars({ diningCalendarRepository }),
    getDiningCalendar: new GetDiningCalendar({ diningCalendarRepository }),
    updateDiningCalendar: new UpdateDiningCalendar({ diningCalendarRepository, logger }),
    replaceDiningClosedDays: new ReplaceDiningClosedDays({ diningCalendarRepository, logger }),
    changeDiningPrice: new ChangeDiningPrice({ diningCalendarRepository, clock, logger }),
    archiveDiningCalendar: new ArchiveDiningCalendar({ diningCalendarRepository, clock, logger }),
    getDiningReport: new GetDiningReport({
      diningCalendarRepository,
      diningReportRepository,
      clock,
    }),
    getDiningClassList: new GetDiningClassList({
      diningCalendarRepository,
      diningClassListRepository: new PrismaDiningClassListRepository(prisma),
    }),
    exportDiningDayToGoogleDrive: new ExportDiningDayToGoogleDrive({
      diningCalendarRepository,
      diningReportRepository,
      mealTypeRepository,
      schoolNameReader: new PrismaSchoolNameReader(prisma),
      connectionRepository: googleDriveConnectionRepository,
      tokenCipher: googleTokenCipher,
      gateway: googleDriveGateway,
      clock,
      logger,
    }),
    getDiningClassMonth: new GetDiningClassMonth({
      diningCalendarRepository,
      diningClassMonthRepository: new PrismaDiningClassMonthRepository(prisma),
      clock,
    }),
    getDiningToday: new GetDiningToday({
      diningCalendarRepository,
      diningAttendanceRepository,
      clock,
    }),
    getDiningAttendance: new GetDiningAttendance({ diningAttendanceRepository, clock }),
    saveDiningAttendance: new SaveDiningAttendance({ diningAttendanceRepository, clock, logger }),
    createSubject: new CreateSubject({ subjectRepository, idGenerator, logger }),
    listSubjects: new ListSubjects({ subjectRepository }),
    createMealType: new CreateMealType({ mealTypeRepository, idGenerator, logger }),
    listMealTypes: new ListMealTypes({ mealTypeRepository }),
    updateMealType: new UpdateMealType({ mealTypeRepository, logger }),
    getGoogleDriveConnection: new GetGoogleDriveConnection({
      gateway: googleDriveGateway,
      connectionRepository: googleDriveConnectionRepository,
      tokenCipher: googleTokenCipher,
      clock,
      logger,
    }),
    startGoogleDriveAuthorization: new StartGoogleDriveAuthorization({
      gateway: googleDriveGateway,
      stateRepository: googleOAuthStateRepository,
      secretTokenGenerator,
      idGenerator,
      clock,
    }),
    completeGoogleDriveAuthorization: new CompleteGoogleDriveAuthorization({
      gateway: googleDriveGateway,
      stateRepository: googleOAuthStateRepository,
      connectionRepository: googleDriveConnectionRepository,
      adminChecker: new PrismaActiveAdminChecker(prisma),
      secretTokenGenerator,
      tokenCipher: googleTokenCipher,
      clock,
      logger,
    }),
    disconnectGoogleDrive: new DisconnectGoogleDrive({
      gateway: googleDriveGateway,
      connectionRepository: googleDriveConnectionRepository,
      tokenCipher: googleTokenCipher,
      logger,
    }),
    listConstraints: new ListConstraints({ constraintListRepository }),
    getScheduleReadiness: new GetScheduleReadiness({ schedulingProblemRepository }),
    startGeneration: new StartGeneration({
      schedulingProblemRepository,
      generationRepository,
      launcher: generationLauncher,
      idGenerator,
      logger,
      now,
      engine: config.scheduleEngine,
    }),
    getCurrentGeneration: new GetCurrentGeneration({ generationRepository, now }),
    getGeneration: new GetGeneration({ generationRepository, now }),
    cancelGeneration: new CancelGeneration({ generationRepository, logger, now }),
    getSchedule: new GetSchedule({ scheduleReadRepository }),
    getScheduleOverview: new GetScheduleOverview({ scheduleReadRepository }),
    listPreviousSchedules: new ListPreviousSchedules({ scheduleReadRepository }),
    confirmSchedule: new ConfirmSchedule({ scheduleRepository, logger, now }),
    discardScheduleDraft: new DiscardScheduleDraft({ scheduleRepository, logger }),
    getSubject: new GetSubject({ subjectRepository }),
    updateSubject: new UpdateSubject({ subjectRepository, logger }),
    deleteSubject: new DeleteSubject({ subjectRepository, logger }),
    getCourseWorkload: new GetCourseWorkload({ courseWorkloadRepository }),
    updateCourseWorkload: new UpdateCourseWorkload({ courseWorkloadRepository, logger }),
    getSubjectSlots: new GetSubjectSlots({ subjectSlotsRepository }),
    updateSubjectSlots: new UpdateSubjectSlots({ subjectSlotsRepository, logger }),
    createInvitation: new CreateInvitation({
      accessLinkRepository,
      secretTokenGenerator,
      idGenerator,
      appOrigin: config.appOrigin,
      now,
      logger,
    }),
    listPendingInvitations: new ListPendingInvitations({ accessLinkRepository, now }),
    revokeInvitation: new RevokeInvitation({ accessLinkRepository, now, logger }),
    lookupInvitation: new LookupInvitation({
      attemptLimiter: invitationAttemptLimiter,
      accessLinkRepository,
      secretTokenGenerator,
      now,
      logger,
    }),
    acceptInvitation: new AcceptInvitation({
      attemptLimiter: invitationAttemptLimiter,
      accessLinkRepository,
      secretTokenGenerator,
      passwordHasher,
      idGenerator,
      now,
      logger,
    }),
    createPasswordReset: new CreatePasswordReset({
      accessLinkRepository,
      secretTokenGenerator,
      idGenerator,
      appOrigin: config.appOrigin,
      now,
      logger,
    }),
    revokePasswordReset: new RevokePasswordReset({ accessLinkRepository, now, logger }),
    lookupPasswordReset: new LookupPasswordReset({
      attemptLimiter: passwordResetAttemptLimiter,
      accessLinkRepository,
      secretTokenGenerator,
      now,
      logger,
    }),
    confirmPasswordReset: new ConfirmPasswordReset({
      attemptLimiter: passwordResetAttemptLimiter,
      accessLinkRepository,
      secretTokenGenerator,
      passwordHasher,
      now,
      logger,
    }),
    appOrigin: config.appOrigin,
    trustProxyHops: config.trustProxyHops,
    originVerifySecret: config.originVerifySecret,
  });

  return { app, prisma, tokenIssuer, runGeneration, googleDriveGateway };
}
