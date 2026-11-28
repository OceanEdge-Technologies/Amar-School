import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NAVIGATION_ITEMS, getNavItemsForRole, getQuickNavItems } from '@/config/navigation';
import {
  isRouteAccessible,
  getPostLoginRedirect,
  SessionProvider,
  useSession,
} from '@/lib/session/session-context';
import { UnauthorizedState } from '@/components/feedback/unauthorized-state';
import { RouteShell } from '@/components/layout/route-shell';
import { RoleRouteGuard } from '@/components/layout/role-route-guard';
import { RoleNavigationShowcase } from '@/components/layout/role-navigation-showcase';
import { I18nProvider } from '@/lib/i18n/context';
import { UserRole } from '@/types/roles';

function renderWithProviders(
  ui: React.ReactElement,
  {
    initialRole = 'HEAD_TEACHER',
    locale = 'bn',
  }: { initialRole?: UserRole; locale?: 'bn' | 'en' } = {},
) {
  return render(
    <I18nProvider initialLocale={locale}>
      <SessionProvider initialRole={initialRole}>{ui}</SessionProvider>
    </I18nProvider>,
  );
}

describe('Role-Based Navigation & Route Shells (OCE-100 / M6.4)', () => {
  describe('D04 Navigation Visibility Scoping Matrix', () => {
    it('HEAD_TEACHER has complete school administration navigation without coaching batches', () => {
      const items = getNavItemsForRole('HEAD_TEACHER', 'SCHOOL');
      const hrefs = items.map((i) => i.href);

      expect(hrefs).toContain('/dashboard');
      expect(hrefs).toContain('/academic');
      expect(hrefs).toContain('/classes');
      expect(hrefs).toContain('/subjects');
      expect(hrefs).toContain('/students');
      expect(hrefs).toContain('/teachers');
      expect(hrefs).toContain('/attendance');
      expect(hrefs).toContain('/exams');
      expect(hrefs).toContain('/leaves');
      expect(hrefs).toContain('/notes');
      expect(hrefs).toContain('/documents');
      expect(hrefs).toContain('/reports');
      expect(hrefs).toContain('/settings');
      expect(hrefs).not.toContain('/batches');
    });

    it('COACHING_DIRECTOR has coaching management navigation without school academic structure or documents', () => {
      const items = getNavItemsForRole('COACHING_DIRECTOR', 'COACHING_CENTER');
      const hrefs = items.map((i) => i.href);

      expect(hrefs).toContain('/dashboard');
      expect(hrefs).toContain('/batches');
      expect(hrefs).toContain('/subjects');
      expect(hrefs).toContain('/students');
      expect(hrefs).toContain('/teachers');
      expect(hrefs).toContain('/attendance');
      expect(hrefs).toContain('/exams');
      expect(hrefs).toContain('/leaves');
      expect(hrefs).toContain('/notes');
      expect(hrefs).toContain('/reports');
      expect(hrefs).toContain('/settings');

      expect(hrefs).not.toContain('/academic');
      expect(hrefs).not.toContain('/classes');
      expect(hrefs).not.toContain('/documents');
    });

    it('ASSISTANT_HEAD_TEACHER has school academic management without institution settings or batches', () => {
      const items = getNavItemsForRole('ASSISTANT_HEAD_TEACHER', 'SCHOOL');
      const hrefs = items.map((i) => i.href);

      expect(hrefs).toContain('/dashboard');
      expect(hrefs).toContain('/academic');
      expect(hrefs).toContain('/classes');
      expect(hrefs).toContain('/subjects');
      expect(hrefs).toContain('/students');
      expect(hrefs).toContain('/teachers');
      expect(hrefs).toContain('/attendance');
      expect(hrefs).toContain('/exams');
      expect(hrefs).toContain('/leaves');
      expect(hrefs).toContain('/reports');

      expect(hrefs).not.toContain('/settings');
      expect(hrefs).not.toContain('/batches');
      expect(hrefs).not.toContain('/documents');
    });

    it('TEACHER in School sees classes, attendance, exams, leaves, notes but not administration', () => {
      const items = getNavItemsForRole('TEACHER', 'SCHOOL');
      const hrefs = items.map((i) => i.href);

      expect(hrefs).toContain('/dashboard');
      expect(hrefs).toContain('/classes');
      expect(hrefs).toContain('/students');
      expect(hrefs).toContain('/teachers');
      expect(hrefs).toContain('/attendance');
      expect(hrefs).toContain('/exams');
      expect(hrefs).toContain('/leaves');
      expect(hrefs).toContain('/notes');

      expect(hrefs).not.toContain('/academic');
      expect(hrefs).not.toContain('/batches');
      expect(hrefs).not.toContain('/documents');
      expect(hrefs).not.toContain('/reports');
      expect(hrefs).not.toContain('/settings');
    });

    it('TEACHER in Coaching Center sees batches instead of classes', () => {
      const items = getNavItemsForRole('TEACHER', 'COACHING_CENTER');
      const hrefs = items.map((i) => i.href);

      expect(hrefs).toContain('/dashboard');
      expect(hrefs).toContain('/batches');
      expect(hrefs).toContain('/students');
      expect(hrefs).toContain('/teachers');
      expect(hrefs).toContain('/attendance');
      expect(hrefs).toContain('/exams');
      expect(hrefs).toContain('/leaves');
      expect(hrefs).toContain('/notes');

      expect(hrefs).not.toContain('/classes');
      expect(hrefs).not.toContain('/academic');
      expect(hrefs).not.toContain('/documents');
      expect(hrefs).not.toContain('/reports');
      expect(hrefs).not.toContain('/settings');
    });

    it('AUTHORIZED_STAFF sees only student registry, attendance and school documents', () => {
      const items = getNavItemsForRole('AUTHORIZED_STAFF', 'SCHOOL');
      const hrefs = items.map((i) => i.href);

      expect(hrefs).toContain('/dashboard');
      expect(hrefs).toContain('/students');
      expect(hrefs).toContain('/teachers');
      expect(hrefs).toContain('/attendance');
      expect(hrefs).toContain('/documents');

      expect(hrefs).not.toContain('/academic');
      expect(hrefs).not.toContain('/classes');
      expect(hrefs).not.toContain('/batches');
      expect(hrefs).not.toContain('/exams');
      expect(hrefs).not.toContain('/leaves');
      expect(hrefs).not.toContain('/reports');
      expect(hrefs).not.toContain('/settings');
    });

    it('STUDENT sees self-service attendance, exams, leaves, notes only', () => {
      const items = getNavItemsForRole('STUDENT', 'SCHOOL');
      const hrefs = items.map((i) => i.href);

      expect(hrefs).toContain('/dashboard');
      expect(hrefs).toContain('/attendance');
      expect(hrefs).toContain('/exams');
      expect(hrefs).toContain('/leaves');
      expect(hrefs).toContain('/notes');

      expect(hrefs).not.toContain('/academic');
      expect(hrefs).not.toContain('/classes');
      expect(hrefs).not.toContain('/batches');
      expect(hrefs).not.toContain('/students');
      expect(hrefs).not.toContain('/teachers');
      expect(hrefs).not.toContain('/documents');
      expect(hrefs).not.toContain('/reports');
      expect(hrefs).not.toContain('/settings');
    });

    it('provides maximum 4 items for mobile bottom quick navigation', () => {
      const htQuick = getQuickNavItems('HEAD_TEACHER', 'SCHOOL');
      expect(htQuick.length).toBeLessThanOrEqual(4);
      expect(htQuick.every((i) => i.quickNav)).toBe(true);

      const stuQuick = getQuickNavItems('STUDENT', 'SCHOOL');
      expect(stuQuick.length).toBeLessThanOrEqual(4);
      expect(stuQuick.every((i) => i.quickNav)).toBe(true);
    });
  });

  describe('Post-Login Redirects & Route Accessibility Checks', () => {
    it('redirects all Release One roles to /dashboard landing by default', () => {
      expect(getPostLoginRedirect('HEAD_TEACHER')).toBe('/dashboard');
      expect(getPostLoginRedirect('COACHING_DIRECTOR')).toBe('/dashboard');
      expect(getPostLoginRedirect('ASSISTANT_HEAD_TEACHER')).toBe('/dashboard');
      expect(getPostLoginRedirect('TEACHER')).toBe('/dashboard');
      expect(getPostLoginRedirect('AUTHORIZED_STAFF')).toBe('/dashboard');
      expect(getPostLoginRedirect('STUDENT')).toBe('/dashboard');
    });

    it('correctly evaluates accessible vs forbidden route permissions', () => {
      // Head Teacher in School
      expect(isRouteAccessible('/academic', 'HEAD_TEACHER', 'SCHOOL')).toBe(true);
      expect(isRouteAccessible('/batches', 'HEAD_TEACHER', 'SCHOOL')).toBe(false);

      // Coaching Director in Coaching Center
      expect(isRouteAccessible('/batches', 'COACHING_DIRECTOR', 'COACHING_CENTER')).toBe(true);
      expect(isRouteAccessible('/academic', 'COACHING_DIRECTOR', 'COACHING_CENTER')).toBe(false);

      // Student in School
      expect(isRouteAccessible('/dashboard', 'STUDENT', 'SCHOOL')).toBe(true);
      expect(isRouteAccessible('/attendance', 'STUDENT', 'SCHOOL')).toBe(true);
      expect(isRouteAccessible('/settings', 'STUDENT', 'SCHOOL')).toBe(false);
      expect(isRouteAccessible('/teachers', 'STUDENT', 'SCHOOL')).toBe(false);

      // Public / Auth routes are always accessible
      expect(isRouteAccessible('/login', 'STUDENT', 'SCHOOL')).toBe(true);
      expect(isRouteAccessible('/unauthorized', 'STUDENT', 'SCHOOL')).toBe(true);
    });
  });

  describe('UnauthorizedState Component', () => {
    it('renders 403 access denied heading, message, active role badge and dashboard link', () => {
      renderWithProviders(
        <UnauthorizedState currentRole="STUDENT" institutionType="SCHOOL" targetPath="/settings" />,
      );

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/অননুমোদিত প্রবেশাধিকার/i);
      expect(screen.getByText('শিক্ষার্থী')).toBeInTheDocument();
      expect(screen.getByText('/settings')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /ড্যাশবোর্ডে ফিরুন/i })).toBeInTheDocument();
    });

    it('renders available authorized navigation buttons for easy recovery', () => {
      renderWithProviders(<UnauthorizedState currentRole="STUDENT" institutionType="SCHOOL" />);

      expect(screen.getByText('অনুমোদিত রুটসমূহ')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /উপস্থিতি/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /পরীক্ষা ও ফলাফল/i })).toBeInTheDocument();
    });

    it('handles switch role callback when provided in preview mode', () => {
      const handleSwitch = vi.fn();
      renderWithProviders(
        <UnauthorizedState
          currentRole="TEACHER"
          institutionType="SCHOOL"
          onSwitchRole={handleSwitch}
        />,
      );

      const headTeacherBtn = screen.getByRole('button', {
        name: /^প্রধান শিক্ষক$/,
      });
      fireEvent.click(headTeacherBtn);
      expect(handleSwitch).toHaveBeenCalledWith('HEAD_TEACHER');
    });
  });

  describe('RoleRouteGuard & RouteShell Components', () => {
    it('renders RouteShell with breadcrumbs and capabilities badge when route is permitted', () => {
      renderWithProviders(
        <RoleRouteGuard pathname="/dashboard">
          <RouteShell
            title="ড্যাশবোর্ড ওভারভিউ"
            description="প্রতিষ্ঠানের সামগ্রিক সারসংক্ষেপ"
            breadcrumbs={[{ label: 'হোম', href: '/' }, { label: 'ড্যাশবোর্ড' }]}
          />
        </RoleRouteGuard>,
        { initialRole: 'HEAD_TEACHER' },
      );

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('ড্যাশবোর্ড ওভারভিউ');
      expect(screen.getByText('হোম')).toBeInTheDocument();
      expect(screen.getByText('M6.4 রুট শেল যাচাইকৃত')).toBeInTheDocument();
    });

    it('blocks unauthorized access and renders UnauthorizedState when role lacks permission', () => {
      renderWithProviders(
        <RoleRouteGuard pathname="/settings">
          <div>গোপনীয় প্রতিষ্ঠান সেটিংস</div>
        </RoleRouteGuard>,
        { initialRole: 'STUDENT' },
      );

      expect(screen.queryByText('গোপনীয় প্রতিষ্ঠান সেটিংস')).not.toBeInTheDocument();
      expect(screen.getByText(/অননুমোদিত প্রবেশাধিকার/i)).toBeInTheDocument();
    });
  });

  describe('RoleNavigationShowcase', () => {
    it('renders role switcher, institution toggle, and matrix breakdown', () => {
      renderWithProviders(<RoleNavigationShowcase />);

      expect(
        screen.getByText(/রোল-ভিত্তিক নেভিগেশন ও রুট শেল \(OCE-100 \/ M6\.4\)/i),
      ).toBeInTheDocument();

      // Check role buttons
      expect(screen.getByRole('button', { name: /কোচিং পরিচালক/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^শিক্ষার্থী$/ })).toBeInTheDocument();

      // Check matrix headers
      expect(screen.getByText(/অনুমোদিত দৃশ্যমান রুটসমূহ/i)).toBeInTheDocument();
      expect(screen.getByText(/অননুমোদিত \/ অপ্রাসঙ্গিক রুটসমূহ/i)).toBeInTheDocument();
    });

    it('updates navigation scope when toggling role', () => {
      renderWithProviders(<RoleNavigationShowcase />);

      // Switch to Student
      const studentBtn = screen.getByRole('button', { name: /^শিক্ষার্থী$/ });
      fireEvent.click(studentBtn);

      expect(screen.getByText('সাকিব হাসান (রোল: ০১)')).toBeInTheDocument();
    });
  });
});
