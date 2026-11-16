/**
 * Amar School Institution Types and Foundations
 * Supporting both Schools and Solo Coaching Centers
 */
export const INSTITUTION_TYPES = {
  SCHOOL: 'SCHOOL',
  COACHING_CENTER: 'COACHING_CENTER',
} as const;

export type InstitutionType = (typeof INSTITUTION_TYPES)[keyof typeof INSTITUTION_TYPES];

export interface Institution {
  id: string;
  name: string;
  code: string;
  institution_type: InstitutionType;
  address?: string;
  contact_phone?: string;
  contact_email?: string;
  created_at: string;
  updated_at: string;
}
