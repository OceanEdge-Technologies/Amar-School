/**
 * Amar School Release One Feature Fixtures
 * High-fidelity, typed fixtures for all Release One feature screens and workflows.
 * Pure client-side data for Milestone 6 UI development. Replaced by real Django APIs in M7.
 */

import { InstitutionProfile } from '@/types/features';

export const SAMPLE_INSTITUTION_PROFILE: InstitutionProfile = {
  id: 'inst-sch-01',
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

export const SAMPLE_REPORTS_DATA = {
  monthlyAttendance: [
    { monthBn: 'জানুয়ারি', monthEn: 'January', rate: 94.2 },
    { monthBn: 'ফেব্রুয়ারি', monthEn: 'February', rate: 93.8 },
    { monthBn: 'মার্চ', monthEn: 'March', rate: 95.1 },
    { monthBn: 'এপ্রিল', monthEn: 'April', rate: 92.5 },
    { monthBn: 'মে', monthEn: 'May', rate: 91.8 },
    { monthBn: 'জুন', monthEn: 'June', rate: 94.6 },
    { monthBn: 'জুলাই', monthEn: 'July', rate: 93.0 },
    { monthBn: 'আগস্ট', monthEn: 'August', rate: 95.4 },
    { monthBn: 'সেপ্টেম্বর', monthEn: 'September', rate: 94.0 },
    { monthBn: 'অক্টোবর', monthEn: 'October', rate: 92.8 },
    { monthBn: 'নভেম্বর', monthEn: 'November', rate: 93.4 },
  ],
  gradeDistribution: [
    { grade: 'A+', count: 42, percentage: 24.7 },
    { grade: 'A', count: 68, percentage: 40.0 },
    { grade: 'A-', count: 35, percentage: 20.6 },
    { grade: 'B', count: 18, percentage: 10.6 },
    { grade: 'C', count: 7, percentage: 4.1 },
  ],
};
