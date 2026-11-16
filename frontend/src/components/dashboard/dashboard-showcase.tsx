'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/session';
import { useI18n } from '@/lib/i18n/context';
import { UserRole, ROLES } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { DashboardView, DashboardStatus } from './dashboard-view';
import { LayoutDashboard, CheckCircle2, Shield, School, Building2 } from 'lucide-react';

export function DashboardShowcase() {
  const { currentRole, institutionType, switchRole } = useSession();
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const [status, setStatus] = React.useState<DashboardStatus>('normal');

  const ROLE_OPTIONS: Array<{
    role: UserRole;
    labelBn: string;
    labelEn: string;
    institutionType: InstitutionType;
  }> = [
    {
      role: ROLES.HEAD_TEACHER,
      labelBn: 'প্রধান শিক্ষক',
      labelEn: 'Head Teacher',
      institutionType: 'SCHOOL',
    },
    {
      role: ROLES.COACHING_DIRECTOR,
      labelBn: 'কোচিং পরিচালক',
      labelEn: 'Coaching Director',
      institutionType: 'COACHING_CENTER',
    },
    {
      role: ROLES.ASSISTANT_HEAD_TEACHER,
      labelBn: 'সহকারী প্রধান শিক্ষক',
      labelEn: 'Assistant Head Teacher',
      institutionType: 'SCHOOL',
    },
    {
      role: ROLES.TEACHER,
      labelBn: 'শিক্ষক',
      labelEn: 'Teacher',
      institutionType: institutionType,
    },
    {
      role: ROLES.AUTHORIZED_STAFF,
      labelBn: 'অনুমোদিত কর্মী',
      labelEn: 'Authorized Staff',
      institutionType: 'SCHOOL',
    },
    {
      role: ROLES.STUDENT,
      labelBn: 'শিক্ষার্থী',
      labelEn: 'Student',
      institutionType: institutionType,
    },
  ];

  const STATUS_OPTIONS: Array<{
    value: DashboardStatus;
    label: string;
  }> = [
    { value: 'normal', label: dict.dashboard.stateNormal },
    { value: 'loading', label: dict.dashboard.stateLoading },
    { value: 'empty', label: dict.dashboard.stateEmpty },
    { value: 'error', label: dict.dashboard.stateError },
  ];

  return (
    <section className="space-y-6">
      {/* Header Card */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <LayoutDashboard
              className="h-6 w-6 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>
              {isBn
                ? 'রোল-ভিত্তিক ড্যাশবোর্ড ওভারভিউ (Role-Specific Dashboards — M6.5)'
                : 'Role-Specific Dashboards Overview (Milestone 6.5)'}
            </span>
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isBn
              ? 'D01–D04 ও PRD v1.1 অনুমোদিত ৬টি ভূমিকা ও উভয় প্রতিষ্ঠান কাঠামোর সম্পূর্ণ ড্যাশবোর্ড অভিজ্ঞতা।'
              : 'Approved dashboard and overview experiences for all six Release One roles and both institution types.'}
          </p>
        </div>
        <Badge
          variant="outline"
          className="self-start border-emerald-300 text-emerald-800 sm:self-auto dark:text-emerald-300"
        >
          OCE-101 Verified UI
        </Badge>
      </div>

      {/* Simulator Control Card */}
      <Card className="border-emerald-200/80 bg-emerald-50/20 dark:border-emerald-900/40 dark:bg-emerald-950/10">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                {dict.dashboard.stateSwitcherTitle}
              </CardTitle>
              <CardDescription className="text-xs">
                {isBn
                  ? 'নিচের ভূমিকা ও অবস্থা পরিবর্তন করে প্রতিটি ড্যাশবোর্ডের রেসপনসিভ আচরণ ও ডেটা উপস্থাপন পরীক্ষা করুন।'
                  : 'Toggle active role and UI status to inspect responsive behavior and visual presentations.'}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="default" className="flex items-center gap-1.5">
                {institutionType === 'SCHOOL' ? (
                  <School className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{dict.institutions[institutionType]}</span>
              </Badge>
              <Badge variant="outline">{dict.roles[currentRole]}</Badge>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-0">
          {/* Role Buttons */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {isBn ? 'সক্রিয় ভূমিকা নির্বাচন করুন:' : 'Select Active Role:'}
            </span>
            <div className="flex flex-wrap gap-2">
              {ROLE_OPTIONS.map((opt) => {
                const isSelected = currentRole === opt.role;
                const label = isBn ? opt.labelBn : opt.labelEn;

                return (
                  <Button
                    key={opt.role}
                    variant={isSelected ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => switchRole(opt.role, opt.institutionType)}
                    className={
                      isSelected
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300'
                    }
                    aria-pressed={isSelected}
                  >
                    {label}
                  </Button>
                );
              })}
            </div>
          </div>

          {/* State Buttons */}
          <div className="space-y-1.5 border-t border-slate-200/60 pt-3 dark:border-slate-800/60">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {isBn ? 'ইউআই অবস্থা নির্বাচন করুন:' : 'Select UI Presentation State:'}
            </span>
            <div className="flex flex-wrap gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const isSelected = status === opt.value;

                return (
                  <Button
                    key={opt.value}
                    variant={isSelected ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => setStatus(opt.value)}
                    className={
                      isSelected
                        ? 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900'
                        : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300'
                    }
                    aria-pressed={isSelected}
                  >
                    {opt.label}
                  </Button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Live Dashboard Preview Container */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900/50">
        <DashboardView status={status} onRetry={() => setStatus('normal')} headingLevel="h3" />
      </div>
    </section>
  );
}
