/**
 * Amar School Realistic Bangla/English Sample Fixtures
 * For M6 Frontend Development and Previews
 * Note: These are client-side fixtures for UI development. In M7 they are replaced by real Django APIs.
 */
import { AcademicYear, ClassGradeOrBatch, Holiday } from '@/types/api';

export const SAMPLE_ACADEMIC_YEARS: AcademicYear[] = [
  {
    id: 'ay-2026-001',
    institution: 'inst-001',
    name: '২০২৬ শিক্ষাবর্ষ (Academic Year 2026)',
    start_date: '2026-01-01',
    end_date: '2026-12-31',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'ay-2025-002',
    institution: 'inst-001',
    name: '২০২৫ শিক্ষাবর্ষ (Academic Year 2025)',
    start_date: '2025-01-01',
    end_date: '2025-12-31',
    is_active: false,
    created_at: '2025-01-01T00:00:00Z',
  },
];

export const SAMPLE_CLASSES_AND_BATCHES: ClassGradeOrBatch[] = [
  {
    id: 'cls-001',
    institution: 'inst-001',
    academic_year: 'ay-2026-001',
    structure_type: 'CLASS_GRADE',
    name: '১০ম শ্রেণি (Class 10)',
    display_order: 1,
    is_active: true,
    created_at: '2026-01-02T00:00:00Z',
  },
  {
    id: 'cls-002',
    institution: 'inst-001',
    academic_year: 'ay-2026-001',
    structure_type: 'CLASS_GRADE',
    name: '৯ম শ্রেণি (Class 9)',
    display_order: 2,
    is_active: true,
    created_at: '2026-01-02T00:00:00Z',
  },
  {
    id: 'cls-003',
    institution: 'inst-001',
    academic_year: 'ay-2026-001',
    structure_type: 'CLASS_GRADE',
    name: '৮ম শ্রেণি (Class 8)',
    display_order: 3,
    is_active: true,
    created_at: '2026-01-02T00:00:00Z',
  },
  {
    id: 'batch-001',
    institution: 'inst-002',
    academic_year: 'ay-2026-001',
    structure_type: 'COACHING_BATCH',
    name: 'উচ্চতর গণিত স্পেশাল ব্যাচ (Higher Math Morning Batch)',
    display_order: 1,
    is_active: true,
    created_at: '2026-01-05T00:00:00Z',
  },
];

export const SAMPLE_HOLIDAYS: Holiday[] = [
  {
    id: 'hol-001',
    institution: 'inst-001',
    academic_year: 'ay-2026-001',
    title: 'আন্তর্জাতিক মাতৃভাষা দিবস (International Mother Language Day)',
    start_date: '2026-02-21',
    end_date: '2026-02-21',
    description: 'জাতীয় ছুটি ও প্রভাতফেরি',
  },
  {
    id: 'hol-002',
    institution: 'inst-001',
    academic_year: 'ay-2026-001',
    title: 'স্বাধীনতা দিবস (Independence Day)',
    start_date: '2026-03-26',
    end_date: '2026-03-26',
    description: 'জাতীয় দিবস',
  },
];
