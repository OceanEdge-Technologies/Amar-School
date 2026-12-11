/**
 * Amar School Canonical API Types and Contracts (M7.1 / OCE-78)
 * Conforming to Django REST API contracts and D07/OpenAPI specifications.
 */

// ============================================================================
// Core Envelopes & Response Types
// ============================================================================

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp?: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: Record<string, string[]>;
}

export interface ApiErrorEnvelope {
  error?: ApiErrorDetail | string | string[];
  code?: string;
  message?: string;
  detail?: string;
  details?: Record<string, string[]>;
  [field: string]: unknown;
}

// ============================================================================
// Client Configuration & Request Options
// ============================================================================

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface RequestOptions {
  params?: Record<string, string | number | boolean | null | undefined | Array<string | number>>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  institutionId?: string | number | null;
  authToken?: string | null;
  retries?: number;
  retryDelayMs?: number;
  credentials?: RequestCredentials;
  skipAuthRefresh?: boolean;
}

export interface ApiClientConfig {
  baseUrl?: string;
  defaultTimeoutMs?: number;
  getAuthToken?: () => string | null | Promise<string | null>;
  getTenantId?: () => string | null | Promise<string | null>;
  getLocale?: () => 'bn' | 'en';
  maxRetries?: number;
  retryDelayMs?: number;
  credentials?: RequestCredentials;
  onTokenRefresh?: () => Promise<string | null>;
  onSessionExpired?: () => void;
  fetch?: typeof fetch;
}

// ============================================================================
// Async UI State Abstractions (Loading, Empty, Error, Success)
// ============================================================================

export type ApiStatus = 'idle' | 'loading' | 'success' | 'empty' | 'error';

export interface ApiState<T> {
  data: T | null;
  status: ApiStatus;
  isLoading: boolean;
  isSuccess: boolean;
  isEmpty: boolean;
  isError: boolean;
  error: Error | null;
}

// ============================================================================
// M3 Platform Contracts (Auth, Users, Tenancy, Permissions)
// ============================================================================

export interface LoginRequest {
  phone_number: string;
  pin: string;
}

export interface LoginResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: UserRecord;
  memberships: InstitutionMembershipRecord[];
  pending_memberships?: InstitutionMembershipRecord[];
  active_membership?: InstitutionMembershipRecord | null;
}

export interface TokenRefreshRequest {
  refresh_token?: string;
}

export interface TokenRefreshResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface LogoutRequest {
  refresh_token?: string;
  all_devices?: boolean;
}

export interface LogoutResponse {
  detail: string;
}

export interface AuthMeResponse {
  user: UserRecord;
  memberships: InstitutionMembershipRecord[];
  pending_memberships?: InstitutionMembershipRecord[];
}

export interface UserPermissionsResponse {
  institution_id: number | null;
  institution_name: string | null;
  institution_type: 'SCHOOL' | 'COACHING_CENTER' | null;
  role: string | null;
  permissions: string[];
  plan: string | null;
  entitlements: string[];
}

export interface OtpRequest {
  phone_number: string;
  purpose:
    | 'REGISTRATION'
    | 'LOGIN'
    | 'PIN_RESET'
    | 'RESET_PIN'
    | 'MEMBERSHIP_REQUEST'
    | 'PASSWORD_RESET'
    | 'PHONE_VERIFICATION';
  institution_id?: number | string;
  challenge_id?: string;
}

export type OtpDeliveryState =
  'PENDING' | 'SUBMITTED' | 'UNCONFIRMED' | 'DELIVERED' | 'FAILED' | 'REJECTED';

export interface OtpDelivery {
  state: OtpDeliveryState;
  provider?: string;
  accepted_at?: string | null;
  delivered_at?: string | null;
  confirmed_by?: string | null;
  error_code?: string;
}

export interface OtpStatusData {
  challenge_id: string;
  phone_number: string;
  purpose: string;
  challenge_status: 'PENDING' | 'VERIFIED' | 'EXPIRED' | 'FAILED_MAX_ATTEMPTS' | 'INVALIDATED';
  delivery_state: OtpDeliveryState;
  delivery: OtpDelivery;
  provider?: string;
  accepted_at?: string | null;
  delivered_at?: string | null;
  confirmed_by?: string | null;
  error_code?: string;
  expires_in_seconds: number;
  cooldown_remaining_seconds: number;
  send_attempts: number;
  max_send_attempts: number;
  can_resend: boolean;
  attempts_exhausted: boolean;
}

