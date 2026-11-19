import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import axe from 'axe-core';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup } from '@/components/ui/radio';
import { Alert } from '@/components/ui/alert';
import { StatusIndicator } from '@/components/ui/status-indicator';
import {
  TableContainer,
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
} from '@/components/ui/pagination';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from '@/components/ui/breadcrumb';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { EmptyState } from '@/components/feedback/empty-state';
import { Badge } from '@/components/ui/badge';
import { TokenShowcase } from '@/components/ui/token-showcase';
import { ComponentShowcase } from '@/components/ui/component-showcase';
import { AppShell } from '@/components/layout/app-shell';
import { ShellShowcase } from '@/components/layout/shell-showcase';
import { DataDenseShowcase } from '@/components/patterns/data-dense-showcase';
import { DataTable } from '@/components/patterns/data-table';
import { DatePicker, DateRangePicker } from '@/components/patterns/date';
import {
  RetryPanel,
  ConfirmationDialog,
  InlineError,
  SuccessFeedback,
  UnauthorizedState,
} from '@/components/feedback';
import { RouteShell, RoleNavigationShowcase } from '@/components/layout';
import { SessionProvider } from '@/lib/session/session-context';
import {
  MetricCard,
  AttendanceChart,
  PendingApprovals,
  ActivityFeed,
  QuickActions,
  ScheduleTable,
  DashboardView,
  DashboardShowcase,
} from '@/components/dashboard';
import {
  HEAD_TEACHER_METRICS,
  SCHOOL_ATTENDANCE_BREAKDOWN,
  HEAD_TEACHER_PENDING_APPROVALS,
  SAMPLE_RECENT_ACTIVITIES,
  HEAD_TEACHER_QUICK_ACTIONS,
  TEACHER_TODAY_SCHEDULE,
} from '@/fixtures/sample-dashboard';
import {
  LoginForm,
  OTPVerification,
  RegistrationForm,
  RegistrationPending,
  AuthShowcase,
} from '@/components/auth';
import {
  FeaturesShowcase,
  StudentsWorkflow,
  AttendanceWorkflow,
  TeachersWorkflow,
  ClassesWorkflow,
  BatchesWorkflow,
  AcademicWorkflow,
  LeavesWorkflow,
  TimetableWorkflow,
  FeedbackWorkflow,
  ExamsWorkflow,
  NotesWorkflow,
  DocumentsWorkflow,
  ReportsWorkflow,
  SettingsWorkflow,
} from '@/components/features';
import { I18nProvider } from '@/lib/i18n/context';
import { ToastProvider } from '@/components/ui/toast';

vi.mock('@/lib/api/teacher-service', () => ({
  teacherService: {
    getTeachers: vi.fn().mockResolvedValue({
      count: 1,
      results: [
        {
          membership_id: 1,
          profile_id: 'teacher-profile-1',
          user_id: 11,
          name_bn: 'মাওলানা রফিকুল ইসলাম',
          name_en: 'Maulana Rafiqul Islam',
          phone_number: '+8801711100001',
          role: 'HEAD_TEACHER',
          designation: 'Assistant Head Teacher',
          employee_code: 'EMP-000',
          status: 'ACTIVE',
          joined_at: '2018-01-01T00:00:00Z',
          subjects: [{ id: 'subject-1', name: 'ইসলাম ও নৈতিক শিক্ষা', code: 'ISL' }],
        },
      ],
    }),
    createTeacher: vi.fn(),
    getTeacher: vi.fn(),
    updateTeacher: vi.fn(),
    deactivateTeacher: vi.fn(),
    reactivateTeacher: vi.fn(),
    getTeacherSubjects: vi.fn(),
    assignSubject: vi.fn(),
    unassignSubject: vi.fn(),
    getSubjects: vi.fn().mockResolvedValue({ count: 0, results: [] }),
    createSubject: vi.fn(),
    updateSubject: vi.fn(),
    deactivateSubject: vi.fn(),
    ensureSubjects: vi.fn().mockResolvedValue([]),
  },
}));

