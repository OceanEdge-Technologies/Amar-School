/**
 * Amar School Canonical API Contracts & Response Envelopes
 * Based on D07 API Specifications and OpenAPI Schema (M7.1 / OCE-78)
 */

export * from '../lib/api/types';

// Backward compatibility aliases for Milestone 6 models
export type AcademicYear = import('../lib/api/types').AcademicYearRecord;
export type ClassGradeOrBatch = import('../lib/api/types').ClassGradeRecord;
export type Holiday = import('../lib/api/types').HolidayRecord;

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
  timestamp?: string;
}
