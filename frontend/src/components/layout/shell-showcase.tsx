'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n/context';
import { UserRole, ROLES } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { ROLE_THEME_TOKENS } from '@/lib/tokens';
import { AppShell } from './app-shell';
import { PageHeader } from './page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge, type RoleThemeKey } from '@/components/ui/badge';
import { StatusIndicator } from '@/components/ui/status-indicator';
import {
  Monitor,
  Tablet,
  Smartphone,
  Plus,
  Download,
  Filter,
  CheckCircle2,
  Users,
  CalendarCheck,
  GraduationCap,
} from 'lucide-react';

export function ShellShowcase() {
  const { locale, setLocale, dict } = useI18n();
  const isBn = locale === 'bn';

  const [activeRole, setActiveRole] = React.useState<UserRole>('HEAD_TEACHER');
  const [activeInstitutionType, setActiveInstitutionType] =
    React.useState<InstitutionType>('SCHOOL');
  const [viewportMode, setViewportMode] = React.useState<'desktop' | 'tablet' | 'mobile'>(
    'desktop',
  );
  const [activePath, setActivePath] = React.useState('/dashboard');

  const handleRoleChange = (role: UserRole) => {
    setActiveRole(role);
    if (role === 'COACHING_DIRECTOR') {
      setActiveInstitutionType('COACHING_CENTER');
    } else if (
      role === 'HEAD_TEACHER' ||
      role === 'ASSISTANT_HEAD_TEACHER' ||
      role === 'AUTHORIZED_STAFF'
    ) {
      setActiveInstitutionType('SCHOOL');
    }
  };

  const roleTheme = ROLE_THEME_TOKENS[activeRole as RoleThemeKey];

  const institutionName =
    activeInstitutionType === 'SCHOOL'
      ? isBn
        ? 'মিরপুর আদর্শ উচ্চ বিদ্যালয়'
        : 'Mirpur Model High School'
      : isBn
        ? 'প্রাইম ফিজিক্স একাডেমি'
        : 'Prime Physics Academy';

  const userName =
    activeRole === 'HEAD_TEACHER'
      ? isBn
        ? 'মাওলানা রফিকুল ইসলাম'
        : 'Mawlana Rafiqul Islam'
      : activeRole === 'COACHING_DIRECTOR'
        ? isBn
          ? 'ড. আনোয়ার হোসেন'
          : 'Dr. Anwar Hossain'
        : activeRole === 'ASSISTANT_HEAD_TEACHER'
          ? isBn
            ? 'জনাব নাসিম মাহমুদ'
            : 'Mr. Nasim Mahmud'
          : activeRole === 'TEACHER'
            ? isBn
              ? 'মোসা: তানিয়া খাতুন'
              : 'Mrs. Tania Khatun'
            : activeRole === 'AUTHORIZED_STAFF'
              ? isBn
                ? 'কামরুল হাসান'
                : 'Kamrul Hasan'
              : isBn
                ? 'আব্দুর রহমান'
                : 'Abdur Rahman';

  return (
    <div className="space-y-6">
      {/* Control Panel for Interactive Shell Testing */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {isBn
                ? 'অ্যাপ্লিকেশন শেল ও নেভিগেশন প্রমিতি'
                : 'Application Shell & Navigation Primitives'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'সকল অনুমোদিত ৬টি রোল ও উভয় প্রতিষ্ঠান কাঠামোর জন্য রেস্পন্সিভ ও অ্যাক্সেসিবল নেভিগেশন'
                : 'Responsive & accessible navigation across all 6 approved roles and both institution models'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Viewport Simulation Controls */}
            <div className="flex rounded-lg border border-slate-300 p-0.5 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewportMode('desktop')}
                aria-label="Desktop view"
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewportMode === 'desktop'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">ডেস্কটপ</span>
              </button>
              <button
                type="button"
                onClick={() => setViewportMode('tablet')}
                aria-label="Tablet view"
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewportMode === 'tablet'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <Tablet className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">ট্যাবলেট</span>
              </button>
              <button
                type="button"
                onClick={() => setViewportMode('mobile')}
                aria-label="Mobile view"
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewportMode === 'mobile'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">মোবাইল</span>
              </button>
            </div>

            {/* Role Switcher */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">{isBn ? 'রোল:' : 'Role:'}</span>
              <select
                value={activeRole}
                onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                aria-label="Role selector"
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {(Object.keys(ROLES) as UserRole[]).map((r) => (
                  <option key={r} value={r}>
                    {isBn
                      ? ROLE_THEME_TOKENS[r as RoleThemeKey].nameBn
                      : ROLE_THEME_TOKENS[r as RoleThemeKey].name}
                  </option>
                ))}
              </select>
            </div>

            {/* Institution Type Toggle */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">
                {isBn ? 'প্রতিষ্ঠান:' : 'Type:'}
              </span>
              <select
                value={activeInstitutionType}
                onChange={(e) => setActiveInstitutionType(e.target.value as InstitutionType)}
                aria-label="Institution type selector"
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="SCHOOL">{dict.institutions.SCHOOL} (Formal)</option>
                <option value="COACHING_CENTER">
                  {dict.institutions.COACHING_CENTER} (Coaching)
                </option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Simulated Viewport Wrapper */}
      <div className="flex justify-center">
        <div
          className={`w-full overflow-hidden rounded-2xl border border-slate-300 bg-slate-100 shadow-xl transition-all duration-300 dark:border-slate-700 dark:bg-slate-950 ${
            viewportMode === 'mobile'
              ? 'max-w-sm rounded-[36px] ring-8 ring-slate-800'
              : viewportMode === 'tablet'
                ? 'max-w-3xl ring-4 ring-slate-700'
                : 'max-w-full'
          }`}
        >
          {/* Simulated App Shell with embedded mock route */}
          <AppShell
            currentRole={activeRole}
            institutionName={institutionName}
            institutionType={activeInstitutionType}
            userName={userName}
            activeHref={activePath}
          >
            {/* Standard Page Header */}
            <PageHeader
              headingLevel="h3"
              title={isBn ? `${roleTheme.nameBn} ওয়ার্কস্পেস` : `${roleTheme.name} Workspace`}
              description={
                isBn
                  ? `${institutionName}-এর জন্য প্রাসঙ্গিক মেনু ও রোল-ভিত্তিক তথ্যাদি`
                  : `Role-scoped workflow items and metrics for ${institutionName}`
              }
              badge={
                <Badge roleTheme={activeRole as RoleThemeKey} size="md">
                  {isBn ? roleTheme.nameBn : roleTheme.name}
                </Badge>
              }
              breadcrumbs={[
                { label: dict.navigation.dashboard, href: '/dashboard' },
                {
                  label:
                    activeInstitutionType === 'SCHOOL'
                      ? dict.institutions.SCHOOL
                      : dict.institutions.COACHING_CENTER,
                },
                { label: isBn ? roleTheme.nameBn : roleTheme.name },
              ]}
              actions={
                <>
                  <Button variant="outline" size="sm">
                    <Filter className="mr-1.5 h-4 w-4" />
                    <span>{dict.common.filter}</span>
                  </Button>
                  <Button variant="primary" size="sm">
                    <Plus className="mr-1.5 h-4 w-4" />
                    <span>{isBn ? 'নতুন এন্ট্রি' : 'New Entry'}</span>
                  </Button>
                </>
              }
            />

            {/* Content Cards Demonstrating Responsive Grid and Zero Overflow */}
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle headingLevel="h4" className="text-base">
                      {isBn ? 'সক্রিয় ভূমিকা ও প্রাসঙ্গিকতা' : 'Active Role & Scope'}
                    </CardTitle>
                    <StatusIndicator status="active" />
                  </div>
                  <CardDescription>
                    {isBn ? roleTheme.nameBn : roleTheme.name} ({activeInstitutionType})
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <div className="flex justify-between border-b border-slate-100 py-1 dark:border-slate-800">
                    <span className="text-slate-500">{isBn ? 'ব্যবহারকারী:' : 'User:'}</span>
                    <span className="font-semibold">{userName}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-100 py-1 dark:border-slate-800">
                    <span className="text-slate-500">{isBn ? 'প্রতিষ্ঠান:' : 'Institution:'}</span>
                    <span className="font-semibold">{institutionName}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">{isBn ? 'অনুমোদিত রুট:' : 'Active Route:'}</span>
                    <span className="font-mono text-emerald-600">{activePath}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle headingLevel="h4" className="text-base">
                    {isBn ? 'নেভিগেশন আইটেম সংখ্যা' : 'Role Navigation Coverage'}
                  </CardTitle>
                  <CardDescription>
                    {isBn ? 'অনুমোদিত মডিউলের সংখ্যা' : 'Authorized modules for this role'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <p className="leading-relaxed text-slate-600 dark:text-slate-400">
                    {isBn
                      ? 'অপ্রাসঙ্গিক বা অননুমোদিত কোনো মেনু আইটেম এই রোলে দৃশ্যমান হবে না। প্রতিটি লিঙ্ক টেন্যান্ট ও রোল-স্কেপড।'
                      : 'Irrelevant or unauthorized routes are completely omitted. Every link is strictly role-scoped.'}
                  </p>
                  <div className="pt-2">
                    <Badge variant="outline" size="sm">
                      Zero Unauthorized Menu Exposure
                    </Badge>
                  </div>
                </CardContent>
              </Card>

              <Card className="sm:col-span-2 lg:col-span-1">
                <CardHeader>
                  <CardTitle headingLevel="h4" className="text-base">
                    {isBn ? 'মোবাইল ও টাচ প্রতিক্রিয়া' : 'Mobile & Touch Usability'}
                  </CardTitle>
                  <CardDescription>
                    {isBn ? '৪৪ পিক্সেল ন্যূনতম টাচ টার্গেট' : '44px minimum touch targets'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{isBn ? 'নিচের বারে কুইক অ্যাকশন' : 'Quick bar bottom navigation'}</span>
                  </div>
                  <div className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{isBn ? 'অফ-ক্যানভাস স্লাইড ড্রয়ার' : 'Accessible off-canvas drawer'}</span>
                  </div>
                  <div className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      {isBn ? 'কিবোর্ড ট্র্যাপ ও এস্কেপ হ্যান্ডলিং' : 'Focus trap & Escape dismissal'}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </AppShell>
        </div>
      </div>
    </div>
  );
}
