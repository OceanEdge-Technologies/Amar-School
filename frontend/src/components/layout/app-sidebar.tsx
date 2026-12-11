'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';
import { UserRole } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { getNavItemsForRole, NavItem, NavSection } from '@/config/navigation';
import { useOptionalSession } from '@/lib/session/session-context';
import { NavIcon } from './nav-icon';
import { Tooltip } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface AppSidebarProps {
  currentRole: UserRole;
  institutionType?: InstitutionType;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  activeHref?: string;
  className?: string;
}

export function AppSidebar({
  currentRole,
  institutionType = 'SCHOOL',
  isCollapsed = false,
  onToggleCollapse,
  activeHref,
  className,
}: AppSidebarProps) {
  const pathname = usePathname();
  const currentPath = activeHref || pathname || '/dashboard';
  const { locale, dict } = useI18n();
  const isBn = locale === 'bn';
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

  const baseNavItems =
    isPlatformAdmin && !session?.activeMembership
      ? [platformAdminNav]
      : [
          ...getNavItemsForRole(currentRole, institutionType),
          ...(isPlatformAdmin ? [platformAdminNav] : []),
        ];
  const navItems = baseNavItems;

  // Group items by section
  const sections: { id: NavSection; labelBn: string; labelEn: string }[] = [
    { id: 'main', labelBn: 'মূল মেনু', labelEn: 'Main Menu' },
    { id: 'academic', labelBn: 'একাডেমিক কার্যক্রম', labelEn: 'Academic Operations' },
    { id: 'management', labelBn: 'প্রশাসনিক ব্যবস্থাপনা', labelEn: 'Management' },
    { id: 'system', labelBn: 'সিস্টেম', labelEn: 'System' },
  ];

  const sectionItems = (sectionId: NavSection) =>
    navItems.filter((item) => item.section === sectionId);

  return (
    <aside
      className={cn(
        'relative hidden flex-col border-r border-slate-200 bg-white transition-all duration-300 select-none lg:flex dark:border-slate-800 dark:bg-slate-900',
        isCollapsed ? 'w-20' : 'w-64',
        className,
      )}
      aria-label={dict.navigation.mainMenu}
    >
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
        <Link
          href="/"
          className={cn(
            'flex items-center gap-2.5 overflow-hidden transition-opacity hover:opacity-90',
            isCollapsed && 'w-full justify-center',
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/ecd066d5-d2f2-46aa-bbaa-9f27a1eadb6b.jpeg"
            alt={isCollapsed ? dict.common.appName : ''}
            className={cn(
              'shrink-0 rounded-lg border border-slate-200 bg-white object-contain shadow-xs dark:border-slate-700',
              isCollapsed ? 'h-8 w-10 p-0.5' : 'h-8 w-auto max-w-[104px] px-1 py-0.5',
            )}
          />
          {!isCollapsed && (
            <div className="flex flex-col truncate">
              <span className="text-base leading-tight font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {dict.common.appName}
              </span>
              <span className="truncate text-[11px] font-medium text-slate-500">
                {institutionType === 'SCHOOL'
                  ? dict.institutions.SCHOOL
                  : dict.institutions.COACHING_CENTER}
              </span>
            </div>
          )}
        </Link>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Sidebar Navigation">
        {sections.map((section) => {
          const items = sectionItems(section.id);
          if (items.length === 0) return null;

          return (
            <div key={section.id} className="space-y-1">
              {!isCollapsed && (
                <div className="px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                  {isBn ? section.labelBn : section.labelEn}
                </div>
              )}

              <ul className="space-y-1">
                {items.map((item) => {
                  const isActive = currentPath === item.href;
                  const label = isBn ? item.titleBn : item.titleEn;

                  const linkContent = (
                    <Link
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'group flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                        isCollapsed && 'justify-center px-0',
                      )}
                    >
                      <NavIcon
                        name={item.iconName}
                        className={cn(
                          'h-5 w-5 shrink-0 transition-colors',
                          isActive
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-400 dark:group-hover:text-slate-200',
                        )}
                        aria-hidden="true"
                      />

                      {!isCollapsed && (
                        <div className="flex flex-1 items-center justify-between truncate">
                          <span className="truncate">{label}</span>
                          {item.badge && (
                            <Badge
                              variant={item.badge.variant ?? 'warning'}
                              size="sm"
                              className="ml-auto"
                            >
                              {isBn ? item.badge.labelBn : item.badge.labelEn}
                            </Badge>
                          )}
                        </div>
                      )}
                    </Link>
                  );

                  return (
                    <li key={item.id}>
                      {isCollapsed ? (
                        <Tooltip content={label} position="right">
                          {linkContent}
                        </Tooltip>
                      ) : (
                        linkContent
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Collapse Toggle Footer */}
      {onToggleCollapse && (
        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={
              isCollapsed ? dict.navigation.expandSidebar : dict.navigation.collapseSidebar
            }
            className={cn(
              'flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
              isCollapsed && 'justify-center px-0',
            )}
          >
            {isCollapsed ? (
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            ) : (
              <>
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                <span>{dict.navigation.collapseSidebar}</span>
              </>
            )}
          </button>
        </div>
      )}
    </aside>
  );
}