export interface OtpStatusResponse {
  success: boolean;
  data: OtpStatusData;
}

export interface OtpRequestResponse {
  success: boolean;
  message: string;
  data: {
    challenge_id: string;
    phone_number: string;
    purpose: string;
    expires_in_seconds: number;
    resend_cooldown_seconds: number;
    cooldown_remaining_seconds: number;
    reused: boolean;
    dispatched: boolean;
    failed: boolean;
    attempts_exhausted: boolean;
    send_attempts: number;
    max_send_attempts: number;
    can_resend: boolean;
    delivery_state: OtpDeliveryState;
    delivery: OtpDelivery;
    /** Development-only convenience; never returned when OTP_DEV_ECHO is off. */
    dev_otp_code?: string;
  };
}

export interface OtpVerifyRequest {
  phone_number: string;
  otp_code: string;
  purpose:
    | 'REGISTRATION'
    | 'LOGIN'
    | 'PIN_RESET'
    | 'RESET_PIN'
    | 'MEMBERSHIP_REQUEST'
    | 'PASSWORD_RESET'
    | 'PHONE_VERIFICATION';
  challenge_id?: string;
}

export interface OtpVerifyResponse {
  success?: boolean;
  message?: string;
  verified?: boolean;
  verification_token?: string;
  access_token?: string;
  refresh_token?: string;
  user?: UserRecord;
  memberships?: InstitutionMembershipRecord[];
  data?: {
    challenge_id: string;
    verified: boolean;
    verification_token: string;
  };
}

export interface RegisterRequest {
  phone_number: string;
  name: string;
  name_bn?: string;
  name_en?: string;
  pin: string;
  role?: string;
  mode?: 'join' | 'create' | '';
  institution_code?: string;
  class_code?: string;
  institution_name?: string;
  institution_type?: 'SCHOOL' | 'COACHING_CENTER';
  institution_id?: number | string;
  logo?: File | null;
  eiin_or_reg_no?: string;
  contact_phone?: string;
  contact_email?: string;
  address?: string;
  plan_id?: string;
  plan_code?: string;
  verification_token?: string;
  otp_code?: string;
  challenge_id?: string;
}

export interface OnboardingPaymentInfo {
  required: boolean;
  reference: string;
  amount: string;
  currency: string;
  gateway: string;
  plan: PublicPlanRecord;
}

export interface RegisterResponse {
  user: UserRecord;
  membership?: InstitutionMembershipRecord | null;
  institution?: {
    id: number;
    name: string;
    code: string;
    institution_type: 'SCHOOL' | 'COACHING_CENTER';
    status: string;
    contact_phone?: string;
    contact_email?: string;
    address?: string;
    eiin_or_reg_no?: string;
    logo_url?: string | null;
  } | null;
  payment?: OnboardingPaymentInfo | null;
}

export interface PublicPlanRecord {
  id: string;
  code: string;
  name: string;
  institution_type: 'SCHOOL' | 'COACHING_CENTER';
  price_amount: string;
  currency_code: string;
  student_limit: number | null;
  unlimited_students: boolean;
  storage_limit_bytes: number | null;
  unlimited_storage: boolean;
  limit_state?: string;
  is_active: boolean;
  entitlements: Record<string, boolean>;
}

export interface UserRecord {
  id: number;
  phone_number: string;
  name: string;
  status: 'ACTIVE' | 'PENDING' | 'PENDING_APPROVAL' | 'INACTIVE' | 'SUSPENDED';
  status_display?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  is_active?: boolean;
  user_type?: string;
  created_at: string;
  updated_at?: string;
}

export interface InstitutionMembershipRecord {
  id: number;
  institution: number;
  institution_id?: number;
  institution_code?: string;
  institution_name?: string;
  institution_type?: 'SCHOOL' | 'COACHING_CENTER';
  institution_status?: string;
  institution_logo_url?: string | null;
  payment_required?: boolean;
  user?: number;
  user_id?: number;
  user_phone?: string;
  user_name?: string;
  role:
    | 'HEAD_TEACHER'
    | 'COACHING_DIRECTOR'
    | 'ASSISTANT_HEAD_TEACHER'
    | 'AUTHORIZED_STAFF'
    | 'TEACHER'
    | 'STUDENT'
    | string;
  role_display?: string;
  status:
    'ACTIVE' | 'PENDING' | 'PENDING_APPROVAL' | 'REJECTED' | 'REVOKED' | 'INACTIVE' | 'SUSPENDED';
  status_display?: string;
  is_primary: boolean;
  joined_at?: string;
  created_at: string;
  updated_at?: string;
}

