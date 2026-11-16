'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n/context';
import { Button } from './button';
import { Input } from './input';
import { Select } from './select';
import { Checkbox } from './checkbox';
import { RadioGroup } from './radio';
import { Badge, type RoleThemeKey } from './badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from './card';
import { Alert } from './alert';
import { Tooltip } from './tooltip';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from './dropdown-menu';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './tabs';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from './dialog';
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
  DrawerClose,
} from './drawer';
import {
  TableContainer,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from './table';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  toBengaliNumeral,
} from './pagination';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from './breadcrumb';
import { StatusIndicator } from './status-indicator';
import { useToast } from './toast';
import { ROLE_THEME_TOKENS } from '@/lib/tokens';
import {
  Users,
  Search,
  Filter,
  MoreVertical,
  CheckCircle2,
  Calendar,
  Download,
  AlertTriangle,
  GraduationCap,
  Sparkles,
} from 'lucide-react';

export function ComponentShowcase() {
  const { locale, setLocale, dict } = useI18n();
  const { addToast } = useToast();

  const isBn = locale === 'bn';

  // State for form demo
  const [selectedRole, setSelectedRole] = React.useState<RoleThemeKey>('HEAD_TEACHER');
  const [studentName, setStudentName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [classGrade, setClassGrade] = React.useState('10');
  const [attendanceStatus, setAttendanceStatus] = React.useState('present');
  const [sendSmsNotification, setSendSmsNotification] = React.useState(true);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  // Student mock records
  const mockStudents = [
    {
      id: 'STU-2026-001',
      roll: 1,
      nameBn: 'আব্দুর রহমান',
      nameEn: 'Abdur Rahman',
      classBn: 'দশম শ্রেণি (বিজ্ঞান)',
      classEn: 'Class 10 (Science)',
      status: 'active' as const,
      attendance: 'present' as const,
      feeStatus: 'paid' as const,
    },
    {
      id: 'STU-2026-002',
      roll: 2,
      nameBn: 'ফাতেমা আক্তার',
      nameEn: 'Fatema Akter',
      classBn: 'দশম শ্রেণি (বিজ্ঞান)',
      classEn: 'Class 10 (Science)',
      status: 'active' as const,
      attendance: 'present' as const,
      feeStatus: 'paid' as const,
    },
    {
      id: 'STU-2026-003',
      roll: 3,
      nameBn: 'তানভীর হাসান',
      nameEn: 'Tanvir Hasan',
      classBn: 'দশম শ্রেণি (ব্যবসায় শিক্ষা)',
      classEn: 'Class 10 (Commerce)',
      status: 'pending' as const,
      attendance: 'late' as const,
      feeStatus: 'pending' as const,
    },
    {
      id: 'STU-2026-004',
      roll: 4,
      nameBn: 'নুসরাত জাহান',
      nameEn: 'Nusrat Jahan',
      classBn: 'দশম শ্রেণি (মানবিক)',
      classEn: 'Class 10 (Humanities)',
      status: 'inactive' as const,
      attendance: 'absent' as const,
      feeStatus: 'overdue' as const,
    },
  ];

  const roleTheme = ROLE_THEME_TOKENS[selectedRole];

  return (
    <div className="space-y-12">
      {/* Top Banner & Control Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {isBn ? 'অমর স্কুল কোর কম্পোনেন্ট লাইব্রেরি' : 'Amar School Core Component Library'}
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isBn
              ? 'WCAG 2.2 AA অ্যাক্সেসিবিলিটি, পূর্ণ কিবোর্ড ও টাচ সাপোর্টেড প্রোডাকশন কম্পোনেন্ট'
              : 'WCAG 2.2 AA accessible, full keyboard & touch supported production components'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Language Toggle */}
          <div className="flex rounded-lg border border-slate-300 p-0.5 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setLocale('bn')}
              className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                isBn
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              বাংলা (BN)
            </button>
            <button
              type="button"
              onClick={() => setLocale('en')}
              className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                !isBn
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              English (EN)
            </button>
          </div>

          {/* Role Theme Selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">
              {isBn ? 'রোল থিম:' : 'Role Theme:'}
            </span>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as RoleThemeKey)}
              aria-label={isBn ? 'রোল নির্বাচন করুন' : 'Select role'}
              className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {(Object.keys(ROLE_THEME_TOKENS) as RoleThemeKey[]).map((r) => (
                <option key={r} value={r}>
                  {isBn ? ROLE_THEME_TOKENS[r].nameBn : ROLE_THEME_TOKENS[r].name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Role Context Notification */}
      <div
        className="rounded-lg border p-4 transition-colors"
        style={{
          borderColor: roleTheme.border,
          backgroundColor: roleTheme.bg,
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Badge roleTheme={selectedRole} size="lg">
              {isBn ? roleTheme.nameBn : roleTheme.name}
            </Badge>
            <span className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
              {roleTheme.institutionType === 'SCHOOL'
                ? isBn
                  ? 'প্রাতিষ্ঠানিক স্কুল'
                  : 'Formal School'
                : roleTheme.institutionType === 'COACHING_CENTER'
                  ? isBn
                    ? 'কোচিং সেন্টার'
                    : 'Coaching Center'
                  : isBn
                    ? 'উভয় প্রতিষ্ঠান'
                    : 'Both Institutions'}
            </span>
          </div>
          <p className="hidden text-xs text-slate-600 md:block">{roleTheme.description}</p>
        </div>
      </div>

      {/* Breadcrumb Sample */}
      <div>
        <h3 className="mb-2 text-sm font-semibold tracking-wider text-slate-500 uppercase">
          {isBn ? '১. ব্রেডক্রাম্ব ও নেভিগেশন প্রমিতি' : '1. Breadcrumb & Navigation Primitives'}
        </h3>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#home">{dict.navigation.dashboard}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#academic">{dict.navigation.academic}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>
                {isBn ? 'দশম শ্রেণি (ক শাখা)' : 'Class 10 (Section A)'}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      {/* Section 2: Buttons & States */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold tracking-wider text-slate-500 uppercase">
          {isBn ? '২. বাটন এবং অ্যাকশন স্টেট' : '2. Button Variants & States'}
        </h3>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">
            {isBn ? 'সংরক্ষণ করুন (Primary)' : 'Save Changes (Primary)'}
          </Button>
          <Button variant="secondary">{isBn ? 'বাতিল (Secondary)' : 'Cancel (Secondary)'}</Button>
          <Button variant="outline">
            {isBn ? 'এক্সপোর্ট CSV (Outline)' : 'Export CSV (Outline)'}
          </Button>
          <Button variant="destructive">
            {isBn ? 'মুছে ফেলুন (Destructive)' : 'Delete Record (Destructive)'}
          </Button>
          <Button variant="ghost">{isBn ? 'ঘূর্ণন (Ghost)' : 'Ghost Button'}</Button>
          <Button variant="link">{isBn ? 'বিস্তারিত দেখুন (Link)' : 'View Details (Link)'}</Button>
          <Button isLoading>{isBn ? 'সংরক্ষণ করা হচ্ছে' : 'Saving...'}</Button>
          <Button disabled>{isBn ? 'অক্ষম বাটন (Disabled)' : 'Disabled State'}</Button>
        </div>
      </div>

      {/* Section 3: Forms, Inputs, Selects, Radios, Checkboxes */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold tracking-wider text-slate-500 uppercase">
          {isBn
            ? '৩. ফর্ম ইনপুট, সিলেক্ট, রেডিও এবং চেকবক্স'
            : '3. Form Inputs, Selects, Radios & Checkboxes'}
        </h3>
        <Card>
          <CardHeader>
            <CardTitle>{isBn ? 'শিক্ষার্থী দ্রুত তথ্য ফর্ম' : 'Quick Student Form'}</CardTitle>
            <CardDescription>
              {isBn
                ? 'বৈধকরণ, এরর স্টেট এবং পূর্ণ অ্যাক্সেসিবিলিটি সহ ইনপুট কন্ট্রোল'
                : 'Input controls with live validation, error states and full accessibility'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {/* Name Input */}
              <Input
                label={isBn ? 'শিক্ষার্থীর পূর্ণ নাম' : 'Full Name of Student'}
                required
                placeholder={isBn ? 'উদা: মো: সাব্বির আহমেদ' : 'e.g. Md. Sabbir Ahmed'}
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                helperText={isBn ? 'অনুমোদিত জন্মনিবন্ধন অনুযায়ী নাম' : 'Name as per birth certificate'}
                leftIcon={<Users className="h-4 w-4" />}
              />

              {/* Phone Input with validation check */}
              <Input
                label={isBn ? 'অভিভাবকের মোবাইল নম্বর' : 'Guardian Mobile Number'}
                required
                placeholder="01XXXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                error={
                  phone && !/^01[3-9]\d{8}$/.test(phone)
                    ? isBn
                      ? 'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন'
                      : 'Provide a valid 11-digit Bangladeshi mobile number'
                    : undefined
                }
                isSuccess={phone.length === 11 && /^01[3-9]\d{8}$/.test(phone)}
                successMessage={isBn ? 'মোবাইল নম্বর যাচাই সম্পন্ন' : 'Mobile number verified'}
              />

              {/* Select Grade */}
              <Select
                label={isBn ? 'শ্রেণি / ব্যাচ' : 'Class / Coaching Batch'}
                required
                value={classGrade}
                onChange={(e) => setClassGrade(e.target.value)}
                options={[
                  { value: '6', label: isBn ? 'ষষ্ঠ শ্রেণি (Class 6)' : 'Class 6' },
                  { value: '7', label: isBn ? 'সপ্তম শ্রেণি (Class 7)' : 'Class 7' },
                  { value: '8', label: isBn ? 'অষ্টম শ্রেণি (Class 8)' : 'Class 8' },
                  { value: '9', label: isBn ? 'নবম শ্রেণি (Class 9)' : 'Class 9' },
                  { value: '10', label: isBn ? 'দশম শ্রেণি (Class 10)' : 'Class 10' },
                  {
                    value: 'hsc-physics',
                    label: isBn ? 'এইচএসসি পদার্থবিজ্ঞান ব্যাচ' : 'HSC Physics Batch',
                  },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Radio Group for Attendance */}
              <RadioGroup
                name="attendanceDemo"
                label={isBn ? 'দৈনিক উপস্থিতি স্ট্যাটাস' : 'Daily Attendance Status'}
                value={attendanceStatus}
                onChange={setAttendanceStatus}
                orientation="horizontal"
                options={[
                  {
                    value: 'present',
                    label: isBn ? 'উপস্থিত (Present)' : 'Present',
                    description: isBn ? 'সময়মত শ্রেণিকক্ষে উপস্থিত' : 'On-time arrival',
                  },
                  {
                    value: 'late',
                    label: isBn ? 'বিলম্বিত (Late)' : 'Late',
                    description: isBn ? '১৫ মিনিটের বেশি বিলম্ব' : 'Late by >15 mins',
                  },
                  {
                    value: 'absent',
                    label: isBn ? 'অনুপস্থিত (Absent)' : 'Absent',
                    description: isBn ? 'পূর্বানুমতি ছাড়া অনুপস্থিত' : 'Unauthorized absence',
                  },
                ]}
              />

              {/* Checkboxes */}
              <div className="space-y-2">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  {isBn ? 'যোগাযোগ ও নোটিফিকেশন' : 'Communication & Notifications'}
                </span>
                <Checkbox
                  label={isBn ? 'অভিভাবককে এসএমএস পাঠান' : 'Send SMS to Guardian'}
                  description={
                    isBn
                      ? 'অনুপস্থিতি বা দেরির ক্ষেত্রে স্বয়ংক্রিয় এসএমএস ডেলিভারি'
                      : 'Automated SMS delivery for absence or tardiness'
                  }
                  checked={sendSmsNotification}
                  onChange={(e) => setSendSmsNotification(e.target.checked)}
                />
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button
              variant="outline"
              onClick={() => {
                setStudentName('');
                setPhone('');
              }}
            >
              {isBn ? 'রিসেট' : 'Reset'}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                addToast({
                  title: isBn ? 'সফলভাবে সংরক্ষিত!' : 'Successfully Saved!',
                  description: isBn
                    ? 'শিক্ষার্থীর উপস্থিতি রেকর্ড ডাটাবেজে হালনাগাদ করা হয়েছে।'
                    : 'Student attendance record has been updated.',
                  variant: 'success',
                });
              }}
            >
              {isBn ? 'রেকর্ড সংরক্ষণ করুন' : 'Save Record'}
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* Section 4: Alerts & Status Indicators */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold tracking-wider text-slate-500 uppercase">
          {isBn ? '৪. অ্যালার্ট ও স্ট্যাটাস সূচক' : '4. Alerts & Status Indicators'}
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Alert
            variant="info"
            title={isBn ? 'একাডেমিক ক্যালেন্ডার নোটিশ' : 'Academic Calendar Notice'}
          >
            {isBn
              ? 'আসন্ন রমজান উপলক্ষে আগামী সপ্তাহ থেকে বিদ্যালয়ের ক্লাস সময়সূচি সকাল ৮:০০ থেকে দুপুর ১২:৩০ পর্যন্ত নির্ধারণ করা হয়েছে।'
              : 'School hours will be adjusted from 8:00 AM to 12:30 PM starting next week in observance of Ramadan.'}
          </Alert>

          <Alert
            variant="warning"
            title={isBn ? 'ফি বকেয়া সংক্রান্ত সতর্কবার্তা' : 'Fee Pending Warning'}
          >
            {isBn
              ? 'দশম শ্রেণির ১৫ জন শিক্ষার্থীর চলতি মাসের ফি এখনো পরিশোধিত হয়নি। স্বয়ংক্রিয় রিমাইন্ডার পাঠানোর জন্য প্রস্তুত।'
              : '15 students in Class 10 have overdue fees for this month. Ready for automated reminder dispatch.'}
          </Alert>
        </div>

        {/* Status Indicators list */}
        <div className="dark:bg-slate-850 flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800">
          <StatusIndicator status="active" label={isBn ? 'সক্রিয় শিক্ষার্থী' : 'Active Student'} />
          <StatusIndicator
            status="pending"
            label={isBn ? 'ভর্তি প্রক্রিয়াধীন' : 'Admission Pending'}
          />
          <StatusIndicator status="inactive" label={isBn ? 'স্থানান্তরিত (TC)' : 'Transferred'} />
          <StatusIndicator status="danger" label={isBn ? 'বকেয়া ফি' : 'Overdue Fee'} />
          <StatusIndicator status="success" label={isBn ? 'ফি পরিশোধিত' : 'Fee Paid'} />
        </div>
      </div>

      {/* Section 5: Responsive Data Table with Pagination & Action Menus */}
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold tracking-wider text-slate-500 uppercase">
              {isBn ? '৫. রেস্পন্সিভ ডাটা টেবিল ও পেজিনেশন' : '5. Responsive Data Table & Pagination'}
            </h3>
            <p className="text-xs text-slate-500">
              {isBn
                ? 'মোবাইলে হরিজন্টাল স্ক্রল প্রতিরোধ এবং সম্পূর্ণ টাচ-ফ্রেন্ডলি অ্যাকশন বাটন'
                : 'Mobile horizontal overflow protection and touch-friendly action controls'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip content={isBn ? 'নতুন শিক্ষার্থী যুক্ত করুন' : 'Add new student'} position="top">
              <Button variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
                <Users className="mr-1.5 h-4 w-4" />
                {isBn ? 'নতুন ভর্তি' : 'New Admission'}
              </Button>
            </Tooltip>
            <Tooltip content={isBn ? 'CSV ফাইল ডাউনলোড করুন' : 'Download CSV file'} position="top">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  addToast({
                    title: isBn ? 'ডাউনলোড শুরু হয়েছে' : 'Download Started',
                    description: isBn
                      ? 'শিক্ষার্থীদের তালিকা CSV ফরম্যাটে তৈরি হচ্ছে।'
                      : 'Student list is generating in CSV format.',
                    variant: 'info',
                  });
                }}
              >
                <Download className="mr-1.5 h-4 w-4" />
                {isBn ? 'এক্সপোর্ট' : 'Export'}
              </Button>
            </Tooltip>
          </div>
        </div>

        <TableContainer>
          <Table zebra>
            <TableHeader>
              <TableRow>
                <TableHead>{isBn ? 'রোল' : 'Roll'}</TableHead>
                <TableHead>{isBn ? 'শিক্ষার্থীর নাম' : 'Student Name'}</TableHead>
                <TableHead>{isBn ? 'শ্রেণি / বিভাগ' : 'Class / Section'}</TableHead>
                <TableHead>{isBn ? 'উপস্থিতি' : 'Attendance'}</TableHead>
                <TableHead>{isBn ? 'ফি অবস্থা' : 'Fee Status'}</TableHead>
                <TableHead className="text-right">{isBn ? 'পদক্ষেপ' : 'Actions'}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mockStudents.map((stu) => (
                <TableRow key={stu.id}>
                  <TableCell className="font-mono font-medium">
                    {isBn ? toBengaliNumeral(stu.roll) : stu.roll}
                  </TableCell>
                  <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                    <div>{isBn ? stu.nameBn : stu.nameEn}</div>
                    <div className="font-mono text-xs text-slate-500">{stu.id}</div>
                  </TableCell>
                  <TableCell>{isBn ? stu.classBn : stu.classEn}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        stu.attendance === 'present'
                          ? 'success'
                          : stu.attendance === 'late'
                            ? 'warning'
                            : 'destructive'
                      }
                      dot
                    >
                      {stu.attendance === 'present'
                        ? isBn
                          ? 'উপস্থিত'
                          : 'Present'
                        : stu.attendance === 'late'
                          ? isBn
                            ? 'বিলম্বিত'
                            : 'Late'
                          : isBn
                            ? 'অনুপস্থিত'
                            : 'Absent'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <StatusIndicator
                      status={
                        stu.feeStatus === 'paid'
                          ? 'success'
                          : stu.feeStatus === 'pending'
                            ? 'pending'
                            : 'danger'
                      }
                      label={
                        stu.feeStatus === 'paid'
                          ? isBn
                            ? 'পরিশোধিত'
                            : 'Paid'
                          : stu.feeStatus === 'pending'
                            ? isBn
                              ? 'বিচারাধীন'
                              : 'Pending'
                            : isBn
                              ? 'বকেয়া'
                              : 'Overdue'
                      }
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={isBn ? 'পদক্ষেপ মেনু' : 'Actions menu'}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="right">
                        <DropdownMenuLabel>
                          {isBn ? 'শিক্ষার্থী ব্যবস্থাপনা' : 'Manage Student'}
                        </DropdownMenuLabel>
                        <DropdownMenuItem
                          onClick={() => {
                            setDrawerOpen(true);
                          }}
                        >
                          {isBn ? 'প্রোফাইল দেখুন (Drawer)' : 'View Profile (Drawer)'}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            addToast({
                              title: isBn ? 'উপস্থিতি নিশ্চিত' : 'Attendance Confirmed',
                              description: `${isBn ? stu.nameBn : stu.nameEn} এর উপস্থিতি রেকর্ড সংরক্ষণ করা হয়েছে।`,
                              variant: 'success',
                            });
                          }}
                        >
                          {isBn ? 'উপস্থিতি চিহ্নিত করুন' : 'Mark Attendance'}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          destructive
                          onClick={() => {
                            addToast({
                              title: isBn ? 'অনুরোধ গৃহীত হয়েছে' : 'Request Received',
                              description: `${isBn ? stu.nameBn : stu.nameEn} এর ভর্তি বাতিল প্রক্রিয়াকরণ শুরু হয়েছে।`,
                              variant: 'destructive',
                            });
                          }}
                        >
                          {isBn ? 'ভর্তি বাতিল করুন' : 'Cancel Admission'}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Pagination Bar */}
        <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {isBn
              ? `মোট ৪ জন শিক্ষার্থীর মধ্যে ${toBengaliNumeral(1)}-${toBengaliNumeral(4)} দেখানো হচ্ছে`
              : 'Showing 1-4 of 4 total students'}
          </p>
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  locale={locale}
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                />
              </PaginationItem>
              <PaginationItem>
                <PaginationLink isActive={currentPage === 1} onClick={() => setCurrentPage(1)}>
                  {isBn ? toBengaliNumeral(1) : '1'}
                </PaginationLink>
              </PaginationItem>
              <PaginationItem>
                <PaginationLink isActive={currentPage === 2} onClick={() => setCurrentPage(2)}>
                  {isBn ? toBengaliNumeral(2) : '2'}
                </PaginationLink>
              </PaginationItem>
              <PaginationItem>
                <PaginationNext
                  locale={locale}
                  disabled={currentPage === 2}
                  onClick={() => setCurrentPage((p) => Math.min(2, p + 1))}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      </div>

      {/* Section 6: Tabs, Dialog & Drawer Overlays */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold tracking-wider text-slate-500 uppercase">
          {isBn ? '৬. ট্যাব, ডায়ালগ ও ড্রয়ার ওভারলে' : '6. Tabs, Dialog & Drawer Overlays'}
        </h3>

        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">{isBn ? 'সারসংক্ষেপ (Overview)' : 'Overview'}</TabsTrigger>
            <TabsTrigger value="attendance">
              {isBn ? 'উপস্থিতি লগ (Attendance)' : 'Attendance Log'}
            </TabsTrigger>
            <TabsTrigger value="exams">
              {isBn ? 'পরীক্ষা ও ফলাফল (Exams)' : 'Exams & Grades'}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <Card>
              <CardHeader>
                <CardTitle>{isBn ? 'বিদ্যালয়ের সার্বিক অবস্থা' : 'Institutional Overview'}</CardTitle>
                <CardDescription>
                  {isBn
                    ? 'চলতি শিক্ষাবর্ষের সক্রিয় শিক্ষার্থী, শিক্ষক ও ক্লাসের অবস্থা'
                    : 'Current academic year statistics across students, teachers and classes'}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                  <div className="text-xs text-slate-500">
                    {isBn ? 'মোট শিক্ষার্থী' : 'Total Students'}
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? toBengaliNumeral(1250) : '1,250'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                  <div className="text-xs text-slate-500">
                    {isBn ? 'গড় উপস্থিতি হার' : 'Avg. Attendance Rate'}
                  </div>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                    {isBn ? `${toBengaliNumeral(94.8)}%` : '94.8%'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                  <div className="text-xs text-slate-500">
                    {isBn ? 'সক্রিয় শিক্ষক' : 'Active Teachers'}
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? toBengaliNumeral(48) : '48'}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="attendance">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {isBn
                    ? 'বায়োমেট্রিক ও ম্যানুয়াল উভয় পদ্ধতির দৈনিক উপস্থিতি রেকর্ড এবং এসএমএস অ্যালার্ট লগ।'
                    : 'Daily attendance logs with dual manual/biometric entry support and SMS notifications.'}
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="exams">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {isBn
                    ? 'সাময়িক ও বার্ষিক পরীক্ষার নম্বর ফর্দ, গ্রেড শিট এবং মেধা তালিকা।'
                    : 'Exam marksheets, grade cards, and academic ranking distributions.'}
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Interactive Modal Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'নতুন শিক্ষার্থী ভর্তি কনফার্মেশন' : 'Confirm New Student Admission'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'এই তথ্য ডাটাবেজে যুক্ত হওয়ার পর শিক্ষার্থীকে স্বয়ংক্রিয়ভাবে ক্লাস রোলে অন্তর্ভুক্ত করা হবে।'
                : 'Confirming will register the student into the active academic year roster.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-4">
            <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">
              <span className="font-semibold">{isBn ? 'নিরাপত্তা নোট:' : 'Security Note:'}</span>{' '}
              {isBn
                ? 'শিক্ষার্থীর তথ্য শুধুমাত্র সংশ্লিষ্ট শিক্ষা প্রতিষ্ঠানের অনুমোদিত স্টাফ ও প্রধান শিক্ষক দেখতে পারবেন।'
                : 'Data is strictly isolated to authorized personnel of this institution.'}
            </div>
          </div>
          <DialogFooter>
            <DialogClose>
              <Button variant="outline">{isBn ? 'বাতিল' : 'Cancel'}</Button>
            </DialogClose>
            <Button
              variant="primary"
              onClick={() => {
                setDialogOpen(false);
                addToast({
                  title: isBn ? 'ভর্তি সফল!' : 'Admission Confirmed!',
                  description: isBn
                    ? 'নতুন শিক্ষার্থীর ভর্তি রোল সফলভাবে বরাদ্দ করা হয়েছে।'
                    : 'New student enrollment completed successfully.',
                  variant: 'success',
                });
              }}
            >
              {isBn ? 'ভর্তি নিশ্চিত করুন' : 'Confirm Admission'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Interactive Slide-over Drawer */}
      <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DrawerContent side="right">
          <DrawerHeader>
            <DrawerTitle>{isBn ? 'শিক্ষার্থী পূর্ণাঙ্গ প্রোফাইল' : 'Full Student Profile'}</DrawerTitle>
            <DrawerDescription>
              {isBn
                ? 'একাডেমিক হিস্টোরি, অভিভাবক তথ্য এবং উপস্থিতির বিস্তারিত বিবরণ'
                : 'Academic history, guardian details, and attendance breakdown'}
            </DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 py-4 text-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                AR
              </span>
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                  {isBn ? 'আব্দুর রহমান' : 'Abdur Rahman'}
                </h4>
                <p className="font-mono text-xs text-slate-500">ID: STU-2026-001</p>
              </div>
            </div>
            <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">{isBn ? 'শ্রেণি:' : 'Class:'}</span>
                <span className="font-medium">{isBn ? 'দশম শ্রেণি (ক শাখা)' : 'Class 10 (A)'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">
                  {isBn ? 'অভিভাবকের ফোন:' : 'Guardian Phone:'}
                </span>
                <span className="font-mono font-medium">01712345678</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">
                  {isBn ? 'উপস্থিতির হার:' : 'Attendance Rate:'}
                </span>
                <span className="font-medium text-emerald-600">96.5%</span>
              </div>
            </div>
          </div>
          <DrawerFooter>
            <DrawerClose>
              <Button variant="outline">{isBn ? 'বন্ধ করুন' : 'Close'}</Button>
            </DrawerClose>
            <Button
              variant="primary"
              onClick={() => {
                setDrawerOpen(false);
                addToast({
                  title: isBn ? 'রিপোর্ট জেনারেট সম্পন্ন' : 'Report Generated',
                  description: isBn
                    ? 'শিক্ষার্থীর উপস্থিতি রিপোর্ট প্রস্তুত।'
                    : 'Student attendance report is ready.',
                  variant: 'info',
                });
              }}
            >
              {isBn ? 'রিপোর্ট কার্ড' : 'Report Card'}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
