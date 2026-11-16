'use client';

import React from 'react';
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableContainer,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/feedback/empty-state';
import { RetryPanel } from '@/components/feedback/retry-panel';
import { TableSkeleton } from './table-skeleton';
import { DataTableToolbar } from './data-table-toolbar';
import { DataTablePagination } from './data-table-pagination';
import { ColumnDef, SortDirection, TableDensity } from '@/types/data-grid';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyExtractor: (item: T) => string;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;
  sortColumn?: string | null;
  sortDirection?: SortDirection;
  onSortChange?: (columnId: string, direction: SortDirection) => void;
  selectedIds?: Set<string> | string[];
  onSelectRow?: (id: string, selected: boolean) => void;
  onSelectAll?: (selected: boolean) => void;
  enableSelection?: boolean;
  density?: TableDensity;
  onDensityChange?: (density: TableDensity) => void;
  pagination?: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange?: (size: number) => void;
    pageSizeOptions?: number[];
  };
  filterBar?: React.ReactNode;
  filterControls?: React.ReactNode;
  toolbarActions?: React.ReactNode;
  bulkActions?: React.ReactNode;
  zebra?: boolean;
  className?: string;
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  isLoading = false,
  isError = false,
  errorMessage,
  onRetry,
  emptyTitle,
  emptyDescription,
  emptyActionLabel,
  onEmptyAction,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  sortColumn = null,
  sortDirection = null,
  onSortChange,
  selectedIds,
  onSelectRow,
  onSelectAll,
  enableSelection = false,
  density: controlledDensity,
  onDensityChange: controlledOnDensityChange,
  pagination,
  filterBar,
  filterControls,
  toolbarActions,
  bulkActions,
  zebra = false,
  className,
}: DataTableProps<T>) {
  const { dict, locale } = useI18n();
  const [internalDensity, setInternalDensity] = React.useState<TableDensity>('normal');

  const density = controlledDensity ?? internalDensity;
  const setDensity = controlledOnDensityChange ?? setInternalDensity;

  const selectedSet = React.useMemo(() => {
    if (!selectedIds) return new Set<string>();
    return selectedIds instanceof Set ? selectedIds : new Set(selectedIds);
  }, [selectedIds]);

  const allSelected = data.length > 0 && data.every((item) => selectedSet.has(keyExtractor(item)));
  const someSelected = data.some((item) => selectedSet.has(keyExtractor(item))) && !allSelected;

  const handleHeaderSort = (column: ColumnDef<T>) => {
    if (!column.sortable || !onSortChange) return;
    let nextDirection: SortDirection = 'asc';
    if (sortColumn === column.id) {
      if (sortDirection === 'asc') nextDirection = 'desc';
      else if (sortDirection === 'desc') nextDirection = null;
    }
    onSortChange(column.id, nextDirection);
  };

  const getSortIcon = (column: ColumnDef<T>) => {
    if (!column.sortable) return null;
    if (sortColumn === column.id) {
      if (sortDirection === 'asc')
        return (
          <ChevronUp
            className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
        );
      if (sortDirection === 'desc')
        return (
          <ChevronDown
            className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
        );
    }
    return <ChevronsUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
  };

  const cellPadding = density === 'compact' ? 'py-1.5 px-3' : 'py-3 px-4';

  return (
    <div className={cn('space-y-4', className)}>
      {/* Table Toolbar */}
      <DataTableToolbar
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        searchPlaceholder={searchPlaceholder}
        density={density}
        onDensityChange={setDensity}
        selectedCount={selectedSet.size}
        onClearSelection={onSelectAll ? () => onSelectAll(false) : undefined}
        bulkActions={bulkActions}
        filterControls={filterControls}
        actions={toolbarActions}
      />

      {/* Active Filter Chips Bar */}
      {filterBar}

      {/* Error State */}
      {isError ? (
        <RetryPanel
          description={errorMessage || dict.feedback.errorDescription}
          onRetry={onRetry || (() => {})}
          retryLabel={dict.feedback.tryAgain}
        />
      ) : isLoading ? (
        /* Loading Skeleton State */
        <TableSkeleton
          columns={columns.length}
          hasCheckbox={enableSelection}
          rows={pagination?.pageSize || 5}
        />
      ) : data.length === 0 ? (
        /* Empty State */
        <EmptyState
          title={emptyTitle || dict.feedback.noDataTitle}
          description={emptyDescription || dict.feedback.noDataDescription}
          actionLabel={emptyActionLabel}
          onAction={onEmptyAction}
        />
      ) : (
        /* Data Table Surface */
        <TableContainer>
          <Table zebra={zebra}>
            <TableHeader>
              <TableRow>
                {enableSelection && (
                  <TableHead
                    className={cn('w-12', density === 'compact' ? 'px-3 py-2' : 'px-4 py-3.5')}
                  >
                    <Checkbox
                      checked={allSelected}
                      indeterminate={someSelected}
                      onChange={(e) => onSelectAll?.(e.target.checked)}
                      aria-label={dict.common.all}
                    />
                  </TableHead>
                )}

                {columns.map((column) => {
                  const isCurrentSort = sortColumn === column.id;
                  const ariaSortValue = isCurrentSort
                    ? sortDirection === 'asc'
                      ? 'ascending'
                      : sortDirection === 'desc'
                        ? 'descending'
                        : 'none'
                    : undefined;

                  return (
                    <TableHead
                      key={column.id}
                      aria-sort={ariaSortValue}
                      className={cn(
                        column.align === 'right' && 'text-right',
                        column.align === 'center' && 'text-center',
                        column.hideOnMobile && 'hidden md:table-cell',
                        density === 'compact' ? 'h-9 px-3 py-1 text-xs' : 'h-11 px-4 py-2 text-xs',
                        column.sortable &&
                          'cursor-pointer transition-colors hover:bg-slate-100 dark:hover:bg-slate-800',
                        column.className,
                      )}
                      style={{ width: column.width }}
                      onClick={() => handleHeaderSort(column)}
                      onKeyDown={(e) => {
                        if (column.sortable && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          handleHeaderSort(column);
                        }
                      }}
                      tabIndex={column.sortable ? 0 : undefined}
                      role={column.sortable ? 'columnheader' : undefined}
                    >
                      <div
                        className={cn(
                          'inline-flex items-center gap-1.5',
                          column.align === 'right' && 'w-full justify-end',
                          column.align === 'center' && 'w-full justify-center',
                        )}
                      >
                        <span>
                          {typeof column.header === 'function'
                            ? column.header({
                                column,
                                sortDirection: isCurrentSort ? sortDirection : null,
                              })
                            : column.header}
                        </span>
                        {getSortIcon(column)}
                      </div>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>

            <TableBody>
              {data.map((row, rowIndex) => {
                const key = keyExtractor(row);
                const isSelected = selectedSet.has(key);

                return (
                  <TableRow
                    key={key}
                    data-state={isSelected ? 'selected' : undefined}
                    className={cn(isSelected && 'bg-emerald-50/60 dark:bg-emerald-950/30')}
                  >
                    {enableSelection && (
                      <TableCell className={cn('w-12', cellPadding)}>
                        <Checkbox
                          checked={isSelected}
                          onChange={(e) => onSelectRow?.(key, e.target.checked)}
                          aria-label={`Select row ${rowIndex + 1}`}
                        />
                      </TableCell>
                    )}

                    {columns.map((column) => {
                      const value = column.accessorKey
                        ? (row as any)[column.accessorKey]
                        : undefined;

                      return (
                        <TableCell
                          key={`${key}-${column.id}`}
                          className={cn(
                            cellPadding,
                            column.align === 'right' && 'text-right',
                            column.align === 'center' && 'text-center',
                            column.hideOnMobile && 'hidden md:table-cell',
                            column.className,
                          )}
                        >
                          {column.cell
                            ? column.cell({ row, value, index: rowIndex })
                            : String(value ?? '')}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Pagination Bar */}
      {pagination && !isLoading && !isError && data.length > 0 && (
        <DataTablePagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.pageSize}
          onPageChange={pagination.onPageChange}
          onPageSizeChange={pagination.onPageSizeChange}
          pageSizeOptions={pagination.pageSizeOptions}
        />
      )}
    </div>
  );
}