export interface InstitutionRecord {
  id: number;
  code: string;
  name: string;
  institution_type: 'SCHOOL' | 'COACHING_CENTER';
  plan_tier?: 'BASIC' | 'STANDARD' | 'PREMIUM';
  is_active: boolean;
  address?: string;
  contact_phone?: string;
  created_at: string;
}

export interface PermissionsRecord {
  role: string;
  institution_id: number;
  permissions: string[];
}

// ============================================================================
// M5.1 Academic Structure Contracts (D29 / OCE-37)
// ============================================================================

export interface AcademicYearRecord {
  id: string;
  institution_id?: number | string;
  institution?: string | number;
  name: string;
  code?: string;
  start_date: string;
  end_date: string;
  status?: 'PLANNING' | 'ACTIVE' | 'ARCHIVED' | string;
  is_active: boolean;
  description?: string;
  settings?: Record<string, unknown>;
  created_at: string;
  updated_at?: string;
}

export interface AcademicClassRecord {
  id: string;
  institution_id?: number | string;
  institution?: string | number;
  name: string;
  code?: string;
  join_code?: string | null;
  class_type?: 'CLASS_GRADE' | 'COACHING_BATCH';
  structure_type?: 'CLASS_GRADE' | 'COACHING_BATCH';
  academic_year: string;
  academic_year_name?: string;
  sort_order?: number;
  display_order?: number;
  is_active: boolean;
  capacity?: number;
  description?: string;
  created_at: string;
  updated_at?: string;
}

export type ClassGradeRecord = AcademicClassRecord;

