/**
 * Amar School Approved Release One Roles
 * Based on PRD Section 7, D04 Roles & Permissions, and DEC-02
 */
export const ROLES = {
  HEAD_TEACHER: 'HEAD_TEACHER',
  COACHING_DIRECTOR: 'COACHING_DIRECTOR',
  ASSISTANT_HEAD_TEACHER: 'ASSISTANT_HEAD_TEACHER',
  TEACHER: 'TEACHER',
  AUTHORIZED_STAFF: 'AUTHORIZED_STAFF',
  STUDENT: 'STUDENT',
} as const;

export type UserRole = (typeof ROLES)[keyof typeof ROLES];
export type Role = UserRole;

export interface AuthUser {
  id: string;
  phone_number: string;
  name: string;
  role: UserRole;
  institution_id: string;
  institution_name: string;
  institution_type: 'SCHOOL' | 'COACHING_CENTER';
  institution_logo?: string | null;
  is_active: boolean;
  is_staff?: boolean;
  is_superuser?: boolean;
}
