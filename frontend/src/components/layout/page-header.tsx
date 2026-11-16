'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

export interface BreadcrumbCrumb {
  label: string;
  href?: string;
}

export interface PageHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbCrumb[];
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  headingLevel?: 'h1' | 'h2' | 'h3';
}

export function PageHeader({
  className,
  title,
  description,
  breadcrumbs,
  badge,
  actions,
  headingLevel = 'h1',
  ...props
}: PageHeaderProps) {
  const HeadingTag = headingLevel;
  return (
    <div
      className={cn(
        'flex flex-col gap-4 border-b border-slate-200 pb-6 dark:border-slate-800',
        className,
      )}
      {...props}
    >
      {/* Optional Breadcrumb Navigation */}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumb aria-label="Page navigation">
          <BreadcrumbList>
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${crumb.label}-${index}`}>
                  <BreadcrumbItem>
                    {isLast || !crumb.href ? (
                      <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink href={crumb.href}>{crumb.label}</BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                  {!isLast && <BreadcrumbSeparator />}
                </React.Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      )}

      {/* Title & Action Controls Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <HeadingTag className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">
              {title}
            </HeadingTag>
            {badge && <div className="inline-flex shrink-0">{badge}</div>}
          </div>
          {description && (
            <p className="max-w-3xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">{actions}</div>
        )}
      </div>
    </div>
  );
}
