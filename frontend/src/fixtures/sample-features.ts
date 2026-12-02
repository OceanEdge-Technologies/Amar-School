/**
 * Amar School Release One Feature Fixtures
 * High-fidelity, typed fixtures for all Release One feature screens and workflows.
 * Pure client-side data for Milestone 6 UI development. Replaced by real Django APIs in M7.
 */

import { InstitutionProfile } from '@/types/features';

export const SAMPLE_INSTITUTION_PROFILE: InstitutionProfile = {
  id: 'inst-sch-01',
  code: 'mirpur-adarsha',
  nameBn: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
  nameEn: 'Mirpur Adarsha High School',
  type: 'SCHOOL',
  eiinOrRegNo: 'EIIN: ১০৮৪২৫',
  phone: '01711000001',
  email: 'info@mirpuradarsha.edu.bd',
  addressBn: 'সেকশন ১০, মিরপুর, ঢাকা - ১২১৬',
  addressEn: 'Section 10, Mirpur, Dhaka - 1216',
  activeAcademicYear: '২০২৬ শিক্ষাবর্ষ',
  plan: 'PREMIUM',
  smsQuota: {
    total: 5000,
    used: 1240,
  },
};
