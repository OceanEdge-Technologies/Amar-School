/**
 * Amar School API Endpoints Registry & Availability Matrix (M7.1 / OCE-78)
 * Maps every frontend operation to its versioned /api/v1 Django route,
 * verifying backend existence and documenting pending M5 module dependencies.
 */

export type EndpointStatus = 'VERIFIED_AVAILABLE' | 'PENDING_BACKEND_M5';

export interface EndpointDefinition {
  path: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  status: EndpointStatus;
  module: 'M3_PLATFORM' | 'M4_SHARED_SERVICES' | 'M5_ACADEMIC' | 'M5_PENDING';
  linearDependency?: string;
  description: string;
}

export const API_ENDPOINTS = {
  // ============================================================================
  // M3: Authentication, Session & Identity Endpoints (VERIFIED_AVAILABLE)
  // ============================================================================
  AUTH_LOGIN: {
    path: '/auth/login/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Phone and PIN authentication with lockout throttling',
  },
  AUTH_REFRESH: {
    path: '/auth/refresh/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Refresh short-lived JWT access token',
  },
  AUTH_LOGOUT: {
    path: '/auth/logout/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Revoke active refresh token and invalidate session',
  },
  AUTH_ME: {
    path: '/auth/me/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Retrieve current authenticated user profile and memberships',
  },
  AUTH_PERMISSIONS: {
    path: '/auth/me/permissions/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Retrieve verified user permissions in current tenant context',
  },
  AUTH_MY_MEMBERSHIPS: {
    path: '/me/memberships/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'List all institutions and roles associated with the authenticated user',
  },
  AUTH_OTP_REQUEST: {
    path: '/auth/otp/request/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Request 6-digit OTP challenge for registration or recovery',
  },
  AUTH_OTP_VERIFY: {
    path: '/auth/otp/verify/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Verify 6-digit OTP challenge and issue verification token',
  },
  AUTH_REGISTER: {
    path: '/auth/register/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Complete registration with OTP verification token',
  },

  // ============================================================================
  // M3: User, Membership Approval & Guardian Endpoints (VERIFIED_AVAILABLE)
  // ============================================================================
  USERS_LIST_CREATE: {
    path: '/users/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'List user records or create administrative accounts',
  },
  USERS_RESET_PIN: {
    path: '/users/reset-pin/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Reset user PIN via administrative action or OTP verification',
  },
  MEMBERSHIPS_LIST_CREATE: {
    path: '/institutions/:institutionId/memberships/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'List or add memberships within an institution',
  },
  MEMBERSHIP_APPROVE: {
    path: '/institutions/:institutionId/memberships/:id/approve/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Approve pending registration membership (Head Teacher/Director)',
  },
  MEMBERSHIP_REJECT: {
    path: '/institutions/:institutionId/memberships/:id/reject/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Reject pending registration membership',
  },
  GUARDIANS_LIST_CREATE: {
    path: '/institutions/:institutionId/guardians/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'List and register student guardians with phone deduplication',
  },
  GUARDIAN_LOOKUP: {
    path: '/institutions/:institutionId/guardians/lookup/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Lookup existing guardian record by mobile phone number',
  },

  // ============================================================================
  // M3: Institution & Tenancy Endpoints (VERIFIED_AVAILABLE)
  // ============================================================================
  INSTITUTIONS_LIST_CREATE: {
    path: '/institutions/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'List institutions or onboard new school/coaching center',
  },
  INSTITUTIONS_CURRENT: {
    path: '/institutions/current/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Retrieve current tenant institution profile and settings',
  },
  INSTITUTION_DETAIL: {
    path: '/institutions/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M3_PLATFORM',
    description: 'Retrieve or update institution metadata',
  },

  // ============================================================================
  // M5.1: Academic Structure Endpoints (VERIFIED_AVAILABLE - D29 / OCE-37)
  // ============================================================================
  ACADEMIC_YEARS: {
    path: '/academic-years/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'List or create academic years (enforces single active year policy)',
  },
  ACADEMIC_YEAR_ACTIVATE: {
    path: '/academic-years/:id/activate/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'Activate specific academic year and deactivate previous active year',
  },
  ACADEMIC_YEAR_ARCHIVE: {
    path: '/academic-years/:id/archive/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'Archive academic year and set inactive',
  },
  CLASSES_GRADES_BATCHES: {
    path: '/classes/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'List or create classes/grades or coaching batches for active year',
  },
  CLASS_ARCHIVE: {
    path: '/classes/:id/archive/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'Archive class or coaching batch',
  },
  HOLIDAYS: {
    path: '/holidays/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'List or register institution and national holidays',
  },
  HOLIDAY_DETAIL: {
    path: '/holidays/:id/',
    method: 'DELETE',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'Delete or retrieve institution holiday',
  },
  ENROLLMENTS: {
    path: '/enrollments/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'List student enrollments or enroll student into a class/batch',
  },
  ENROLLMENT_PROMOTE: {
    path: '/enrollments/:id/promote/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'Promote individual student to target class and academic year',
  },
  ENROLLMENTS_BULK_PROMOTE: {
    path: '/enrollments/bulk-promote/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'Bulk promote students across academic years preserving historical records',
  },
  ENROLLMENT_WITHDRAW: {
    path: '/enrollments/:id/withdraw/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    description: 'Mark student enrollment as withdrawn',
  },

  // ============================================================================
  // M4: Shared Services, Files & Notifications (VERIFIED_AVAILABLE)
  // ============================================================================
  FILES_LIST: {
    path: '/institutions/:institutionId/files/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'List stored private files for the active institution with category filtering',
  },
  FILES_UPLOAD: {
    path: '/institutions/:institutionId/files/upload/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Upload private file to institution-scoped storage',
  },
  FILES_DETAIL: {
    path: '/institutions/:institutionId/files/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Retrieve metadata for a specific stored private file',
  },
  FILES_DELETE: {
    path: '/institutions/:institutionId/files/:id/',
    method: 'DELETE',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Soft-delete a stored private file',
  },
  FILES_DOWNLOAD: {
    path: '/institutions/:institutionId/files/:id/download/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Obtain authorized pre-signed download URL for private file',
  },
  NOTIFICATIONS_IN_APP: {
    path: '/notifications/in-app/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'List in-app notifications for authenticated user',
  },
  NOTIFICATIONS_UNREAD_COUNT: {
    path: '/notifications/in-app/unread-count/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Retrieve unread in-app notification count for badge',
  },
  NOTIFICATIONS_MARK_READ: {
    path: '/notifications/in-app/:notificationId/read/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Mark specific in-app notification as read',
  },
  NOTIFICATIONS_MARK_ALL_READ: {
    path: '/notifications/in-app/mark-all-read/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Mark all in-app notifications as read',
  },
  NOTIFICATIONS_DEVICE_TOKEN: {
    path: '/notifications/devices/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Register FCM device push token',
  },
  SMS_LIST: {
    path: '/institutions/:institutionId/sms/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'List SMS dispatch logs for an institution',
  },
  SMS_SEND: {
    path: '/institutions/:institutionId/sms/send/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Queue outbound SMS message through transactional outbox',
  },
  SMS_DETAIL: {
    path: '/institutions/:institutionId/sms/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Inspect status and metadata of a specific SMS dispatch record',
  },
  NOTIFICATIONS_DISPATCH: {
    path: '/institutions/:institutionId/notifications/dispatch/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Dispatch multi-channel notifications to institution members',
  },
  NOTIFICATIONS_DELIVERIES: {
    path: '/institutions/:institutionId/notifications/deliveries/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'List delivery logs for the institution across all channels',
  },
  AUDIT_LOGS: {
    path: '/institutions/:institutionId/audit-logs/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Query append-only tenant audit log records',
  },
  DEV_AI_PREVIEW: {
    path: '/dev/ai/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M4_SHARED_SERVICES',
    description: 'Test AI question generation and note analysis mocks in development',
  },

  // ============================================================================
  // Pending M5 Module Endpoints (PENDING_BACKEND_M5 - Blockers for later M7 tasks)
  // ============================================================================
  STUDENTS_MANAGEMENT: {
    path: '/students/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-38',
    description: 'Student profiles, admission numbers, and demographic CRUD',
  },
  STUDENT_DETAIL: {
    path: '/students/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-38',
    description: 'Retrieve or update single student profile',
  },
  STUDENT_ARCHIVE: {
    path: '/students/:id/archive/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-38',
    description:
      'Safely archive student profile while strictly preserving historical academic records',
  },
  TEACHERS_MANAGEMENT: {
    path: '/teachers/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-39',
    description: 'Staff directory (union view) and teacher creation',
  },
  TEACHER_DETAIL: {
    path: '/teachers/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-39',
    description: 'Teacher profile detail and mutable profile updates',
  },
  TEACHER_DEACTIVATE: {
    path: '/teachers/:id/deactivate/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-39',
    description: 'Deactivate a teaching membership without deleting history',
  },
  TEACHER_REACTIVATE: {
    path: '/teachers/:id/reactivate/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-39',
    description: 'Reactivate a teaching membership',
  },
  TEACHER_SUBJECTS: {
    path: '/teachers/:id/subjects/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-39',
    description: 'List or assign teacher subject specialisations',
  },
  TEACHER_SUBJECT_DETAIL: {
    path: '/teachers/:id/subjects/:subjectId/',
    method: 'DELETE',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-39',
    description: 'Soft unassign a subject from a teacher',
  },
  SUBJECTS_MANAGEMENT: {
    path: '/subjects/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-39',
    description: 'Institution-scoped subject catalogue list and creation',
  },
  SUBJECT_DETAIL: {
    path: '/subjects/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-39',
    description: 'Subject detail and updates',
  },
  SUBJECT_DEACTIVATE: {
    path: '/subjects/:id/deactivate/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-39',
    description: 'Soft deactivate a subject',
  },
  ATTENDANCE_ROSTER: {
    path: '/attendance/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-40',
    description: 'Daily period-wise attendance roster, submission, and corrections',
  },
  ATTENDANCE_BULK: {
    path: '/attendance/bulk/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-40',
    description: 'Atomic bulk attendance submission and corrections',
  },
  ATTENDANCE_DETAIL: {
    path: '/attendance/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-40',
    description: 'Single attendance record with correction history',
  },
  ATTENDANCE_PERIODS: {
    path: '/attendance/periods/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-40',
    description: 'Institution-configurable attendance periods',
  },
  ATTENDANCE_SUMMARY: {
    path: '/attendance/summary/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-40',
    description: 'Class and student attendance summaries',
  },
  EXAMS_SETUP: {
    path: '/exams/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-41',
    description: 'Exam definitions, schedules, classes, subjects and approval requirements',
  },
  EXAM_DETAIL: {
    path: '/exams/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-41',
    description: 'Draft exam metadata and updates',
  },
  EXAM_TYPES: {
    path: '/exam-types/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-41',
    description: 'Institution exam types and Head Teacher approval requirement',
  },
  EXAM_MARKS: {
    path: '/exams/:id/marks/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-42',
    description: 'Marks roster entry and corrections',
  },
  EXAM_SUBMIT: {
    path: '/exams/:id/submit/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-42',
    description: 'Submit exam marks for Head Teacher approval',
  },
  EXAM_APPROVE: {
    path: '/exams/:id/approve/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-42',
    description: 'Approve exam results',
  },
  EXAM_REJECT: {
    path: '/exams/:id/reject/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-42',
    description: 'Reject exam results with comment',
  },
  EXAM_PUBLISH: {
    path: '/exams/:id/publish/',
    method: 'POST',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-42',
    description: 'Publish approved exam results',
  },
  EXAM_RESULTS: {
    path: '/exams/:id/results/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-42',
    description: 'Exam result listing for authorized users',
  },
  MY_RESULTS: {
    path: '/my-results/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-42',
    description: 'Published results for the signed-in student',
  },
  MARKS_RESULTS_APPROVAL: {
    path: '/results/approval/',
    method: 'POST',
    status: 'PENDING_BACKEND_M5',
    module: 'M5_PENDING',
    linearDependency: 'OCE-42',
    description: 'Marks entry submission, Head Teacher review gate, and publication',
  },
  LEAVE_APPLICATIONS: {
    path: '/leaves/applications/',
    method: 'GET',
    status: 'PENDING_BACKEND_M5',
    module: 'M5_PENDING',
    linearDependency: 'OCE-46',
    description: 'Student and teacher leave requests, approval transitions, and audit',
  },
  CLASS_NOTES: {
    path: '/notes/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-47',
    description: 'Class study notes, handout uploads, and subject associations',
  },
  NOTE_DETAIL: {
    path: '/notes/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-47',
    description: 'Single class note detail, edits and archival',
  },
  NOTE_DOWNLOAD: {
    path: '/notes/:id/download/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-47',
    description: 'Authorized short-lived download URL for a note file',
  },
  STUDENT_DOCUMENTS: {
    path: '/documents/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-48',
    description: 'Restricted student archival records and Head Teacher deletion gate',
  },
  STUDENT_DOCUMENT_DETAIL: {
    path: '/documents/:id/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-48',
    description: 'Student document metadata, updates and Head Teacher deletion',
  },
  STUDENT_DOCUMENT_DOWNLOAD: {
    path: '/documents/:id/download/',
    method: 'GET',
    status: 'VERIFIED_AVAILABLE',
    module: 'M5_ACADEMIC',
    linearDependency: 'OCE-48',
    description: 'Authorized short-lived download URL for a restricted document',
  },
  REPORTS_SUMMARY: {
    path: '/reports/summary/',
    method: 'GET',
    status: 'PENDING_BACKEND_M5',
    module: 'M5_PENDING',
    linearDependency: 'OCE-49',
    description: 'Aggregated attendance and academic grade summaries',
  },
  SUBSCRIPTION_ENTITLEMENTS: {
    path: '/subscriptions/entitlements/',
    method: 'GET',
    status: 'PENDING_BACKEND_M5',
    module: 'M5_PENDING',
    linearDependency: 'OCE-50',
    description: 'Institution subscription plan details, student limits, and feature flags',
  },
  TEACHER_FEEDBACK: {
    path: '/feedback/observations/',
    method: 'GET',
    status: 'PENDING_BACKEND_M5',
    module: 'M5_PENDING',
    linearDependency: 'OCE-53',
    description: 'Classroom observation notes and pedagogical feedback entries',
  },
  TIMETABLE_SCHEDULE: {
    path: '/timetables/',
    method: 'GET',
    status: 'PENDING_BACKEND_M5',
    module: 'M5_PENDING',
    linearDependency: 'OCE-57',
    description: 'Weekly schedule grid, period allocations, and room assignments',
  },
} as const satisfies Record<string, EndpointDefinition>;

/**
 * Replace URL parameters (e.g. /institutions/:institutionId/memberships/ -> /institutions/1/memberships/)
 */
export function resolveEndpointPath(
  template: string,
  params: Record<string, string | number>,
): string {
  let resolved = template;
  for (const [key, value] of Object.entries(params)) {
    resolved = resolved.replace(new RegExp(`:${key}\\b`, 'g'), encodeURIComponent(String(value)));
  }
  return resolved;
}
