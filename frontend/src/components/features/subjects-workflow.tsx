'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import { classSubjectService } from '@/lib/api/class-subject-service';
import { teacherService } from '@/lib/api/teacher-service';
import { timetableService } from '@/lib/api/timetable-service';
import { getApiErrorMessage, isApiError } from '@/lib/api/errors';
import {
  AcademicClassRecord,
  ClassSubjectRecord,
  ClassSubjectTimetableEntry,
  SubjectRecord,
  TeacherDirectoryRecord,
  TimetableAssignmentRecord,
} from '@/lib/api/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  UserPlus,
  X,
} from 'lucide-react';

const MANAGE_ROLES = ['HEAD_TEACHER', 'COACHING_DIRECTOR', 'AUTHORIZED_STAFF'];
const WEEKDAY_LABELS: Record<number, { bn: string; en: string }> = {
  0: { bn: 'সোম', en: 'Mon' },
  1: { bn: 'মঙ্গল', en: 'Tue' },
  2: { bn: 'বুধ', en: 'Wed' },
  3: { bn: 'বৃহঃ', en: 'Thu' },
  4: { bn: 'শুক্র', en: 'Fri' },
  5: { bn: 'শনি', en: 'Sat' },
  6: { bn: 'রবি', en: 'Sun' },
};

type BlockedState = {
  message: string;
  entries: ClassSubjectTimetableEntry[];
} | null;

