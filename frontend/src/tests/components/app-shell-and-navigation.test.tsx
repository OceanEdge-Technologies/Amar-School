import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { getNavItemsForRole, getQuickNavItems, NAVIGATION_ITEMS } from '@/config/navigation';
import { AppHeader } from '@/components/layout/app-header';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { MobileNav } from '@/components/layout/mobile-nav';
import { MobileBottomBar } from '@/components/layout/mobile-bottom-bar';
import { PageHeader } from '@/components/layout/page-header';
import { AppShell } from '@/components/layout/app-shell';
import { I18nProvider } from '@/lib/i18n/context';
import { ToastProvider } from '@/components/ui/toast';

describe('Navigation Configuration & Role Scoping', () => {
  it('correctly filters navigation items for HEAD_TEACHER', () => {
    const items = getNavItemsForRole('HEAD_TEACHER', 'SCHOOL');
    const ids = items.map((i) => i.id);

    expect(ids).toContain('dashboard');
    expect(ids).toContain('academic');
    expect(ids).toContain('classes');
    expect(ids).toContain('students');
    expect(ids).toContain('teachers');
    expect(ids).toContain('attendance');
    expect(ids).toContain('exams');
    expect(ids).toContain('leaves');
    expect(ids).toContain('documents');
    expect(ids).toContain('reports');
    expect(ids).toContain('settings');

    // School head teacher does not see coaching batches
    expect(ids).not.toContain('batches');
  });

  it('correctly filters navigation items for COACHING_DIRECTOR', () => {
    const items = getNavItemsForRole('COACHING_DIRECTOR', 'COACHING_CENTER');
    const ids = items.map((i) => i.id);

    expect(ids).toContain('dashboard');
    expect(ids).toContain('batches');
    expect(ids).toContain('students');
    expect(ids).toContain('teachers');
    expect(ids).toContain('attendance');
    expect(ids).toContain('exams');
    expect(ids).toContain('leaves');
    expect(ids).toContain('settings');

    // Coaching director does not see formal school academic structure
    expect(ids).not.toContain('academic');
    expect(ids).not.toContain('classes');
  });

  it('correctly filters navigation items for STUDENT', () => {
    const items = getNavItemsForRole('STUDENT', 'SCHOOL');
    const ids = items.map((i) => i.id);

    expect(ids).toContain('dashboard');
    expect(ids).toContain('attendance');
    expect(ids).toContain('exams');
    expect(ids).toContain('leaves');
    expect(ids).toContain('notes');

    // Students must not see administrative or management items
    expect(ids).not.toContain('academic');
    expect(ids).not.toContain('teachers');
    expect(ids).not.toContain('settings');
    expect(ids).not.toContain('reports');
  });

  it('correctly filters navigation items for AUTHORIZED_STAFF', () => {
    const items = getNavItemsForRole('AUTHORIZED_STAFF', 'SCHOOL');
    const ids = items.map((i) => i.id);

    expect(ids).toContain('dashboard');
    expect(ids).toContain('students');
    expect(ids).toContain('subjects');
    expect(ids).toContain('attendance');
    expect(ids).toContain('documents');

    // Staff cannot configure exams, academic structure or settings
    expect(ids).not.toContain('academic');
    expect(ids).not.toContain('exams');
    expect(ids).not.toContain('settings');
  });

  it('getQuickNavItems returns quick navigation items for mobile', () => {
    const items = getQuickNavItems('HEAD_TEACHER', 'SCHOOL');
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThanOrEqual(4);
    expect(items.map((i) => i.id)).toContain('dashboard');
  });
});

describe('AppHeader Primitive', () => {
  it('renders institution context, role badge, skip link and user info', () => {
    render(
      <I18nProvider initialLocale="bn">
        <AppHeader
          currentRole="HEAD_TEACHER"
          institutionName="মতিঝিল মডেল স্কুল"
          institutionType="SCHOOL"
          userName="আব্দুস সবুর"
        />
      </I18nProvider>,
    );

    // Skip to main content link exists
    const skipLink = screen.getByText(/মূল বিষয়বস্তুতে যান/i);
    expect(skipLink).toBeInTheDocument();
    expect(skipLink).toHaveAttribute('href', '#main-content');

    // Institution and user name rendered
    expect(screen.getAllByText('মতিঝিল মডেল স্কুল')[0]).toBeInTheDocument();
    expect(screen.getAllByText('আব্দুস সবুর')[0]).toBeInTheDocument();

    // Role badge
    expect(screen.getAllByText('প্রধান শিক্ষক')[0]).toBeInTheDocument();
  });

  it('triggers mobile menu callback on hamburger button click', () => {
    const handleToggle = vi.fn();
    render(
      <I18nProvider initialLocale="bn">
        <AppHeader currentRole="TEACHER" onMobileMenuToggle={handleToggle} />
      </I18nProvider>,
    );

    const menuButton = screen.getByLabelText(/মেনু খুলুন/i);
    fireEvent.click(menuButton);
    expect(handleToggle).toHaveBeenCalledTimes(1);
  });
});

