'use client';

import React from 'react';
import { DataTable, FilterBar } from './data-table';
import { DatePicker, DateRangePicker, DateRangeValue } from './date';
import {
  ConfirmationDialog,
  RetryPanel,
  SuccessFeedback,
  InlineError,
} from '@/components/feedback';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { StatusIndicator } from '@/components/ui/status-indicator';
import {
  ColumnDef,
  SortDirection,
  TableDensity,
  StudentRecord,
  ActiveFilter,
} from '@/types/data-grid';
import { SAMPLE_STUDENTS } from '@/fixtures/sample-students';
import { useI18n } from '@/lib/i18n/context';
import { toBengaliNumeral } from '@/lib/utils';
import { Trash2, Plus, Download } from 'lucide-react';

type ShowcaseState = 'normal' | 'loading' | 'empty' | 'error' | 'success';

export function DataDenseShowcase() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  // State controls
  const [activeState, setActiveState] = React.useState<ShowcaseState>('normal');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedClass, setSelectedClass] = React.useState<string>('all');
  const [selectedStatus, setSelectedStatus] = React.useState<string>('all');
  const [sortColumn, setSortColumn] = React.useState<string | null>('rollNumber');
  const [sortDirection, setSortDirection] = React.useState<SortDirection>('asc');
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [density, setDensity] = React.useState<TableDensity>('normal');
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(5);

  // Date controls state
  const [singleDate, setSingleDate] = React.useState('2026-02-21');
  const [dateRange, setDateRange] = React.useState<DateRangeValue>({
    startDate: '2026-01-01',
    endDate: '2026-01-31',
  });

  // Dialog and feedback state
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const [showInlineError, setShowInlineError] = React.useState(true);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  // Format numerals
  const formatNum = (num: number) => (isBn ? toBengaliNumeral(num) : String(num));

  // Filter active filter chips
  const activeFilters: ActiveFilter[] = React.useMemo(() => {
    const list: ActiveFilter[] = [];
    if (selectedClass !== 'all') {
      const classMap: Record<string, { bn: string; en: string }> = {
        'cls-001': { bn: '১০ম শ্রেণি', en: 'Class 10' },
        'cls-002': { bn: '৯ম শ্রেণি', en: 'Class 9' },
        'cls-003': { bn: '৮ম শ্রেণি', en: 'Class 8' },
        'batch-001': { bn: 'কোচিং ব্যাচ', en: 'Coaching Batch' },
      };
      const info = classMap[selectedClass] || { bn: selectedClass, en: selectedClass };
      list.push({
        field: 'class',
        label: isBn ? 'শ্রেণি' : 'Class',
        value: selectedClass,
        displayValue: isBn ? info.bn : info.en,
      });
    }
    if (selectedStatus !== 'all') {
      const statusMap: Record<string, { bn: string; en: string }> = {
        ACTIVE: { bn: 'সক্রিয়', en: 'Active' },
        INACTIVE: { bn: 'নিষ্ক্রিয়', en: 'Inactive' },
        PROMOTED: { bn: 'উত্তীর্ণ', en: 'Promoted' },
        WITHDRAWN: { bn: 'প্রত্যাহারকৃত', en: 'Withdrawn' },
      };
      const info = statusMap[selectedStatus] || { bn: selectedStatus, en: selectedStatus };
      list.push({
        field: 'status',
        label: isBn ? 'অবস্থা' : 'Status',
        value: selectedStatus,
        displayValue: isBn ? info.bn : info.en,
      });
    }
    return list;
  }, [selectedClass, selectedStatus, isBn]);

  const handleRemoveFilter = (field: string) => {
    if (field === 'class') setSelectedClass('all');
    if (field === 'status') setSelectedStatus('all');
  };

  const handleClearAllFilters = () => {
    setSelectedClass('all');
    setSelectedStatus('all');
    setSearchQuery('');
  };

  // Filter and sort students
  const filteredStudents = React.useMemo(() => {
    let result = [...SAMPLE_STUDENTS];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (s) =>
          s.nameBn.toLowerCase().includes(q) ||
          s.nameEn.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          String(s.rollNumber).includes(q),
      );
    }

    // Class filter
    if (selectedClass !== 'all') {
      result = result.filter((s) => s.classId === selectedClass);
    }

    // Status filter
    if (selectedStatus !== 'all') {
      result = result.filter((s) => s.status === selectedStatus);
    }

    // Column sorting
    if (sortColumn && sortDirection) {
      result.sort((a, b) => {
        let valA: any = (a as any)[sortColumn];
        let valB: any = (b as any)[sortColumn];

        if (typeof valA === 'string') {
          return sortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }

        if (typeof valA === 'number') {
          return sortDirection === 'asc' ? valA - valB : valB - valA;
        }

        return 0;
      });
    }

    return result;
  }, [searchQuery, selectedClass, selectedStatus, sortColumn, sortDirection]);

  // Paginate
  const totalItems = filteredStudents.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const paginatedStudents = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, currentPage, pageSize]);

  // Selection handlers
  const handleSelectRow = (id: string, selected: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (selected) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleSelectAll = (selected: boolean) => {
    if (selected) {
      setSelectedIds(new Set(paginatedStudents.map((s) => s.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  // Columns definition
  const columns: ColumnDef<StudentRecord>[] = [
    {
      id: 'rollNumber',
      header: isBn ? 'রোল' : 'Roll',
      accessorKey: 'rollNumber',
      sortable: true,
      width: '80px',
      align: 'center',
      cell: ({ value }) => (
        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
          {formatNum(value)}
        </span>
      ),
    },
    {
      id: 'name',
      header: isBn ? 'শিক্ষার্থীর নাম' : 'Student Name',
      sortable: true,
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {isBn ? row.nameBn : row.nameEn}
          </p>
          <p className="font-mono text-xs text-slate-400 dark:text-slate-500">{row.studentId}</p>
        </div>
      ),
    },
    {
      id: 'className',
      header: isBn ? 'শ্রেণি / ব্যাচ' : 'Class / Batch',
      sortable: true,
      cell: ({ row }) => (
        <Badge variant="outline" className="text-xs font-normal">
          {isBn ? row.classNameBn : row.classNameEn}
        </Badge>
      ),
    },
    {
      id: 'guardian',
      header: isBn ? 'অভিভাবক ও যোগাযোগ' : 'Guardian & Contact',
      hideOnMobile: true,
      cell: ({ row }) => (
        <div className="text-xs">
          <p className="text-slate-700 dark:text-slate-300">{row.guardianName}</p>
          <p className="font-mono text-slate-400">{row.guardianPhone}</p>
        </div>
      ),
    },
    {
      id: 'status',
      header: isBn ? 'অবস্থা' : 'Status',
      sortable: true,
      width: '120px',
      align: 'center',
      cell: ({ row }) => {
        switch (row.status) {
          case 'ACTIVE':
            return <StatusIndicator status="active" label={isBn ? 'সক্রিয়' : 'Active'} />;
          case 'INACTIVE':
            return <StatusIndicator status="inactive" label={isBn ? 'নিষ্ক্রিয়' : 'Inactive'} />;
          case 'PROMOTED':
            return <StatusIndicator status="pending" label={isBn ? 'উত্তীর্ণ' : 'Promoted'} />;
          case 'WITHDRAWN':
            return <StatusIndicator status="danger" label={isBn ? 'প্রত্যাহার' : 'Withdrawn'} />;
          default:
            return null;
        }
      },
    },
    {
      id: 'actions',
      header: isBn ? 'পদক্ষেপ' : 'Actions',
      width: '100px',
      align: 'right',
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
          onClick={() => setIsConfirmOpen(true)}
          aria-label={isBn ? `${row.nameBn}-কে অপসারণ করুন` : `Delete ${row.nameEn}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-10">
      {/* Section Header */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isBn
                ? 'ডেটা-ঘন ইন্টারঅ্যাকশন প্যাটার্ন ও স্টেট কম্পোনেন্ট (OCE-107)'
                : 'Data-Dense Interaction Patterns and UI State Components (OCE-107)'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isBn
                ? 'সার্চেবল, ফিল্টারেবল, সর্টেবল ডাটা গ্রিড, ফিল্টার চিপস, ডেট কন্ট্রোল, স্কেলিটন, কনফার্মেশন ডায়ালগ ও এরর রিট্রাই প্যানেল।'
                : 'Searchable, filterable, sortable data grids, filter chips, date controls, skeletons, confirmation dialogs, and error retry panels.'}
            </p>
          </div>

          {/* Interactive State Mode Switcher */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900">
            <Button
              size="sm"
              variant={activeState === 'normal' ? 'primary' : 'ghost'}
              onClick={() => setActiveState('normal')}
              className="h-8 text-xs"
            >
              {isBn ? 'স্বাভাবিক টেবিল' : 'Normal Table'}
            </Button>
            <Button
              size="sm"
              variant={activeState === 'loading' ? 'primary' : 'ghost'}
              onClick={() => setActiveState('loading')}
              className="h-8 text-xs"
            >
              {isBn ? 'স্কেলিটন লোডিং' : 'Skeleton Loading'}
            </Button>
            <Button
              size="sm"
              variant={activeState === 'empty' ? 'primary' : 'ghost'}
              onClick={() => setActiveState('empty')}
              className="h-8 text-xs"
            >
              {isBn ? 'খালি অবস্থা' : 'Empty State'}
            </Button>
            <Button
              size="sm"
              variant={activeState === 'error' ? 'primary' : 'ghost'}
              onClick={() => setActiveState('error')}
              className="h-8 text-xs"
            >
              {isBn ? 'এরর ও রিট্রাই' : 'Error & Retry'}
            </Button>
            <Button
              size="sm"
              variant={activeState === 'success' ? 'primary' : 'ghost'}
              onClick={() => setActiveState('success')}
              className="h-8 text-xs"
            >
              {isBn ? 'সফলতার ফিডব্যাক' : 'Success Feedback'}
            </Button>
          </div>
        </div>
      </div>

      {/* Inline Error Demo Banner */}
      {showInlineError && (
        <InlineError
          message={
            isBn
              ? 'শিক্ষার্থী তালিকা সিঙ্ক করার সময় একটি সাময়িক সমস্যা হয়েছে।'
              : 'A temporary issue occurred while synchronizing student records.'
          }
          details={
            isBn
              ? 'নেটওয়ার্ক সংযোগ স্থিতিশীল হলে পুনরায় চেষ্টা করুন।'
              : 'Please check your connection and try again.'
          }
          onRetry={() => alert(isBn ? 'পুনরায় চেষ্টা করা হচ্ছে...' : 'Retrying...')}
          retryLabel={dict.feedback.tryAgain}
          onDismiss={() => setShowInlineError(false)}
        />
      )}

      {/* Success Feedback Card Demo */}
      {successMessage && (
        <SuccessFeedback
          title={isBn ? 'অপারেশন সম্পন্ন হয়েছে!' : 'Operation Completed!'}
          description={successMessage}
          actionLabel={isBn ? 'নতুন শিক্ষার্থী যোগ করুন' : 'Add New Student'}
          onAction={() => alert('Add student dialog opened')}
          secondaryActionLabel={isBn ? 'বার্তা বন্ধ করুন' : 'Dismiss'}
          onSecondaryAction={() => setSuccessMessage(null)}
        />
      )}

      {/* Primary Data Grid Showcase Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <CardTitle headingLevel="h3">
                {isBn ? 'শিক্ষার্থী তালিকা ও ভর্তি রেজিস্ট্রি' : 'Student Registry & Enrollment'}
              </CardTitle>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'রোল, নাম, শ্রেণি বা স্ট্যাটাস অনুযায়ী সর্ট ও ফিল্টার করুন'
                  : 'Sort and filter by roll number, name, class, or status'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="h-9">
                <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                <span>{dict.common.exportCsv}</span>
              </Button>
              <Button size="sm" variant="primary" className="h-9">
                <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                <span>{dict.common.create}</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {activeState === 'success' ? (
            <SuccessFeedback
              title={isBn ? 'শিক্ষার্থী তথ্য আপডেট সম্পন্ন' : 'Student Record Successfully Updated'}
              description={
                isBn
                  ? '১০ম শ্রেণির ২ জন শিক্ষার্থীর রোল নম্বর সফলভাবে পুনর্নির্ধারণ করা হয়েছে।'
                  : 'Roll numbers for 2 students in Class 10 have been successfully reassigned.'
              }
              actionLabel={isBn ? 'তালিকায় ফিরে যান' : 'Return to Table'}
              onAction={() => setActiveState('normal')}
            />
          ) : (
            <DataTable<StudentRecord>
              data={activeState === 'empty' ? [] : paginatedStudents}
              columns={columns}
              keyExtractor={(item) => item.id}
              isLoading={activeState === 'loading'}
              isError={activeState === 'error'}
              onRetry={() => {
                alert(
                  isBn ? 'সার্ভার থেকে ডেটা রিফ্রেশ করা হচ্ছে...' : 'Refreshing data from server...',
                );
                setActiveState('normal');
              }}
              searchQuery={searchQuery}
              onSearchChange={(q) => {
                setSearchQuery(q);
                setCurrentPage(1);
              }}
              searchPlaceholder={
                isBn ? 'নাম, আইডি বা রোল দিয়ে খুঁজুন...' : 'Search by name, ID, or roll...'
              }
              sortColumn={sortColumn}
              sortDirection={sortDirection}
              onSortChange={(col, dir) => {
                setSortColumn(col);
                setSortDirection(dir);
              }}
              enableSelection
              selectedIds={selectedIds}
              onSelectRow={handleSelectRow}
              onSelectAll={handleSelectAll}
              density={density}
              onDensityChange={setDensity}
              filterBar={
                <FilterBar
                  filters={activeFilters}
                  onRemoveFilter={handleRemoveFilter}
                  onClearAll={handleClearAllFilters}
                  clearLabel={dict.common.clearFilters}
                />
              }
              filterControls={
                <div className="flex flex-wrap items-center gap-2">
                  {/* Class Filter */}
                  <div className="w-36">
                    <Select
                      aria-label={isBn ? 'শ্রেণি নির্বাচন' : 'Select Class'}
                      value={selectedClass}
                      onChange={(e) => {
                        setSelectedClass(e.target.value);
                        setCurrentPage(1);
                      }}
                      options={[
                        { value: 'all', label: isBn ? 'সকল শ্রেণি' : 'All Classes' },
                        { value: 'cls-001', label: isBn ? '১০ম শ্রেণি' : 'Class 10' },
                        { value: 'cls-002', label: isBn ? '৯ম শ্রেণি' : 'Class 9' },
                        { value: 'cls-003', label: isBn ? '৮ম শ্রেণি' : 'Class 8' },
                        { value: 'batch-001', label: isBn ? 'কোচিং ব্যাচ' : 'Coaching Batch' },
                      ]}
                      className="h-10 text-xs"
                    />
                  </div>

                  {/* Status Filter */}
                  <div className="w-32">
                    <Select
                      aria-label={isBn ? 'অবস্থা নির্বাচন' : 'Select Status'}
                      value={selectedStatus}
                      onChange={(e) => {
                        setSelectedStatus(e.target.value);
                        setCurrentPage(1);
                      }}
                      options={[
                        { value: 'all', label: isBn ? 'সকল অবস্থা' : 'All Status' },
                        { value: 'ACTIVE', label: isBn ? 'সক্রিয়' : 'Active' },
                        { value: 'INACTIVE', label: isBn ? 'নিষ্ক্রিয়' : 'Inactive' },
                        { value: 'PROMOTED', label: isBn ? 'উত্তীর্ণ' : 'Promoted' },
                        { value: 'WITHDRAWN', label: isBn ? 'প্রত্যাহার' : 'Withdrawn' },
                      ]}
                      className="h-10 text-xs"
                    />
                  </div>
                </div>
              }
              bulkActions={
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setIsConfirmOpen(true)}
                    className="h-8 text-xs"
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    <span>{dict.common.delete}</span>
                  </Button>
                </div>
              }
              pagination={{
                currentPage,
                totalPages,
                totalItems,
                pageSize,
                onPageChange: setCurrentPage,
                onPageSizeChange: (size) => {
                  setPageSize(size);
                  setCurrentPage(1);
                },
              }}
              emptyTitle={isBn ? 'কোনো শিক্ষার্থী পাওয়া যায়নি' : 'No Students Found'}
              emptyDescription={
                isBn
                  ? 'আপনার অনুসন্ধানের মানদণ্ড পরিবর্তন করুন বা ফিল্টার রিসেট করুন।'
                  : 'Adjust your search criteria or reset filters to view records.'
              }
              emptyActionLabel={isBn ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
              onEmptyAction={handleClearAllFilters}
            />
          )}
        </CardContent>
      </Card>

      {/* Date Controls Playground */}
      <Card>
        <CardHeader>
          <CardTitle headingLevel="h3">
            {isBn ? 'তারিখ ও সময়কাল কন্ট্রোল (Date Controls)' : 'Date & Date-Range Controls'}
          </CardTitle>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isBn
              ? 'উপস্থিতি এন্ট্রি ও একাডেমিক ছুটির জন্য অ্যাক্সেসিবল সিঙ্গেল ও রেঞ্জ ডেট পিকার।'
              : 'Accessible single and range date pickers for attendance entries and holiday schedules.'}
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Single Date Picker */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isBn ? 'একক তারিখ নির্বাচন (Single Date)' : 'Single Date Picker'}
              </h4>
              <DatePicker
                label={isBn ? 'উপস্থিতির তারিখ' : 'Attendance Date'}
                value={singleDate}
                onChange={setSingleDate}
                helperText={isBn ? `নির্বাচিত: ${singleDate}` : `Selected: ${singleDate}`}
              />
            </div>

            {/* Date Range Picker */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isBn ? 'তারিখের পরিসর নির্বাচন (Date Range)' : 'Date Range Picker'}
              </h4>
              <DateRangePicker
                label={isBn ? 'ছুটির সময়কাল' : 'Holiday Period'}
                value={dateRange}
                onChange={setDateRange}
                helperText={
                  isBn
                    ? `সময়কাল: ${dateRange.startDate || '—'} হতে ${dateRange.endDate || '—'}`
                    : `Period: ${dateRange.startDate || '—'} to ${dateRange.endDate || '—'}`
                }
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Confirmation Dialog Demo */}
      <ConfirmationDialog
        open={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        title={isBn ? 'শিক্ষার্থী রেকর্ড অপসারণ নিশ্চিতকরণ' : 'Confirm Student Record Deletion'}
        description={
          isBn
            ? `আপনি কি নিশ্চিত যে আপনি ${formatNum(selectedIds.size > 0 ? selectedIds.size : 1)} জন শিক্ষার্থীর রেকর্ড মুছে ফেলতে চান? এই পদক্ষেপটি অপরিবর্তনীয়।`
            : `Are you sure you want to delete ${selectedIds.size > 0 ? selectedIds.size : 1} student record(s)? This action cannot be undone.`
        }
        confirmLabel={isBn ? 'হ্যাঁ, মুছে ফেলুন' : 'Yes, Delete'}
        cancelLabel={dict.common.cancel}
        variant="danger"
        onConfirm={async () => {
          setSelectedIds(new Set());
          setSuccessMessage(
            isBn
              ? 'শিক্ষার্থী রেকর্ড সফলভাবে মুছে ফেলা হয়েছে।'
              : 'Student record(s) successfully deleted.',
          );
        }}
      />
    </div>
  );
}
