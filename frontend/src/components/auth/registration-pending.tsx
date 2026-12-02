'use client';

import React from 'react';
import Link from 'next/link';
import { Clock, ShieldCheck, ArrowLeft, PhoneCall, Copy, Check, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useI18n } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

export interface RegistrationPendingProps {
  referenceNumber?: string;
  phone?: string;
  institutionName?: string;
  submissionDate?: string;
  onBackToLogin?: () => void;
  onRefreshStatus?: () => void;
  isRefreshing?: boolean;
  notice?: string;
  className?: string;
}

export function RegistrationPending({
  referenceNumber,
  phone = '',
  institutionName = '',
  submissionDate,
  onBackToLogin,
  onRefreshStatus,
  isRefreshing = false,
  notice,
  className,
}: RegistrationPendingProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';
  const [copied, setCopied] = React.useState(false);

  const formattedDate =
    submissionDate ||
    new Date().toLocaleDateString(locale === 'bn' ? 'bn-BD' : 'en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

  const maskedPhone = phone
    ? phone.length >= 11
      ? `${phone.slice(0, 3)}****${phone.slice(-4)}`
      : phone
    : '—';

  const handleCopyRef = async () => {
    if (!referenceNumber) return;
    try {
      await navigator.clipboard.writeText(referenceNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard denied
    }
  };

  return (
    <div className={cn('space-y-6 text-center', className)}>
      {/* Icon Graphic */}
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 shadow-sm dark:bg-amber-950/60 dark:text-amber-400">
        <Clock className="h-8 w-8 animate-pulse" aria-hidden="true" />
      </div>

      {/* Heading */}
      <div className="space-y-2">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          {dict.auth.pendingTitle}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">{dict.auth.pendingSubtitle}</p>
      </div>

      {/* Reference & Details Card */}
      <Card className="border-amber-200/80 bg-amber-50/40 text-left dark:border-amber-900/40 dark:bg-amber-950/20">
        <CardContent className="space-y-3 p-4 text-xs">
          {/* Reference ID (only when the backend supplied one) */}
          {referenceNumber && (
            <div className="flex min-w-0 items-center justify-between gap-2 border-b border-amber-200/60 pb-2.5 dark:border-amber-900/40">
              <span className="shrink-0 text-slate-500 dark:text-slate-400">
                {dict.auth.refNumber}:
              </span>
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                  {referenceNumber}
                </span>
                <button
                  type="button"
                  onClick={handleCopyRef}
                  aria-label="Copy reference number"
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/50"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Institution */}
          <div className="flex min-w-0 items-center justify-between gap-2 border-b border-amber-200/60 pb-2.5 dark:border-amber-900/40">
            <span className="shrink-0 text-slate-500 dark:text-slate-400">
              {dict.auth.institutionLabel}:
            </span>
            <span className="min-w-0 text-right font-medium break-words text-slate-800 dark:text-slate-200">
              {institutionName || '—'}
            </span>
          </div>

          {/* Mobile */}
          <div className="flex items-center justify-between gap-2 border-b border-amber-200/60 pb-2.5 dark:border-amber-900/40">
            <span className="shrink-0 text-slate-500 dark:text-slate-400">
              {dict.auth.phoneLabel}:
            </span>
            <span className="font-mono text-slate-800 dark:text-slate-200">{maskedPhone}</span>
          </div>

          {/* Date */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">{dict.auth.submissionDate}:</span>
            <span className="text-slate-800 dark:text-slate-200">{formattedDate}</span>
          </div>
        </CardContent>
      </Card>

      {/* Explanatory Notice */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs leading-relaxed break-words text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <p>{dict.auth.pendingNotice}</p>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200"
        >
          {notice}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col items-center justify-center gap-3 pt-4 sm:flex-row">
        {onRefreshStatus && (
          <Button
            type="button"
            variant="primary"
            onClick={onRefreshStatus}
            isLoading={isRefreshing}
            className="h-10 w-full sm:w-auto"
          >
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            <span>{isBn ? 'অনুমোদন অবস্থা দেখুন' : 'Check approval status'}</span>
          </Button>
        )}
        {onBackToLogin ? (
          <Button
            type="button"
            onClick={onBackToLogin}
            variant={onRefreshStatus ? 'outline' : 'primary'}
            className="h-10 w-full sm:w-auto"
          >
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            <span>{dict.auth.backToLogin}</span>
          </Button>
        ) : (
          <Link href="/login" className="w-full sm:w-auto">
            <Button
              type="button"
              variant={onRefreshStatus ? 'outline' : 'primary'}
              className="h-10 w-full sm:w-auto"
            >
              <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
              <span>{dict.auth.backToLogin}</span>
            </Button>
          </Link>
        )}

        <Button
          type="button"
          variant="outline"
          onClick={() => alert(dict.auth.contactSupport + ': support@amarschool.edu.bd')}
          className="h-10 w-full text-slate-700 sm:w-auto dark:text-slate-300"
        >
          <PhoneCall className="mr-2 h-4 w-4" aria-hidden="true" />
          <span>{dict.auth.contactSupport}</span>
        </Button>
      </div>
    </div>
  );
}
