/**
 * Amar School Release One Feature Contracts & Fixture Types
 * Based on D01-D04, D29, PRD Addendum v1.1, and Release One Scope
 */

import { UserRole } from './roles';

export interface TeacherRecord {
  id: string;
  profileId: string | null;
  membershipId: number;
  nameBn: string;
  nameEn: string;
  phone: string;
  role: UserRole;
  roleTitleBn: string;
  roleTitleEn: string;
  designation: string;
  employeeCode: string;
  subjects: string[];
  status: 'ACTIVE' | 'INACTIVE';
  joinDate: string;
}

export interface InstitutionProfile {
  id: string;
  code: string;
  nameBn: string;
  nameEn: string;
  type: 'SCHOOL' | 'COACHING_CENTER';
  eiinOrRegNo: string;
  phone: string;
  email: string;
  addressBn: string;
  addressEn: string;
  logoUrl?: string | null;
  activeAcademicYear: string;
  plan: 'BASIC' | 'PREMIUM';
  smsQuota: {
    total: number;
    used: number;
  };
}
