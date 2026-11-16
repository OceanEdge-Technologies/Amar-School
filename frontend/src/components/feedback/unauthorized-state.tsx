'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldAlert, ArrowLeft, Lock, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useI18n } from '@/lib/i18n/context';
import { UserRole, ROLES } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { getNavItemsForRole } from '@/config/navigation';
import { cn } from '@/lib/utils';

export interface UnauthorizedStateProps {
  title?: string;
  message?: string;
  targetPath?: string;
  currentRole?: UserRole;
  institutionType?: InstitutionType;
  headingLevel?: 'h1' | 'h2' | 'h3';
  onSwitchRole?: (role: UserRole) => void;
  onBackToDashboard?: () => void;
  className?: string;
}

export function UnauthorizedState({
  title,
  message,
  targetPath,
  currentRole = 'TEACHER',
  institutionType = 'SCHOOL',
  headingLevel = 'h1',
  onSwitchRole,
  onBackToDashboard,
  className,
}: UnauthorizedStateProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const defaultTitle = dict.routeShells.unauthorizedTitle;
  const defaultMessage = dict.routeShells.unauthorizedDesc;

  const roleName = dict.roles[currentRole] || currentRole;
  const institutionName = dict.institutions[institutionType] || institutionType;
  const HeadingTag = headingLevel;
  const subHeadingTag = headingLevel === 'h1' ? 'h2' : 'h4';

  // Retrieve authorized navigation items for this role
  const availableItems = React.useMemo(() => {
    return getNavItemsForRole(currentRole, institutionType);
  }, [currentRole, institutionType]);

  return (
    <div
      role="region"
      aria-label={defaultTitle}
      className={cn(
        'mx-auto flex w-full max-w-2xl flex-col items-center justify-center px-4 py-10 text-center',
        className,
      )}
    >
      <Card className="w-full border-amber-200 bg-amber-50/40 shadow-sm dark:border-amber-900/40 dark:bg-amber-950/20">
        <CardContent className="space-y-6 p-6 sm:p-10">
          {/* Visual Alert Icon */}
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 shadow-xs dark:bg-amber-900/60 dark:text-amber-300">
            <ShieldAlert className="h-9 w-9" aria-hidden="true" />
          </div>

          {/* Heading & Reason */}
          <div className="space-y-2">
            <HeadingTag className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">
              {title || defaultTitle}
            </HeadingTag>
            <p className="mx-auto max-w-md text-sm text-slate-600 dark:text-slate-400">
              {message || defaultMessage}
            </p>
          </div>

          {/* Context Badges */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-2xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <span className="text-slate-400">{dict.navigation.currentRole}:</span>
              <Badge variant="primary" className="px-2 py-0 text-[11px]">
                {roleName}
              </Badge>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-2xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <span className="text-slate-400">
                {isBn ? 'প্রতিষ্ঠান প্রকার:' : 'Institution Type:'}
              </span>
              <span className="font-semibold">{institutionName}</span>
            </div>
            {targetPath && (
              <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 font-mono text-xs font-medium text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300">
                <Lock className="h-3 w-3" />
                <span>{targetPath}</span>
              </div>
            )}
          </div>

          {/* Available Authorized Routes */}
          <div className="rounded-xl border border-slate-200/80 bg-white/80 p-4 text-left shadow-2xs dark:border-slate-800 dark:bg-slate-900/60">
            {React.createElement(
              subHeadingTag,
              {
                className:
                  'mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400',
              },
              dict.navigation.availableRoutes,
            )}
            <div className="flex flex-wrap gap-1.5">
              {availableItems.map((item) => (
                <Link key={item.id} href={item.href}>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 text-xs font-medium hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400"
                  >
                    <span>{isBn ? item.titleBn : item.titleEn}</span>
                    <ArrowRight className="h-3 w-3 opacity-60" />
                  </Button>
                </Link>
              ))}
            </div>
          </div>

          {/* Primary Action Button */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {onBackToDashboard ? (
              <Button variant="primary" onClick={onBackToDashboard} className="min-h-[44px] gap-2">
                <ArrowLeft className="h-4 w-4" />
                <span>{dict.navigation.backToDashboard}</span>
              </Button>
            ) : (
              <Link href="/dashboard">
                <Button variant="primary" className="min-h-[44px] gap-2">
                  <ArrowLeft className="h-4 w-4" />
                  <span>{dict.navigation.backToDashboard}</span>
                </Button>
              </Link>
            )}
          </div>

          {/* Development Role Switcher Affordance */}
          {onSwitchRole && (
            <div className="border-t border-slate-200/60 pt-4 dark:border-slate-800/60">
              <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'রোল পরিবর্তন করে এই পৃষ্ঠাটি পরীক্ষা করুন (M6.4 সিমুলেশন):'
                  : 'Switch role to test access to this page (M6.4 simulation):'}
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {(Object.keys(ROLES) as UserRole[]).map((r) => (
                  <Button
                    key={r}
                    variant={r === currentRole ? 'primary' : 'ghost'}
                    size="sm"
                    onClick={() => onSwitchRole(r)}
                    className="h-7 px-2 text-[11px]"
                  >
                    {dict.roles[r] || r}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* D04 Security Notice */}
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            {dict.navigation.roleBasedAccessNotice}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
