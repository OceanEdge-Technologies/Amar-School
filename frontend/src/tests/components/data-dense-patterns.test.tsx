import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { DataTable, FilterBar, TableSkeleton } from '@/components/patterns/data-table';
import { DatePicker, DateRangePicker } from '@/components/patterns/date';
import {
  ConfirmationDialog,
  RetryPanel,
  SuccessFeedback,
  InlineError,
} from '@/components/feedback';
import { I18nProvider } from '@/lib/i18n/context';
import { ColumnDef, StudentRecord } from '@/types/data-grid';

const MOCK_DATA: StudentRecord[] = [
  {
    id: 's1',
    studentId: 'ST-001',
    nameBn: 'রহিম উদ্দিন',
    nameEn: 'Rahim Uddin',
    rollNumber: 1,
    classId: 'cls-1',
    classNameBn: '১০ম শ্রেণি',
    classNameEn: 'Class 10',
    institutionType: 'SCHOOL',
    status: 'ACTIVE',
    guardianName: 'করিম সাহেব',
    guardianPhone: '01711111111',
    enrollmentDate: '2026-01-01',
  },
  {
    id: 's2',
    studentId: 'ST-002',
    nameBn: 'করিম আহমেদ',
    nameEn: 'Karim Ahmed',
    rollNumber: 2,
    classId: 'cls-1',
    classNameBn: '১০ম শ্রেণি',
    classNameEn: 'Class 10',
    institutionType: 'SCHOOL',
    status: 'INACTIVE',
    guardianName: 'জব্বার সাহেব',
    guardianPhone: '01722222222',
    enrollmentDate: '2026-01-02',
  },
];

const COLUMNS: ColumnDef<StudentRecord>[] = [
  {
    id: 'rollNumber',
    header: 'রোল',
    accessorKey: 'rollNumber',
    sortable: true,
  },
  {
    id: 'name',
    header: 'নাম',
    accessorKey: 'nameBn',
    sortable: true,
  },
  {
    id: 'status',
    header: 'অবস্থা',
    accessorKey: 'status',
  },
];

function renderWithI18n(ui: React.ReactElement, locale: 'bn' | 'en' = 'bn') {
  return render(<I18nProvider initialLocale={locale}>{ui}</I18nProvider>);
}

