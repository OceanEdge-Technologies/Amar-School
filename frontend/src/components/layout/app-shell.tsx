'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { UserRole } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { AppSidebar } from './app-sidebar';
import { AppHeader } from './app-header';
import { MobileNav } from './mobile-nav';
import { MobileBottomBar } from './mobile-bottom-bar';

export interface AppShellProps {
  currentRole?: UserRole;
  institutionName?: string;
  institutionLogo?: string | null;
  institutionType?: InstitutionType;
  userName?: string;
  activeHref?: string;
  children: React.ReactNode;
  className?: string;
}

export function AppShell({
  currentRole = 'HEAD_TEACHER',
  institutionName = 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
  institutionLogo = null,
  institutionType = 'SCHOOL',
  userName = 'মাওলানা রফিকুল ইসলাম',
  activeHref,
  children,
  className,
}: AppShellProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);

  return (
    <div className="relative flex min-h-screen w-full bg-slate-50 text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop & Tablet Sidebar */}
      <AppSidebar
        currentRole={currentRole}
        institutionType={institutionType}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        activeHref={activeHref}
      />

      {/* Mobile Off-Canvas Slide-over Navigation Drawer */}
      <MobileNav
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        currentRole={currentRole}
        institutionType={institutionType}
        institutionName={institutionName}
        institutionLogo={institutionLogo}
        activeHref={activeHref}
      />

      {/* Main Content Workspace Region */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        {/* Top App Header */}
        <AppHeader
          currentRole={currentRole}
          institutionName={institutionName}
          institutionLogo={institutionLogo}
          institutionType={institutionType}
          userName={userName}
          onMobileMenuToggle={() => setIsMobileMenuOpen((prev) => !prev)}
          isMobileMenuOpen={isMobileMenuOpen}
        />

        {/* Scrollable Main Viewport (pb-20 on mobile to clear MobileBottomBar) */}
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            'mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 focus:outline-none sm:px-6 lg:px-8 lg:pb-8',
            className,
          )}
        >
          {children}
        </main>

        {/* Mobile Quick Action Bottom Navigation Bar */}
        <MobileBottomBar
          currentRole={currentRole}
          institutionType={institutionType}
          onMenuClick={() => setIsMobileMenuOpen(true)}
          activeHref={activeHref}
        />
      </div>
    </div>
  );
}
