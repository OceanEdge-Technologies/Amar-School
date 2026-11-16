/**
 * Amar School Canonical API Contracts & Response Envelopes
 * Based on D07 API Specifications and OpenAPI Schema
 */

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
  timestamp: string;
}

/**
 * Academic Structure Contracts (M5.1 backend contracts - D29 / OCE-37)
 */
export interface AcademicYear {
  id: string;
  institution: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at: string;
}

export interface ClassGradeOrBatch {
  id: string;
  institution: string;
  academic_year: string;
  structure_type: 'CLASS_GRADE' | 'COACHING_BATCH';
  name: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Holiday {
  id: string;
  institution: string;
  academic_year: string;
  title: string;
  start_date: string;
  end_date: string;
  description?: string;
}
