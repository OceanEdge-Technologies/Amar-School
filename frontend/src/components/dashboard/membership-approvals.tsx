'use client';

import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import { InstitutionMembershipRecord } from '@/lib/api/types';
import { isApiError } from '@/lib/api/errors';
import { Check, Clock, RefreshCw, ShieldCheck, X } from 'lucide-react';

/**
 * Live pending registration approvals (DEC-07).
 *
 * Registration creates a PENDING membership; the Head Teacher approves it here
 * so the new user can log in and use the institution workspace.
 */
export function MembershipApprovals() {
  const { dict, locale } = useI18n();
  const { institutionId } = useSession();
  const isBn = locale === 'bn';

  const [items, setItems] = React.useState<InstitutionMembershipRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<number | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!institutionId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const pending = await academicService.getPendingMemberships(institutionId);
      setItems(pending);
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'অপেক্ষমাণ নিবন্ধন লোড করা যায়নি।'
            : 'Could not load pending registrations.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [institutionId, isBn]);

  React.useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const decide = async (membership: InstitutionMembershipRecord, approve: boolean) => {
    if (!institutionId) return;
    setBusyId(membership.id);
    setError(null);
    setMessage(null);

    const approvedText = isBn
      ? `${membership.user_name || membership.user_phone} অনুমোদিত হয়েছে। এখন তারা লগইন করতে পারবেন।`
      : `${membership.user_name || membership.user_phone} approved. They can now log in.`;
    const rejectedText = isBn
      ? `${membership.user_name || membership.user_phone} প্রত্যাখ্যাত হয়েছে।`
      : `${membership.user_name || membership.user_phone} rejected.`;

    try {
      if (approve) {
        await academicService.approveMembership(institutionId, membership.id);
      } else {
        await academicService.rejectMembership(
          institutionId,
          membership.id,
          isBn ? 'প্রধান শিক্ষক কর্তৃক প্রত্যাখ্যাত।' : 'Rejected by the Head Teacher.',
        );
      }
      setItems((prev) => prev.filter((item) => item.id !== membership.id));
      setMessage(approve ? approvedText : rejectedText);
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'সিদ্ধান্ত সংরক্ষণ করা যায়নি।'
            : 'Could not save the decision.',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between pb-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <ShieldCheck
              className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>{isBn ? 'অপেক্ষমাণ নিবন্ধন অনুমোদন' : 'Pending Registration Approvals'}</span>
            {!isLoading && items.length > 0 && (
              <Badge variant="warning" className="ml-1">
                {items.length}
              </Badge>
            )}
          </CardTitle>
          <CardDescription className="mt-1">
            {isBn
              ? 'নতুন নিবন্ধিত শিক্ষক/স্টাফ/শিক্ষার্থীর সদস্যপদ অনুমোদন করুন। অনুমোদনের পর তারা লগইন করতে পারবেন।'
              : 'Approve newly registered teachers, staff and students. They can log in only after approval.'}
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void load()}
          isLoading={isLoading}
          aria-label={isBn ? 'অপেক্ষমাণ তালিকা রিফ্রেশ' : 'Refresh pending registrations'}
        >
          <RefreshCw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </Button>
      </CardHeader>

      <CardContent className="space-y-3">
        {message && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            {message}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {isLoading ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {isBn ? 'লোড হচ্ছে…' : 'Loading…'}
          </p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-6 text-center text-slate-500 dark:border-slate-700 dark:text-slate-400">
            <Clock className="mb-2 h-7 w-7 text-slate-300 dark:text-slate-600" aria-hidden="true" />
            <p className="text-sm font-medium">
              {isBn ? 'কোনো অপেক্ষমাণ নিবন্ধন নেই' : 'No pending registrations'}
            </p>
          </div>
        ) : (
          items.map((membership) => {
            const displayName =
              membership.user_name || membership.user_phone || `#${membership.id}`;
            const roleLabel =
              dict.roles[membership.role as keyof typeof dict.roles] || membership.role;
            return (
              <div
                key={membership.id}
                className="flex flex-col gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {displayName}
                    </span>
                    <Badge variant="warning">{isBn ? 'অপেক্ষমাণ' : 'Pending'}</Badge>
                  </div>
                  <p className="font-mono text-xs text-slate-600 dark:text-slate-300">
                    {membership.user_phone}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {roleLabel}
                    {membership.institution_name ? ` • ${membership.institution_name}` : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={busyId === membership.id}
                    disabled={busyId !== null && busyId !== membership.id}
                    onClick={() => void decide(membership, true)}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isBn ? 'অনুমোদন' : 'Approve'}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId !== null}
                    onClick={() => void decide(membership, false)}
                    className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400"
                  >
                    <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isBn ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
