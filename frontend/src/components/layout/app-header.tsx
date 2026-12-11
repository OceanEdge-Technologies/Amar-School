'use client';

import React from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/context';
import { useOptionalSession } from '@/lib/session/session-context';
import { resolveMediaUrl } from '@/lib/utils';
import { UserRole } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { ROLE_THEME_TOKENS } from '@/lib/tokens';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { NotificationCenter } from '@/components/layout/notification-center';
import { Menu, GraduationCap, Building2, Languages, User, LogOut, ChevronDown } from 'lucide-react';

export interface AppHeaderProps {
  currentRole: UserRole;
  institutionName?: string;
  institutionLogo?: string | null;
  institutionType?: InstitutionType;
  userName?: string;
  onMobileMenuToggle?: () => void;
  isMobileMenuOpen?: boolean;
}

export function AppHeader({
  currentRole,
  institutionName = 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
  institutionLogo = null,
  institutionType = 'SCHOOL',
  userName = 'মাওলানা রফিকুল ইসলাম',
  onMobileMenuToggle,
  isMobileMenuOpen = false,
}: AppHeaderProps) {
  const { locale, setLocale, dict } = useI18n();
  const session = useOptionalSession();
  const logout = session?.logout;
  const resolvedLogoUrl = resolveMediaUrl(institutionLogo ?? session?.institutionLogo);
  const isBn = locale === 'bn';

  const roleTheme = ROLE_THEME_TOKENS[currentRole];

  const toggleLocale = () => {
    setLocale(locale === 'bn' ? 'en' : 'bn');
  };

  return (
    <>
      {/* Skip to Main Content Link for Keyboard / Screen Reader Accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-emerald-700 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:ring-2 focus:ring-white focus:outline-none"
      >
        {isBn ? 'মূল বিষয়বস্তুতে যান (Skip to content)' : 'Skip to main content'}
      </a>

      <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8 dark:border-slate-800 dark:bg-slate-900/95">
        {/* Left Side: Mobile Hamburger & Institution Context */}
        <div className="flex items-center gap-3">
          {/* Mobile hamburger menu toggle button */}
          <button
            type="button"
            onClick={onMobileMenuToggle}
            aria-label={isMobileMenuOpen ? dict.navigation.closeMenu : dict.navigation.openMenu}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-navigation-drawer"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Menu className="h-6 w-6" aria-hidden="true" />
          </button>

          {/* Logo / Brand for Mobile View */}
          <Link
            href="/"
            className="flex items-center gap-2 transition-opacity hover:opacity-90 lg:hidden"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/ecd066d5-d2f2-46aa-bbaa-9f27a1eadb6b.jpeg"
              alt=""
              className="h-8 w-auto max-w-[104px] shrink-0 rounded-lg border border-slate-200 bg-white object-contain px-1 py-0.5 shadow-xs dark:border-slate-700"
            />
            <span className="text-base font-bold text-slate-900 dark:text-slate-100">
              {dict.common.appName}
            </span>
          </Link>

          {/* Institution Context (Visible on Tablet & Desktop) */}
          <div className="hidden items-center gap-2.5 lg:flex">
            {resolvedLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolvedLogoUrl}
                alt={institutionName}
                className="h-8 w-8 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {institutionType === 'SCHOOL' ? (
                  <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <GraduationCap className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                )}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {institutionName}
                </span>
                <Badge variant="outline" size="sm" className="hidden text-[11px] xl:inline-flex">
                  {institutionType === 'SCHOOL'
                    ? dict.institutions.SCHOOL
                    : dict.institutions.COACHING_CENTER}
                </Badge>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Role Pill, Language Switcher, Notifications & User Menu */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Active Role Accent Pill */}
          <Badge
            roleTheme={currentRole}
            size="md"
            dot
            className="hidden max-w-[160px] truncate sm:inline-flex"
          >
            {isBn ? roleTheme.nameBn : roleTheme.name}
          </Badge>

          {/* Language Toggle */}
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleLocale}
            className="flex min-h-[44px] items-center gap-1.5 px-2.5"
            aria-label={`Switch to ${locale === 'bn' ? 'English' : 'Bangla'}`}
          >
            <Languages className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span className="text-xs font-semibold">{locale === 'bn' ? 'EN' : 'বাং'}</span>
          </Button>

          {/* Interactive Notification Center */}
          <NotificationCenter />

          {/* User Profile Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                className="flex min-h-[44px] items-center gap-2 rounded-lg p-1.5 transition-colors hover:bg-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:hover:bg-slate-800"
                aria-label={isBn ? 'ব্যবহারকারী মেনু' : 'User account menu'}
              >
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white"
                  style={{ backgroundColor: roleTheme.primary }}
                >
                  {userName.substring(0, 2)}
                </div>
                <div className="hidden text-left md:block">
                  <span className="block text-xs leading-tight font-semibold text-slate-900 dark:text-slate-100">
                    {userName}
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {isBn ? roleTheme.nameBn : roleTheme.name}
                  </span>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="right" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col space-y-0.5">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {userName}
                  </p>
                  <p className="text-xs font-normal text-slate-500">{institutionName}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem>
                <User className="mr-2 h-4 w-4" />
                <span>{dict.navigation.profile}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onClick={() => void logout?.()}>
                <LogOut className="mr-2 h-4 w-4" />
                <span>{dict.navigation.logout}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </>
  );
}