export function SubjectsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();
  const canManage = MANAGE_ROLES.includes(currentRole);

  const [classSubjects, setClassSubjects] = useState<ClassSubjectRecord[]>([]);
  const [classes, setClasses] = useState<AcademicClassRecord[]>([]);
  const [catalogue, setCatalogue] = useState<SubjectRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherDirectoryRecord[]>([]);
  const [assignments, setAssignments] = useState<TimetableAssignmentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'existing' | 'new'>('existing');
  const [createForm, setCreateForm] = useState({
    classId: '',
    subjectId: '',
    name: '',
    code: '',
  });
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [teacherTarget, setTeacherTarget] = useState<ClassSubjectRecord | null>(null);
  const [teacherSelection, setTeacherSelection] = useState<string[]>([]);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherError, setTeacherError] = useState<string | null>(null);

  const [blocked, setBlocked] = useState<BlockedState>(null);

  const showSuccess = useCallback((message: string) => {
    setSuccessMessage(message);
    setActionError(null);
    window.setTimeout(() => setSuccessMessage(null), 5000);
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [links, classData, catalogueData, teacherData, timetableData] = await Promise.all([
        classSubjectService.list({ limit: 100 }),
        academicService.getClasses({ is_active: true }),
        teacherService.getSubjects({ is_active: true }),
        teacherService.getTeachers({ limit: 200 }),
        timetableService.getAssignments({ limit: 100 }),
      ]);
      setClassSubjects(links.results);
      setClasses(classData);
      setCatalogue(catalogueData.results);
      setTeachers(
        teacherData.results.filter(
          (teacher) => teacher.role === 'TEACHER' || teacher.role === 'HEAD_TEACHER',
        ),
      );
      setAssignments(timetableData.results);
    } catch (err) {
      setLoadError(
        isBn
          ? `শ্রেণিভিত্তিক বিষয় লোড করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not load class subjects: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setIsLoading(false);
    }
  }, [isBn]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
  }, [loadData]);

  const availableSubjects = useMemo(() => {
    const linked = new Set(
      classSubjects
        .filter((link) => link.class_id === createForm.classId && link.is_active)
        .map((link) => link.subject_id),
    );
    return catalogue.filter((subject) => subject.is_active && !linked.has(subject.id));
  }, [catalogue, classSubjects, createForm.classId]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return classSubjects.filter((link) => {
      if (classFilter && link.class_id !== classFilter) return false;
      if (!showInactive && !link.is_active) return false;
      if (!query) return true;
      return (
        link.subject_name.toLowerCase().includes(query) ||
        link.subject_code.toLowerCase().includes(query) ||
        link.class_name.toLowerCase().includes(query)
      );
    });
  }, [classSubjects, classFilter, search, showInactive]);

  const grouped = useMemo(() => {
    const map = new Map<string, { className: string; items: ClassSubjectRecord[] }>();
    for (const link of filtered) {
      const existing = map.get(link.class_id);
      if (existing) existing.items.push(link);
      else map.set(link.class_id, { className: link.class_name, items: [link] });
    }
    return Array.from(map.entries()).sort((a, b) => a[1].className.localeCompare(b[1].className));
  }, [filtered]);

  const teacherName = (teacher: TeacherDirectoryRecord) =>
    isBn
      ? teacher.name_bn || teacher.name_en || teacher.phone_number
      : teacher.name_en || teacher.name_bn || teacher.phone_number;

  const scheduleSummary = (link: ClassSubjectRecord, membershipId: number) => {
    const rows = assignments
      .filter(
        (row) =>
          row.class_id === link.class_id &&
          row.subject_id === link.subject_id &&
          row.teacher_membership_id === membershipId,
      )
      .sort((a, b) => a.weekday - b.weekday || (a.period_number ?? 0) - (b.period_number ?? 0));
    if (rows.length === 0) return isBn ? 'রুটিন নেই' : 'No timetable slot';
    return rows
      .map((row) => {
        const day = WEEKDAY_LABELS[row.weekday];
        return `${day ? (isBn ? day.bn : day.en) : row.weekday} ${row.start_time.slice(0, 5)}`;
      })
      .join(', ');
  };

  const openCreate = () => {
    setCreateMode('existing');
    setCreateForm({
      classId: classFilter || classes[0]?.id || '',
      subjectId: '',
      name: '',
      code: '',
    });
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!createForm.classId) {
      setCreateError(
        isBn
          ? 'প্রথমে শ্রেণি নির্বাচন করুন। শ্রেণি ছাড়া বিষয় তৈরি বা যুক্ত করা যায় না।'
          : 'Select a class first. A subject cannot be created or linked without a class.',
      );
      return;
    }
    if (createMode === 'existing' && !createForm.subjectId) {
      setCreateError(isBn ? 'একটি বিষয় নির্বাচন করুন।' : 'Select a subject.');
      return;
    }
    if (createMode === 'new' && !createForm.name.trim()) {
      setCreateError(isBn ? 'বিষয়ের নাম দিন।' : 'Enter the subject name.');
      return;
    }
    setIsSaving(true);
    setCreateError(null);
    try {
      await classSubjectService.create(
        createMode === 'existing'
          ? { class_id: createForm.classId, subject_id: createForm.subjectId }
          : {
              class_id: createForm.classId,
              name: createForm.name.trim(),
              code: createForm.code.trim(),
            },
      );
      setIsCreateOpen(false);
      await loadData();
      showSuccess(isBn ? 'শ্রেণির সাথে বিষয়টি সংযুক্ত হয়েছে।' : 'Subject linked to the class.');
    } catch (err) {
      setCreateError(
        isBn
          ? `সংযুক্ত করা যায়নি: ${getApiErrorMessage(err, 'bn', 'অজানা ত্রুটি')}`
          : `Could not link the subject: ${getApiErrorMessage(err, 'en', 'Unknown error')}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const parseBlocked = (err: unknown): BlockedState => {
    if (!isApiError(err)) return null;
    const details = err.details as unknown as {
      affected_entries?: ClassSubjectTimetableEntry[];
    };
    if (!details?.affected_entries?.length) return null;
    return { message: err.message, entries: details.affected_entries };
  };

  const handleToggleActive = async (link: ClassSubjectRecord) => {
    setBusyId(link.id);
    setActionError(null);
    try {
      if (link.is_active) {
        await classSubjectService.deactivate(link.id);
        await loadData();
        showSuccess(isBn ? 'বিষয়টি নিষ্ক্রিয় করা হয়েছে।' : 'Class subject deactivated.');
      } else {
        await classSubjectService.update(link.id, { is_active: true });
        await loadData();
        showSuccess(isBn ? 'বিষয়টি পুনরায় সক্রিয় করা হয়েছে।' : 'Class subject reactivated.');
      }
    } catch (err) {
      const affected = parseBlocked(err);
      if (affected) {
        setBlocked(affected);
      } else {
        setActionError(
          isBn
            ? `পরিবর্তন সংরক্ষণ করা যায়নি: ${getApiErrorMessage(err, 'bn', 'অজানা ত্রুটি')}`
            : `Could not save the change: ${getApiErrorMessage(err, 'en', 'Unknown error')}`,
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const openTeacherDialog = (link: ClassSubjectRecord) => {
    if (!link.is_active) {
      setActionError(
        isBn
          ? 'শিক্ষক যুক্ত করার আগে বিষয়টি পুনরায় সক্রিয় করুন।'
          : 'Reactivate the class subject before assigning teachers.',
      );
      return;
    }
    setTeacherTarget(link);
    setTeacherSelection([]);
    setTeacherSearch('');
    setTeacherError(null);
  };

  const handleAssignTeacher = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!teacherTarget) return;
    if (teacherSelection.length === 0) {
      setTeacherError(isBn ? 'কমপক্ষে একজন শিক্ষক নির্বাচন করুন।' : 'Select at least one teacher.');
      return;
    }
    setBusyId(teacherTarget.id);
    setTeacherError(null);
    try {
      const failedIds: string[] = [];
      for (const membershipId of teacherSelection) {
        try {
          await classSubjectService.assignTeacher(teacherTarget.id, Number(membershipId));
        } catch {
          failedIds.push(membershipId);
        }
      }
      await loadData();
      if (failedIds.length === 0) {
        const count = teacherSelection.length;
        setTeacherTarget(null);
        showSuccess(
          isBn
            ? `${count} জন শিক্ষক যুক্ত হয়েছে।`
            : `${count} ${count === 1 ? 'teacher' : 'teachers'} assigned.`,
        );
      } else {
        const failedNames = failedIds.map((membershipId) => {
          const teacher = availableTeachers.find(
            (item) => String(item.membership_id) === membershipId,
          );
          return teacher ? teacherName(teacher) : `#${membershipId}`;
        });
        const assignedCount = teacherSelection.length - failedIds.length;
        setTeacherSelection(failedIds);
        setTeacherError(
          isBn
            ? `${assignedCount} জন যুক্ত হয়েছে। ব্যর্থ: ${failedNames.join(', ')}`
            : `${assignedCount} assigned. Failed: ${failedNames.join(', ')}`,
        );
      }
    } catch (err) {
      setTeacherError(
        isBn
          ? `শিক্ষক যুক্ত করা যায়নি: ${getApiErrorMessage(err, 'bn', 'অজানা ত্রুটি')}`
          : `Could not assign the teachers: ${getApiErrorMessage(err, 'en', 'Unknown error')}`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleUnassignTeacher = async (link: ClassSubjectRecord, membershipId: number) => {
    setBusyId(link.id);
    setActionError(null);
    try {
      await classSubjectService.unassignTeacher(link.id, membershipId);
      await loadData();
      showSuccess(isBn ? 'শিক্ষক সরানো হয়েছে।' : 'Teacher unassigned.');
    } catch (err) {
      const affected = parseBlocked(err);
      if (affected) {
        setBlocked(affected);
      } else {
        setActionError(
          isBn
            ? `শিক্ষক সরানো যায়নি: ${getApiErrorMessage(err, 'bn', 'অজানা ত্রুটি')}`
            : `Could not unassign the teacher: ${getApiErrorMessage(err, 'en', 'Unknown error')}`,
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const availableTeachers = teacherTarget
    ? teachers.filter(
        (teacher) =>
          !teacherTarget.teachers.some(
            (item) => item.is_active && item.teacher_membership_id === teacher.membership_id,
          ),
      )
    : [];

  const teacherQuery = teacherSearch.trim().toLowerCase();
  const filteredAvailableTeachers = teacherQuery
    ? availableTeachers.filter((teacher) =>
        [teacher.name_bn, teacher.name_en, teacher.phone_number, teacher.employee_code]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(teacherQuery)),
      )
    : availableTeachers;

  return (
    <div className="space-y-6">
      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}
      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div
        role="group"
        aria-label={isBn ? 'শ্রেণি নির্বাচন' : 'Select class'}
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          aria-pressed={classFilter === ''}
          onClick={() => setClassFilter('')}
          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
            classFilter === ''
              ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          {isBn ? 'সব শ্রেণি' : 'All classes'}
        </button>
        {classes.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={classFilter === item.id}
            onClick={() => setClassFilter(item.id)}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              classFilter === item.id
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex-1">
          <Input
            id="subject-search"
            label={isBn ? 'খুঁজুন' : 'Search'}
            placeholder={isBn ? 'বিষয় বা কোড…' : 'Subject or code…'}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {canManage && (
          <Button
            type="button"
            variant="primary"
            className="h-10 shrink-0 gap-1.5"
            onClick={openCreate}
            disabled={classes.length === 0}
          >
            <Plus className="h-4 w-4" />
            <span>{isBn ? 'নতুন বিষয়' : 'New subject'}</span>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox
          id="show-inactive-class-subjects"
          label={isBn ? 'নিষ্ক্রিয় বিষয়ও দেখুন' : 'Include inactive subjects'}
          checked={showInactive}
          onChange={(event) => setShowInactive(event.target.checked)}
        />
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
          onClick={() => void loadData()}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {isBn ? 'রিফ্রেশ' : 'Refresh'}
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>{isBn ? 'লোড হচ্ছে...' : 'Loading...'}</span>
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {loadError}
        </div>
      ) : classes.length === 0 ? (
        <EmptyState
          title={isBn ? 'প্রথমে শ্রেণি তৈরি করুন' : 'Create a class first'}
          description={
            isBn
              ? 'বিষয় কেবল একটি শ্রেণির অধীনে তৈরি বা সংযুক্ত করা যায়। শ্রেণি তৈরি করে ফিরে আসুন।'
              : 'Subjects can only be created or linked under a class. Create a class and return here.'
          }
          icon={<BookOpen className="h-6 w-6" />}
        />
      ) : grouped.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো বিষয় পাওয়া যায়নি' : 'No subjects found'}
          description={
            isBn
              ? 'নতুন বিষয় যোগ করে শ্রেণির Curriculum তৈরি করুন।'
              : 'Add a subject to build the class curriculum.'
          }
          icon={<BookOpen className="h-6 w-6" />}
        />
      ) : (
        <div className="space-y-5">
          {grouped.map(([classId, group]) => (
            <Card
              key={classId}
              className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-bold">
                  <BookOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  {group.className}
                  <Badge variant="default">{group.items.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {group.items.map((link) => {
                  const activeTeachers = link.teachers.filter((teacher) => teacher.is_active);
                  return (
                    <div
                      key={link.id}
                      className="rounded-lg border border-slate-200 p-3 dark:border-slate-700"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {link.subject_name}
                            {link.subject_code ? (
                              <span className="ml-2 font-mono text-[11px] text-slate-500">
                                {link.subject_code}
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {isBn ? 'শিক্ষক' : 'Teachers'}: {activeTeachers.length}
                          </p>
                        </div>
                        <Badge variant={link.is_active ? 'success' : 'default'}>
                          {link.is_active
                            ? isBn
                              ? 'সক্রিয়'
                              : 'Active'
                            : isBn
                              ? 'নিষ্ক্রিয়'
                              : 'Inactive'}
                        </Badge>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {activeTeachers.length === 0 ? (
                          <span className="text-[11px] text-slate-400">
                            {isBn ? 'এখনো কোনো শিক্ষক যুক্ত হয়নি।' : 'No teachers assigned yet.'}
                          </span>
                        ) : (
                          activeTeachers.map((teacher) => (
                            <span
                              key={teacher.id}
                              title={scheduleSummary(link, teacher.teacher_membership_id)}
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                            >
                              {teacher.teacher_name || `#${teacher.teacher_membership_id}`}
                              <span className="text-emerald-600/80 dark:text-emerald-400/80">
                                · {scheduleSummary(link, teacher.teacher_membership_id)}
                              </span>
                              {canManage && (
                                <button
                                  type="button"
                                  aria-label={
                                    isBn
                                      ? `${teacher.teacher_name} সরান`
                                      : `Remove ${teacher.teacher_name}`
                                  }
                                  className="text-emerald-700 hover:text-rose-600 dark:text-emerald-300"
                                  disabled={busyId === link.id}
                                  onClick={() =>
                                    void handleUnassignTeacher(link, teacher.teacher_membership_id)
                                  }
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </span>
                          ))
                        )}
                      </div>

                      {canManage && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1"
                            onClick={() => openTeacherDialog(link)}
                            disabled={!link.is_active || busyId === link.id}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            {isBn ? 'শিক্ষক যোগ করুন' : 'Add teacher'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleToggleActive(link)}
                            disabled={busyId === link.id}
                          >
                            {link.is_active
                              ? isBn
                                ? 'নিষ্ক্রিয় করুন'
                                : 'Deactivate'
                              : isBn
                                ? 'পুনরায় সক্রিয় করুন'
                                : 'Reactivate'}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / link subject */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent onClose={() => setIsCreateOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'শ্রেণিতে বিষয় যোগ করুন' : 'Add subject to a class'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'শ্রেণি বাধ্যতামূলক। একই বিষয় একাধিক শ্রেণিতে পুনরায় ব্যবহার করা যায়।'
                : 'Class is mandatory. One subject can be reused across classes.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <Select
              id="class-subject-class"
              label={isBn ? 'শ্রেণি *' : 'Class *'}
              value={createForm.classId}
              onChange={(event) =>
                setCreateForm((prev) => ({
                  ...prev,
                  classId: event.target.value,
                  subjectId: '',
                }))
              }
              options={classes.map((item) => ({ value: item.id, label: item.name }))}
              required
            />

            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={createMode === 'existing' ? 'primary' : 'outline'}
                onClick={() => setCreateMode('existing')}
              >
                {isBn ? 'বিদ্যমান বিষয়' : 'Existing subject'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={createMode === 'new' ? 'primary' : 'outline'}
                onClick={() => setCreateMode('new')}
              >
                {isBn ? 'নতুন বিষয়' : 'New subject'}
              </Button>
            </div>

            {createMode === 'existing' ? (
              <Select
                id="class-subject-existing"
                label={isBn ? 'বিষয় *' : 'Subject *'}
                value={createForm.subjectId}
                onChange={(event) =>
                  setCreateForm((prev) => ({ ...prev, subjectId: event.target.value }))
                }
                options={availableSubjects.map((subject) => ({
                  value: subject.id,
                  label: `${subject.name}${subject.code ? ` (${subject.code})` : ''}`,
                }))}
                placeholder={
                  availableSubjects.length === 0
                    ? isBn
                      ? 'এই শ্রেণিতে যুক্ত করার মতো নতুন বিষয় নেই'
                      : 'No unlinked subjects available for this class'
                    : isBn
                      ? 'বিষয় নির্বাচন করুন'
                      : 'Select a subject'
                }
                required
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id="class-subject-name"
                  label={isBn ? 'বিষয়ের নাম *' : 'Subject name *'}
                  value={createForm.name}
                  onChange={(event) =>
                    setCreateForm((prev) => ({ ...prev, name: event.target.value }))
                  }
                  required
                />
                <Input
                  id="class-subject-code"
                  label={isBn ? 'কোড (ঐচ্ছিক)' : 'Code (optional)'}
                  value={createForm.code}
                  onChange={(event) =>
                    setCreateForm((prev) => ({ ...prev, code: event.target.value }))
                  }
                />
              </div>
            )}

            {createError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {createError}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isSaving
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                    ? 'সংযুক্ত করুন'
                    : 'Link subject'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign teacher */}
      <Dialog
        open={teacherTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setTeacherTarget(null);
            setTeacherSearch('');
          }
        }}
      >
        <DialogContent
          onClose={() => {
            setTeacherTarget(null);
            setTeacherSearch('');
          }}
        >
          <DialogHeader>
            <DialogTitle>{isBn ? 'শিক্ষক যোগ করুন' : 'Assign teachers'}</DialogTitle>
            <DialogDescription>
              {teacherTarget ? `${teacherTarget.class_name} · ${teacherTarget.subject_name}` : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssignTeacher} className="space-y-3">
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {isBn ? 'শিক্ষক নির্বাচন করুন' : 'Select teachers'}
                </span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-50 dark:text-emerald-400"
                    disabled={busyId !== null || filteredAvailableTeachers.length === 0}
                    onClick={() =>
                      setTeacherSelection((prev) =>
                        Array.from(
                          new Set([
                            ...prev,
                            ...filteredAvailableTeachers.map((teacher) =>
                              String(teacher.membership_id),
                            ),
                          ]),
                        ),
                      )
                    }
                  >
                    {isBn ? 'সব নির্বাচন' : 'Select all'}
                  </button>
                  <button
                    type="button"
                    className="text-xs font-semibold text-slate-500 hover:underline disabled:opacity-50 dark:text-slate-400"
                    disabled={busyId !== null || teacherSelection.length === 0}
                    onClick={() => setTeacherSelection([])}
                  >
                    {isBn ? 'বাছাই বাতিল' : 'Clear'}
                  </button>
                </div>
              </div>
              {availableTeachers.length > 0 && (
                <div className="relative mb-2">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    aria-label={isBn ? 'শিক্ষক খুঁজুন' : 'Search teachers'}
                    placeholder={
                      isBn ? 'নাম, কোড বা ফোন দিয়ে খুঁজুন...' : 'Search by name, code, or phone...'
                    }
                    value={teacherSearch}
                    onChange={(event) => setTeacherSearch(event.target.value)}
                    className="pl-9"
                  />
                </div>
              )}
              <div
                role="group"
                aria-label={isBn ? 'শিক্ষক নির্বাচন' : 'Teacher selection'}
                className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700"
              >
                {availableTeachers.length === 0 ? (
                  <p className="px-1 py-2 text-xs text-slate-500 dark:text-slate-400">
                    {isBn ? 'সব শিক্ষক ইতিমধ্যে যুক্ত' : 'All teachers are already assigned'}
                  </p>
                ) : filteredAvailableTeachers.length === 0 ? (
                  <p className="px-1 py-2 text-xs text-slate-500 dark:text-slate-400">
                    {isBn
                      ? 'এই অনুসন্ধানের সাথে মিলে এমন কোনো শিক্ষক পাওয়া যায়নি'
                      : 'No teachers match your search'}
                  </p>
                ) : (
                  filteredAvailableTeachers.map((teacher) => {
                    const value = String(teacher.membership_id);
                    return (
                      <Checkbox
                        key={value}
                        id={`assign-teacher-${value}`}
                        label={teacherName(teacher)}
                        description={teacher.phone_number}
                        checked={teacherSelection.includes(value)}
                        disabled={busyId !== null}
                        onChange={(event) =>
                          setTeacherSelection((prev) =>
                            event.target.checked
                              ? [...prev, value]
                              : prev.filter((item) => item !== value),
                          )
                        }
                      />
                    );
                  })
                )}
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? `${teacherSelection.length} জন নির্বাচিত`
                  : `${teacherSelection.length} selected`}
              </p>
            </div>
            {teacherError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {teacherError}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setTeacherTarget(null)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={busyId !== null}>
                {isBn
                  ? `যুক্ত করুন (${teacherSelection.length})`
                  : `Assign${teacherSelection.length ? ` (${teacherSelection.length})` : ''}`}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Blocked by timetable rows */}
      <Dialog open={blocked !== null} onOpenChange={(open) => !open && setBlocked(null)}>
        <DialogContent onClose={() => setBlocked(null)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'রুটিন এন্ট্রি আগে সমাধান করুন' : 'Resolve timetable entries first'}
            </DialogTitle>
            <DialogDescription>
              {blocked?.message ||
                (isBn
                  ? 'এই পরিবর্তনটি রুটিনে ব্যবহৃত হচ্ছে।'
                  : 'This change is still used by the timetable.')}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {blocked?.entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
              >
                <p className="font-semibold">
                  {entry.class_name} · {entry.weekday_label} · {entry.period_name}
                </p>
                <p>
                  {entry.start_time.slice(0, 5)}–{entry.end_time.slice(0, 5)} · {entry.teacher_name}
                </p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {isBn
              ? 'রুটিন পেজ থেকে সংশ্লিষ্ট এন্ট্রি সরান বা নতুন সময়ে সরান, তারপর আবার চেষ্টা করুন। কোনো এন্ট্রি স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়নি।'
              : 'Remove or reschedule the affected entries from the timetable page, then try again. Nothing was deleted automatically.'}
          </p>
          <div className="flex justify-end">
            <Button type="button" variant="primary" onClick={() => setBlocked(null)}>
              {isBn ? 'বুঝেছি' : 'Got it'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
