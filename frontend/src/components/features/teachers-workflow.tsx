'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { TeacherRecord } from '@/types/features';
import { UserRole } from '@/types/roles';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { teacherImportService, teacherService } from '@/lib/api/teacher-service';
import { getApiErrorMessage } from '@/lib/api/errors';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { StatusIndicator } from '@/components/ui/status-indicator';
import { EmptyState } from '@/components/feedback/empty-state';
import {
  Search,
  UserPlus,
  Upload,
  Eye,
  BookOpen,
  Phone,
  CheckCircle2,
  Users,
  RefreshCw,
  AlertTriangle,
  Briefcase,
} from 'lucide-react';

const FACULTY_ROLES = ['HEAD_TEACHER', 'TEACHER', 'AUTHORIZED_STAFF', 'COACHING_DIRECTOR'];

function designationLabel(record: { designation: string; role: string; isBn: boolean }): string {
  if (record.designation) return record.designation;
  if (record.role === 'HEAD_TEACHER') return record.isBn ? 'প্রধান শিক্ষক' : 'Head Teacher';
  if (record.role === 'COACHING_DIRECTOR') {
    return record.isBn ? 'কোচিং পরিচালক' : 'Coaching Director';
  }
  if (record.role === 'AUTHORIZED_STAFF') {
    return record.isBn ? 'অনুমোদিত স্টাফ' : 'Authorized Staff';
  }
  return record.isBn ? 'সহকারী শিক্ষক' : 'Teacher';
}

function errorMessage(error: unknown, isBn: boolean): string {
  return getApiErrorMessage(
    error,
    isBn ? 'bn' : 'en',
    isBn ? 'অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।' : 'Request failed. Please retry.',
  );
}

