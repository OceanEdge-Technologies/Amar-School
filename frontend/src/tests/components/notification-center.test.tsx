import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { I18nProvider } from '@/lib/i18n/context';
import { SessionProvider } from '@/lib/session/session-context';
import { NotificationCenter } from '@/components/layout/notification-center';
import { notificationService } from '@/lib/api/notification-service';

function renderNotificationCenter(locale: 'bn' | 'en' = 'bn') {
  return render(
    <I18nProvider initialLocale={locale}>
      <SessionProvider initialRole="HEAD_TEACHER">
        <NotificationCenter />
      </SessionProvider>
    </I18nProvider>,
  );
}

describe('NotificationCenter Component (OCE-83)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the bell button trigger with accessible label', () => {
    renderNotificationCenter('bn');
    const trigger = screen.getByRole('button', { name: /বিজ্ঞপ্তি/i });
    expect(trigger).toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens notification center popover dialog on click', async () => {
    vi.spyOn(notificationService, 'getInAppNotifications').mockResolvedValue([
      {
        id: 'notif-1',
        title: 'টেস্ট নোটিফিকেশন',
        body: 'এটি একটি টেস্ট নোটিফিকেশন বার্তা।',
        category: 'ATTENDANCE',
        is_read: false,
        created_at: new Date().toISOString(),
      },
    ]);

    renderNotificationCenter('bn');
    const trigger = screen.getByRole('button', { name: /বিজ্ঞপ্তি/i });
    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const dialog = await screen.findByRole('dialog', { name: /নোটিফিকেশন সেন্টার/i });
    expect(dialog).toBeInTheDocument();
    expect(await screen.findByText('টেস্ট নোটিফিকেশন')).toBeInTheDocument();
  });

  it('marks all notifications as read when clicking mark all read button', async () => {
    vi.spyOn(notificationService, 'getInAppNotifications').mockResolvedValue([
      {
        id: 'notif-1',
        title: 'জরুরি বার্তা',
        body: 'পরীক্ষার সময়সূচি পরিবর্তন করা হয়েছে।',
        category: 'EXAM',
        is_read: false,
        created_at: new Date().toISOString(),
      },
    ]);
    const markAllSpy = vi
      .spyOn(notificationService, 'markAllAsRead')
      .mockResolvedValue({ updated_count: 1 });

    renderNotificationCenter('bn');
    const trigger = screen.getByRole('button', { name: /বিজ্ঞপ্তি/i });
    fireEvent.click(trigger);

    const markAllBtn = await screen.findByRole('button', { name: /সব পড়া হয়েছে/i });
    fireEvent.click(markAllBtn);

    await waitFor(() => {
      expect(markAllSpy).toHaveBeenCalled();
    });
  });

  it('closes popover dialog when Escape key is pressed', async () => {
    renderNotificationCenter('bn');
    const trigger = screen.getByRole('button', { name: /বিজ্ঞপ্তি/i });
    fireEvent.click(trigger);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('renders English localization correctly', async () => {
    renderNotificationCenter('en');
    const trigger = screen.getByRole('button', { name: /notifications/i });
    expect(trigger).toBeInTheDocument();
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog', { name: /notification center/i });
    expect(dialog).toBeInTheDocument();
  });
});
