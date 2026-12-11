'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { cn, resolveMediaUrl } from '@/lib/utils';
import { UserRole } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { getNavItemsForRole, NavItem, NavSection } from '@/config/navigation';
import { useOptionalSession } from '@/lib/session/session-context';
import { NavIcon } from './nav-icon';
import { Badge } from '@/components/ui/badge';
import { ROLE_THEME_TOKENS } from '@/lib/tokens';
import { X, Languages, LogOut } from 'lucide-react';

export interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole: UserRole;
  institutionType?: InstitutionType;
  institutionName?: string;
  institutionLogo?: string | null;
  activeHref?: string;
}

export function MobileNav({
  isOpen,
  onClose,
  currentRole,
  institutionType = 'SCHOOL',
  institutionName = 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
  institutionLogo = null,
  activeHref,
}: MobileNavProps) {
  const resolvedLogoUrl = resolveMediaUrl(institutionLogo);
  const pathname = usePathname();
  const currentPath = activeHref || pathname || '/dashboard';
  const { locale, setLocale, dict } = useI18n();
  const isBn = locale === 'bn';

  const roleTheme = ROLE_THEME_TOKENS[currentRole];
  const session = useOptionalSession();
  const isPlatformAdmin = Boolean(session?.isPlatformAdmin);

  const platformAdminNav: NavItem = {
    id: 'platform-admin',
    href: '/platform',
    titleKey: 'settings',
    titleBn: 'প্ল্যাটফর্ম অ্যাডমিন',
    titleEn: 'Platform Admin',
    iconName: 'ShieldCheck',
    roles: [currentRole],
    section: 'system',
  };

  const navItems =
    isPlatformAdmin && !session?.activeMembership
      ? [platformAdminNav]
      : [
          ...getNavItemsForRole(currentRole, institutionType),
          ...(isPlatformAdmin ? [platformAdminNav] : []),
        ];

  const sections: { id: NavSection; labelBn: string; labelEn: string }[] = [
    { id: 'main', labelBn: 'মূল মেনু', labelEn: 'Main Menu' },
    { id: 'academic', labelBn: 'একাডেমিক কার্যক্রম', labelEn: 'Academic Operations' },
    { id: 'management', labelBn: 'প্রশাসনিক ব্যবস্থাপনা', labelEn: 'Management' },
    { id: 'system', labelBn: 'সিস্টেম', labelEn: 'System' },
  ];

  const sectionItems = (sectionId: NavSection) =>
    navItems.filter((item) => item.section === sectionId);

  // Close on Escape key
  React.useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      id="mobile-navigation-drawer"
      role="dialog"
      aria-modal="true"
      aria-label={dict.navigation.mainMenu}
      className="fixed inset-0 z-50 flex lg:hidden"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-200"
        aria-hidden="true"
        onClick={onClose}
      />

      {/* Slide-over Content */}
      <div className="relative flex w-full max-w-xs flex-1 flex-col bg-white shadow-2xl transition-transform duration-300 dark:bg-slate-900">
        {/* Header */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
          <Link
            href="/"
            onClick={onClose}
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
          >
            {resolvedLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolvedLogoUrl}
                alt={institutionName}
                className="h-9 w-9 rounded-xl border border-slate-200 object-cover shadow-xs dark:border-slate-700"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/images/ecd066d5-d2f2-46aa-bbaa-9f27a1eadb6b.jpeg"
                alt=""
                className="h-8 w-auto max-w-[104px] shrink-0 rounded-lg border border-slate-200 bg-white object-contain px-1 py-0.5 shadow-xs dark:border-slate-700"
              />
            )}
            <div className="flex flex-col">
              <span className="text-base leading-tight font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {dict.common.appName}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                {institutionType === 'SCHOOL'
                  ? dict.institutions.SCHOOL
                  : dict.institutions.COACHING_CENTER}
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            aria-label={dict.navigation.closeMenu}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Role & Institution Info Banner */}
        <div
          className="border-b px-4 py-3"
          style={{
            backgroundColor: roleTheme.bg,
            borderColor: roleTheme.border,
          }}
        >
          <div className="flex items-center justify-between">
            <Badge roleTheme={currentRole} size="sm">
              {isBn ? roleTheme.nameBn : roleTheme.name}
            </Badge>
            <span className="max-w-[150px] truncate text-[11px] font-semibold text-slate-600">
              {institutionName}
            </span>
          </div>
        </div>

        {/* Navigation List */}
        <nav
          className="flex-1 space-y-6 overflow-y-auto px-3 py-4"
          aria-label="Mobile Drawer Navigation"
        >
          {sections.map((section) => {
            const items = sectionItems(section.id);
            if (items.length === 0) return null;

            return (
              <div key={section.id} className="space-y-1">
                <div className="px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                  {isBn ? section.labelBn : section.labelEn}
                </div>

                <ul className="space-y-1">
                  {items.map((item) => {
                    const isActive = currentPath === item.href;
                    const label = isBn ? item.titleBn : item.titleEn;

                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          onClick={onClose}
                          aria-current={isActive ? 'page' : undefined}
                          className={cn(
                            'group flex min-h-[48px] items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                          )}
                        >
                          <NavIcon
                            name={item.iconName}
                            className={cn(
                              'h-5 w-5 shrink-0',
                              isActive
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-400 dark:group-hover:text-slate-200',
                            )}
                            aria-hidden="true"
                          />
                          <span className="flex-1 truncate">{label}</span>
                          {item.badge && (
                            <Badge
                              variant={item.badge.variant ?? 'warning'}
                              size="sm"
                              className="ml-auto"
                            >
                              {isBn ? item.badge.labelBn : item.badge.labelEn}
                            </Badge>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-slate-200 p-4 dark:border-slate-800">
          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setLocale(locale === 'bn' ? 'en' : 'bn')}
            className="flex min-h-[44px] w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <span className="flex items-center gap-2">
              <Languages className="h-4 w-4 text-slate-500" />
              <span>{isBn ? 'ভাষা পরিবর্তন (Language)' : 'Change Language'}</span>
            </span>
            <span className="font-bold text-emerald-600">{locale === 'bn' ? 'EN' : 'বাংলা'}</span>
          </button>

          {/* Logout button */}
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <LogOut className="h-4 w-4" />
            <span>{dict.navigation.logout}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
