import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { I18nProvider } from '@/lib/i18n/context';
import { SessionProvider } from '@/lib/session/session-context';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { LandingPage } from '@/components/landing/landing-page';
import { authService } from '@/lib/api/auth-service';
import { ApiError } from '@/lib/api/errors';

describe('Landing Page, Navbar Auth CTA & EPS Payment Assets', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows Get Started in Navbar and Hero when user is unauthenticated', async () => {
    vi.spyOn(authService, 'getMe').mockRejectedValue(
      new ApiError({ message: 'Unauthorized', status: 401, code: 'UNAUTHORIZED' }),
    );
    vi.spyOn(authService, 'silentRefreshToken').mockResolvedValue(null);

    render(
      <I18nProvider initialLocale="en">
        <SessionProvider autoRestoreSession={true}>
          <Navbar />
          <LandingPage />
          <Footer />
        </SessionProvider>
      </I18nProvider>,
    );

    await waitFor(() => {
      const header = screen.getByRole('banner');
      const getStartedLink = within(header).getByRole('link', { name: /Get Started/i });
      expect(getStartedLink).toHaveAttribute('href', '/register');
    });

    expect(screen.queryByRole('link', { name: /Go to Dashboard/i })).not.toBeInTheDocument();
  });

  it('shows Go to Dashboard in Navbar and Hero when user is logged in', () => {
    render(
      <I18nProvider initialLocale="en">
        <SessionProvider initialRole="HEAD_TEACHER">
          <Navbar />
          <LandingPage />
          <Footer />
        </SessionProvider>
      </I18nProvider>,
    );

    const header = screen.getByRole('banner');
    const headerDashboardLink = within(header).getByRole('link', { name: /Go to Dashboard/i });
    expect(headerDashboardLink).toHaveAttribute('href', '/dashboard');

    const dashboardLinks = screen.getAllByRole('link', { name: /Go to Dashboard/i });
    expect(dashboardLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of dashboardLinks) {
      expect(link).toHaveAttribute('href', '/dashboard');
    }

    expect(within(header).queryByRole('link', { name: /Get Started/i })).not.toBeInTheDocument();
  });

  it('switches role preview tabs interactively and renders Bangla copy by default', () => {
    render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <Navbar />
          <LandingPage />
          <Footer />
        </SessionProvider>
      </I18nProvider>,
    );

    expect(screen.getAllByText(/ড্যাশবোর্ডে যান/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('মিরপুর আদর্শ উচ্চ বিদ্যালয়')).toBeInTheDocument();

    const coachingTab = screen.getByRole('tab', { name: 'কোচিং পরিচালক' });
    fireEvent.click(coachingTab);
    expect(screen.getByText('অগ্রণী সায়েন্স কোচিং')).toBeInTheDocument();
  });

  it('renders all EPS payment gateway images in LandingPage and Footer', () => {
    render(
      <I18nProvider initialLocale="en">
        <SessionProvider initialRole="HEAD_TEACHER">
          <Navbar />
          <LandingPage />
          <Footer />
        </SessionProvider>
      </I18nProvider>,
    );

    const images = screen.getAllByRole('img');
    const srcs = images.map((img) => img.getAttribute('src'));

    expect(srcs).toContain('/images/eps/checkout-pay-with-eps.png');
    expect(srcs).toContain('/images/eps/footer-desktop-light.png');
    expect(srcs).toContain('/images/eps/footer-desktop-dark.png');
    expect(srcs).toContain('/images/eps/footer-mobile-light.png');
    expect(srcs).toContain('/images/eps/footer-mobile-dark.png');
  });

  it('passes axe-core accessibility checks with zero violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <Navbar />
          <main>
            <LandingPage />
          </main>
          <Footer />
        </SessionProvider>
      </I18nProvider>,
    );

    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});
