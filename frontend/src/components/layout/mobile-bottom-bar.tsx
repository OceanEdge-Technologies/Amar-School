'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';
import { UserRole } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { getQuickNavItems } from '@/config/navigation';
import { NavIcon } from './nav-icon';
import { Menu } from 'lucide-react';

export interface MobileBottomBarProps {
  currentRole: UserRole;
  institutionType?: InstitutionType;
  onMenuClick: () => void;
  activeHref?: string;
  className?: string;
}

export function MobileBottomBar({
  currentRole,
  institutionType = 'SCHOOL',
  onMenuClick,
  activeHref,
  className,
}: MobileBottomBarProps) {
  const pathname = usePathname();
  const currentPath = activeHref || pathname || '/dashboard';
  const { locale, dict } = useI18n();
  const isBn = locale === 'bn';

  const quickItems = getQuickNavItems(currentRole, institutionType);

  return (
    <nav
      aria-label={dict.navigation.quickNav}
      className={cn(
        'fixed inset-x-0 bottom-0 z-20 flex h-16 items-center justify-around border-t border-slate-200 bg-white/95 px-2 backdrop-blur select-none lg:hidden dark:border-slate-800 dark:bg-slate-900/95',
        className,
      )}
    >
      {quickItems.map((item) => {
        const isActive = currentPath === item.href;
        const label = isBn ? item.titleBn : item.titleEn;

        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex min-h-[48px] flex-1 flex-col items-center justify-center py-1 text-center transition-colors',
              isActive
                ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
            )}
          >
            <div className="relative">
              <NavIcon name={item.iconName} className="h-5 w-5" aria-hidden="true" />
              {isActive && (
                <span className="absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              )}
            </div>
            <span className="mt-1 max-w-[64px] truncate text-[10px] leading-tight">{label}</span>
          </Link>
        );
      })}

      {/* Menu / Drawer Trigger */}
      <button
        type="button"
        onClick={onMenuClick}
        aria-label={dict.navigation.openMenu}
        className="flex min-h-[48px] flex-1 flex-col items-center justify-center py-1 text-center text-slate-500 hover:text-slate-900 focus:outline-none dark:text-slate-400 dark:hover:text-slate-100"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
        <span className="mt-1 text-[10px] leading-tight">{isBn ? 'মেনু' : 'Menu'}</span>
      </button>
    </nav>
  );
}
