import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AppShell } from '@/components/layout/app-shell';
import { MobileBottomBar } from '@/components/layout/mobile-bottom-bar';
import { MobileNav } from '@/components/layout/mobile-nav';
import { SessionProvider } from '@/lib/session/session-context';
import { I18nProvider } from '@/lib/i18n/context';

describe('Responsive Layout & Touch-Friendly Interactions (OCE-103)', () => {
  describe('Mobile Navigation & Bottom Bar', () => {
    it('renders MobileBottomBar with quick actions for mobile viewports', () => {
      render(
        <I18nProvider initialLocale="bn">
          <SessionProvider initialRole="HEAD_TEACHER">
            <MobileBottomBar
              currentRole="HEAD_TEACHER"
              institutionType="SCHOOL"
              onMenuClick={() => {}}
              activeHref="/dashboard"
            />
          </SessionProvider>
        </I18nProvider>,
      );

      // Verify bottom navigation region exists with accessible navigation landmark
      const nav = screen.getByRole('navigation', { name: /দ্রুত নেভিগেশন/ });
      expect(nav).toBeInTheDocument();

      // Verify dashboard and menu buttons
      expect(screen.getByText('ড্যাশবোর্ড')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /মেনু খুলুন/ })).toBeInTheDocument();
    });

    it('opens MobileNav slide-over drawer and lists accessible links', () => {
      let isOpen = true;
      const handleClose = () => {
        isOpen = false;
      };

      const { rerender } = render(
        <I18nProvider initialLocale="bn">
          <SessionProvider initialRole="HEAD_TEACHER">
            <MobileNav
              isOpen={isOpen}
              onClose={handleClose}
              currentRole="HEAD_TEACHER"
              institutionType="SCHOOL"
              institutionName="মিরপুর আদর্শ উচ্চ বিদ্যালয়"
              activeHref="/dashboard"
            />
          </SessionProvider>
        </I18nProvider>,
      );

      // Verify mobile drawer dialog has accessible title and institution context
      expect(screen.getByText('মিরপুর আদর্শ উচ্চ বিদ্যালয়')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /মেনু বন্ধ করুন/ })).toBeInTheDocument();

      // Close button fires callback
      const closeBtn = screen.getByRole('button', { name: /মেনু বন্ধ করুন/ });
      fireEvent.click(closeBtn);
      expect(isOpen).toBe(false);

      // When closed, dialog is hidden
      rerender(
        <I18nProvider initialLocale="bn">
          <SessionProvider initialRole="HEAD_TEACHER">
            <MobileNav
              isOpen={false}
              onClose={handleClose}
              currentRole="HEAD_TEACHER"
              institutionType="SCHOOL"
              institutionName="মিরপুর আদর্শ উচ্চ বিদ্যালয়"
              activeHref="/dashboard"
            />
          </SessionProvider>
        </I18nProvider>,
      );

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('AppShell Layout & Accessibility Landmarks', () => {
    it('provides accessible skip-link and main landmark container', () => {
      render(
        <I18nProvider initialLocale="bn">
          <SessionProvider initialRole="HEAD_TEACHER">
            <AppShell currentRole="HEAD_TEACHER">
              <div data-testid="page-content">পৃষ্ঠার মূল বিষয়বস্তু</div>
            </AppShell>
          </SessionProvider>
        </I18nProvider>,
      );

      // Skip link targets #main-content
      const skipLink = screen.getByRole('link', { name: /মূল বিষয়বস্তুতে যান/ });
      expect(skipLink).toBeInTheDocument();
      expect(skipLink).toHaveAttribute('href', '#main-content');

      // Main content landmark container exists with tabIndex=-1 for programmatic focus
      const mainLandmark = screen.getByRole('main');
      expect(mainLandmark).toHaveAttribute('id', 'main-content');
      expect(mainLandmark).toHaveAttribute('tabIndex', '-1');
      expect(screen.getByTestId('page-content')).toBeInTheDocument();
    });

    it('toggles mobile menu from header button', () => {
      render(
        <I18nProvider initialLocale="bn">
          <SessionProvider initialRole="HEAD_TEACHER">
            <AppShell currentRole="HEAD_TEACHER">
              <div>পরীক্ষা বিষয়বস্তু</div>
            </AppShell>
          </SessionProvider>
        </I18nProvider>,
      );

      const menuToggleBtns = screen.getAllByRole('button', { name: /মেনু খুলুন/ });
      const headerHamburger = menuToggleBtns[0];
      expect(headerHamburger).toBeInTheDocument();
      expect(headerHamburger).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(headerHamburger);
      // After click, drawer opens
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
  });
});
