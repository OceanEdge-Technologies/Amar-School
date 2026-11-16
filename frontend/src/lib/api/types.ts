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
}

export interface ApiClientConfig {
  baseUrl?: string;
  defaultTimeoutMs?: number;
  getAuthToken?: () => string | null | Promise<string | null>;
  getTenantId?: () => string | null | Promise<string | null>;
  getLocale?: () => 'bn' | 'en';
  maxRetries?: number;
  retryDelayMs?: number;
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
  active_membership: InstitutionMembershipRecord | null;
}

export interface OtpRequest {
  phone_number: string;
  purpose: 'REGISTRATION' | 'LOGIN' | 'PASSWORD_RESET' | 'PHONE_VERIFICATION';
}

export interface OtpVerifyRequest {
  phone_number: string;
  otp_code: string;
  purpose: 'REGISTRATION' | 'LOGIN' | 'PASSWORD_RESET' | 'PHONE_VERIFICATION';
}

export interface OtpVerifyResponse {
  verified: boolean;
  verification_token?: string;
  access_token?: string;
  refresh_token?: string;
  user?: UserRecord;
  memberships?: InstitutionMembershipRecord[];
}

export interface RegisterRequest {
  phone_number: string;
  name: string;
  pin: string;
  role: 'HEAD_TEACHER' | 'COACHING_DIRECTOR' | 'TEACHER' | 'STAFF' | 'STUDENT';
  institution_code?: string;
  verification_token?: string;
}

export interface UserRecord {
  id: number;
  phone_number: string;
  name: string;
  user_type: string;
  status: 'ACTIVE' | 'PENDING_APPROVAL' | 'INACTIVE' | 'SUSPENDED';
  is_active: boolean;
  created_at: string;
}

export interface InstitutionMembershipRecord {
  id: number;
  user_id: number;
  institution_id: number;
  institution_code: string;
  institution_name: string;
  role:
    | 'HEAD_TEACHER'
    | 'COACHING_DIRECTOR'
    | 'ASSISTANT_HEAD_TEACHER'
    | 'AUTHORIZED_STAFF'
    | 'TEACHER'
    | 'STUDENT';
  status: 'ACTIVE' | 'PENDING_APPROVAL' | 'REJECTED' | 'REVOKED';
  is_active: boolean;
  created_at: string;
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
  institution: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at: string;
}

export interface ClassGradeRecord {
  id: string;
  institution: string;
  academic_year: string;
  structure_type: 'CLASS_GRADE' | 'COACHING_BATCH';
  name: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface HolidayRecord {
  id: string;
  institution: string;
  academic_year: string;
  title: string;
  start_date: string;
  end_date: string;
  holiday_type?: 'NATIONAL' | 'INSTITUTIONAL' | 'RELIGIOUS' | 'ACADEMIC_RECESS';
  description?: string;
  is_full_day?: boolean;
}

export interface EnrollmentRecord {
  id: string;
  institution: string;
  academic_year: string;
  student: number;
  academic_class: string;
  roll_number?: string;
  status: 'ACTIVE' | 'PROMOTED' | 'TRANSFERRED' | 'WITHDRAWN';
  enrolled_at: string;
}

export interface PromotionRequest {
  target_class: string;
  target_academic_year: string;
  roll_number?: string;
}

export interface BulkPromotionRequest {
  source_class_id: string;
  target_class_id: string;
  target_academic_year_id: string;
  student_ids?: number[];
}

// ============================================================================
// M4 Shared Services Contracts (Files, Notifications, SMS, Audit)
// ============================================================================

export interface StoredFileRecord {
  id: string;
  institution: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  storage_category: 'CLASS_NOTES' | 'STUDENT_DOCUMENTS' | 'INSTITUTION_ASSETS' | 'REPORTS';
  uploaded_by: number;
  created_at: string;
  download_url?: string;
}

export interface InAppNotificationRecord {
  id: string;
  title: string;
  body: string;
  notification_type: 'SYSTEM' | 'ATTENDANCE' | 'EXAM' | 'LEAVE' | 'ANNOUNCEMENT';
  is_read: boolean;
  created_at: string;
}

export interface SmsRecord {
  id: string;
  institution: string;
  recipient_phone: string;
  message_body: string;
  delivery_status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED';
  sent_at: string;
}

export interface AuditLogRecord {
  id: string;
  institution: string;
  actor_user_id: number;
  action: string;
  resource_type: string;
  resource_id: string;
  ip_address?: string;
  created_at: string;
}
