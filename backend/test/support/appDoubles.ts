import type { AppDependencies } from '../../src/app.js';

/** Origen de la aplicación en los tests: el único que acepta `POST /api/auth/refresh`. */
export const TEST_APP_ORIGIN = 'http://localhost:5173';

/**
 * Dependencias de `createApp` que un test no usa. Los casos de uso fallan con un error claro si
 * la petición llegara a ejecutarlos, en lugar de devolver datos inventados.
 */
export const defaultDependencies: Pick<
  AppDependencies,
  | 'limitRegistrationAttempts'
  | 'registerSchool'
  | 'refreshSession'
  | 'logIn'
  | 'logOut'
  | 'listMunicipalities'
  | 'authenticateRequest'
  | 'listSchoolUsers'
  | 'manageSchoolUser'
  | 'setUserDefaultClass'
  | 'createInvitation'
  | 'listPendingInvitations'
  | 'revokeInvitation'
  | 'lookupInvitation'
  | 'acceptInvitation'
  | 'createPasswordReset'
  | 'revokePasswordReset'
  | 'lookupPasswordReset'
  | 'confirmPasswordReset'
  | 'createCourse'
  | 'listCourses'
  | 'getCourse'
  | 'updateCourse'
  | 'getCourseDeletionImpact'
  | 'deleteCourse'
  | 'createProfessor'
  | 'listProfessors'
  | 'getProfessor'
  | 'updateProfessor'
  | 'deleteProfessor'
  | 'getProfessorAvailability'
  | 'updateProfessorAvailability'
  | 'getProfessorsSummary'
  | 'getCourseAssignments'
  | 'updateCourseAssignments'
  | 'createStudent'
  | 'listStudents'
  | 'getStudent'
  | 'updateStudent'
  | 'deleteStudent'
  | 'createCalendar'
  | 'listCalendars'
  | 'getCalendar'
  | 'updateCalendar'
  | 'deleteCalendar'
  | 'createDiningCalendar'
  | 'listDiningCalendars'
  | 'getDiningCalendar'
  | 'getDiningReport'
  | 'getDiningClassList'
  | 'getDiningClassMonth'
  | 'exportDiningDayToGoogleDrive'
  | 'updateDiningCalendar'
  | 'replaceDiningClosedDays'
  | 'changeDiningPrice'
  | 'archiveDiningCalendar'
  | 'getDiningToday'
  | 'getDiningAttendance'
  | 'saveDiningAttendance'
  | 'createSubject'
  | 'listSubjects'
  | 'createMealType'
  | 'listMealTypes'
  | 'updateMealType'
  | 'getGoogleDriveConnection'
  | 'startGoogleDriveAuthorization'
  | 'completeGoogleDriveAuthorization'
  | 'disconnectGoogleDrive'
  | 'listConstraints'
  | 'getScheduleReadiness'
  | 'startGeneration'
  | 'getCurrentGeneration'
  | 'getGeneration'
  | 'cancelGeneration'
  | 'getSchedule'
  | 'getScheduleOverview'
  | 'listPreviousSchedules'
  | 'confirmSchedule'
  | 'discardScheduleDraft'
  | 'getSubject'
  | 'updateSubject'
  | 'deleteSubject'
  | 'getCourseWorkload'
  | 'updateCourseWorkload'
  | 'getSubjectSlots'
  | 'updateSubjectSlots'
  | 'appOrigin'
