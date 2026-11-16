'use client';

import React from 'react';
import { Search, X, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { TableDensity } from '@/types/data-grid';
import { useI18n } from '@/lib/i18n/context';
import { toBengaliNumeral } from '@/lib/utils';

export interface DataTableToolbarProps {
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;
  density: TableDensity;
  onDensityChange: (density: TableDensity) => void;
  selectedCount?: number;
  onClearSelection?: () => void;
  bulkActions?: React.ReactNode;
  filterControls?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function DataTableToolbar({
  searchQuery = '',
  onSearchChange,
  searchPlaceholder,
  density,
  onDensityChange,
  selectedCount = 0,
  onClearSelection,
  bulkActions,
  filterControls,
  actions,
  className,
}: DataTableToolbarProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const formatNum = (num: number) => (isBn ? toBengaliNumeral(num) : String(num));

  return (
    <div className="space-y-3">
      {/* Primary Toolbar Row */}
      <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        {/* Left: Search & Filters */}
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          {onSearchChange && (
            <div className="relative w-full sm:w-64 md:w-80">
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder || dict.common.search}
                leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
                rightIcon={
                  searchQuery ? (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label={dict.common.clear}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null
                }
                className="h-10 text-sm"
              />
            </div>
          )}

          {filterControls}
        </div>

        {/* Right: Density Toggle & Primary Actions */}
        <div className="flex items-center gap-2 self-end sm:self-auto">
          {/* Density Switcher */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onDensityChange(density === 'normal' ? 'compact' : 'normal')}
            aria-label={`${dict.common.density}: ${density === 'normal' ? dict.common.densityNormal : dict.common.densityCompact}`}
            className="h-10 px-3 text-slate-700 dark:text-slate-200"
          >
            <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">
              {density === 'normal' ? dict.common.densityNormal : dict.common.densityCompact}
            </span>
          </Button>

          {actions}
        </div>
      </div>

      {/* Selected Items Action Bar */}
      {selectedCount > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-2 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-100"
        >
          <div className="flex items-center gap-2">
            <span className="font-semibold">
              {formatNum(selectedCount)} {dict.common.selected}
            </span>
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                className="text-xs text-emerald-700 underline hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200"
              >
                {isBn ? 'বাছাই বাতিল করুন' : 'Clear selection'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">{bulkActions}</div>
        </div>
      )}
    </div>
  );
}