describe('AppSidebar Primitive', () => {
  it('renders role-scoped navigation links with active state indicator', () => {
    render(
      <I18nProvider initialLocale="bn">
        <AppSidebar currentRole="HEAD_TEACHER" activeHref="/attendance" />
      </I18nProvider>,
    );

    const activeLink = screen.getByRole('link', { name: /উপস্থিতি/i });
    expect(activeLink).toHaveAttribute('aria-current', 'page');
  });

  it('supports collapsed mode toggle', () => {
    const handleToggle = vi.fn();
    const { rerender } = render(
      <I18nProvider initialLocale="bn">
        <AppSidebar
          currentRole="HEAD_TEACHER"
          isCollapsed={false}
          onToggleCollapse={handleToggle}
        />
      </I18nProvider>,
    );

    const collapseButton = screen.getByLabelText(/সাইডবার সঙ্কুচিত করুন/i);
    fireEvent.click(collapseButton);
    expect(handleToggle).toHaveBeenCalled();

    rerender(
      <I18nProvider initialLocale="bn">
        <AppSidebar currentRole="HEAD_TEACHER" isCollapsed={true} onToggleCollapse={handleToggle} />
      </I18nProvider>,
    );

    expect(screen.getByLabelText(/সাইডবার প্রসারিত করুন/i)).toBeInTheDocument();
  });
});

describe('MobileNav and MobileBottomBar Primitives', () => {
  it('renders mobile slide-over drawer when open and closes on dismiss', () => {
    const handleClose = vi.fn();
    render(
      <I18nProvider initialLocale="bn">
        <MobileNav isOpen={true} onClose={handleClose} currentRole="TEACHER" />
      </I18nProvider>,
    );

    expect(screen.getByRole('dialog', { name: /মূল মেনু/i })).toBeInTheDocument();

    const closeButton = screen.getByLabelText(/মেনু বন্ধ করুন/i);
    fireEvent.click(closeButton);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('renders mobile bottom bar with quick items and triggers menu', () => {
    const handleMenuClick = vi.fn();
    render(
      <I18nProvider initialLocale="bn">
        <MobileBottomBar
          currentRole="STUDENT"
          onMenuClick={handleMenuClick}
          activeHref="/dashboard"
        />
      </I18nProvider>,
    );

    const nav = screen.getByRole('navigation', { name: /দ্রুত নেভিগেশন/i });
    expect(nav).toBeInTheDocument();

    const menuTrigger = screen.getByLabelText(/মেনু খুলুন/i);
    fireEvent.click(menuTrigger);
    expect(handleMenuClick).toHaveBeenCalledTimes(1);
  });
});

describe('PageHeader Primitive', () => {
  it('renders title, description, breadcrumbs, badge and actions', () => {
    render(
      <PageHeader
        title="দৈনিক উপস্থিতি রেকর্ড"
        description="সকল শ্রেণির উপস্থিতি যাচাই ও এন্ট্রি করুন"
        breadcrumbs={[{ label: 'হোম', href: '/' }, { label: 'উপস্থিতি' }]}
        actions={<button type="button">নতুন এন্ট্রি</button>}
      />,
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('দৈনিক উপস্থিতি রেকর্ড');
    expect(screen.getByText('সকল শ্রেণির উপস্থিতি যাচাই ও এন্ট্রি করুন')).toBeInTheDocument();
    expect(screen.getByText('হোম')).toBeInTheDocument();
    expect(screen.getByText('নতুন এন্ট্রি')).toBeInTheDocument();
  });
});

describe('AppShell Integration', () => {
  it('renders children within accessible main landmark', () => {
    render(
      <I18nProvider initialLocale="bn">
        <ToastProvider>
          <AppShell currentRole="HEAD_TEACHER">
            <div data-testid="test-content">টেস্ট কন্টেন্ট</div>
          </AppShell>
        </ToastProvider>
      </I18nProvider>,
    );

    const mainRegion = screen.getByRole('main');
    expect(mainRegion).toHaveAttribute('id', 'main-content');
    expect(screen.getByTestId('test-content')).toBeInTheDocument();
  });
});
