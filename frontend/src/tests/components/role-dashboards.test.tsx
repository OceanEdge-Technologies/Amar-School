vi.mock('@/lib/api/timetable-service', () => ({
  timetableService: {
    getAssignments: vi.fn().mockResolvedValue({
      count: 1,
      results: [
        {
          id: 'tt-1',
          academic_year_id: 'year-1',
          academic_year_name: '2026',
          class_id: 'class-1',
          class_name: '১০ম শ্রেণি',
          subject_id: 'subject-1',
          subject_name: 'গণিত (বীজগণিত)',
          teacher_membership_id: 1,
          teacher_name: 'শিক্ষক',
          period: 'period-1',
          period_name: '১ম পিরিয়ড',
          period_number: 1,
          start_time: '08:00:00',
          end_time: '08:45:00',
          weekday: 0,
          effective_from: null,
          effective_to: null,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
    }),
    createAssignment: vi.fn(),
    updateAssignment: vi.fn(),
    deleteAssignment: vi.fn(),
  },
}));

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { I18nProvider } from '@/lib/i18n/context';
import { SessionProvider, useSession } from '@/lib/session/session-context';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import { HeadTeacherView } from '@/components/dashboard/views/head-teacher-view';
import { CoachingDirectorView } from '@/components/dashboard/views/coaching-director-view';
import { AssistantHeadTeacherView } from '@/components/dashboard/views/assistant-head-teacher-view';
import { TeacherView } from '@/components/dashboard/views/teacher-view';
import { AuthorizedStaffView } from '@/components/dashboard/views/authorized-staff-view';
import { StudentView } from '@/components/dashboard/views/student-view';
import { MetricCard } from '@/components/dashboard/metric-card';
import { AttendanceChart } from '@/components/dashboard/attendance-chart';
import { PendingApprovals } from '@/components/dashboard/pending-approvals';
import { DashboardShowcase } from '@/components/dashboard/dashboard-showcase';
import { UserRole } from '@/types/roles';
import {
  HEAD_TEACHER_METRICS,
  COACHING_DIRECTOR_METRICS,
  TEACHER_METRICS,
  STUDENT_METRICS,
  SCHOOL_ATTENDANCE_BREAKDOWN,
  HEAD_TEACHER_PENDING_APPROVALS,
} from '@/fixtures/sample-dashboard';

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

describe('Role-Specific Dashboards & Overview Screens (OCE-101 / M6.5)', () => {
  describe('MetricCard Component', () => {
    it('renders title, value, unit, and subtext in Bangla', () => {
      renderWithProviders(<MetricCard metric={HEAD_TEACHER_METRICS[0]} />, { locale: 'bn' });

      expect(screen.getByText('আজকের শিক্ষার্থী উপস্থিতি')).toBeInTheDocument();
      expect(screen.getByText('৯৩.৪%')).toBeInTheDocument();
      expect(screen.getByText('উপস্থিতি হার')).toBeInTheDocument();
      expect(screen.getByText('৭৮২ / ৮৪০ শিক্ষার্থী উপস্থিত')).toBeInTheDocument();
    });

    it('renders title, value, unit, and subtext in English', () => {
      renderWithProviders(<MetricCard metric={HEAD_TEACHER_METRICS[0]} />, {
        locale: 'en',
      });

      expect(screen.getByText("Today's Student Attendance")).toBeInTheDocument();
      expect(screen.getByText('৯৩.৪%')).toBeInTheDocument();
      expect(screen.getByText('Attendance Rate')).toBeInTheDocument();
      expect(screen.getByText('782 / 840 Students Present')).toBeInTheDocument();
    });

    it('renders skeleton in loading state with aria-busy', () => {
      renderWithProviders(<MetricCard metric={HEAD_TEACHER_METRICS[0]} loading={true} />, {
        locale: 'bn',
      });

      const busyCard = screen.getByLabelText('তথ্য লোড হচ্ছে...');
      expect(busyCard).toHaveAttribute('aria-busy', 'true');
    });
  });

  describe('AttendanceChart Component', () => {
    it('renders all class rows and screen-reader accessible table', () => {
      renderWithProviders(<AttendanceChart items={SCHOOL_ATTENDANCE_BREAKDOWN} />);

      expect(screen.getAllByText('৬ষ্ঠ শ্রেণি').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('১০ম শ্রেণি').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('৯৫%')).toBeInTheDocument();

      // Screen-reader table check
      const table = screen.getByRole('table', { hidden: true });
      expect(table).toBeInTheDocument();
      expect(within(table).getByText('শ্রেণি / ব্যাচ')).toBeInTheDocument();
    });
  });

  describe('PendingApprovals Component', () => {
    it('allows approving an item and updates its status', () => {
      renderWithProviders(<PendingApprovals initialItems={HEAD_TEACHER_PENDING_APPROVALS} />);

      expect(screen.getByText(/মোঃ জহিরুল হক/)).toBeInTheDocument();

      // Find approve button for Zahirul Huq
      const approveBtn = screen.getByRole('button', {
        name: /অনুমোদন করুন মোঃ জহিরুল হক/i,
      });
      fireEvent.click(approveBtn);

      // Verify status changes to Approved
      expect(screen.getByText('অনুমোদিত')).toBeInTheDocument();
    });

    it('allows rejecting an item and updates its status', () => {
      renderWithProviders(<PendingApprovals initialItems={HEAD_TEACHER_PENDING_APPROVALS} />);

      const rejectBtn = screen.getByRole('button', {
        name: /বাতিল করুন মোঃ জহিরুল হক/i,
      });
      fireEvent.click(rejectBtn);

      expect(screen.getByText('বাতিলকৃত')).toBeInTheDocument();
    });
  });

  describe('Role-Specific Views (D01-D04 Compliance)', () => {
    it('HEAD_TEACHER view displays school attendance, teacher attendance, pending approvals, and quick actions', () => {
      renderWithProviders(<HeadTeacherView />, { initialRole: 'HEAD_TEACHER' });

      expect(screen.getByText('আজকের শিক্ষার্থী উপস্থিতি')).toBeInTheDocument();
      expect(screen.getByText('শিক্ষক ও স্টাফ উপস্থিতি')).toBeInTheDocument();
      expect(screen.getByText('অনুমোদন অপেক্ষমাণ')).toBeInTheDocument();
      expect(screen.getByText('সক্রিয় শ্রেণি ও শাখা')).toBeInTheDocument();
      expect(screen.getAllByText('শ্রেণিভিত্তিক উপস্থিতি বিশ্লেষণ').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('উপস্থিতি পর্যালোচনা')).toBeInTheDocument();
    });

    it('COACHING_DIRECTOR view displays active coaching batches and attendance without school academic structure', () => {
      renderWithProviders(<CoachingDirectorView />, { initialRole: 'COACHING_DIRECTOR' });

      expect(screen.getByText('সক্রিয় ব্যাচ সংখ্যা')).toBeInTheDocument();
      expect(screen.getByText('মোট নিবন্ধিত শিক্ষার্থী')).toBeInTheDocument();
      expect(screen.getByText('আজ কোনো ব্যাচ নির্ধারিত নেই।')).toBeInTheDocument();
      expect(screen.getByText('ব্যাচ হাজিরা গ্রহণ')).toBeInTheDocument();

      // Should not contain school-specific classes or certificates
      expect(screen.queryByText('৬ষ্ঠ শ্রেণি')).not.toBeInTheDocument();
      expect(screen.queryByText('সংরক্ষিত শিক্ষার্থী নথিপত্র')).not.toBeInTheDocument();
    });

    it('ASSISTANT_HEAD_TEACHER view displays school-wide academic oversight and attendance monitoring', () => {
      renderWithProviders(<AssistantHeadTeacherView />, { initialRole: 'ASSISTANT_HEAD_TEACHER' });

      expect(screen.getByText('সার্বিক স্কুল উপস্থিতি')).toBeInTheDocument();
      expect(screen.getByText('চলমান শ্রেণি পাঠদান')).toBeInTheDocument();
      expect(screen.getByText('উপস্থিত শিক্ষক সংখ্যা')).toBeInTheDocument();
      expect(screen.getByText('শ্রেণি হাজিরা তদারকি')).toBeInTheDocument();
    });

    it('TEACHER view displays assigned classes, teaching schedule, and pending student leaves', async () => {
      renderWithProviders(<TeacherView />, { initialRole: 'TEACHER' });

      expect(screen.getByText('আমার দায়িত্বপ্রাপ্ত শ্রেণি')).toBeInTheDocument();
      expect(screen.getByText('আজকের ক্লাসের সময়সূচি')).toBeInTheDocument();
      expect((await screen.findAllByText('গণিত (বীজগণিত)')).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByRole('link', { name: /হাজিরা নিন: ১০ম শ্রেণি/ })).toHaveAttribute(
        'href',
        expect.stringContaining('/attendance?class_id=class-1'),
      );
      expect(screen.getByText('শ্রেণি হাজিরা নিন')).toBeInTheDocument();
      expect(screen.getByText('ক্লাস নোট আপলোড')).toBeInTheDocument();
    });

    it('AUTHORIZED_STAFF view displays registration verification and restricted student document notice', () => {
      renderWithProviders(<AuthorizedStaffView />, { initialRole: 'AUTHORIZED_STAFF' });

      expect(screen.getByText('অপেক্ষমাণ নিবন্ধন আবেদন')).toBeInTheDocument();
      expect(screen.getByText('সংরক্ষিত শিক্ষার্থী নথিপত্র')).toBeInTheDocument();
      expect(screen.getByText('অনুমোদিত স্টাফ দায়িত্ব পরিধি (D04)')).toBeInTheDocument();
      expect(screen.getByText('নথিপত্র আপলোড')).toBeInTheDocument();
    });

    it('STUDENT view displays personal attendance, routine, exam grades, and study notes', () => {
      renderWithProviders(<StudentView />, { initialRole: 'STUDENT' });

      expect(screen.getByText('আমার উপস্থিতি হার')).toBeInTheDocument();
      expect(screen.getByText('আজকের ক্লাস রুটিন')).toBeInTheDocument();
      expect(screen.getByText('সাম্প্রতিক পরীক্ষার ফলাফল')).toBeInTheDocument();
      expect(screen.getByText('এখনো কোনো ফলাফল প্রকাশিত হয়নি।')).toBeInTheDocument();
      expect(screen.getByText('ক্লাস নোট ও লেকচার শিট')).toBeInTheDocument();
      expect(screen.getByText('ছুটির আবেদন করুন')).toBeInTheDocument();
    });
  });

  describe('DashboardView Container & Presentation States', () => {
    it('renders the appropriate role view dynamically based on SessionContext or forcedRole', () => {
      const { rerender } = renderWithProviders(<DashboardView />, { initialRole: 'HEAD_TEACHER' });
      expect(screen.getByText('আজকের শিক্ষার্থী উপস্থিতি')).toBeInTheDocument();

      rerender(
        <I18nProvider initialLocale="bn">
          <SessionProvider initialRole="STUDENT">
            <DashboardView forcedRole="STUDENT" />
          </SessionProvider>
        </I18nProvider>,
      );
      expect(screen.getByText('আমার উপস্থিতি হার')).toBeInTheDocument();
    });

    it('renders loading skeleton with aria-busy when status is loading', () => {
      renderWithProviders(<DashboardView status="loading" />);

      const loadingContainer = screen.getByLabelText('ড্যাশবোর্ড তথ্য লোড হচ্ছে...');
      expect(loadingContainer).toHaveAttribute('aria-busy', 'true');
    });

    it('renders empty state when status is empty', () => {
      renderWithProviders(<DashboardView status="empty" />);

      expect(screen.getByText('কোনো তথ্য নেই')).toBeInTheDocument();
      expect(
        screen.getByText('এই মুহূর্তে প্রদর্শনের জন্য কোনো ড্যাশবোর্ড তথ্য পাওয়া যায়নি।'),
      ).toBeInTheDocument();
    });

    it('renders error retry panel when status is error and handles retry click', () => {
      const onRetry = vi.fn();
      renderWithProviders(<DashboardView status="error" onRetry={onRetry} />);

      expect(screen.getByText('ড্যাশবোর্ড তথ্য লোড করা যায়নি')).toBeInTheDocument();
      const retryBtn = screen.getByRole('button', { name: /পুনরায় চেষ্টা করুন/i });
      fireEvent.click(retryBtn);
      expect(onRetry).toHaveBeenCalledTimes(1);
    });
  });

  describe('DashboardShowcase Simulator', () => {
    it('allows toggling between roles and UI presentation states', () => {
      renderWithProviders(<DashboardShowcase />, { initialRole: 'HEAD_TEACHER' });

      expect(
        screen.getByRole('heading', {
          name: /রোল-ভিত্তিক ড্যাশবোর্ড ওভারভিউ/i,
        }),
      ).toBeInTheDocument();

      // Click Coaching Director role button
      const cdBtn = screen.getByRole('button', { name: /^কোচিং পরিচালক$/i });
      fireEvent.click(cdBtn);
      expect(screen.getByText('সক্রিয় ব্যাচ সংখ্যা')).toBeInTheDocument();

      // Click Student role button
      const stuBtn = screen.getByRole('button', { name: /^শিক্ষার্থী$/i });
      fireEvent.click(stuBtn);
      expect(screen.getByText('আমার উপস্থিতি হার')).toBeInTheDocument();

      // Click Empty state button
      const emptyBtn = screen.getByRole('button', { name: /খালি অবস্থা/i });
      fireEvent.click(emptyBtn);
      expect(screen.getByText('কোনো তথ্য নেই')).toBeInTheDocument();
    });
  });
});