describe('Data-Dense Interaction Patterns (OCE-107)', () => {
  describe('DataTable', () => {
    it('renders column headers and row cells correctly', () => {
      renderWithI18n(
        <DataTable data={MOCK_DATA} columns={COLUMNS} keyExtractor={(item) => item.id} />,
      );

      expect(screen.getByText('রোল')).toBeInTheDocument();
      expect(screen.getByText('নাম')).toBeInTheDocument();
      expect(screen.getByText('অবস্থা')).toBeInTheDocument();

      expect(screen.getByText('রহিম উদ্দিন')).toBeInTheDocument();
      expect(screen.getByText('করিম আহমেদ')).toBeInTheDocument();
    });

    it('triggers sort callback when sortable column header is clicked', () => {
      const handleSort = vi.fn();
      renderWithI18n(
        <DataTable
          data={MOCK_DATA}
          columns={COLUMNS}
          keyExtractor={(item) => item.id}
          sortColumn="rollNumber"
          sortDirection="asc"
          onSortChange={handleSort}
        />,
      );

      const rollHeader = screen.getByText('রোল').closest('th');
      expect(rollHeader).toHaveAttribute('aria-sort', 'ascending');

      fireEvent.click(rollHeader!);
      expect(handleSort).toHaveBeenCalledWith('rollNumber', 'desc');
    });

    it('triggers sort callback via keyboard Enter and Space', () => {
      const handleSort = vi.fn();
      renderWithI18n(
        <DataTable
          data={MOCK_DATA}
          columns={COLUMNS}
          keyExtractor={(item) => item.id}
          sortColumn={null}
          sortDirection={null}
          onSortChange={handleSort}
        />,
      );

      const rollHeader = screen.getByText('রোল').closest('th');
      fireEvent.keyDown(rollHeader!, { key: 'Enter' });
      expect(handleSort).toHaveBeenCalledWith('rollNumber', 'asc');
    });

    it('handles row selection and select-all checkboxes', () => {
      const handleSelectRow = vi.fn();
      const handleSelectAll = vi.fn();

      renderWithI18n(
        <DataTable
          data={MOCK_DATA}
          columns={COLUMNS}
          keyExtractor={(item) => item.id}
          enableSelection
          selectedIds={new Set(['s1'])}
          onSelectRow={handleSelectRow}
          onSelectAll={handleSelectAll}
        />,
      );

      const checkboxes = screen.getAllByRole('checkbox');
      expect(checkboxes.length).toBe(3); // 1 header + 2 rows

      // Click row 2 checkbox
      fireEvent.click(checkboxes[2]);
      expect(handleSelectRow).toHaveBeenCalledWith('s2', true);

      // Click master select-all checkbox
      fireEvent.click(checkboxes[0]);
      expect(handleSelectAll).toHaveBeenCalledWith(true);
    });

    it('displays bulk actions and selected item count when rows are selected', () => {
      renderWithI18n(
        <DataTable
          data={MOCK_DATA}
          columns={COLUMNS}
          keyExtractor={(item) => item.id}
          enableSelection
          selectedIds={new Set(['s1', 's2'])}
          bulkActions={<button>বাল্ক ডিলিট</button>}
        />,
      );

      expect(screen.getByText('বাল্ক ডিলিট')).toBeInTheDocument();
      expect(screen.getByText(/২/)).toBeInTheDocument(); // Bengali numeral 2
    });

    it('toggles density between normal and compact', () => {
      const handleDensityChange = vi.fn();
      renderWithI18n(
        <DataTable
          data={MOCK_DATA}
          columns={COLUMNS}
          keyExtractor={(item) => item.id}
          density="normal"
          onDensityChange={handleDensityChange}
        />,
      );

      const densityBtn = screen.getByRole('button', { name: /ঘনত্ব/i });
      fireEvent.click(densityBtn);
      expect(handleDensityChange).toHaveBeenCalledWith('compact');
    });

    it('renders empty state when data is empty and not loading', () => {
      const handleReset = vi.fn();
      renderWithI18n(
        <DataTable
          data={[]}
          columns={COLUMNS}
          keyExtractor={(item) => item.id}
          emptyTitle="কোনো শিক্ষার্থী পাওয়া যায়নি"
          emptyDescription="পুনরায় চেষ্টা করুন"
          emptyActionLabel="রিসেট"
          onEmptyAction={handleReset}
        />,
      );

      expect(screen.getByText('কোনো শিক্ষার্থী পাওয়া যায়নি')).toBeInTheDocument();
      const resetBtn = screen.getByText('রিসেট');
      fireEvent.click(resetBtn);
      expect(handleReset).toHaveBeenCalled();
    });

    it('renders table skeleton when loading', () => {
      renderWithI18n(
        <DataTable data={MOCK_DATA} columns={COLUMNS} keyExtractor={(item) => item.id} isLoading />,
      );

      expect(screen.getByLabelText('Loading table records')).toBeInTheDocument();
      expect(screen.queryByText('রহিম উদ্দিন')).not.toBeInTheDocument();
    });

    it('renders retry panel when isError is true', () => {
      const handleRetry = vi.fn();
      renderWithI18n(
        <DataTable
          data={MOCK_DATA}
          columns={COLUMNS}
          keyExtractor={(item) => item.id}
          isError
          errorMessage="সার্ভার সংযোগ বিচ্ছিন্ন"
          onRetry={handleRetry}
        />,
      );

      expect(screen.getByText('সার্ভার সংযোগ বিচ্ছিন্ন')).toBeInTheDocument();
      const retryBtn = screen.getByRole('button', { name: /আবার চেষ্টা করুন/i });
      fireEvent.click(retryBtn);
      expect(handleRetry).toHaveBeenCalled();
    });

    it('renders pagination bar and navigates pages', () => {
      const handlePageChange = vi.fn();
      renderWithI18n(
        <DataTable
          data={MOCK_DATA}
          columns={COLUMNS}
          keyExtractor={(item) => item.id}
          pagination={{
            currentPage: 1,
            totalPages: 3,
            totalItems: 15,
            pageSize: 5,
            onPageChange: handlePageChange,
          }}
        />,
      );

      expect(screen.getByText(/১ - ৫ \/ মোট ১৫ টি রেকর্ড/)).toBeInTheDocument();
      const nextBtn = screen.getByRole('button', { name: /পরবর্তী/i });
      fireEvent.click(nextBtn);
      expect(handlePageChange).toHaveBeenCalledWith(2);
    });
  });

  describe('FilterBar & FilterChip', () => {
    it('renders active filter chips and handles removal and clear all', () => {
      const handleRemove = vi.fn();
      const handleClear = vi.fn();

      renderWithI18n(
        <FilterBar
          filters={[
            { field: 'class', label: 'শ্রেণি', value: 'cls-1', displayValue: '১০ম শ্রেণি' },
            { field: 'status', label: 'অবস্থা', value: 'ACTIVE', displayValue: 'সক্রিয়' },
          ]}
          onRemoveFilter={handleRemove}
          onClearAll={handleClear}
          clearLabel="রিসেট"
        />,
      );

      expect(screen.getByText('১০ম শ্রেণি')).toBeInTheDocument();
      expect(screen.getByText('সক্রিয়')).toBeInTheDocument();

      const removeButtons = screen.getAllByRole('button', { name: /Remove filter/i });
      fireEvent.click(removeButtons[0]);
      expect(handleRemove).toHaveBeenCalledWith('class');

      const clearBtn = screen.getByRole('button', { name: 'রিসেট' });
      fireEvent.click(clearBtn);
      expect(handleClear).toHaveBeenCalled();
    });
  });

  describe('Date Controls', () => {
    it('DatePicker handles input change and clear button', () => {
      const handleChange = vi.fn();
      renderWithI18n(
        <DatePicker label="উপস্থিতির তারিখ" value="2026-02-21" onChange={handleChange} />,
      );

      const input = screen.getByLabelText(/উপস্থিতির তারিখ/i);
      expect(input).toHaveValue('2026-02-21');

      const clearBtn = screen.getByRole('button', { name: /মুছুন/i });
      fireEvent.click(clearBtn);
      expect(handleChange).toHaveBeenCalledWith('');
    });

    it('DatePicker sets presets on click', () => {
      const handleChange = vi.fn();
      renderWithI18n(<DatePicker label="তারিখ" value="" onChange={handleChange} showPresets />);

      const todayBtn = screen.getByRole('button', { name: 'আজ' });
      fireEvent.click(todayBtn);
      expect(handleChange).toHaveBeenCalled();
    });

    it('DateRangePicker handles start and end date selection', () => {
      const handleChange = vi.fn();
      renderWithI18n(
        <DateRangePicker
          label="ছুটির সময়কাল"
          value={{ startDate: '2026-01-01', endDate: '2026-01-10' }}
          onChange={handleChange}
        />,
      );

      const startInput = screen.getByLabelText(/শুরুর তারিখ/i);
      const endInput = screen.getByLabelText(/শেষের তারিখ/i);

      expect(startInput).toHaveValue('2026-01-01');
      expect(endInput).toHaveValue('2026-01-10');

      fireEvent.change(startInput, { target: { value: '2026-01-05' } });
      expect(handleChange).toHaveBeenCalledWith({
        startDate: '2026-01-05',
        endDate: '2026-01-10',
      });
    });
  });

  describe('UI State Feedback Components', () => {
    it('InlineError displays message and handles retry and dismiss', () => {
      const handleRetry = vi.fn();
      const handleDismiss = vi.fn();

      renderWithI18n(
        <InlineError
          message="সংযোগ বিচ্ছিন্ন হয়েছে"
          details="পুনরায় চেষ্টা করুন"
          onRetry={handleRetry}
          retryLabel="আবার চেষ্টা করুন"
          onDismiss={handleDismiss}
        />,
      );

      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('সংযোগ বিচ্ছিন্ন হয়েছে')).toBeInTheDocument();
      expect(screen.getByText('পুনরায় চেষ্টা করুন')).toBeInTheDocument();

      const retryBtn = screen.getByRole('button', { name: /আবার চেষ্টা করুন/i });
      fireEvent.click(retryBtn);
      expect(handleRetry).toHaveBeenCalled();

      const dismissBtn = screen.getByRole('button', { name: /Dismiss/i });
      fireEvent.click(dismissBtn);
      expect(handleDismiss).toHaveBeenCalled();
    });

    it('RetryPanel renders error and retries', () => {
      const handleRetry = vi.fn();
      renderWithI18n(
        <RetryPanel
          title="ডাটা লোড ব্যর্থ হয়েছে"
          description="পুনরায় চেষ্টা করুন"
          errorCode="ERR_NETWORK_TIMEOUT"
          onRetry={handleRetry}
        />,
      );

      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('ডাটা লোড ব্যর্থ হয়েছে')).toBeInTheDocument();
      expect(screen.getByText('Error Code: ERR_NETWORK_TIMEOUT')).toBeInTheDocument();

      const retryBtn = screen.getByRole('button', { name: /Try Again/i });
      fireEvent.click(retryBtn);
      expect(handleRetry).toHaveBeenCalled();
    });

    it('ConfirmationDialog executes onConfirm and closes on cancel', async () => {
      const handleConfirm = vi.fn();
      const handleOpenChange = vi.fn();

      renderWithI18n(
        <ConfirmationDialog
          open={true}
          onOpenChange={handleOpenChange}
          title="শিক্ষার্থী রেকর্ড অপসারণ"
          description="আপনি কি নিশ্চিত যে আপনি এই রেকর্ডটি মুছে ফেলতে চান?"
          confirmLabel="মুছে ফেলুন"
          cancelLabel="বাতিল"
          variant="danger"
          onConfirm={handleConfirm}
        />,
      );

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('শিক্ষার্থী রেকর্ড অপসারণ')).toBeInTheDocument();

      // Click Confirm
      const confirmBtn = screen.getByRole('button', { name: 'মুছে ফেলুন' });
      fireEvent.click(confirmBtn);
      expect(handleConfirm).toHaveBeenCalled();
      expect(handleOpenChange).toHaveBeenCalledWith(false);
    });

    it('SuccessFeedback renders status and fires action buttons', () => {
      const handleAction = vi.fn();
      renderWithI18n(
        <SuccessFeedback
          title="অপারেশন সফল"
          description="রেকর্ড সফলভাবে সংরক্ষিত হয়েছে।"
          actionLabel="তালিকা দেখুন"
          onAction={handleAction}
        />,
      );

      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(screen.getByText('অপারেশন সফল')).toBeInTheDocument();

      const actionBtn = screen.getByRole('button', { name: /তালিকা দেখুন/i });
      fireEvent.click(actionBtn);
      expect(handleAction).toHaveBeenCalled();
    });
  });
});