describe('Accessibility (WCAG 2.2 AA Compliance via axe-core)', () => {
  it('Button primitive has no accessibility violations', async () => {
    const { container } = render(<Button>সংরক্ষণ করুন</Button>);
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Card primitive has no accessibility violations', async () => {
    const { container } = render(
      <Card>
        <CardHeader>
          <CardTitle>নোটিশ বোর্ড</CardTitle>
        </CardHeader>
        <CardContent>
          <p>সকল শিক্ষার্থীদের উপস্থিতি নিশ্চিত করতে হবে।</p>
        </CardContent>
      </Card>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Input with accessible label has no accessibility violations', async () => {
    const { container } = render(
      <Input
        label="মোবাইল নম্বর"
        id="phone"
        placeholder="০১XXXXXXXXX"
        helperText="১১ ডিজিটের মোবাইল নম্বর"
      />,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Select primitive has no accessibility violations', async () => {
    const { container } = render(
      <Select
        label="শ্রেণি"
        options={[
          { value: '6', label: 'ষষ্ঠ শ্রেণি' },
          { value: '7', label: 'সপ্তম শ্রেণি' },
        ]}
      />,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Checkbox primitive has no accessibility violations', async () => {
    const { container } = render(
      <Checkbox label="এসএমএস নোটিফিকেশন" description="দৈনিক উপস্থিতির বার্তা অভিভাবককে পাঠান" />,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('RadioGroup primitive has no accessibility violations', async () => {
    const { container } = render(
      <RadioGroup
        name="attendanceA11y"
        label="উপস্থিতি"
        options={[
          { value: 'p', label: 'উপস্থিত' },
          { value: 'a', label: 'অনুপস্থিত' },
        ]}
      />,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Alert primitive has no accessibility violations', async () => {
    const { container } = render(
      <Alert variant="info" title="তথ্য">
        রমজান উপলক্ষে ক্লাস সকাল ৮টায় শুরু হবে।
      </Alert>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('StatusIndicator primitive has no accessibility violations', async () => {
    const { container } = render(<StatusIndicator status="active" label="সক্রিয় শিক্ষার্থী" />);
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Table primitive has no accessibility violations', async () => {
    const { container } = render(
      <TableContainer>
        <Table zebra>
          <TableHeader>
            <TableRow>
              <TableHead>রোল</TableHead>
              <TableHead>নাম</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>০১</TableCell>
              <TableCell>আব্দুল্লাহ</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Pagination primitive has no accessibility violations', async () => {
    const { container } = render(
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious locale="bn" />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink isActive>১</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationNext locale="bn" />
          </PaginationItem>
        </PaginationContent>
      </Pagination>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Breadcrumb primitive has no accessibility violations', async () => {
    const { container } = render(
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">হোম</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbPage>শিক্ষার্থী তালিকা</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Tabs primitive has no accessibility violations', async () => {
    const { container } = render(
      <Tabs defaultValue="classes">
        <TabsList>
          <TabsTrigger value="classes">শ্রেণি তালিকা</TabsTrigger>
          <TabsTrigger value="batches">কোচিং ব্যাচ</TabsTrigger>
        </TabsList>
        <TabsContent value="classes">
          <p>শ্রেণি তথ্য</p>
        </TabsContent>
        <TabsContent value="batches">
          <p>ব্যাচ তথ্য</p>
        </TabsContent>
      </Tabs>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('EmptyState primitive has no accessibility violations', async () => {
    const { container } = render(
      <EmptyState
        title="কোনো শিক্ষার্থী পাওয়া যায়নি"
        description="নতুন শিক্ষার্থী যোগ করতে নিচের বাটনে চাপ দিন।"
        actionLabel="শিক্ষার্থী যোগ করুন"
        onAction={() => {}}
      />,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Badge primitive has no accessibility violations', async () => {
    const { container } = render(<Badge variant="success">সক্রিয়</Badge>);
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('TokenShowcase component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <TokenShowcase />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('ComponentShowcase component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <ToastProvider>
          <ComponentShowcase />
        </ToastProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('AppShell component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <ToastProvider>
          <AppShell currentRole="HEAD_TEACHER">
            <p>ড্যাশবোর্ড তথ্য</p>
          </AppShell>
        </ToastProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('ShellShowcase component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <ToastProvider>
          <ShellShowcase />
        </ToastProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('DataTable component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <DataTable
          data={[
            { id: '1', roll: 1, name: 'সাদিয়া' },
            { id: '2', roll: 2, name: 'মাহিন' },
          ]}
          columns={[
            { id: 'roll', header: 'রোল', accessorKey: 'roll', sortable: true },
            { id: 'name', header: 'নাম', accessorKey: 'name', sortable: true },
          ]}
          keyExtractor={(item) => item.id}
          enableSelection
        />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('DataDenseShowcase component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <ToastProvider>
          <DataDenseShowcase />
        </ToastProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('DatePicker and DateRangePicker have no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <div>
          <DatePicker label="তারিখ" value="2026-02-21" />
          <DateRangePicker
            label="সময়কাল"
            value={{ startDate: '2026-01-01', endDate: '2026-01-10' }}
          />
        </div>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('UI state feedback components have no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <div>
          <InlineError message="ত্রুটি বার্তা" details="বিস্তারিত বিবরণ" />
          <RetryPanel title="লোড ব্যর্থ" onRetry={() => {}} />
          <SuccessFeedback title="সম্পন্ন" description="অপারেশন সফল" />
        </div>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('LoginForm component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <LoginForm />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('OTPVerification component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <OTPVerification phone="01711000001" />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('RegistrationForm component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <RegistrationForm />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('RegistrationPending component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <RegistrationPending />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('AuthShowcase component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <AuthShowcase />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('UnauthorizedState component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider>
          <UnauthorizedState currentRole="TEACHER" institutionType="SCHOOL" />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('RouteShell component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider>
          <RouteShell
            title="ড্যাশবোর্ড ওভারভিউ"
            description="প্রতিষ্ঠানের সামগ্রিক সারসংক্ষেপ"
            breadcrumbs={[{ label: 'হোম', href: '/' }, { label: 'ড্যাশবোর্ড' }]}
          />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('RoleNavigationShowcase component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider>
          <RoleNavigationShowcase />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('MetricCard component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <MetricCard metric={HEAD_TEACHER_METRICS[0]} />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('AttendanceChart component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <AttendanceChart items={SCHOOL_ATTENDANCE_BREAKDOWN} headingLevel="h2" />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('PendingApprovals component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <PendingApprovals initialItems={HEAD_TEACHER_PENDING_APPROVALS} headingLevel="h2" />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('ActivityFeed component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <ActivityFeed activities={SAMPLE_RECENT_ACTIVITIES.HEAD_TEACHER} headingLevel="h2" />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('QuickActions component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <QuickActions actions={HEAD_TEACHER_QUICK_ACTIONS} headingLevel="h2" />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('ScheduleTable component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <ScheduleTable periods={TEACHER_TODAY_SCHEDULE} headingLevel="h2" />
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('DashboardView component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <DashboardView headingLevel="h2" />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('DashboardShowcase component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <DashboardShowcase />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('StudentsWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <StudentsWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('AttendanceWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <AttendanceWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('FeaturesShowcase component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <FeaturesShowcase />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('TeachersWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <TeachersWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('ClassesWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <ClassesWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('BatchesWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="COACHING_DIRECTOR">
          <BatchesWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('AcademicWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <AcademicWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('LeavesWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <LeavesWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('ExamsWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <ExamsWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('FeedbackWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <FeedbackWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('TimetableWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <TimetableWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('NotesWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="TEACHER">
          <NotesWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('DocumentsWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <DocumentsWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('ReportsWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <ReportsWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('SettingsWorkflow component has no accessibility violations', async () => {
    const { container } = render(
      <I18nProvider initialLocale="bn">
        <SessionProvider initialRole="HEAD_TEACHER">
          <SettingsWorkflow />
        </SessionProvider>
      </I18nProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});
