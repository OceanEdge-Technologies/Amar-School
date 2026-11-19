'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { examMarksService, examService } from '@/lib/api/exam-service';
import { academicService } from '@/lib/api/academic-service';
import { teacherService } from '@/lib/api/teacher-service';
import {
  AcademicClassRecord,
  AcademicYearRecord,
  ExamMarkRow,
  ExamResultRow,
  ExamSetupRecord,
  ExamTypeRecord,
  MyResultRecord,
  SubjectRecord,
} from '@/lib/api/types';
import { formatNumber } from '@/lib/i18n/formatters';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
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
import { ConfirmationDialog } from '@/components/feedback/confirmation-dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import {
  Award,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  Settings2,
  BookOpen,
} from 'lucide-react';

const EXAM_ROLES = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'COACHING_DIRECTOR', 'TEACHER'];
const CONFIG_ROLES = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'COACHING_DIRECTOR'];

interface ExamFormState {
  id: string | null;
  title: string;
  examTypeId: string;
  academicYearId: string;
  classId: string;
  subjectId: string;
  examDate: string;
  maximumMarks: string;
}

const EMPTY_FORM: ExamFormState = {
  id: null,
  title: '',
  examTypeId: '',
  academicYearId: '',
  classId: '',
  subjectId: '',
  examDate: '',
  maximumMarks: '100',
};

