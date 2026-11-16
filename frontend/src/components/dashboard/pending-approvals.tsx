'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PendingApprovalItem } from '@/types/dashboard';
import { useI18n } from '@/lib/i18n/context';
import { AlertCircle, Check, X, ArrowRight, Clock } from 'lucide-react';

export interface PendingApprovalsProps {
  initialItems: PendingApprovalItem[];
  title?: string;
  description?: string;
  headingLevel?: 'h2' | 'h3' | 'h4';
  className?: string;
}

export function PendingApprovals({
  initialItems,
  title,
  description,
  headingLevel = 'h3',
  className,
}: PendingApprovalsProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const [items, setItems] = React.useState<PendingApprovalItem[]>(initialItems);

  const headingText = title ?? dict.dashboard.pendingApprovals;
  const descText = description ?? dict.dashboard.pendingApprovalsDesc;

  const handleAction = (id: string, status: 'APPROVED' | 'REJECTED') => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  const HeadingTag = headingLevel;

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between pb-4">
        <div>
          <HeadingTag className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>{headingText}</span>
          </HeadingTag>
          <CardDescription className="mt-1">{descText}</CardDescription>
        </div>
        <Link href="/leaves">
          <Button
            variant="ghost"
            size="sm"
            className="text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
          >
            <span>{dict.dashboard.viewAll}</span>
            <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </Link>
      </CardHeader>

      <CardContent className="space-y-3">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-6 text-center text-slate-500">
            <AlertCircle className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-medium">
              {isBn ? 'কোনো অপেক্ষমাণ আবেদন নেই' : 'No pending approvals'}
            </p>
          </div>
        ) : (
          items.map((item) => {
            const titleStr = isBn ? item.titleBn : item.titleEn;
            const applicantStr = isBn ? item.applicantNameBn : item.applicantNameEn;
            const roleStr = isBn ? item.roleLabelBn : item.roleLabelEn;
            const detailsStr = isBn ? item.detailsBn : item.detailsEn;

            const isPending = item.status === 'PENDING';

            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {titleStr}
                    </span>
                    <Badge
                      variant={
                        isPending
                          ? 'warning'
                          : item.status === 'APPROVED'
                            ? 'success'
                            : 'destructive'
                      }
                    >
                      {isPending
                        ? isBn
                          ? 'অপেক্ষমাণ'
                          : 'Pending'
                        : item.status === 'APPROVED'
                          ? dict.dashboard.approved
                          : dict.dashboard.rejected}
                    </Badge>
                  </div>
                  <p className="text-xs font-medium text-emerald-800 dark:text-emerald-400">
                    {applicantStr} •{' '}
                    <span className="text-slate-500 dark:text-slate-400">{roleStr}</span>
                  </p>
                  <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {detailsStr}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isBn ? 'তারিখ:' : 'Date:'} {item.date}
                  </p>
                </div>

                {isPending && (
                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleAction(item.id, 'APPROVED')}
                      aria-label={`${dict.dashboard.approve} ${applicantStr}`}
                      className="bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                      <span>{dict.dashboard.approve}</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleAction(item.id, 'REJECTED')}
                      aria-label={`${dict.dashboard.reject} ${applicantStr}`}
                      className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400"
                    >
                      <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                      <span>{dict.dashboard.reject}</span>
                    </Button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