export function TeachersWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole, institutionId } = useSession();

  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('ALL');

  const [selectedTeacher, setSelectedTeacher] = useState<TeacherRecord | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<
    import('@/lib/api/types').TeacherImportPreview | null
  >(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isConfirmingPhone, setIsConfirmingPhone] = useState(false);
  const [addSuccessMessage, setAddSuccessMessage] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    nameBn: '',
    nameEn: '',
    phone: '',
    role: 'TEACHER' as 'TEACHER' | 'HEAD_TEACHER',
    designation: '',
    employeeCode: '',
    subjects: '',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Head Teacher, Coaching Director and Authorized Staff manage teachers (D50).
  // Assistant Head Teacher is a designation on a HEAD_TEACHER membership (D51).
  const canManageTeachers = [
    'HEAD_TEACHER',
    'COACHING_DIRECTOR',
    'AUTHORIZED_STAFF',
    'ASSISTANT_HEAD_TEACHER',
  ].includes(currentRole);

  const fetchTeachers = useCallback(async () => {
    if (!institutionId) return;
    try {
      const response = await teacherService.getTeachers({ limit: 100 });
      const mapped: TeacherRecord[] = response.results.map((row) => ({
        id: row.profile_id ?? `mem-${row.membership_id}`,
        profileId: row.profile_id,
        membershipId: row.membership_id,
        nameBn: row.name_bn,
        nameEn: row.name_en,
        phone: row.phone_number,
        role: row.role as UserRole,
        roleTitleBn: designationLabel({ designation: row.designation, role: row.role, isBn: true }),
        roleTitleEn: designationLabel({
          designation: row.designation,
          role: row.role,
          isBn: false,
        }),
        designation: row.designation,
        employeeCode: row.employee_code,
        subjects: row.subjects.map((subject) => subject.name),
        status: row.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
        joinDate: row.joined_at ? row.joined_at.slice(0, 10) : '',
      }));
      setTeachers(mapped);
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error, isBn));
    } finally {
      setIsLoading(false);
    }
  }, [institutionId, isBn]);

  const refreshDirectory = () => {
    setIsLoading(true);
    void fetchTeachers();
  };

  useEffect(() => {
    // Defer the initial fetch outside the effect body so the directory load does
    // not trigger cascading synchronous renders.
    const timer = setTimeout(() => {
      void fetchTeachers();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchTeachers]);

  const filteredTeachers = useMemo(() => {
    return teachers.filter((t) => {
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        query === '' ||
        t.nameBn.toLowerCase().includes(query) ||
        t.nameEn.toLowerCase().includes(query) ||
        t.phone.includes(query) ||
        t.employeeCode.toLowerCase().includes(query) ||
        t.subjects.some((s) => s.toLowerCase().includes(query));

      const matchesRole =
        selectedRole === 'ALL' ||
        (selectedRole === 'ASSISTANT_HEAD_TEACHER'
          ? t.designation.toLowerCase().includes('assistant head') ||
            t.designation.includes('সহকারী প্রধান')
          : t.role === selectedRole);

      return matchesSearch && matchesRole;
    });
  }, [teachers, searchQuery, selectedRole]);

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (field === 'phone') {
      setIsConfirmingPhone(false);
    }
    if (submitError) {
      setSubmitError(null);
    }
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const resetForm = () => {
    setFormData({
      nameBn: '',
      nameEn: '',
      phone: '',
      role: 'TEACHER',
      designation: '',
      employeeCode: '',
      subjects: '',
    });
    setFormErrors({});
    setSubmitError(null);
    setIsConfirmingPhone(false);
  };

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!formData.nameBn.trim()) {
      errors.nameBn = isBn ? 'শিক্ষক/স্টাফের বাংলা নাম আবশ্যক' : 'Bangla name is required';
    }
    if (!formData.nameEn.trim()) {
      errors.nameEn = isBn ? 'শিক্ষক/স্টাফের ইংরেজি নাম আবশ্যক' : 'English name is required';
    }
    if (!formData.phone.trim() || !/^(?:\+?880|0)1[3-9]\d{8}$/.test(formData.phone.trim())) {
      errors.phone = isBn
        ? 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন'
        : 'Valid 11-digit mobile number required';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      setIsConfirmingPhone(false);
      return;
    }

    if (!isConfirmingPhone) {
      setSubmitError(null);
      setIsConfirmingPhone(true);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const profile = await teacherService.createTeacher({
        name_bn: formData.nameBn.trim(),
        name_en: formData.nameEn.trim(),
        phone_number: formData.phone.trim(),
        role: formData.role,
        employee_code: formData.employeeCode.trim(),
        designation: formData.designation.trim(),
      });

      const subjectNames = formData.subjects
        .split(',')
        .map((subject) => subject.trim())
        .filter(Boolean);

      if (subjectNames.length > 0) {
        const subjects = await teacherService.ensureSubjects(subjectNames);
        for (const subject of subjects) {
          await teacherService.assignSubject(profile.id, subject.id);
        }
      }

      setIsAddModalOpen(false);
      setAddSuccessMessage(
        isBn
          ? `${profile.name_bn} সফলভাবে শিক্ষক তালিকায় যুক্ত হয়েছেন।`
          : `${profile.name_en} added successfully to the staff directory.`,
      );
      resetForm();
      await fetchTeachers();
      setTimeout(() => setAddSuccessMessage(null), 5000);
    } catch (error) {
      setIsConfirmingPhone(false);
      setSubmitError(errorMessage(error, isBn));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {addSuccessMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{addSuccessMessage}</span>
        </div>
      )}

      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isBn
                    ? 'নাম, মোবাইল নম্বর, বিষয় বা কর্মী কোড দিয়ে খুঁজুন...'
                    : 'Search by name, phone, subject or employee code...'
                }
                className="h-10 pl-9 text-sm"
                aria-label={isBn ? 'শিক্ষক খুঁজুন' : 'Search teachers'}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-48">
                <Select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  options={[
                    { value: 'ALL', label: isBn ? 'সকল পদবি' : 'All Designations' },
                    { value: 'HEAD_TEACHER', label: isBn ? 'প্রধান শিক্ষক' : 'Head Teacher' },
                    {
                      value: 'ASSISTANT_HEAD_TEACHER',
                      label: isBn ? 'সহকারী প্রধান শিক্ষক' : 'Asst Head Teacher',
                    },
                    { value: 'TEACHER', label: isBn ? 'সহকারী শিক্ষক' : 'Teacher' },
                    { value: 'AUTHORIZED_STAFF', label: isBn ? 'অনুমোদিত স্টাফ' : 'Staff' },
                  ]}
                  aria-label={isBn ? 'পদবি ফিল্টার' : 'Filter by Role'}
                />
              </div>

              <Button
                variant="outline"
                className="h-10 gap-1.5"
                onClick={() => void fetchTeachers()}
                aria-label={isBn ? 'তালিকা রিফ্রেশ করুন' : 'Refresh directory'}
              >
                <RefreshCw className="h-4 w-4" />
              </Button>

              {canManageTeachers && (
                <Button
                  variant="outline"
                  className="h-10 gap-1.5"
                  onClick={() => {
                    setImportPreview(null);
                    setImportFile(null);
                    setIsImportOpen(true);
                  }}
                >
                  <Upload className="h-4 w-4 text-sky-600" />
                  <span>{isBn ? 'CSV আমদানি' : 'Import CSV'}</span>
                </Button>
              )}

              {canManageTeachers && (
                <Button
                  variant="primary"
                  className="h-10 gap-1.5"
                  onClick={() => setIsAddModalOpen(true)}
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{isBn ? 'নতুন শিক্ষক/স্টাফ' : 'Add Teacher'}</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              {isBn
                ? `মোট শিক্ষক ও স্টাফ: ${teachers.length} জন (প্রদর্শিত: ${filteredTeachers.length} জন)`
                : `Total Teachers & Staff: ${teachers.length} (Showing: ${filteredTeachers.length})`}
            </span>
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              {isBn ? 'সক্রিয় শিক্ষক ও স্টাফ তালিকা' : 'Live Faculty Directory'}
            </span>
          </div>
        </CardContent>
      </Card>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {loadError}
          </span>
          <Button variant="outline" size="sm" onClick={() => void fetchTeachers()}>
            {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
          </Button>
        </div>
      )}

      {isLoading && teachers.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800/50"
            />
          ))}
        </div>
      ) : filteredTeachers.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো শিক্ষক বা স্টাফ পাওয়া যায়নি' : 'No faculty found'}
          description={
            isBn
              ? 'আপনার অনুসন্ধান বা ফিল্টারের সাথে মেলে এমন কোনো রেকর্ড নেই।'
              : 'No records match your search or filter criteria.'
          }
          icon={<Users className="h-6 w-6" />}
          actionLabel={isBn ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
          onAction={() => {
            setSearchQuery('');
            setSelectedRole('ALL');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredTeachers.map((teacher) => (
            <Card
              key={teacher.id}
              className="border-slate-200 bg-white shadow-xs transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {(teacher.nameBn || teacher.nameEn).charAt(0)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {isBn ? teacher.nameBn || teacher.nameEn : teacher.nameEn || teacher.nameBn}
                      </h3>
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {isBn ? teacher.roleTitleBn : teacher.roleTitleEn}
                      </p>
                    </div>
                  </div>
                  <StatusIndicator
                    status={teacher.status === 'ACTIVE' ? 'active' : 'inactive'}
                    label={
                      teacher.status === 'ACTIVE'
                        ? isBn
                          ? 'কর্মরত'
                          : 'Active'
                        : isBn
                          ? 'নিষ্ক্রিয়'
                          : 'Inactive'
                    }
                  />
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="font-mono">{teacher.phone}</span>
                  </div>

                  <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                    <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="line-clamp-1">
                      {teacher.subjects.length > 0
                        ? teacher.subjects.join(', ')
                        : isBn
                          ? 'কোনো বিষয় বরাদ্দ নেই'
                          : 'No subject assigned'}
                    </span>
                  </div>

                  <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                    <Briefcase className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="line-clamp-1 font-mono">
                      {teacher.employeeCode || (isBn ? 'কর্মী কোড নেই' : 'No employee code')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400">
                    {isBn ? 'যোগদান:' : 'Joined:'} {teacher.joinDate || '—'}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 text-xs"
                    onClick={() => setSelectedTeacher(teacher)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{isBn ? 'প্রোফাইল' : 'Profile'}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Drawer open={!!selectedTeacher} onOpenChange={(open) => !open && setSelectedTeacher(null)}>
        <DrawerContent onClose={() => setSelectedTeacher(null)}>
          <DrawerHeader>
            <DrawerTitle>
              {selectedTeacher
                ? isBn
                  ? `${selectedTeacher.nameBn || selectedTeacher.nameEn}-এর প্রোফাইল`
                  : `${selectedTeacher.nameEn || selectedTeacher.nameBn} Faculty Profile`
                : ''}
            </DrawerTitle>
            <DrawerDescription>
              {isBn ? 'শিক্ষক ও স্টাফ বিস্তারিত তথ্যাবলি' : 'Teacher profile and specialisations'}
            </DrawerDescription>
          </DrawerHeader>

          {selectedTeacher && (
            <div className="space-y-6 pt-2">
              <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-xl font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {(selectedTeacher.nameBn || selectedTeacher.nameEn).charAt(0)}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isBn
                      ? selectedTeacher.nameBn || selectedTeacher.nameEn
                      : selectedTeacher.nameEn || selectedTeacher.nameBn}
                  </h3>
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {isBn ? selectedTeacher.roleTitleBn : selectedTeacher.roleTitleEn}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">{selectedTeacher.phone}</p>
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="font-semibold text-slate-500 dark:text-slate-400">
                    {isBn ? 'কর্মী কোড' : 'Employee Code'}
                  </dt>
                  <dd className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                    {selectedTeacher.employeeCode || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-500 dark:text-slate-400">
                    {isBn ? 'সিস্টেম ভূমিকা' : 'System Role'}
                  </dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {selectedTeacher.role}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-500 dark:text-slate-400">
                    {isBn ? 'যোগদান' : 'Joined'}
                  </dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {selectedTeacher.joinDate || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-500 dark:text-slate-400">
                    {isBn ? 'অবস্থা' : 'Status'}
                  </dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {selectedTeacher.status === 'ACTIVE'
                      ? isBn
                        ? 'কর্মরত'
                        : 'Active'
                      : isBn
                        ? 'নিষ্ক্রিয়'
                        : 'Inactive'}
                  </dd>
                </div>
              </dl>

              <div>
                <h4 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  {isBn ? 'পাঠদানের বিষয়সমূহ (Subjects Taught)' : 'Subjects Taught'}
                </h4>
                {selectedTeacher.subjects.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {selectedTeacher.subjects.map((subject) => (
                      <Badge key={subject} variant="outline" className="text-xs">
                        {subject}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isBn ? 'কোনো বিষয় বরাদ্দ নেই।' : 'No subject assigned.'}
                  </p>
                )}
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>

      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent onClose={() => setIsAddModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন শিক্ষক যুক্ত করুন' : 'Add New Teacher'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'শিক্ষকের প্রাথমিক তথ্য ও পাঠদানের বিষয় বরাদ্দ করুন। শ্রেণি বরাদ্দ OCE-57-এ যুক্ত হবে।'
                : 'Enter teacher details and subject specialisations. Class assignment arrives with OCE-57.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddTeacher} className="space-y-4 pt-2">
            {submitError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="add-teacher-name-bn"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'শিক্ষকের নাম (বাংলায়) *' : 'Teacher Name (Bangla) *'}
                </label>
                <Input
                  id="add-teacher-name-bn"
                  value={formData.nameBn}
                  onChange={(e) => handleInputChange('nameBn', e.target.value)}
                  placeholder="যেমন: ড. কামাল হোসেন"
                  error={formErrors.nameBn}
                />
              </div>

              <div>
                <label
                  htmlFor="add-teacher-name-en"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'শিক্ষকের নাম (ইংরেজিতে) *' : 'Teacher Name (English) *'}
                </label>
                <Input
                  id="add-teacher-name-en"
                  value={formData.nameEn}
                  onChange={(e) => handleInputChange('nameEn', e.target.value)}
                  placeholder="e.g. Dr. Kamal Hossain"
                  error={formErrors.nameEn}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="add-teacher-phone"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'মোবাইল নম্বর *' : 'Mobile Phone *'}
                </label>
                <Input
                  id="add-teacher-phone"
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => handleInputChange('phone', e.target.value)}
                  placeholder="017XXXXXXXX"
                  error={formErrors.phone}
                />
              </div>

              <div>
                <label
                  htmlFor="add-teacher-role"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'সিস্টেম ভূমিকা *' : 'System Role *'}
                </label>
                <Select
                  id="add-teacher-role"
                  value={formData.role}
                  onChange={(e) => handleInputChange('role', e.target.value)}
                  options={[
                    { value: 'TEACHER', label: isBn ? 'শিক্ষক' : 'Teacher' },
                    { value: 'HEAD_TEACHER', label: isBn ? 'প্রধান শিক্ষক' : 'Head Teacher' },
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="add-teacher-designation"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'পদবি' : 'Designation'}
                </label>
                <Input
                  id="add-teacher-designation"
                  value={formData.designation}
                  onChange={(e) => handleInputChange('designation', e.target.value)}
                  placeholder={isBn ? 'যেমন: সহকারী প্রধান শিক্ষক' : 'e.g. Assistant Head Teacher'}
                />
              </div>

              <div>
                <label
                  htmlFor="add-teacher-employee-code"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'কর্মী কোড' : 'Employee Code'}
                </label>
                <Input
                  id="add-teacher-employee-code"
                  value={formData.employeeCode}
                  onChange={(e) => handleInputChange('employeeCode', e.target.value)}
                  placeholder="EMP-011"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="add-teacher-subjects"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'পাঠদানের বিষয়সমূহ (কমা দিয়ে আলাদা করুন)' : 'Subjects (Comma separated)'}
              </label>
              <Input
                id="add-teacher-subjects"
                value={formData.subjects}
                onChange={(e) => handleInputChange('subjects', e.target.value)}
                placeholder={isBn ? 'যেমন: জীববিজ্ঞান, উচ্চতর গণিত' : 'e.g. Biology, Higher Math'}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'নতুন বিষয়ের নাম লিখলে তা প্রতিষ্ঠানের বিষয় তালিকায় যুক্ত হবে।'
                  : 'New subject names are added to the institution subject catalogue.'}
              </p>
            </div>

            {isConfirmingPhone && (
              <div
                role="alert"
                className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <p className="font-semibold">
                  {isBn
                    ? `আপনি কি নিশ্চিত "${formData.phone.trim()}" মোবাইল নম্বরটি সঠিক?`
                    : `Are you sure mobile number "${formData.phone.trim()}" is correct?`}
                </p>
                <p className="mt-1">
                  {isBn
                    ? 'নতুন অ্যাকাউন্টের জন্য নম্বরটি অনন্য (unique) হতে হবে। নিশ্চিত থাকলে নিচের বাটনে ক্লিক করুন।'
                    : 'Each teacher account requires a unique mobile number. Click confirm below to create the account.'}
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              {isConfirmingPhone ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsConfirmingPhone(false)}
                  disabled={isSubmitting}
                >
                  {isBn ? 'নম্বর পরিবর্তন করুন' : 'Edit Number'}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddModalOpen(false)}
                  disabled={isSubmitting}
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </Button>
              )}
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                {isSubmitting
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isConfirmingPhone
                    ? isBn
                      ? 'হ্যাঁ, অ্যাকাউন্ট তৈরি করুন'
                      : 'Yes, Confirm & Create'
                    : isBn
                      ? 'তালিকাভুক্ত করুন'
                      : 'Confirm & Add Faculty'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isBn ? 'শিক্ষক CSV আমদানি' : 'Teacher CSV Import'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'কলাম: name_bn, name_en, phone_number, role, employee_code, designation'
                : 'Columns: name_bn, name_en, phone_number, role, employee_code, designation'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              type="file"
              accept=".csv,text/csv"
              aria-label={isBn ? 'CSV ফাইল' : 'CSV file'}
              onChange={(event) => {
                setImportFile(event.target.files?.[0] ?? null);
                setImportPreview(null);
              }}
            />
            {importPreview && (
              <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
                <p className="font-semibold">
                  {isBn
                    ? `মোট ${importPreview.total} • বৈধ ${importPreview.valid} • ত্রুটি ${importPreview.invalid}`
                    : `Total ${importPreview.total} • Valid ${importPreview.valid} • Invalid ${importPreview.invalid}`}
                </p>
                {importPreview.errors.length > 0 && (
                  <ul className="mt-2 space-y-1 text-rose-700">
                    {importPreview.errors.slice(0, 10).map((error) => (
                      <li key={`${error.row}-${error.phone_number}`}>
                        Row {error.row} ({error.phone_number || '—'}): {error.errors.join('; ')}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsImportOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant="outline"
                disabled={!importFile || isImporting}
                onClick={async () => {
                  if (!importFile) return;
                  setIsImporting(true);
                  try {
                    setImportPreview(await teacherImportService.preview(importFile));
                  } finally {
                    setIsImporting(false);
                  }
                }}
              >
                {isBn ? 'যাচাই করুন' : 'Validate'}
              </Button>
              <Button
                variant="primary"
                disabled={!importFile || isImporting || (importPreview?.invalid ?? 1) > 0}
                onClick={async () => {
                  if (!importFile) return;
                  setIsImporting(true);
                  try {
                    const result = await teacherImportService.commit(importFile);
                    setIsImportOpen(false);
                    setImportPreview(null);
                    setImportFile(null);
                    setAddSuccessMessage(
                      isBn
                        ? `${result.created} জন শিক্ষক সফলভাবে আমদানি হয়েছে।`
                        : `${result.created} teachers imported successfully.`,
                    );
                    await fetchTeachers();
                  } finally {
                    setIsImporting(false);
                  }
                }}
              >
                {isBn ? 'আমদানি সম্পন্ন করুন' : 'Commit import'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