> = {
  // El límite no se aplica salvo que un test lo pida: deja pasar todos los intentos.
  limitRegistrationAttempts: { execute: () => Promise.resolve() },
  registerSchool: {
    execute: () => Promise.reject(new Error('registerSchool no debería llamarse')),
  },
  refreshSession: {
    execute: () => Promise.reject(new Error('refreshSession no debería llamarse')),
  },
  logIn: {
    execute: () => Promise.reject(new Error('logIn no debería llamarse')),
  },
  logOut: {
    execute: () => Promise.reject(new Error('logOut no debería llamarse')),
  },
  listMunicipalities: {
    execute: () => Promise.reject(new Error('listMunicipalities no debería llamarse')),
  },
  authenticateRequest: {
    execute: () => Promise.reject(new Error('authenticateRequest no debería llamarse')),
  },
  listSchoolUsers: {
    execute: () => Promise.reject(new Error('listSchoolUsers no debería llamarse')),
  },
  manageSchoolUser: {
    execute: () => Promise.reject(new Error('manageSchoolUser no debería llamarse')),
  },
  setUserDefaultClass: {
    execute: () => Promise.reject(new Error('setUserDefaultClass no debería llamarse')),
  },
  createInvitation: {
    execute: () => Promise.reject(new Error('createInvitation no debería llamarse')),
  },
  listPendingInvitations: {
    execute: () => Promise.reject(new Error('listPendingInvitations no debería llamarse')),
  },
  revokeInvitation: {
    execute: () => Promise.reject(new Error('revokeInvitation no debería llamarse')),
  },
  lookupInvitation: {
    execute: () => Promise.reject(new Error('lookupInvitation no debería llamarse')),
  },
  acceptInvitation: {
    execute: () => Promise.reject(new Error('acceptInvitation no debería llamarse')),
  },
  createPasswordReset: {
    execute: () => Promise.reject(new Error('createPasswordReset no debería llamarse')),
  },
  revokePasswordReset: {
    execute: () => Promise.reject(new Error('revokePasswordReset no debería llamarse')),
  },
  lookupPasswordReset: {
    execute: () => Promise.reject(new Error('lookupPasswordReset no debería llamarse')),
  },
  confirmPasswordReset: {
    execute: () => Promise.reject(new Error('confirmPasswordReset no debería llamarse')),
  },
  createCourse: {
    execute: () => Promise.reject(new Error('createCourse no debería llamarse')),
  },
  listCourses: {
    execute: () => Promise.reject(new Error('listCourses no debería llamarse')),
  },
  getCourse: {
    execute: () => Promise.reject(new Error('getCourse no debería llamarse')),
  },
  updateCourse: {
    execute: () => Promise.reject(new Error('updateCourse no debería llamarse')),
  },
  getCourseDeletionImpact: {
    execute: () => Promise.reject(new Error('getCourseDeletionImpact no debería llamarse')),
  },
  deleteCourse: {
    execute: () => Promise.reject(new Error('deleteCourse no debería llamarse')),
  },
  createProfessor: {
    execute: () => Promise.reject(new Error('createProfessor no debería llamarse')),
  },
  listProfessors: {
    execute: () => Promise.reject(new Error('listProfessors no debería llamarse')),
  },
  getProfessor: {
    execute: () => Promise.reject(new Error('getProfessor no debería llamarse')),
  },
  updateProfessor: {
    execute: () => Promise.reject(new Error('updateProfessor no debería llamarse')),
  },
  deleteProfessor: {
    execute: () => Promise.reject(new Error('deleteProfessor no debería llamarse')),
  },
  getProfessorAvailability: {
    execute: () => Promise.reject(new Error('getProfessorAvailability no debería llamarse')),
  },
  updateProfessorAvailability: {
    execute: () => Promise.reject(new Error('updateProfessorAvailability no debería llamarse')),
  },
  getProfessorsSummary: {
    execute: () => Promise.reject(new Error('getProfessorsSummary no debería llamarse')),
  },
  getCourseAssignments: {
    execute: () => Promise.reject(new Error('getCourseAssignments no debería llamarse')),
  },
  updateCourseAssignments: {
    execute: () => Promise.reject(new Error('updateCourseAssignments no debería llamarse')),
  },
  createStudent: {
    execute: () => Promise.reject(new Error('createStudent no debería llamarse')),
  },
  listStudents: {
    execute: () => Promise.reject(new Error('listStudents no debería llamarse')),
  },
  getStudent: {
    execute: () => Promise.reject(new Error('getStudent no debería llamarse')),
  },
  updateStudent: {
    execute: () => Promise.reject(new Error('updateStudent no debería llamarse')),
  },
  deleteStudent: {
    execute: () => Promise.reject(new Error('deleteStudent no debería llamarse')),
  },
  createCalendar: {
    execute: () => Promise.reject(new Error('createCalendar no debería llamarse')),
  },
  listCalendars: {
    execute: () => Promise.reject(new Error('listCalendars no debería llamarse')),
  },
  getCalendar: {
    execute: () => Promise.reject(new Error('getCalendar no debería llamarse')),
  },
  updateCalendar: {
    execute: () => Promise.reject(new Error('updateCalendar no debería llamarse')),
  },
  deleteCalendar: {
    execute: () => Promise.reject(new Error('deleteCalendar no debería llamarse')),
  },
  createDiningCalendar: {
    execute: () => Promise.reject(new Error('createDiningCalendar no debería llamarse')),
  },
  listDiningCalendars: {
    execute: () => Promise.reject(new Error('listDiningCalendars no debería llamarse')),
  },
  getDiningCalendar: {
    execute: () => Promise.reject(new Error('getDiningCalendar no debería llamarse')),
  },
  getDiningReport: {
    execute: () => Promise.reject(new Error('getDiningReport no debería llamarse')),
  },
  getDiningClassList: {
    execute: () => Promise.reject(new Error('getDiningClassList no debería llamarse')),
  },
  getDiningClassMonth: {
    execute: () => Promise.reject(new Error('getDiningClassMonth no debería llamarse')),
  },
  exportDiningDayToGoogleDrive: {
    execute: () => Promise.reject(new Error('exportDiningDayToGoogleDrive no debería llamarse')),
  },
  updateDiningCalendar: {
    execute: () => Promise.reject(new Error('updateDiningCalendar no debería llamarse')),
  },
  replaceDiningClosedDays: {
    execute: () => Promise.reject(new Error('replaceDiningClosedDays no debería llamarse')),
  },
  changeDiningPrice: {
    execute: () => Promise.reject(new Error('changeDiningPrice no debería llamarse')),
  },
  archiveDiningCalendar: {
    execute: () => Promise.reject(new Error('archiveDiningCalendar no debería llamarse')),
  },
  getDiningToday: {
    execute: () => Promise.reject(new Error('getDiningToday no debería llamarse')),
  },
  getDiningAttendance: {
    execute: () => Promise.reject(new Error('getDiningAttendance no debería llamarse')),
  },
  saveDiningAttendance: {
    execute: () => Promise.reject(new Error('saveDiningAttendance no debería llamarse')),
  },
  createSubject: {
    execute: () => Promise.reject(new Error('createSubject no debería llamarse')),
  },
  listSubjects: {
    execute: () => Promise.reject(new Error('listSubjects no debería llamarse')),
  },
  createMealType: {
    execute: () => Promise.reject(new Error('createMealType no debería llamarse')),
  },
  listMealTypes: {
    execute: () => Promise.reject(new Error('listMealTypes no debería llamarse')),
  },
  updateMealType: {
    execute: () => Promise.reject(new Error('updateMealType no debería llamarse')),
  },
  getGoogleDriveConnection: {
    execute: () => Promise.reject(new Error('getGoogleDriveConnection no debería llamarse')),
  },
  startGoogleDriveAuthorization: {
    execute: () => Promise.reject(new Error('startGoogleDriveAuthorization no debería llamarse')),
  },
  completeGoogleDriveAuthorization: {
    execute: () =>
      Promise.reject(new Error('completeGoogleDriveAuthorization no debería llamarse')),
  },
  disconnectGoogleDrive: {
    execute: () => Promise.reject(new Error('disconnectGoogleDrive no debería llamarse')),
  },
  listConstraints: {
    execute: () => Promise.reject(new Error('listConstraints no debería llamarse')),
  },
  getScheduleReadiness: {
    execute: () => Promise.reject(new Error('getScheduleReadiness no debería llamarse')),
  },
  startGeneration: {
    execute: () => Promise.reject(new Error('startGeneration no debería llamarse')),
  },
  getCurrentGeneration: {
    execute: () => Promise.reject(new Error('getCurrentGeneration no debería llamarse')),
  },
  getGeneration: {
    execute: () => Promise.reject(new Error('getGeneration no debería llamarse')),
  },
  getSchedule: {
    execute: () => Promise.reject(new Error('getSchedule no debería llamarse')),
  },
  getScheduleOverview: {
    execute: () => Promise.reject(new Error('getScheduleOverview no debería llamarse')),
  },
  listPreviousSchedules: {
    execute: () => Promise.reject(new Error('listPreviousSchedules no debería llamarse')),
  },
  confirmSchedule: {
    execute: () => Promise.reject(new Error('confirmSchedule no debería llamarse')),
  },
  discardScheduleDraft: {
    execute: () => Promise.reject(new Error('discardScheduleDraft no debería llamarse')),
  },
  cancelGeneration: {
    execute: () => Promise.reject(new Error('cancelGeneration no debería llamarse')),
  },
  getSubject: {
    execute: () => Promise.reject(new Error('getSubject no debería llamarse')),
  },
  updateSubject: {
    execute: () => Promise.reject(new Error('updateSubject no debería llamarse')),
  },
  deleteSubject: {
    execute: () => Promise.reject(new Error('deleteSubject no debería llamarse')),
  },
  getCourseWorkload: {
    execute: () => Promise.reject(new Error('getCourseWorkload no debería llamarse')),
  },
  updateCourseWorkload: {
    execute: () => Promise.reject(new Error('updateCourseWorkload no debería llamarse')),
  },
  getSubjectSlots: {
    execute: () => Promise.reject(new Error('getSubjectSlots no debería llamarse')),
  },
  updateSubjectSlots: {
    execute: () => Promise.reject(new Error('updateSubjectSlots no debería llamarse')),
  },
  appOrigin: TEST_APP_ORIGIN,
};