export interface HolidayRecord {
  id: string;
  institution_id?: number | string;
  institution?: string | number;
  academic_year?: string;
  academic_year_name?: string;
  name?: string;
  title?: string;
  start_date: string;
  end_date: string;
  holiday_type?:
    | 'NATIONAL'
    | 'INSTITUTIONAL'
    | 'RELIGIOUS'
    | 'ACADEMIC_RECESS'
    | 'PUBLIC'
    | 'INSTITUTION'
    | 'VACATION'
    | 'OTHER'
    | string;
  description?: string;
  days_count?: number;
  is_full_day?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface EnrollmentRecord {
  id: string;
  institution_id?: number | string;
  institution?: string | number;
  student: number;
  student_name?: string;
  student_phone?: string;
  academic_year: string;
  academic_year_name?: string;
  class_grade?: string;
  class_name?: string;
  academic_class?: string;
  roll_number?: string;
  status: 'ACTIVE' | 'PROMOTED' | 'TRANSFERRED' | 'GRADUATED' | 'WITHDRAWN' | 'SUSPENDED' | string;
  start_date?: string;
  end_date?: string | null;
  previous_enrollment?: string | null;
  previous_class_name?: string | null;
  remarks?: string;
  enrolled_at?: string;
  created_at: string;
  updated_at?: string;
}

export interface CreateAcademicYearPayload {
  name: string;
  start_date: string;
  end_date: string;
  code?: string;
  is_active?: boolean;
  description?: string;
  settings?: Record<string, unknown>;
}

export interface CreateClassPayload {
  name: string;
  academic_year: string;
  class_type: 'CLASS_GRADE' | 'COACHING_BATCH';
  code?: string;
  sort_order?: number;
  is_active?: boolean;
  capacity?: number;
  description?: string;
}

export type UpdateClassPayload = Partial<CreateClassPayload>;

export interface CreateHolidayPayload {
  name: string;
  start_date: string;
  end_date: string;
  academic_year?: string;
  holiday_type?: string;
  description?: string;
}

export interface CreateEnrollmentPayload {
  student: number;
  academic_year: string;
  class_grade: string;
  roll_number?: string;
  start_date?: string;
  remarks?: string;
}

export interface PromotionRequest {
  target_class: string;
  target_academic_year: string;
  roll_number?: string;
}

export interface PromoteStudentPayload {
  target_academic_year_id: string;
  target_class_id: string;
  new_roll_number?: string;
  effective_date?: string;
  remarks?: string;
}

export interface BulkPromotionRequest {
  source_class_id: string;
  target_class_id: string;
  target_academic_year_id: string;
  student_ids?: number[];
}

export interface BulkPromotePayload {
  source_class_id: string;
  source_academic_year_id: string;
  target_class_id: string;
  target_academic_year_id: string;
  student_ids?: number[];
  effective_date?: string;
}

export interface BulkPromoteResponse {
  promoted_count: number;
  enrollments: EnrollmentRecord[];
}

// ============================================================================
// M4 Shared Services Contracts (Files, Notifications, SMS, Audit)
// ============================================================================

export type FileCategoryType = 'class_note' | 'restricted_document' | 'general';

export interface StoredFileRecord {
  id: string;
  original_filename: string;
  file_category: FileCategoryType | string;
  detected_mime_type: string;
  size_bytes: number;
  checksum_sha256?: string;
  description?: string;
  uploaded_by_id?: number | null;
  uploaded_by_phone?: string | null;
  created_at: string;
  updated_at?: string;
  // Compatibility aliases
  institution?: string;
  file_name?: string;
  file_size?: number;
  mime_type?: string;
  storage_category?:
    'CLASS_NOTES' | 'STUDENT_DOCUMENTS' | 'INSTITUTION_ASSETS' | 'REPORTS' | string;
  uploaded_by?: number;
  download_url?: string;
}

export interface FileUploadPayload {
  file: File | Blob;
  fileCategory?: FileCategoryType;
  description?: string;
  originalFilename?: string;
}

export interface PresignedDownloadRecord {
  file_id: string;
  download_url: string;
  expires_in: number;
  expires_at: string;
  original_filename: string;
  file_category: string;
  size_bytes: number;
}

export interface InAppNotificationRecord {
  id: string;
  recipient_id?: number;
  institution_id?: number | null;
  title: string;
  body: string;
  category?:
    'SYSTEM' | 'ATTENDANCE' | 'ACADEMIC' | 'EXAM' | 'LEAVE' | 'ANNOUNCEMENT' | 'EMERGENCY' | string;
  notification_type?: 'SYSTEM' | 'ATTENDANCE' | 'EXAM' | 'LEAVE' | 'ANNOUNCEMENT' | string;
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT' | string;
  data?: Record<string, unknown> | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface SmsRecord {
  id: string;
  institution?: string | number;
  recipient_phone: string;
  message_text?: string;
  message_body?: string;
  sender_id?: string;
  purpose?: 'ATTENDANCE' | 'ACADEMIC' | 'EMERGENCY' | 'ANNOUNCEMENT' | 'ADMIN' | string;
  provider?: string;
  provider_message_id?: string | null;
  status?: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | string;
  delivery_status?: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | string;
  parts_count?: number;
  encoding?: 'GSM7' | 'UNICODE' | string;
  error_code?: string | null;
  error_message?: string | null;
  retry_count?: number;
  idempotency_key?: string | null;
  sent_at?: string | null;
  delivered_at?: string | null;
  created_at: string;
}

export interface SendSmsPayload {
  recipient_phone: string;
  content: string;
  purpose?: string;
  student_id?: number;
}

export interface SendBulkSmsPayload {
  recipient_phones: string[];
  content: string;
  purpose?: string;
}

export interface AuditLogRecord {
  id: string;
  institution_id?: number;
  institution?: string;
  actor_user_id?: number | null;
  actor_membership_id?: number | null;
  actor_label?: string;
  action_code?: string;
  action?: string;
  entity_type?: string;
  resource_type?: string;
  entity_id?: string;
  resource_id?: string;
  occurred_at?: string;
  created_at?: string;
  request_id?: string;
  source?: string;
  ip_address?: string | null;
  user_agent?: string | null;
  before_data?: Record<string, unknown> | null;
  after_data?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
}

export interface AuditLogFilterParams {
  [key: string]: string | number | boolean | (string | number)[] | null | undefined;
  action_code?: string;
  entity_type?: string;
  entity_id?: string;
  actor_user_id?: number | string;
  source?: string;
  start_date?: string;
  end_date?: string;
  request_id?: string;
  limit?: number;
  offset?: number;
}

// ============================================================================
// AI Preview & Question Generation Types (/api/v1/dev/ai/)
// ============================================================================

export interface AiQuestionItem {
  id: string;
  question_text: string;
  options: string[];
  correct_option_index: number;
  explanation: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | string;
}

export interface AiQuestionGenerationResponse {
  success: boolean;
  topic: string;
  class_level: string;
  provider: string;
  questions: AiQuestionItem[];
}

export interface AiNoteAnalysisResponse {
  success: boolean;
  summary: string;
  key_concepts: string[];
  suggested_questions: string[];
  provider: string;
}

export interface GenerateQuestionsPayload {
  type: 'mcq' | 'short_answer';
  topic: string;
  class_level?: string;
  count?: number;
  difficulty?: 'easy' | 'medium' | 'hard';
}

export interface AnalyzeNotePayload {
  note_text: string;
  subject?: string;
}

// ============================================================================
// Student Profiles & Demographic CRUD Types (M5.2 / OCE-38)
// ============================================================================

export interface StudentEnrollmentBrief {
  id: string;
  class_id: string;
  class_name: string;
  academic_year_id: string;
  academic_year_name: string;
  roll_number: string;
  status: string;
  start_date: string;
  end_date: string | null;
}

export interface StudentGuardianBrief {
  id: string;
  guardian_id: string;
  name: string;
  phone_number: string;
  relationship: string;
  relationship_label: string;
  is_primary: boolean;
  can_receive_sms: boolean;
}

export interface StudentProfileRecord {
  id: string;
  institution_id: number | string;
  user_id: number | string;
  student_id: string;
  admission_number: string;
  name_bn: string;
  name_en: string;
  display_name: string;
  phone_number: string;
  contact_phone?: string;
  date_of_birth: string | null;
  gender: string;
  blood_group: string;
  emergency_contact: string;
  address: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'GRADUATED' | 'WITHDRAWN' | 'ARCHIVED';
  is_archived: boolean;
  archived_at: string | null;
  archived_reason: string;
  class_id?: string | null;
  class_name?: string | null;
  academic_year_id?: string | null;
  academic_year_name?: string | null;
  roll_number?: string | null;
  primary_guardian_name?: string | null;
  primary_guardian_phone?: string | null;
  enrollment_history?: StudentEnrollmentBrief[];
  guardians?: StudentGuardianBrief[];
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CreateStudentPayload {
  student_id: string;
  name_bn?: string;
  name_en?: string;
  admission_number?: string;
  phone_number?: string;
  contact_phone?: string;
  date_of_birth?: string | null;
  gender?: string;
  blood_group?: string;
  emergency_contact?: string;
  address?: string;
  status?: string;
  class_grade_id?: string;
  academic_year_id?: string;
  roll_number?: string;
  guardian_name?: string;
  guardian_phone?: string;
  guardian_relationship?: string;
}

export interface UpdateStudentPayload {
  student_id?: string;
  name_bn?: string;
  name_en?: string;
  admission_number?: string;
  contact_phone?: string;
  date_of_birth?: string | null;
  gender?: string;
  blood_group?: string;
  emergency_contact?: string;
  address?: string;
  status?: string;
  metadata?: Record<string, unknown>;
}

export interface ArchiveStudentPayload {
  reason?: string;
}

// ============================================================================
// M5.3 Teachers, Subjects and Assignments (OCE-39 / D54)
// ============================================================================

export interface ListResponse<T> {
  count: number;
  results: T[];
}

export interface TeacherSubjectBrief {
  id: string;
  name: string;
  code: string;
}

export interface TeacherDirectoryRecord {
  membership_id: number;
  profile_id: string | null;
  user_id: number;
  name_bn: string;
  name_en: string;
  phone_number: string;
  role: string;
  designation: string;
  employee_code: string;
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'INACTIVE';
  joined_at: string;
  subjects: TeacherSubjectBrief[];
}

export interface TeacherProfileRecord {
  id: string;
  institution_id: number;
  membership_id: number;
  user_id: number;
  name_bn: string;
  name_en: string;
  phone_number: string;
  role: 'TEACHER' | 'HEAD_TEACHER';
  designation: string;
  employee_code: string;
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'INACTIVE';
  joined_at: string;
  subjects: TeacherSubjectBrief[];
  created_at: string;
  updated_at: string;
}

export interface CreateTeacherPayload {
  name_bn: string;
  name_en: string;
  phone_number: string;
  role?: 'TEACHER' | 'HEAD_TEACHER';
  employee_code?: string;
  designation?: string;
}

export interface UpdateTeacherPayload {
  name_bn?: string;
  name_en?: string;
  employee_code?: string;
  designation?: string;
}

export interface SubjectRecord {
  id: string;
  institution_id: number;
  name: string;
  code: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateSubjectPayload {
  name: string;
  code?: string;
  is_active?: boolean;
}

export interface UpdateSubjectPayload {
  name?: string;
  code?: string;
  is_active?: boolean;
}

export type NoteContentType = 'TEXT' | 'PDF' | 'IMAGE';

export interface NoteFileRecord {
  id: string;
  original_filename: string;
  detected_mime_type: string;
  size_bytes: number;
}

export interface NoteRecord {
  id: string;
  title: string;
  description: string;
  content_type: NoteContentType;
  text_content: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  created_by_id: number;
  created_by_name: string;
  file: NoteFileRecord | null;
  visibility_status: 'PUBLISHED' | 'ARCHIVED';
  can_edit: boolean;
  can_delete: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateNotePayload {
  title: string;
  class_id: string;
  subject_id: string;
  content_type: NoteContentType;
  description?: string;
  text_content?: string;
  file?: File | null;
}

export interface UpdateNotePayload {
  title?: string;
  description?: string;
  text_content?: string;
}

export type StudentDocumentType =
  'BIRTH_CERTIFICATE' | 'TRANSFER_CERTIFICATE' | 'GUARDIAN_NID' | 'PREVIOUS_TRANSCRIPT' | 'OTHER';

export interface StudentDocumentStudentBrief {
  id: string;
  student_id: string;
  name_bn: string;
  name_en: string;
  display_name: string;
}

export interface StudentDocumentFileRecord {
  id: string;
  original_filename: string;
  detected_mime_type: string;
  size_bytes: number;
}

export interface StudentDocumentRecord {
  id: string;
  student: StudentDocumentStudentBrief;
  document_type: StudentDocumentType;
  description: string;
  file: StudentDocumentFileRecord;
  uploaded_by_id: number;
  uploaded_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface CreateStudentDocumentPayload {
  student_id: string;
  document_type: StudentDocumentType;
  description?: string;
  file: File;
}

export interface UpdateStudentDocumentPayload {
  document_type?: StudentDocumentType;
  description?: string;
}

export interface AttendancePeriodRecord {
  id: string;
  name: string;
  period_number: number | null;
  start_time: string;
  end_time: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type AttendanceStatusValue = 'PRESENT' | 'ABSENT' | 'APPROVED_LEAVE';

export interface AttendanceRecordItem {
  id: string;
  enrollment_id: string;
  student_id: number;
  student_name: string;
  class_id: string;
  class_name: string;
  attendance_date: string;
  period: string;
  period_name: string;
  status: AttendanceStatusValue;
  recorded_at: string;
  updated_at: string;
  correction_reason: string;
}

export interface BulkAttendancePayload {
  attendance_date: string;
  class_id: string;
  period_id: string;
  records: Array<{ enrollment_id: string; status: AttendanceStatusValue }>;
  correction_reason?: string;
}

export interface AttendanceBulkResult {
  created: number;
  updated: number;
  unchanged: number;
  rejected: number;
}

export interface AttendanceSummaryRow {
  enrollment_id: string;
  student_id: number;
  student_name: string;
  class_name: string;
  present: number;
  absent: number;
  approved_leave: number;
  total: number;
  attendance_percentage: number;
}

export interface AttendanceSummaryResponse {
  count: number;
  from: string | null;
  to: string | null;
  results: AttendanceSummaryRow[];
}

export interface CreateAttendancePeriodPayload {
  name: string;
  start_time: string;
  end_time: string;
  period_number?: number | null;
  is_active?: boolean;
}

export interface ExamTypeRecord {
  id: string;
  name: string;
  requires_head_teacher_approval: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ExamSetupRecord {
  id: string;
  title: string;
  exam_type_id: string;
  exam_type_name: string;
  academic_year_id: string;
  academic_year_name: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  exam_date: string | null;
  maximum_marks: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'PUBLISHED';
  created_by_id: number;
  created_by_name: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateExamPayload {
  title: string;
  academic_year_id: string;
  exam_type_id: string;
  class_id: string;
  subject_id: string;
  exam_date?: string | null;
  maximum_marks?: string | null;
}

export interface CreateExamTypePayload {
  name: string;
  requires_head_teacher_approval?: boolean;
  is_active?: boolean;
}

export type ExamMarkEntryStatus = 'ENTERED' | 'ABSENT' | 'NOT_ENTERED';

export interface ExamMarkRow {
  enrollment_id: string;
  student_id: number;
  student_name: string;
  roll_number: string;
  entry_status: ExamMarkEntryStatus;
  marks_obtained: string | null;
  percentage: string | null;
}

export interface ExamResultRow {
  enrollment_id: string;
  student_id: number;
  student_name: string;
  marks_obtained: string | null;
  maximum_marks: string | null;
  percentage: string | null;
  entry_status: ExamMarkEntryStatus;
}

export interface ExamResultsResponse {
  exam_id: string;
  title: string;
  status: string;
  published_at: string | null;
  maximum_marks: string | null;
  results: ExamResultRow[];
}

export interface MyResultRecord {
  exam_id: string;
  title: string;
  class_name: string;
  published_at: string | null;
  marks_obtained: string | null;
  maximum_marks: string | null;
  percentage: string | null;
  entry_status: ExamMarkEntryStatus;
}

export interface SaveExamMarksPayload {
  records: Array<{
    enrollment_id: string;
    entry_status: ExamMarkEntryStatus;
    marks_obtained?: string | null;
  }>;
}

export type LeaveApplicantType = 'STUDENT' | 'TEACHER';
export type LeaveStatusValue = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

export interface LeaveDecisionRecord {
  id: string;
  decision: 'APPROVED' | 'REJECTED';
  decided_by_name: string;
  comment: string;
  is_override: boolean;
  supersedes_decision: string | null;
  created_at: string;
}

export interface LeaveRecipientRecord {
  id: string;
  teacher_membership: number;
  teacher_name: string;
}

export interface LeaveApplicationRecord {
  id: string;
  applicant_type: LeaveApplicantType;
  applicant_name: string;
  applicant_role: string;
  student_profile: string | null;
  student_name: string;
  student_code: string;
  start_date: string;
  end_date: string;
  days_count: number;
  reason: string;
  status: LeaveStatusValue;
  submitted_at: string;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
  recipients?: LeaveRecipientRecord[];
  decisions?: LeaveDecisionRecord[];
}

export interface CreateLeavePayload {
  start_date: string;
  end_date: string;
  reason: string;
}

export interface TimetableAssignmentRecord {
  id: string;
  academic_year_id: string;
  academic_year_name: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  teacher_membership_id: number;
  teacher_name: string;
  period: string;
  period_name: string;
  period_number: number | null;
  start_time: string;
  end_time: string;
  weekday: number;
  effective_from: string | null;
  effective_to: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateTimetableAssignmentPayload {
  academic_year_id: string;
  class_id: string;
  subject_id: string;
  teacher_membership_id: number;
  period_id: string;
  weekday: number;
  effective_from?: string | null;
  effective_to?: string | null;
}

export type FeedbackModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface TeacherFeedbackRecord {
  id: string;
  teacher_membership_id: number;
  teacher_name: string;
  subject_name: string;
  academic_year_name: string;
  clarity: number;
  helpfulness: number;
  pace: number;
  conduct: number;
  effectiveness: number;
  comment: string;
  moderation_status: FeedbackModerationStatus;
  moderation_comment: string;
  created_at: string;
  student_name: string;
}

export interface CreateTeacherFeedbackPayload {
  teacher_membership_id: number;
  subject_id: string;
  academic_year_id: string;
  clarity: number;
  helpfulness: number;
  pace: number;
  conduct: number;
  effectiveness: number;
  comment?: string;
}

export interface FeedbackSummaryRow {
  teacher_membership_id: number;
  teacher_name: string;
  responses: number;
  clarity: number;
  helpfulness: number;
  pace: number;
  conduct: number;
  effectiveness: number;
}

export interface ClassQualityObservationRecord {
  id: string;
  academic_year_name: string;
  class_id: string;
  class_name: string;
  teacher_membership_id: number;
  teacher_name: string;
  reviewer_name: string;
  observation_date: string;
  regularity_notes: string;
  punctuality_notes: string;
  syllabus_progress_notes: string;
  observations: string;
  improvement_plan: string;
  teacher_response: string;
  responded_at: string | null;
  created_at: string;
}

export interface CreateObservationPayload {
  academic_year_id: string;
  class_id: string;
  teacher_membership_id: number;
  observation_date: string;
  observations: string;
  regularity_notes?: string;
  punctuality_notes?: string;
  syllabus_progress_notes?: string;
  improvement_plan?: string;
}

export interface StudentImportError {
  row: number;
  student_id: string;
  errors: string[];
}

export interface StudentImportPreview {
  total: number;
  valid: number;
  invalid: number;
  errors: StudentImportError[];
  preview: Array<{
    row: number;
    student_id: string;
    name_bn: string;
    name_en: string;
    class_id: string;
    class_name: string;
  }>;
}

export interface TeacherImportError {
  row: number;
  phone_number: string;
  errors: string[];
}

export interface TeacherImportPreview {
  total: number;
  valid: number;
  invalid: number;
  errors: TeacherImportError[];
  preview: Array<{
    row: number;
    name_bn: string;
    name_en: string;
    phone_number: string;
    role: string;
    employee_code: string;
    designation: string;
  }>;
}

export interface ReportCoverageRow {
  exam_id: string;
  title: string;
  class_name: string;
  subject_name: string;
  status: string;
  exam_date: string | null;
  total_students: number;
  entered: number;
  absent: number;
  not_entered: number;
  coverage_percentage: number;
}

export interface ReportMonthlyAttendanceRow {
  year: number;
  month: number;
  label: string;
  present: number;
  absent: number;
  approved_leave: number;
  recorded_periods: number;
  attendance_percentage: number;
}

export interface ReportSummaryResponse {
  filters: {
    academic_year_id: string | null;
    academic_year_name: string | null;
    class_id: string | null;
    from: string | null;
    to: string | null;
  };
  attendance: {
    recorded_periods: number;
    present: number;
    absent: number;
    approved_leave: number;
    attendance_percentage: number;
  };
  results: {
    average_marks_percentage: number | null;
    published_marks_entries: number;
    coverage: ReportCoverageRow[];
  };
  monthly_attendance: ReportMonthlyAttendanceRow[];
}

export interface MonthlyAttendanceReportRow {
  student_profile_id: string | null;
  student_id: string;
  student_user_id: number;
  student_name: string;
  class_name: string;
  month: string;
  recorded_periods: number;
  present: number;
  absent: number;
  approved_leave: number;
  attendance_percentage: number;
}

export interface MonthlyAttendanceReportResponse {
  month: string;
  timezone: string;
  count: number;
  results: MonthlyAttendanceReportRow[];
}

// Class-subject curriculum (D78 / OCE-148)
export interface ClassSubjectTeacherRecord {
  id: string;
  teacher_membership_id: number;
  teacher_name: string;
  teacher_phone: string;
  role: string;
  is_active: boolean;
  deactivated_at?: string | null;
  created_at: string;
}

export interface ClassSubjectRecord {
  id: string;
  institution_id: number;
  class_id: string;
  class_name: string;
  class_type?: 'CLASS_GRADE' | 'COACHING_BATCH';
  academic_year_id: string;
  subject_id: string;
  subject_name: string;
  subject_code: string;
  is_active: boolean;
  deactivated_at?: string | null;
  teachers: ClassSubjectTeacherRecord[];
  created_at: string;
  updated_at: string;
}

export interface ClassSubjectTimetableEntry {
  id: string;
  class_name: string;
  subject_id: string;
  teacher_membership_id: number;
  teacher_name: string;
  weekday: number;
  weekday_label: string;
  period_name: string;
  start_time: string;
  end_time: string;
  effective_from: string | null;
  effective_to: string | null;
}

export interface CreateClassSubjectPayload {
  class_id: string;
  subject_id?: string;
  name?: string;
  code?: string;
  is_active?: boolean;
}

// Plan storage quotas (D79 / OCE-149)
export interface StorageUsageRecord {
  used_bytes: number;
  limit_bytes: number | null;
  remaining_bytes: number | null;
  unlimited: boolean;
  plan: string | null;
  source: 'FREE' | 'PLAN';
}

export interface SubscriptionSnapshotRecord {
  institution_id: number;
  plan: {
    code: string;
    name: string;
    price_amount: string;
    currency_code: string;
    student_limit: number | null;
    unlimited_students: boolean;
    storage_limit_bytes: number | null;
    unlimited_storage: boolean;
  } | null;
  entitlements: Record<string, boolean>;
  usage: Record<string, unknown>;
  storage: StorageUsageRecord;
  assignment: Record<string, unknown> | null;
}
