import React from 'react';

export type SortDirection = 'asc' | 'desc' | null;

export type TableDensity = 'normal' | 'compact';

export interface ColumnDef<T> {
  id: string;
  header:
    string | ((props: { column: ColumnDef<T>; sortDirection: SortDirection }) => React.ReactNode);
  accessorKey?: keyof T;
  cell?: (info: { row: T; value: any; index: number }) => React.ReactNode;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
  width?: string;
  className?: string;
  hideOnMobile?: boolean;
}

export interface FilterOption {
  id: string;
  label: string;
  labelBn?: string;
  count?: number;
}

export interface ActiveFilter {
  field: string;
  label: string;
  value: string;
  displayValue: string;
}

export interface StudentRecord {
  id: string;
  userId?: number | string;
  enrollmentId?: string;
  academicYearId?: string | null;
  studentId: string;
  nameBn: string;
  nameEn: string;
  rollNumber: number;
  classId: string;
  classNameBn: string;
  classNameEn: string;
  institutionType: 'SCHOOL' | 'COACHING_CENTER';
  status: 'ACTIVE' | 'INACTIVE' | 'PROMOTED' | 'WITHDRAWN';
  guardianName: string;
  guardianPhone: string;
  contactPhone?: string;
  enrollmentDate: string;
}
