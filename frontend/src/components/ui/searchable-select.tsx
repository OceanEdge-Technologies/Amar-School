'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { AlertCircle, Check, ChevronDown, Search } from 'lucide-react';
import type { SelectOption } from './select';

export interface SearchableSelectProps {
  id?: string;
  label?: string;
  error?: string;
  helperText?: string;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  sizeVariant?: 'sm' | 'md' | 'lg';
  className?: string;
  'aria-label'?: string;
}

/**
 * Accessible searchable single-select (combobox).
 *
 * Renders a trigger button plus a filtered listbox so long option lists such as
 * the institution picker stay usable on both mobile and desktop. Filtering is
 * case-insensitive and works for Bangla and English labels.
 */
export function SearchableSelect({
  id,
  label,
  error,
  helperText,
  options,
  placeholder,
  searchPlaceholder,
  emptyMessage,
  value,
  onChange,
  disabled = false,
  required = false,
  sizeVariant = 'md',
  className,
  'aria-label': ariaLabel,
}: SearchableSelectProps) {
  const generatedId = React.useId();
  const selectId = id || generatedId;
  const errorId = `${selectId}-error`;
  const helperId = `${selectId}-helper`;
  const listboxId = `${selectId}-listbox`;

  const [isOpen, setIsOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);

  const selectedOption = options.find((option) => option.value === value);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = normalizedQuery
    ? options.filter((option) => option.label.toLowerCase().includes(normalizedQuery))
    : options;

  const describedBy =
    [error ? errorId : undefined, helperText && !error ? helperId : undefined]
      .filter(Boolean)
      .join(' ') || undefined;

  const sizeStyles = {
    sm: 'h-9 min-h-[36px] text-xs pl-2.5 pr-8',
    md: 'h-11 min-h-[44px] text-sm pl-3 pr-10',
    lg: 'h-12 min-h-[48px] text-base pl-4 pr-11',
  };

  const close = React.useCallback(() => {
    setIsOpen(false);
    setQuery('');
    setActiveIndex(-1);
  }, []);

  const open = React.useCallback(() => {
    if (disabled) return;
    setIsOpen(true);
    setQuery('');
    setActiveIndex(
      Math.max(
        0,
        options.findIndex((option) => option.value === value),
      ),
    );
  }, [disabled, options, value]);

  const select = React.useCallback(
    (option: SelectOption) => {
      if (option.disabled) return;
      onChange?.(option.value);
      close();
      triggerRef.current?.focus();
    },
    [close, onChange],
  );

  // Close when tapping/clicking outside the combobox.
  React.useEffect(() => {
    if (!isOpen) return;
    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        close();
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isOpen, close]);

  // Move focus into the search field as soon as the panel opens.
  React.useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => searchRef.current?.focus(), 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isOpen]);

  // Keep the highlighted option visible while navigating with the keyboard.
  React.useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    const node = listRef.current?.children[activeIndex] as HTMLElement | undefined;
    node?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filteredOptions.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % filteredOptions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filteredOptions.length === 0) return;
      setActiveIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option = filteredOptions[activeIndex];
      if (option) select(option);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
      triggerRef.current?.focus();
    } else if (event.key === 'Tab') {
      close();
    }
  }

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (isOpen) {
        searchRef.current?.focus();
      } else {
        open();
      }
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      close();
    }
  }

  return (
    <div className={cn('w-full space-y-1.5 text-left', className)}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          {label}
          {required && (
            <span className="ml-1 text-rose-500" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      <div ref={containerRef} className="relative">
        <button
          id={selectId}
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          aria-label={ariaLabel}
          aria-required={required || undefined}
          disabled={disabled || options.length === 0}
          onClick={() => (isOpen ? close() : open())}
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            'flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white text-left font-normal text-slate-900 transition-colors focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800',
            sizeStyles[sizeVariant],
            error &&
              'border-rose-500 text-rose-900 focus:border-rose-600 focus:ring-rose-500/20 dark:border-rose-500 dark:text-rose-100',
          )}
        >
          <span className={cn('truncate', !selectedOption && 'text-slate-400 dark:text-slate-500')}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <span className="flex shrink-0 items-center gap-1 text-slate-400 dark:text-slate-500">
            {error ? (
              <AlertCircle className="h-4 w-4 text-rose-500" aria-hidden="true" />
            ) : (
              <ChevronDown
                className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')}
                aria-hidden="true"
              />
            )}
          </span>
        </button>

        {isOpen && (
          <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
            <div className="relative border-b border-slate-100 dark:border-slate-800">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="text"
                role="searchbox"
                aria-label={searchPlaceholder}
                aria-autocomplete="list"
                aria-controls={listboxId}
                aria-activedescendant={
                  activeIndex >= 0 && filteredOptions[activeIndex]
                    ? `${selectId}-option-${filteredOptions[activeIndex].value}`
                    : undefined
                }
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={searchPlaceholder}
                className="h-10 w-full bg-transparent pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
            <ul
              id={listboxId}
              ref={listRef}
              role="listbox"
              aria-label={label}
              className="max-h-60 overflow-y-auto py-1"
            >
              {filteredOptions.length === 0 ? (
                <li className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                  {emptyMessage}
                </li>
              ) : (
                filteredOptions.map((option, index) => {
                  const isSelected = option.value === value;
                  return (
                    <li
                      key={option.value}
                      id={`${selectId}-option-${option.value}`}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled || undefined}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => select(option)}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm text-slate-700 dark:text-slate-200',
                        index === activeIndex && 'bg-emerald-50 dark:bg-emerald-950/40',
                        option.disabled && 'cursor-not-allowed opacity-50',
                        isSelected && 'font-semibold',
                      )}
                    >
                      <span className="truncate">{option.label}</span>
                      {isSelected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>

      {error && (
        <p
          id={errorId}
          className="text-xs font-medium text-rose-600 dark:text-rose-400"
          role="alert"
        >
          {error}
        </p>
      )}
      {helperText && !error && (
        <p id={helperId} className="text-xs text-slate-500 dark:text-slate-400">
          {helperText}
        </p>
      )}
    </div>
  );
}

SearchableSelect.displayName = 'SearchableSelect';
