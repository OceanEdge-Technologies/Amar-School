'use client';

import React from 'react';
import { cn, toBengaliNumeral } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';

export interface DataTablePaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  className?: string;
}

export function DataTablePagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
  className,
}: DataTablePaginationProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  const formatNum = (num: number) => (isBn ? toBengaliNumeral(num) : String(num));

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-between gap-4 px-2 py-3 sm:flex-row',
        className,
      )}
    >
      {/* Count summary and Page size selector */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
        <div>
          {isBn ? (
            <span>
              {formatNum(startItem)} - {formatNum(endItem)} / মোট {formatNum(totalItems)} টি রেকর্ড
            </span>
          ) : (
            <span>
              Showing {formatNum(startItem)} - {formatNum(endItem)} of {formatNum(totalItems)}{' '}
              records
            </span>
          )}
        </div>

        {onPageSizeChange && (
          <div className="flex items-center gap-1.5">
            <label htmlFor="page-size-select" className="sr-only sm:not-sr-only">
              {dict.common.rowsPerPage}:
            </label>
            <select
              id="page-size-select"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {formatNum(opt)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <Pagination className="mx-0 w-auto justify-end">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                locale={locale}
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage <= 1}
              />
            </PaginationItem>

            {Array.from({ length: totalPages }).map((_, idx) => {
              const page = idx + 1;
              // Simple windowing for many pages
              if (
                totalPages > 5 &&
                Math.abs(page - currentPage) > 1 &&
                page !== 1 &&
                page !== totalPages
              ) {
                if (Math.abs(page - currentPage) === 2) {
                  return (
                    <PaginationItem key={`ellipsis-${page}`}>
                      <span className="px-2 text-slate-400">...</span>
                    </PaginationItem>
                  );
                }
                return null;
              }

              return (
                <PaginationItem key={page}>
                  <PaginationLink
                    isActive={page === currentPage}
                    onClick={() => onPageChange(page)}
                  >
                    {formatNum(page)}
                  </PaginationLink>
                </PaginationItem>
              );
            })}

            <PaginationItem>
              <PaginationNext
                locale={locale}
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage >= totalPages}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  );
}
