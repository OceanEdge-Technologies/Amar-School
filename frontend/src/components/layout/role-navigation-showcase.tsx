'use client';

import React from 'react';
import { UserRole, ROLES } from '@/types/roles';
import { InstitutionType, INSTITUTION_TYPES } from '@/types/institutions';
import {
  NAVIGATION_ITEMS,
  getNavItemsForRole,
  getQuickNavItems,
  NavItem,
} from '@/config/navigation';
import { useSession, SAMPLE_USERS, getPostLoginRedirect } from '@/lib/session/session-context';
import { useI18n } from '@/lib/i18n/context';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { UnauthorizedState } from '@/components/feedback/unauthorized-state';
import { RouteShell } from './route-shell';
import {
  Shield,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Layers,
  School,
  ArrowRight,
  Compass,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function RoleNavigationShowcase() {
  const { dict, locale } = useI18n();
  const { currentRole, institutionType, switchRole, setInstitutionType, isRouteAllowed } =
    useSession();
  const isBn = locale === 'bn';

  const [selectedRoute, setSelectedRoute] = React.useState<string>('/dashboard');

  const currentUser = SAMPLE_USERS[currentRole] || SAMPLE_USERS.HEAD_TEACHER;
  const roleItems = getNavItemsForRole(currentRole, institutionType);
  const quickItems = getQuickNavItems(currentRole, institutionType);

  // Compute denied items for educational breakdown
  const deniedItems = NAVIGATION_ITEMS.filter((item) => {
    return !roleItems.some((allowed) => allowed.id === item.id);
  });

  const isCurrentRoutePermitted = isRouteAllowed(selectedRoute);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {isBn
                  ? 'রোল-ভিত্তিক নেভিগেশন ও রুট শেল (OCE-100 / M6.4)'
                  : 'Role-Based Navigation and Route Shells (OCE-100 / M6.4)'}
              </h2>
              <Badge variant="primary" className="text-xs">
                D04 Matrix
              </Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isBn
                ? '৬টি অনুমোদিত রোল এবং উভয় প্রতিষ্ঠান কাঠামোর জন্য নেভিগেশন ফিল্টারিং, রুট শেল ও অননুমোদিত এক্সেস প্রিভিউ।'
                : 'Navigation filtering, route shells, and unauthorized access previews for all 6 Release One roles.'}
            </p>
          </div>

          {/* Institution Type Selector */}
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900">
            <span className="px-2 text-xs font-medium text-slate-500">
              {isBn ? 'প্রতিষ্ঠান:' : 'Institution:'}
            </span>
            <Button
              size="sm"
              variant={institutionType === 'SCHOOL' ? 'primary' : 'ghost'}
              onClick={() => setInstitutionType('SCHOOL')}
              className="h-8 gap-1 text-xs"
            >
              <School className="h-3.5 w-3.5" />
              <span>{isBn ? 'বিদ্যালয় (School)' : 'School'}</span>
            </Button>
            <Button
              size="sm"
              variant={institutionType === 'COACHING_CENTER' ? 'primary' : 'ghost'}
              onClick={() => setInstitutionType('COACHING_CENTER')}
              className="h-8 gap-1 text-xs"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{isBn ? 'কোচিং সেন্টার' : 'Coaching Center'}</span>
            </Button>
          </div>
        </div>

        {/* Role Switcher Toolbar */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            {isBn ? 'রোল নির্বাচন করুন:' : 'Select Role:'}
          </span>
          {(Object.keys(ROLES) as UserRole[]).map((r) => {
            const isSelected = r === currentRole;
            return (
              <Button
                key={r}
                size="sm"
                variant={isSelected ? 'primary' : 'outline'}
                onClick={() => switchRole(r)}
                className="h-8 text-xs font-medium"
              >
                {dict.roles[r] || r}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Active Role Card & Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="space-y-1 p-4">
            <span className="text-xs text-slate-500">
              {isBn ? 'সক্রিয় ব্যবহারকারী ও পদবী' : 'Active User & Title'}
            </span>
            <p className="font-bold text-slate-900 dark:text-slate-100">{currentUser.name}</p>
            <div className="flex items-center gap-1.5 pt-1">
              <Badge variant="primary" className="px-2 py-0 text-[11px]">
                {dict.roles[currentRole]}
              </Badge>
              <span className="text-xs text-slate-500">
                {institutionType === 'COACHING_CENTER' ? 'কোচিং' : 'বিদ্যালয়'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="space-y-1 p-4">
            <span className="text-xs text-slate-500">
              {isBn ? 'লগইন-পরবর্তী ল্যান্ডিং রুট' : 'Post-Login Landing'}
            </span>
            <p className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {getPostLoginRedirect(currentRole, institutionType)}
            </p>
            <p className="text-xs text-slate-500">
              {isBn ? 'সকল রোলের জন্য সুনির্দিষ্ট ড্যাশবোর্ড' : 'Tailored dashboard overview for role'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="space-y-1 p-4">
            <span className="text-xs text-slate-500">
              {isBn ? 'অনুমোদিত নেভিগেশন আইটেম' : 'Navigation Scope'}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
                {roleItems.length}
              </span>
              <span className="text-xs text-slate-500">
                / {NAVIGATION_ITEMS.length} {isBn ? 'রুট অনুমোদিত' : 'routes allowed'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {quickItems.length} {isBn ? 'মোবাইল বটম কুইক বার আইটেম' : 'mobile quick actions'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Navigation Matrix Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Permitted Routes */}
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <CardTitle className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isBn ? 'অনুমোদিত দৃশ্যমান রুটসমূহ (Allowed)' : 'Permitted Navigation Items'}
                </CardTitle>
              </div>
              <Badge variant="success" className="text-xs">
                {roleItems.length} {isBn ? 'টি দৃশ্যমান' : 'Visible'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 p-4">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {roleItems.map((item) => {
                const isSelected = selectedRoute === item.href;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedRoute(item.href)}
                    className={cn(
                      'flex items-center justify-between rounded-lg border p-2.5 text-left text-xs transition-all',
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/60 font-semibold text-emerald-950 ring-1 ring-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300',
                    )}
                  >
                    <div>
                      <span className="block font-medium">
                        {isBn ? item.titleBn : item.titleEn}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">{item.href}</span>
                    </div>
                    {item.quickNav && (
                      <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                        {isBn ? 'কুইক' : 'Quick'}
                      </Badge>
                    )}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Hidden / Denied Routes */}
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <XCircle className="h-4 w-4 text-rose-500" />
                <CardTitle className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isBn ? 'অননুমোদিত / অপ্রাসঙ্গিক রুটসমূহ (Forbidden)' : 'Hidden / Disallowed Routes'}
                </CardTitle>
              </div>
              <Badge variant="destructive" className="text-xs">
                {deniedItems.length} {isBn ? 'টি অননুমোদিত' : 'Hidden'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 p-4">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {deniedItems.map((item) => {
                const isSelected = selectedRoute === item.href;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedRoute(item.href)}
                    className={cn(
                      'flex items-center justify-between rounded-lg border p-2.5 text-left text-xs transition-all',
                      isSelected
                        ? 'border-rose-500 bg-rose-50/60 font-semibold text-rose-950 ring-1 ring-rose-500 dark:bg-rose-950/40 dark:text-rose-200'
                        : 'border-slate-200/60 bg-slate-50/30 text-slate-600 opacity-75 hover:opacity-100 dark:border-slate-800/60 dark:bg-slate-800/20 dark:text-slate-400',
                    )}
                  >
                    <div>
                      <span className="block font-medium">
                        {isBn ? item.titleBn : item.titleEn}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">{item.href}</span>
                    </div>
                    <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
                      403
                    </Badge>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Live Route Shell Simulator */}
      <Card className="border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40">
        <CardHeader className="border-b border-slate-200/80 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Compass className="h-5 w-5 text-emerald-600" />
              <div>
                <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isBn ? 'লাইভ রুট শেল প্রিভিউ' : 'Live Route Shell Simulator'}
                </CardTitle>
                <p className="text-xs text-slate-500">
                  {isBn
                    ? `সিমুলেটেড রুট: ${selectedRoute} | ভূমিকা: ${dict.roles[currentRole]}`
                    : `Simulated Route: ${selectedRoute} | Role: ${dict.roles[currentRole]}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant={isCurrentRoutePermitted ? 'success' : 'destructive'}
                className="text-xs"
              >
                {isCurrentRoutePermitted
                  ? isBn
                    ? 'অনুমোদিত (200 OK)'
                    : 'Allowed (200 OK)'
                  : isBn
                    ? 'অননুমোদিত (403 Forbidden)'
                    : 'Forbidden (403)'}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          {isCurrentRoutePermitted ? (
            <RouteShell
              headingLevel="h3"
              title={
                isBn
                  ? `${dict.navigation[roleItems.find((i) => i.href === selectedRoute)?.titleKey || 'dashboard']} রুট শেল`
                  : `${roleItems.find((i) => i.href === selectedRoute)?.titleEn || 'Dashboard'} Route Shell`
              }
              description={
                isBn
                  ? `এই রুট শেলটি ${dict.roles[currentRole]} রোলের জন্য D04 পারমিশন ম্যাট্রিক্স অনুযায়ী সম্পূর্ণ সক্রিয় এবং সঠিক ব্রডক্রাম্ব ধারণ করে।`
                  : `This route shell is active for ${dict.roles[currentRole]} according to the approved D04 permission matrix.`
              }
              breadcrumbs={[
                { label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard', href: '/dashboard' },
                {
                  label:
                    (isBn
                      ? roleItems.find((i) => i.href === selectedRoute)?.titleBn
                      : roleItems.find((i) => i.href === selectedRoute)?.titleEn) || 'রুট',
                },
              ]}
            />
          ) : (
            <UnauthorizedState
              headingLevel="h3"
              targetPath={selectedRoute}
              currentRole={currentRole}
              institutionType={institutionType}
              onSwitchRole={switchRole}
              onBackToDashboard={() => setSelectedRoute('/dashboard')}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