export function ExamsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const canManage = EXAM_ROLES.includes(currentRole);
  const canConfigure = CONFIG_ROLES.includes(currentRole);
  const isStudent = currentRole === 'STUDENT';

  const [exams, setExams] = useState<ExamSetupRecord[]>([]);
  const [examTypes, setExamTypes] = useState<ExamTypeRecord[]>([]);
  const [classes, setClasses] = useState<AcademicClassRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [isExamDialogOpen, setIsExamDialogOpen] = useState(false);
  const [isTypeDialogOpen, setIsTypeDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState<ExamFormState>(EMPTY_FORM);
  const [typeForm, setTypeForm] = useState({ name: '', approval: false });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [marksExam, setMarksExam] = useState<ExamSetupRecord | null>(null);
  const [marksRows, setMarksRows] = useState<ExamMarkRow[]>([]);
  const [isMarksOpen, setIsMarksOpen] = useState(false);
  const [isSavingMarks, setIsSavingMarks] = useState(false);
  const [resultsExam, setResultsExam] = useState<ExamSetupRecord | null>(null);
  const [resultRows, setResultRows] = useState<ExamResultRow[]>([]);
  const [isResultsOpen, setIsResultsOpen] = useState(false);
  const [decisionExam, setDecisionExam] = useState<ExamSetupRecord | null>(null);
  const [decisionType, setDecisionType] = useState<'approve' | 'reject'>('approve');
  const [decisionComment, setDecisionComment] = useState('');
  const [publishExamTarget, setPublishExamTarget] = useState<ExamSetupRecord | null>(null);
  const [myResults, setMyResults] = useState<MyResultRecord[]>([]);
  const canDecide = CONFIG_ROLES.includes(currentRole);
  const requiresApproval = (exam: ExamSetupRecord) =>
    examTypes.find((type) => type.id === exam.exam_type_id)?.requires_head_teacher_approval ??
    false;

  const showFeedback = useCallback((success: string | null, error: string | null) => {
    setToastMessage(success);
    setErrorMessage(error);
    if (success || error) {
      setTimeout(() => {
        setToastMessage(null);
        setErrorMessage(null);
      }, 5000);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function loadWorkspace() {
      if (!canManage) {
        setIsLoading(false);
        return;
      }
      const [examsResult, typesResult, classesResult, subjectsResult, yearsResult] =
        await Promise.allSettled([
          examService.getExams({ limit: 100 }),
          examService.getExamTypes({ is_active: true }),
          academicService.getClasses({ is_active: true }),
          teacherService.getSubjects({ is_active: true }),
          academicService.getAcademicYears(),
        ]);
      if (ignore) return;

      if (examsResult.status === 'fulfilled') setExams(examsResult.value.results);
      else {
        const message =
          examsResult.reason instanceof Error ? examsResult.reason.message : 'Load failed';
        showFeedback(
          null,
          isBn ? `পরীক্ষা লোড করা যায়নি: ${message}` : `Failed to load exams: ${message}`,
        );
      }
      if (typesResult.status === 'fulfilled') setExamTypes(typesResult.value);
      if (classesResult.status === 'fulfilled') setClasses(classesResult.value);
      if (subjectsResult.status === 'fulfilled') setSubjects(subjectsResult.value.results);
      if (yearsResult.status === 'fulfilled') setAcademicYears(yearsResult.value);

      setIsLoading(false);
    }
    loadWorkspace();
    return () => {
      ignore = true;
    };
  }, [canManage, isBn, showFeedback]);

  const filteredExams = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      const matchesSearch =
        !query ||
        exam.title.toLowerCase().includes(query) ||
        exam.subject_name.toLowerCase().includes(query) ||
        exam.class_name.toLowerCase().includes(query) ||
        exam.exam_type_name.toLowerCase().includes(query);
      const matchesClass = classFilter === 'ALL' || exam.class_id === classFilter;
      const matchesType = typeFilter === 'ALL' || exam.exam_type_id === typeFilter;
      return matchesSearch && matchesClass && matchesType;
    });
  }, [classFilter, exams, searchQuery, typeFilter]);

  const openCreate = () => {
    setForm({
      ...EMPTY_FORM,
      examTypeId: examTypes[0]?.id ?? '',
      academicYearId:
        academicYears.find((year) => year.is_active)?.id ?? academicYears[0]?.id ?? '',
      classId: classes[0]?.id ?? '',
      subjectId: subjects[0]?.id ?? '',
    });
    setIsExamDialogOpen(true);
  };

  const openEdit = (exam: ExamSetupRecord) => {
    setForm({
      id: exam.id,
      title: exam.title,
      examTypeId: exam.exam_type_id,
      academicYearId: exam.academic_year_id,
      classId: exam.class_id,
      subjectId: exam.subject_id,
      examDate: exam.exam_date ?? '',
      maximumMarks: exam.maximum_marks ?? '100',
    });
    setIsExamDialogOpen(true);
  };

  const handleSaveExam = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        exam_type_id: form.examTypeId,
        academic_year_id: form.academicYearId,
        class_id: form.classId,
        subject_id: form.subjectId,
        exam_date: form.examDate || null,
        maximum_marks: form.maximumMarks || null,
      };
      if (form.id) {
        const updated = await examService.updateExam(form.id, payload);
        setExams((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        showFeedback(
          isBn ? 'পরীক্ষার তথ্য সফলভাবে হালনাগাদ হয়েছে।' : 'Exam updated successfully.',
          null,
        );
      } else {
        const created = await examService.createExam(payload);
        setExams((prev) => [created, ...prev]);
        showFeedback(isBn ? 'নতুন পরীক্ষা সফলভাবে তৈরি হয়েছে।' : 'Exam created successfully.', null);
      }
      setIsExamDialogOpen(false);
      setForm(EMPTY_FORM);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Save failed';
      showFeedback(
        null,
        isBn ? `পরীক্ষা সংরক্ষণ ব্যর্থ হয়েছে: ${message}` : `Failed to save exam: ${message}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateType = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      const created = await examService.createExamType({
        name: typeForm.name.trim(),
        requires_head_teacher_approval: typeForm.approval,
      });
      setExamTypes((prev) => [...prev, created]);
      setTypeForm({ name: '', approval: false });
      showFeedback(
        isBn ? 'পরীক্ষার ধরন সফলভাবে তৈরি হয়েছে।' : 'Exam type created successfully.',
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Save failed';
      showFeedback(
        null,
        isBn ? `পরীক্ষার ধরন সংরক্ষণ ব্যর্থ: ${message}` : `Failed to save exam type: ${message}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (!isStudent) return;
    let ignore = false;
    async function loadStudentResults() {
      try {
        const response = await examMarksService.getMyResults();
        if (!ignore) setMyResults(response.results);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Load failed';
        if (!ignore) {
          showFeedback(
            null,
            isBn ? `ফলাফল লোড করা যায়নি: ${message}` : `Failed to load results: ${message}`,
          );
        }
      }
    }
    loadStudentResults();
    return () => {
      ignore = true;
    };
  }, [isBn, isStudent, showFeedback]);

  const openMarks = async (exam: ExamSetupRecord) => {
    setMarksExam(exam);
    setIsMarksOpen(true);
    setIsSavingMarks(true);
    try {
      const response = await examMarksService.getMarks(exam.id);
      setMarksRows(response.results);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Load failed';
      showFeedback(
        null,
        isBn ? `নম্বর লোড করা যায়নি: ${message}` : `Failed to load marks: ${message}`,
      );
      setIsMarksOpen(false);
    } finally {
      setIsSavingMarks(false);
    }
  };

  const saveMarks = async () => {
    if (!marksExam) return;
    setIsSavingMarks(true);
    try {
      await examMarksService.saveMarks(marksExam.id, {
        records: marksRows.map((row) => ({
          enrollment_id: row.enrollment_id,
          entry_status: row.entry_status,
          marks_obtained: row.entry_status === 'ENTERED' ? row.marks_obtained : null,
        })),
      });
      setIsMarksOpen(false);
      showFeedback(isBn ? 'নম্বর সফলভাবে সংরক্ষিত হয়েছে।' : 'Marks saved successfully.', null);
      const refreshed = await examService.getExams({ limit: 100 });
      setExams(refreshed.results);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Save failed';
      showFeedback(
        null,
        isBn ? `নম্বর সংরক্ষণ ব্যর্থ: ${message}` : `Failed to save marks: ${message}`,
      );
    } finally {
      setIsSavingMarks(false);
    }
  };

  const submitForApproval = async (exam: ExamSetupRecord) => {
    try {
      const updated = await examMarksService.submitExam(exam.id);
      setExams((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showFeedback(isBn ? 'অনুমোদনের জন্য পাঠানো হয়েছে।' : 'Submitted for approval.', null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Submit failed';
      showFeedback(null, isBn ? `জমা ব্যর্থ: ${message}` : `Submit failed: ${message}`);
    }
  };

  const openResults = async (exam: ExamSetupRecord) => {
    try {
      const response = await examMarksService.getResults(exam.id);
      setResultRows(response.results);
      setResultsExam(exam);
      setIsResultsOpen(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Load failed';
      showFeedback(
        null,
        isBn ? `ফলাফল লোড ব্যর্থ: ${message}` : `Failed to load results: ${message}`,
      );
    }
  };

  const handleDecision = async () => {
    if (!decisionExam) return;
    try {
      const updated =
        decisionType === 'approve'
          ? await examMarksService.approveExam(decisionExam.id, decisionComment)
          : await examMarksService.rejectExam(decisionExam.id, decisionComment);
      setExams((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setDecisionExam(null);
      setDecisionComment('');
      showFeedback(
        decisionType === 'approve'
          ? isBn
            ? 'ফলাফল অনুমোদিত হয়েছে।'
            : 'Results approved.'
          : isBn
            ? 'ফলাফল প্রত্যাখ্যাত হয়েছে।'
            : 'Results rejected.',
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Decision failed';
      showFeedback(null, isBn ? `সিদ্ধান্ত ব্যর্থ: ${message}` : `Decision failed: ${message}`);
    }
  };

  const handlePublish = async () => {
    if (!publishExamTarget) return;
    try {
      const updated = await examMarksService.publishExam(publishExamTarget.id);
      setExams((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setPublishExamTarget(null);
      showFeedback(isBn ? 'ফলাফল সফলভাবে প্রকাশিত হয়েছে।' : 'Results published successfully.', null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Publish failed';
      showFeedback(null, isBn ? `প্রকাশ ব্যর্থ: ${message}` : `Publish failed: ${message}`);
    }
  };

  if (isStudent) {
    return (
      <div className="space-y-4">
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardHeader>
            <CardTitle>{isBn ? 'আমার প্রকাশিত ফলাফল' : 'My Published Results'}</CardTitle>
          </CardHeader>
          <CardContent>
            {myResults.length === 0 ? (
              <EmptyState
                title={isBn ? 'কোনো প্রকাশিত ফলাফল নেই' : 'No published results'}
                description={
                  isBn
                    ? 'ফলাফল প্রকাশ হলে এখানে নম্বর ও শতাংশ দেখা যাবে।'
                    : 'Marks and percentages appear here once results are published.'
                }
                icon={<Award className="h-6 w-6" />}
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {myResults.map((result) => (
                  <li key={result.exam_id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {result.title}
                      </p>
                      <p className="text-xs text-slate-500">{result.class_name}</p>
                    </div>
                    <div className="text-right text-xs">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {result.entry_status === 'ABSENT'
                          ? isBn
                            ? 'অনুপস্থিত'
                            : 'Absent'
                          : `${result.marks_obtained ?? '—'} / ${result.maximum_marks ?? '—'}`}
                      </p>
                      <p className="text-slate-500">
                        {result.percentage ? `${result.percentage}%` : '—'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!canManage) {
    return (
      <Card className="border-rose-200 bg-rose-50/70 p-6 dark:border-rose-900/60 dark:bg-rose-950/30">
        <div className="flex items-start gap-4">
          <AlertCircle className="h-6 w-6 text-rose-600" />
          <p className="text-sm text-rose-800 dark:text-rose-300">
            {isBn
              ? 'পরীক্ষা ব্যবস্থাপনায় আপনার প্রবেশাধিকার নেই।'
              : 'You do not have access to exam management.'}
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5" />
          <span>{toastMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="h-5 w-5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-300">
        {isBn
          ? 'এই ওয়ার্কস্পেসে পরীক্ষার ধরন, সময়সূচি ও শ্রেণি/বিষয় সেটআপ ব্যবস্থাপনা করা হয়। নম্বর এন্ট্রি, অনুমোদন ও ফলাফল প্রকাশ OCE-42-এ যোগ হবে।'
          : 'This workspace manages exam types, schedules and class/subject scope. Marks entry, approval and publication arrive with OCE-42.'}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'মোট পরীক্ষা' : 'Total exams'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(exams.length, isBn ? 'bn' : 'en')}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'খসড়া' : 'Drafts'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(
                exams.filter((exam) => exam.status === 'DRAFT').length,
                isBn ? 'bn' : 'en',
              )}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'পরীক্ষার ধরন' : 'Exam types'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(examTypes.length, isBn ? 'bn' : 'en')}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row">
            <Input
              type="search"
              aria-label={isBn ? 'পরীক্ষা খুঁজুন' : 'Search exams'}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={
                isBn ? 'পরীক্ষা, বিষয় বা শ্রেণি খুঁজুন...' : 'Search exams, subjects or classes...'
              }
              className="h-10"
            />
            <Select
              aria-label={isBn ? 'শ্রেণি ফিল্টার' : 'Class filter'}
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
              options={[
                { value: 'ALL', label: isBn ? 'সকল শ্রেণি' : 'All classes' },
                ...classes.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
            <Select
              aria-label={isBn ? 'ধরন ফিল্টার' : 'Type filter'}
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              options={[
                { value: 'ALL', label: isBn ? 'সকল ধরন' : 'All types' },
                ...examTypes.map((type) => ({ value: type.id, label: type.name })),
              ]}
            />
          </div>
          <div className="flex gap-2">
            {canConfigure && (
              <Button
                variant="outline"
                className="h-10 gap-1.5"
                onClick={() => setIsTypeDialogOpen(true)}
              >
                <Settings2 className="h-4 w-4" />
                <span>{isBn ? 'পরীক্ষার ধরন' : 'Exam types'}</span>
              </Button>
            )}
            <Button variant="primary" className="h-10 gap-1.5" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              <span>{isBn ? 'নতুন পরীক্ষা' : 'New exam'}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>{isBn ? 'পরীক্ষা লোড হচ্ছে...' : 'Loading exams...'}</span>
        </div>
      ) : filteredExams.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো পরীক্ষা নেই' : 'No exams yet'}
          description={
            isBn
              ? 'পরীক্ষার ধরন কনফিগার করে প্রথম পরীক্ষা তৈরি করুন।'
              : 'Configure an exam type and create your first exam.'
          }
          icon={<Award className="h-6 w-6" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredExams.map((exam) => (
            <Card
              key={exam.id}
              className="border-slate-200 bg-white shadow-xs transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {exam.title}
                    </h4>
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {exam.subject_name} • {exam.class_name}
                    </p>
                  </div>
                  <Badge
                    variant={exam.status === 'DRAFT' ? 'outline' : 'success'}
                    className="text-[11px]"
                  >
                    {exam.status}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5" />
                    {exam.exam_type_name}
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {exam.exam_date ?? '—'}
                  </span>
                  <span>
                    {isBn ? 'সর্বোচ্চ নম্বর' : 'Max marks'}: {exam.maximum_marks ?? '—'}
                  </span>
                  <span className="truncate">{exam.created_by_name}</span>
                </div>

                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  {exam.status === 'DRAFT' && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => openEdit(exam)}
                    >
                      {isBn ? 'সম্পাদনা' : 'Edit'}
                    </Button>
                  )}
                  {['DRAFT', 'REJECTED'].includes(exam.status) && canManage && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => openMarks(exam)}
                    >
                      {isBn ? 'নম্বর এন্ট্রি' : 'Marks'}
                    </Button>
                  )}
                  {requiresApproval(exam) && ['DRAFT', 'REJECTED'].includes(exam.status) && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => submitForApproval(exam)}
                    >
                      {isBn ? 'অনুমোদনের জন্য পাঠান' : 'Submit for approval'}
                    </Button>
                  )}
                  {exam.status === 'SUBMITTED' && canDecide && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs text-emerald-700"
                        onClick={() => {
                          setDecisionExam(exam);
                          setDecisionType('approve');
                          setDecisionComment('');
                        }}
                      >
                        {isBn ? 'অনুমোদন' : 'Approve'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs text-rose-700"
                        onClick={() => {
                          setDecisionExam(exam);
                          setDecisionType('reject');
                          setDecisionComment('');
                        }}
                      >
                        {isBn ? 'প্রত্যাখ্যান' : 'Reject'}
                      </Button>
                    </>
                  )}
                  {(exam.status === 'APPROVED' ||
                    (exam.status === 'DRAFT' && !requiresApproval(exam))) &&
                    canManage && (
                      <Button
                        variant="primary"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => setPublishExamTarget(exam)}
                      >
                        {isBn ? 'প্রকাশ করুন' : 'Publish'}
                      </Button>
                    )}
                  {exam.status === 'PUBLISHED' && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => openResults(exam)}
                    >
                      {isBn ? 'ফলাফল' : 'Results'}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={isExamDialogOpen} onOpenChange={setIsExamDialogOpen}>
        <DialogContent onClose={() => setIsExamDialogOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {form.id
                ? isBn
                  ? 'পরীক্ষা সম্পাদনা'
                  : 'Edit exam'
                : isBn
                  ? 'নতুন পরীক্ষা তৈরি'
                  : 'Create exam'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'পরীক্ষার ধরন, শ্রেণি, বিষয় ও সময়সূচি নির্ধারণ করুন।'
                : 'Define exam type, class, subject and schedule.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveExam} className="space-y-3 pt-2">
            <Input
              aria-label={isBn ? 'পরীক্ষার শিরোনাম' : 'Exam title'}
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder={isBn ? 'যেমন: অর্ধবার্ষিক গণিত পরীক্ষা' : 'e.g. Midterm Mathematics'}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Select
                aria-label={isBn ? 'পরীক্ষার ধরন' : 'Exam type'}
                value={form.examTypeId}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, examTypeId: event.target.value }))
                }
                options={examTypes.map((type) => ({
                  value: type.id,
                  label: `${type.name}${type.requires_head_teacher_approval ? ' • Approval' : ''}`,
                }))}
              />
              <Select
                aria-label={isBn ? 'শিক্ষাবর্ষ' : 'Academic year'}
                value={form.academicYearId}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, academicYearId: event.target.value }))
                }
                options={academicYears.map((year) => ({ value: year.id, label: year.name }))}
              />
              <Select
                aria-label={isBn ? 'শ্রেণি' : 'Class'}
                value={form.classId}
                onChange={(event) => setForm((prev) => ({ ...prev, classId: event.target.value }))}
                options={classes.map((item) => ({ value: item.id, label: item.name }))}
              />
              <Select
                aria-label={isBn ? 'বিষয়' : 'Subject'}
                value={form.subjectId}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, subjectId: event.target.value }))
                }
                options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))}
              />
              <Input
                type="date"
                aria-label={isBn ? 'পরীক্ষার তারিখ' : 'Exam date'}
                value={form.examDate}
                onChange={(event) => setForm((prev) => ({ ...prev, examDate: event.target.value }))}
              />
              <Input
                type="number"
                min="0.01"
                step="0.01"
                aria-label={isBn ? 'সর্বোচ্চ নম্বর' : 'Maximum marks'}
                value={form.maximumMarks}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, maximumMarks: event.target.value }))
                }
                placeholder="100"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsExamDialogOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isSaving
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                    ? 'সংরক্ষণ করুন'
                    : 'Save exam'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isTypeDialogOpen} onOpenChange={setIsTypeDialogOpen}>
        <DialogContent onClose={() => setIsTypeDialogOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'পরীক্ষার ধরন কনফিগারেশন' : 'Exam Types'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'প্রতিটি ধরনের জন্য প্রধান শিক্ষকের অনুমোদন প্রয়োজন কি না নির্ধারণ করুন।'
                : 'Configure whether each exam type requires Head Teacher approval.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {examTypes.map((type) => (
              <div
                key={type.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
              >
                <span className="font-medium text-slate-700 dark:text-slate-200">{type.name}</span>
                <Badge
                  variant={type.requires_head_teacher_approval ? 'outline' : 'success'}
                  className="text-[10px]"
                >
                  {type.requires_head_teacher_approval
                    ? isBn
                      ? 'অনুমোদন আবশ্যক'
                      : 'Approval required'
                    : isBn
                      ? 'সরাসরি'
                      : 'Direct'}
                </Badge>
              </div>
            ))}
          </div>
          <form
            onSubmit={handleCreateType}
            className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800"
          >
            <Input
              aria-label={isBn ? 'নতুন ধরনের নাম' : 'New type name'}
              value={typeForm.name}
              onChange={(event) => setTypeForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder={isBn ? 'যেমন: অর্ধবার্ষিক' : 'e.g. Midterm'}
              required
            />
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={typeForm.approval}
                onChange={(event) =>
                  setTypeForm((prev) => ({ ...prev, approval: event.target.checked }))
                }
              />
              {isBn ? 'প্রধান শিক্ষকের অনুমোদন আবশ্যক' : 'Requires Head Teacher approval'}
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsTypeDialogOpen(false)}>
                {isBn ? 'বন্ধ করুন' : 'Close'}
              </Button>
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isBn ? 'ধরন যোগ করুন' : 'Add type'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isMarksOpen} onOpenChange={setIsMarksOpen}>
        <DialogContent onClose={() => setIsMarksOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নম্বর এন্ট্রি' : 'Marks Entry'}</DialogTitle>
            <DialogDescription>
              {marksExam?.title}
              {marksExam?.maximum_marks
                ? ` • ${isBn ? 'সর্বোচ্চ' : 'Max'} ${marksExam.maximum_marks}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {isSavingMarks ? (
            <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              {isBn ? 'নম্বর লোড হচ্ছে...' : 'Loading marks...'}
            </div>
          ) : (
            <div className="max-h-[55vh] space-y-2 overflow-y-auto">
              {marksRows.map((row) => {
                const preview =
                  row.entry_status === 'ENTERED' && row.marks_obtained && marksExam?.maximum_marks
                    ? (
                        (Number(row.marks_obtained) / Number(marksExam.maximum_marks)) *
                        100
                      ).toFixed(2)
                    : null;
                return (
                  <div
                    key={row.enrollment_id}
                    className="grid grid-cols-[1fr_120px_90px_60px] items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {row.student_name}
                      </p>
                      <p className="text-slate-400">#{row.roll_number || '—'}</p>
                    </div>
                    <Select
                      aria-label={`${row.student_name} status`}
                      value={row.entry_status}
                      onChange={(event) =>
                        setMarksRows((prev) =>
                          prev.map((item) =>
                            item.enrollment_id === row.enrollment_id
                              ? {
                                  ...item,
                                  entry_status: event.target.value as ExamMarkRow['entry_status'],
                                }
                              : item,
                          ),
                        )
                      }
                      options={[
                        { value: 'ENTERED', label: isBn ? 'প্রাপ্ত' : 'Entered' },
                        { value: 'ABSENT', label: isBn ? 'অনুপস্থিত' : 'Absent' },
                        { value: 'NOT_ENTERED', label: isBn ? 'অপ্রবেশিত' : 'Not entered' },
                      ]}
                    />
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      aria-label={`${row.student_name} marks`}
                      value={row.marks_obtained ?? ''}
                      disabled={row.entry_status !== 'ENTERED'}
                      onChange={(event) =>
                        setMarksRows((prev) =>
                          prev.map((item) =>
                            item.enrollment_id === row.enrollment_id
                              ? { ...item, marks_obtained: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <span className="text-right text-slate-500">
                      {preview ? `${preview}%` : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button variant="outline" onClick={() => setIsMarksOpen(false)}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button variant="primary" disabled={isSavingMarks} onClick={saveMarks}>
              {isBn ? 'নম্বর সংরক্ষণ করুন' : 'Save marks'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isResultsOpen} onOpenChange={setIsResultsOpen}>
        <DialogContent onClose={() => setIsResultsOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'ফলাফল' : 'Results'}</DialogTitle>
            <DialogDescription>{resultsExam?.title}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500">
                <tr>
                  <th className="py-1">{isBn ? 'শিক্ষার্থী' : 'Student'}</th>
                  <th className="py-1">{isBn ? 'নম্বর' : 'Marks'}</th>
                  <th className="py-1">{isBn ? 'শতাংশ' : 'Percentage'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {resultRows.map((row) => (
                  <tr key={row.enrollment_id}>
                    <td className="py-1.5 text-slate-700 dark:text-slate-200">
                      {row.student_name}
                    </td>
                    <td className="py-1.5">
                      {row.entry_status === 'ABSENT'
                        ? isBn
                          ? 'অনুপস্থিত'
                          : 'Absent'
                        : `${row.marks_obtained ?? '—'} / ${row.maximum_marks ?? '—'}`}
                    </td>
                    <td className="py-1.5">{row.percentage ? `${row.percentage}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end pt-2">
            <Button variant="outline" onClick={() => setIsResultsOpen(false)}>
              {isBn ? 'বন্ধ করুন' : 'Close'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!decisionExam} onOpenChange={(open) => !open && setDecisionExam(null)}>
        <DialogContent onClose={() => setDecisionExam(null)}>
          <DialogHeader>
            <DialogTitle>
              {decisionType === 'approve'
                ? isBn
                  ? 'ফলাফল অনুমোদন'
                  : 'Approve Results'
                : isBn
                  ? 'ফলাফল প্রত্যাখ্যান'
                  : 'Reject Results'}
            </DialogTitle>
            <DialogDescription>{decisionExam?.title}</DialogDescription>
          </DialogHeader>
          <textarea
            aria-label={isBn ? 'মন্তব্য' : 'Comment'}
            value={decisionComment}
            onChange={(event) => setDecisionComment(event.target.value)}
            rows={3}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDecisionExam(null)}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              variant="primary"
              disabled={decisionType === 'reject' && !decisionComment.trim()}
              onClick={handleDecision}
            >
              {decisionType === 'approve'
                ? isBn
                  ? 'অনুমোদন দিন'
                  : 'Approve'
                : isBn
                  ? 'প্রত্যাখ্যান করুন'
                  : 'Reject'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={!!publishExamTarget}
        onOpenChange={(open) => !open && setPublishExamTarget(null)}
        onConfirm={handlePublish}
        title={isBn ? 'ফলাফল প্রকাশ নিশ্চিতকরণ' : 'Confirm Result Publication'}
        description={
          isBn
            ? 'প্রকাশের পর নম্বর ও পরীক্ষার তথ্য পরিবর্তন করা যাবে না।'
            : 'After publication, marks and exam metadata cannot be changed.'
        }
        confirmLabel={isBn ? 'প্রকাশ করুন' : 'Publish'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
      />
    </div>
  );
}
