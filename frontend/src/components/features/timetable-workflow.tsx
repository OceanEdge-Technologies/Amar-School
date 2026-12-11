'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { getApiErrorMessage } from '@/lib/api/errors';
import { useSession } from '@/lib/session/session-context';
import { timetableService } from '@/lib/api/timetable-service';
import { academicService } from '@/lib/api/academic-service';
import { classSubjectService } from '@/lib/api/class-subject-service';
import { attendanceService } from '@/lib/api/attendance-service';
import { teacherService } from '@/lib/api/teacher-service';
import {
  AcademicClassRecord,
  AcademicYearRecord,
  AttendancePeriodRecord,
  ClassSubjectRecord,
  TeacherDirectoryRecord,
  TimetableAssignmentRecord,
} from '@/lib/api/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmationDialog } from '@/components/feedback/confirmation-dialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { formatNumber } from '@/lib/i18n/formatters';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';

type ViewMode = 'class' | 'teacher';

type CellTarget = {
  weekday: number;
  periodId: string;
};

const MANAGE_ROLES = ['HEAD_TEACHER', 'COACHING_DIRECTOR'];
const WEEKDAYS = [
  { value: 0, bn: 'সোমবার', en: 'Monday' },
  { value: 1, bn: 'মঙ্গলবার', en: 'Tuesday' },
  { value: 2, bn: 'বুধবার', en: 'Wednesday' },
  { value: 3, bn: 'বৃহস্পতিবার', en: 'Thursday' },
  { value: 4, bn: 'শুক্রবার', en: 'Friday' },
  { value: 5, bn: 'শনিবার', en: 'Saturday' },
  { value: 6, bn: 'রবিবার', en: 'Sunday' },
];

function sortPeriods(a: AttendancePeriodRecord, b: AttendancePeriodRecord): number {
  return (
    (a.period_number ?? 99) - (b.period_number ?? 99) || a.start_time.localeCompare(b.start_time)
  );
}

function formatTime(minutes: number): string {
  const hours = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function toMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

export function TimetableWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();
  const canManage = MANAGE_ROLES.includes(currentRole);
  const isLeadership = canManage;

  const [viewMode, setViewMode] = useState<ViewMode>('class');
  const [assignments, setAssignments] = useState<TimetableAssignmentRecord[]>([]);
  const [classes, setClasses] = useState<AcademicClassRecord[]>([]);
  const [classSubjects, setClassSubjects] = useState<ClassSubjectRecord[]>([]);
  const [periods, setPeriods] = useState<AttendancePeriodRecord[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherDirectoryRecord[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [gridLoaded, setGridLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingGrid, setIsLoadingGrid] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isEntryDialogOpen, setIsEntryDialogOpen] = useState(false);
  const [cellTarget, setCellTarget] = useState<CellTarget | null>(null);
  const [cellForm, setCellForm] = useState({
    classId: '',
    subjectId: '',
    teacherMembershipId: '',
    periodId: '',
    weekday: '0',
  });
  const [cellError, setCellError] = useState<string | null>(null);
  const [isSavingCell, setIsSavingCell] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<TimetableAssignmentRecord[]>([]);
  const [isCheckingConflicts, setIsCheckingConflicts] = useState(false);
  const [isAssignTeacherOpen, setIsAssignTeacherOpen] = useState(false);
  const [newTeacherId, setNewTeacherId] = useState('');
  const [assignTeacherError, setAssignTeacherError] = useState<string | null>(null);
  const [isAssigningTeacher, setIsAssigningTeacher] = useState(false);
  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [periodCount, setPeriodCount] = useState('8');
  const [setupError, setSetupError] = useState<string | null>(null);
  const [isSettingUp, setIsSettingUp] = useState(false);
  const [timeDrafts, setTimeDrafts] = useState<
    Record<string, { start_time: string; end_time: string }>
  >({});
  const [isSavingTimes, setIsSavingTimes] = useState(false);
  const [showInactivePeriods, setShowInactivePeriods] = useState(false);
  const [periodDialogOpen, setPeriodDialogOpen] = useState(false);
  const [periodDialogMode, setPeriodDialogMode] = useState<'create' | 'edit'>('create');
  const [periodForm, setPeriodForm] = useState({
    id: '',
    name: '',
    periodNumber: '',
    start_time: '',
    end_time: '',
    isActive: true,
  });
  const [periodFormError, setPeriodFormError] = useState<string | null>(null);
  const [isSavingPeriod, setIsSavingPeriod] = useState(false);
  const [deleteConfirmPeriod, setDeleteConfirmPeriod] = useState<AttendancePeriodRecord | null>(
    null,
  );
  const [isDeletingPeriod, setIsDeletingPeriod] = useState(false);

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
      const emptyTeachers = Promise.resolve({ count: 0, results: [] as TeacherDirectoryRecord[] });
      const results = await Promise.allSettled([
        academicService.getClasses({ is_active: true }),
        classSubjectService.list({ is_active: true, limit: 100 }),
        attendanceService.getPeriods(),
        academicService.getAcademicYears(),
        isLeadership ? teacherService.getTeachers({ limit: 200 }) : emptyTeachers,
      ]);
      if (ignore) return;

      const [classResult, subjectResult, periodResult, yearResult, teacherResult] = results;
      if (classResult.status === 'fulfilled') {
        setClasses(classResult.value);
        setSelectedClassId((prev) => prev || classResult.value[0]?.id || '');
      }
      if (subjectResult.status === 'fulfilled') setClassSubjects(subjectResult.value.results);
      if (periodResult.status === 'fulfilled') {
        const sorted = [...periodResult.value].sort(sortPeriods);
        setPeriods(sorted);
      }
      if (yearResult.status === 'fulfilled') setAcademicYears(yearResult.value);
      if (teacherResult.status === 'fulfilled') {
        const teaching = teacherResult.value.results.filter(
          (teacher) => teacher.role === 'TEACHER' || teacher.role === 'HEAD_TEACHER',
        );
        setTeachers(teaching);
        setSelectedTeacherId((prev) => prev || String(teaching[0]?.membership_id ?? ''));
      }
      setWorkspaceReady(true);
      setIsLoading(false);
    }

    void loadWorkspace();
    return () => {
      ignore = true;
    };
  }, [isLeadership]);

  const activeYearId =
    academicYears.find((year) => year.is_active)?.id ?? academicYears[0]?.id ?? '';

  const loadGrid = useCallback(async () => {
    setIsLoadingGrid(true);
    try {
      const scope = isLeadership
        ? viewMode === 'class'
          ? { class_id: selectedClassId }
          : { teacher_membership_id: Number(selectedTeacherId) }
        : {};
      const params =
        isLeadership && activeYearId ? { ...scope, academic_year_id: activeYearId } : scope;
      const response = await timetableService.getAssignments({ ...params, limit: 100 });
      setAssignments(response.results);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Load failed';
      showFeedback(
        null,
        isBn ? `রুটিন লোড করা যায়নি: ${message}` : `Failed to load timetable: ${message}`,
      );
    } finally {
      setIsLoadingGrid(false);
      setGridLoaded(true);
    }
  }, [
    isLeadership,
    viewMode,
    selectedClassId,
    selectedTeacherId,
    activeYearId,
    isBn,
    showFeedback,
  ]);

  useEffect(() => {
    if (!workspaceReady) return;
    if (
      isLeadership &&
      ((viewMode === 'class' && !selectedClassId) || (viewMode === 'teacher' && !selectedTeacherId))
    ) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadGrid();
  }, [workspaceReady, isLeadership, viewMode, selectedClassId, selectedTeacherId, loadGrid]);

  const isDialogOpen = isEntryDialogOpen;
  const cellMode = cellTarget !== null;

  useEffect(() => {
    if (!isDialogOpen || !canManage || !cellForm.periodId) {
      return;
    }
    let ignore = false;

    async function checkConflicts() {
      setIsCheckingConflicts(true);
      try {
        const response = await timetableService.getAssignments({
          weekday: Number(cellForm.weekday),
          period_id: cellForm.periodId,
          limit: 100,
        });
        if (ignore) return;
        const rows = response.results.filter(
          (item) =>
            item.weekday === Number(cellForm.weekday) &&
            item.period === cellForm.periodId &&
            item.id !== editingId,
        );
        setConflicts(rows);
        const busy = new Set(rows.map((item) => item.teacher_membership_id));
        setCellForm((prev) => {
          const link = classSubjects.find(
            (item) => item.class_id === prev.classId && item.subject_id === prev.subjectId,
          );
          const available = (link?.teachers ?? []).find(
            (teacher) => teacher.is_active && !busy.has(teacher.teacher_membership_id),
          );
          if (prev.teacherMembershipId && !busy.has(Number(prev.teacherMembershipId))) {
            return prev;
          }
          return {
            ...prev,
            teacherMembershipId: available ? String(available.teacher_membership_id) : '',
          };
        });
      } catch {
        if (!ignore) setConflicts([]);
      } finally {
        if (!ignore) setIsCheckingConflicts(false);
      }
    }

    void checkConflicts();
    return () => {
      ignore = true;
    };
  }, [isDialogOpen, canManage, cellForm.weekday, cellForm.periodId, classSubjects, editingId]);

  const visiblePeriods = showInactivePeriods ? periods : periods.filter((p) => p.is_active);
  const awaitingGrid =
    !gridLoaded &&
    (isLeadership
      ? viewMode === 'class'
        ? Boolean(selectedClassId)
        : Boolean(selectedTeacherId)
      : true);
  const assignedPeriodIds = new Set(assignments.map((item) => item.period));
  const assignmentAt = (weekday: number, periodId: string) =>
    assignments.find((item) => item.weekday === weekday && item.period === periodId) ?? null;

  const linksForClass = (classId: string) =>
    classSubjects.filter((link) => link.class_id === classId && link.is_active);

  const teachersForLink = (classId: string, subjectId: string) => {
    const link = linksForClass(classId).find((item) => item.subject_id === subjectId);
    return (link?.teachers ?? []).filter((teacher) => teacher.is_active);
  };

  const busyTeacherIds = new Set(
    conflicts
      .filter(
        (item) => item.weekday === Number(cellForm.weekday) && item.period === cellForm.periodId,
      )
      .map((item) => item.teacher_membership_id),
  );
  const eligibleTeachers = teachersForLink(cellForm.classId, cellForm.subjectId).filter(
    (teacher) => !busyTeacherIds.has(teacher.teacher_membership_id),
  );
  const selectedLink = linksForClass(cellForm.classId).find(
    (link) => link.subject_id === cellForm.subjectId,
  );
  const assignableTeachers = teachers.filter(
    (teacher) =>
      !!(teacher.role === 'TEACHER' || teacher.role === 'HEAD_TEACHER') &&
      !(selectedLink?.teachers ?? []).some(
        (item) => item.is_active && item.teacher_membership_id === teacher.membership_id,
      ),
  );

  const openAssignTeacher = () => {
    setNewTeacherId(assignableTeachers[0] ? String(assignableTeachers[0].membership_id) : '');
    setAssignTeacherError(null);
    setIsAssignTeacherOpen(true);
  };

  const handleAssignTeacher = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedLink) {
      setAssignTeacherError(isBn ? 'বিষয় নির্বাচন করুন।' : 'Select a subject first.');
      return;
    }
    if (!newTeacherId) {
      setAssignTeacherError(isBn ? 'শিক্ষক নির্বাচন করুন।' : 'Select a teacher.');
      return;
    }
    setIsAssigningTeacher(true);
    setAssignTeacherError(null);
    try {
      await classSubjectService.assignTeacher(selectedLink.id, Number(newTeacherId));
      const refreshed = await classSubjectService.list({ is_active: true, limit: 100 });
      setClassSubjects(refreshed.results);
      setCellForm((prev) => ({ ...prev, teacherMembershipId: newTeacherId }));
      setIsAssignTeacherOpen(false);
      showSuccess(isBn ? 'শিক্ষক বিষয়ে যোগ করা হয়েছে।' : 'Teacher assigned to the subject.');
    } catch (err) {
      const message = getApiErrorMessage(err, isBn ? 'bn' : 'en', 'Unknown error');
      setAssignTeacherError(
        isBn ? `শিক্ষক যোগ করা যায়নি: ${message}` : `Could not assign the teacher: ${message}`,
      );
    } finally {
      setIsAssigningTeacher(false);
    }
  };

  const timeValue = (period: AttendancePeriodRecord) =>
    timeDrafts[period.id] ?? {
      start_time: period.start_time.slice(0, 5),
      end_time: period.end_time.slice(0, 5),
    };

  const handleTimeChange = (
    period: AttendancePeriodRecord,
    field: 'start_time' | 'end_time',
    value: string,
  ) => {
    setTimeDrafts((prev) => ({
      ...prev,
      [period.id]: { ...timeValue(period), [field]: value },
    }));
  };

  const refreshPeriods = useCallback(async () => {
    const refreshed = await attendanceService.getPeriods();
    const sorted = [...refreshed].sort(sortPeriods);
    setPeriods(sorted);
    return sorted;
  }, []);

  const handleSaveTimes = async () => {
    setIsSavingTimes(true);
    try {
      for (const period of visiblePeriods) {
        const draft = timeDrafts[period.id];
        if (!draft) continue;
        await attendanceService.updatePeriod(period.id, draft);
      }
      await refreshPeriods();
      setTimeDrafts({});
      showSuccess(isBn ? 'পিরিয়ডের সময় সংরক্ষিত হয়েছে।' : 'Period times saved.');
      await loadGrid();
    } catch (err) {
      const message = getApiErrorMessage(err, isBn ? 'bn' : 'en', 'Save failed');
      showFeedback(null, isBn ? `সময় সংরক্ষণ ব্যর্থ: ${message}` : `Failed to save times: ${message}`);
    } finally {
      setIsSavingTimes(false);
    }
  };

  function showSuccess(message: string) {
    showFeedback(message, null);
  }

  const openSetup = () => {
    setPeriodCount(String(periods.filter((item) => item.is_active).length || 8));
    setSetupError(null);
    setIsSetupOpen(true);
  };

  const handleSetup = async (event: React.FormEvent) => {
    event.preventDefault();
    const count = Number(periodCount);
    if (!Number.isInteger(count) || count < 1 || count > 12) {
      setSetupError(isBn ? '১–১২ এর মধ্যে পিরিয়ড সংখ্যা দিন।' : 'Enter a period count from 1 to 12.');
      return;
    }
    setIsSettingUp(true);
    setSetupError(null);
    try {
      const current = periods.filter((item) => item.is_active).sort(sortPeriods);
      const usedNumbers = new Set(
        current
          .map((item) => item.period_number)
          .filter((value): value is number => value !== null),
      );
      const created: AttendancePeriodRecord[] = [];
      let activeCount = current.length;
      while (activeCount < count) {
        const index = activeCount + 1;
        let periodNumber = 1;
        while (usedNumbers.has(periodNumber)) periodNumber += 1;
        usedNumbers.add(periodNumber);
        const startMinutes = 8 * 60 + (index - 1) * 55;
        const item = await attendanceService.createPeriod({
          name: `Period ${periodNumber}`,
          start_time: formatTime(startMinutes),
          end_time: formatTime(startMinutes + 45),
          period_number: periodNumber,
          is_active: true,
        });
        created.push(item);
        activeCount += 1;
      }
      if (created.length > 0) {
        setPeriods([...periods, ...created].sort(sortPeriods));
      }
      setIsSetupOpen(false);
      showSuccess(isBn ? `${count} টি পিরিয়ড প্রস্তুত।` : `${count} periods ready.`);
    } catch (err) {
      const message = getApiErrorMessage(err, isBn ? 'bn' : 'en', 'Save failed');
      setSetupError(isBn ? `পিরিয়ড তৈরি ব্যর্থ: ${message}` : `Failed to create periods: ${message}`);
    } finally {
      setIsSettingUp(false);
    }
  };

  const openPeriodCreate = () => {
    const active = periods.filter((item) => item.is_active).sort(sortPeriods);
    const usedNumbers = new Set(
      active.map((item) => item.period_number).filter((value): value is number => value !== null),
    );
    let periodNumber = 1;
    while (usedNumbers.has(periodNumber)) periodNumber += 1;
    const last = active[active.length - 1];
    const startMinutes = last ? toMinutes(last.end_time.slice(0, 5)) + 10 : 8 * 60;
    setPeriodDialogMode('create');
    setPeriodForm({
      id: '',
      name: isBn ? `পিরিয়ড ${periodNumber}` : `Period ${periodNumber}`,
      periodNumber: String(periodNumber),
      start_time: formatTime(Math.min(startMinutes, 23 * 60 + 14)),
      end_time: formatTime(Math.min(startMinutes + 45, 23 * 60 + 59)),
      isActive: true,
    });
    setPeriodFormError(null);
    setPeriodDialogOpen(true);
  };

  const openPeriodEdit = (period: AttendancePeriodRecord) => {
    setPeriodDialogMode('edit');
    setPeriodForm({
      id: period.id,
      name: period.name,
      periodNumber: period.period_number != null ? String(period.period_number) : '',
      start_time: period.start_time.slice(0, 5),
      end_time: period.end_time.slice(0, 5),
      isActive: period.is_active,
    });
    setPeriodFormError(null);
    setPeriodDialogOpen(true);
  };

  const handlePeriodSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!periodForm.name.trim()) {
      setPeriodFormError(isBn ? 'পিরিয়ডের নাম দিন।' : 'Enter a period name.');
      return;
    }
    if (!periodForm.start_time || !periodForm.end_time) {
      setPeriodFormError(isBn ? 'শুরু ও শেষ সময় দিন।' : 'Enter start and end times.');
      return;
    }
    if (toMinutes(periodForm.end_time) <= toMinutes(periodForm.start_time)) {
      setPeriodFormError(
        isBn ? 'শেষ সময় শুরুর সময়ের পরে হতে হবে।' : 'End time must be after the start time.',
      );
      return;
    }
    const periodNumber = periodForm.periodNumber ? Number(periodForm.periodNumber) : null;
    if (periodNumber !== null && (!Number.isInteger(periodNumber) || periodNumber < 1)) {
      setPeriodFormError(
        isBn ? 'পিরিয়ড নম্বর ১ বা তার বেশি হতে হবে।' : 'Period number must be 1 or more.',
      );
      return;
    }

    setIsSavingPeriod(true);
    setPeriodFormError(null);
    try {
      if (periodDialogMode === 'create') {
        await attendanceService.createPeriod({
          name: periodForm.name.trim(),
          start_time: periodForm.start_time,
          end_time: periodForm.end_time,
          period_number: periodNumber ?? undefined,
          is_active: periodForm.isActive,
        });
      } else {
        await attendanceService.updatePeriod(periodForm.id, {
          name: periodForm.name.trim(),
          start_time: periodForm.start_time,
          end_time: periodForm.end_time,
          period_number: periodNumber,
          is_active: periodForm.isActive,
        });
      }
      setPeriodDialogOpen(false);
      await refreshPeriods();
      await loadGrid();
      showSuccess(
        periodDialogMode === 'create'
          ? isBn
            ? 'নতুন পিরিয়ড তৈরি হয়েছে।'
            : 'New period created.'
          : isBn
            ? 'পিরিয়ড আপডেট হয়েছে।'
            : 'Period updated.',
      );
    } catch (err) {
      const message = getApiErrorMessage(err, isBn ? 'bn' : 'en', 'Save failed');
      setPeriodFormError(
        isBn ? `পিরিয়ড সংরক্ষণ ব্যর্থ: ${message}` : `Failed to save the period: ${message}`,
      );
    } finally {
      setIsSavingPeriod(false);
    }
  };

  const handleDeletePeriod = async () => {
    if (!deleteConfirmPeriod) return;
    setIsDeletingPeriod(true);
    try {
      await attendanceService.deletePeriod(deleteConfirmPeriod.id);
      setDeleteConfirmPeriod(null);
      setPeriodDialogOpen(false);
      await refreshPeriods();
      await loadGrid();
      showSuccess(isBn ? 'পিরিয়ড মুছে ফেলা হয়েছে।' : 'Period deleted.');
    } catch (err) {
      const message = getApiErrorMessage(err, isBn ? 'bn' : 'en', 'Delete failed');
      showFeedback(
        null,
        isBn ? `পিরিয়ড মুছে ফেলা যায়নি: ${message}` : `Could not delete the period: ${message}`,
      );
    } finally {
      setIsDeletingPeriod(false);
    }
  };

  const closeEntryDialog = () => {
    setIsEntryDialogOpen(false);
    setCellTarget(null);
    setEditingId(null);
    setCellError(null);
    setConflicts([]);
  };

  const openCreate = () => {
    const classId =
      viewMode === 'class' ? selectedClassId || classes[0]?.id || '' : classes[0]?.id || '';
    const firstLink = linksForClass(classId)[0];
    const preferredTeacher =
      viewMode === 'teacher' && selectedTeacherId
        ? firstLink?.teachers.find(
            (teacher) =>
              teacher.is_active && String(teacher.teacher_membership_id) === selectedTeacherId,
          )
        : undefined;
    const firstTeacher =
      preferredTeacher ?? firstLink?.teachers.find((teacher) => teacher.is_active);
    const orderedPeriods = visiblePeriods.length > 0 ? visiblePeriods : periods;

    let defaultWeekday = '0';
    let defaultPeriodId = orderedPeriods[0]?.id ?? '';
    outer: for (const day of WEEKDAYS) {
      for (const period of orderedPeriods) {
        const occupied = assignments.some(
          (item) =>
            item.class_id === classId && item.weekday === day.value && item.period === period.id,
        );
        if (!occupied) {
          defaultWeekday = String(day.value);
          defaultPeriodId = period.id;
          break outer;
        }
      }
    }

    setCellTarget(null);
    setEditingId(null);
    setConflicts([]);
    setCellForm({
      classId,
      subjectId: firstLink?.subject_id ?? '',
      teacherMembershipId: firstTeacher ? String(firstTeacher.teacher_membership_id) : '',
      periodId: defaultPeriodId,
      weekday: defaultWeekday,
    });
    setCellError(null);
    setIsEntryDialogOpen(true);
  };

  const openCell = (weekday: number, periodId: string) => {
    const classId =
      viewMode === 'teacher'
        ? (assignments.find((item) => item.teacher_membership_id === Number(selectedTeacherId))
            ?.class_id ??
          classes[0]?.id ??
          '')
        : selectedClassId || classes[0]?.id || '';
    const firstLink = linksForClass(classId)[0];
    const eligibleTeacher =
      viewMode === 'teacher' && selectedTeacherId
        ? teachersForLink(classId, firstLink?.subject_id ?? '').find(
            (teacher) => String(teacher.teacher_membership_id) === selectedTeacherId,
          )
        : undefined;
    const firstTeacher = firstLink?.teachers.find((teacher) => teacher.is_active);
    setCellTarget({ weekday, periodId });
    setEditingId(null);
    setConflicts([]);
    setCellForm({
      classId,
      subjectId: firstLink?.subject_id ?? '',
      teacherMembershipId: eligibleTeacher
        ? String(eligibleTeacher.teacher_membership_id)
        : firstTeacher
          ? String(firstTeacher.teacher_membership_id)
          : '',
      periodId,
      weekday: String(weekday),
    });
    setCellError(null);
    setIsEntryDialogOpen(true);
  };

  const openEditCell = (row: TimetableAssignmentRecord) => {
    setEditingId(row.id);
    setCellTarget({ weekday: row.weekday, periodId: row.period });
    setConflicts([]);
    setCellForm({
      classId: row.class_id,
      subjectId: row.subject_id,
      teacherMembershipId: String(row.teacher_membership_id),
      periodId: row.period,
      weekday: String(row.weekday),
    });
    setCellError(null);
    setIsEntryDialogOpen(true);
  };

  const handleCellClassChange = (classId: string) => {
    const firstLink = linksForClass(classId)[0];
    const linkTeachers = (firstLink?.teachers ?? []).filter((teacher) => teacher.is_active);
    const firstTeacher =
      linkTeachers.find((teacher) => !busyTeacherIds.has(teacher.teacher_membership_id)) ??
      linkTeachers[0];
    setCellForm((prev) => ({
      ...prev,
      classId,
      subjectId: firstLink?.subject_id ?? '',
      teacherMembershipId: firstTeacher ? String(firstTeacher.teacher_membership_id) : '',
    }));
    setCellError(null);
  };

  const handleCellSubjectChange = (subjectId: string) => {
    const linkTeachers = teachersForLink(cellForm.classId, subjectId);
    const firstTeacher =
      linkTeachers.find((teacher) => !busyTeacherIds.has(teacher.teacher_membership_id)) ??
      linkTeachers[0];
    setCellForm((prev) => ({
      ...prev,
      subjectId,
      teacherMembershipId: firstTeacher ? String(firstTeacher.teacher_membership_id) : '',
    }));
    setCellError(null);
  };

  const handleSaveCell = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!cellForm.periodId) {
      setCellError(
        isBn
          ? 'আগে একটি সক্রিয় পিরিয়ড যোগ বা নির্বাচন করুন।'
          : 'Add or select an active period first.',
      );
      return;
    }
    if (!cellForm.classId) {
      setCellError(isBn ? 'শ্রেণি নির্বাচন করুন।' : 'Select a class.');
      return;
    }
    if (!cellForm.subjectId) {
      setCellError(
        isBn
          ? 'এই শ্রেণিতে কোনো বিষয় যুক্ত নেই। আগে Subjects পেজ থেকে বিষয় যোগ করুন।'
          : 'This class has no linked subjects. Add one from the Subjects page first.',
      );
      return;
    }
    if (!cellForm.teacherMembershipId) {
      setCellError(
        isBn
          ? 'এই শ্রেণি-বিষয়ে শিক্ষক যুক্ত করা নেই। Subjects পেজ থেকে শিক্ষক যোগ করুন।'
          : 'No teacher is assigned to this class subject. Add one from the Subjects page.',
      );
      return;
    }
    if (busyTeacherIds.has(Number(cellForm.teacherMembershipId))) {
      setCellError(
        isBn
          ? 'এই শিক্ষক ওই পিরিয়ডে অন্য ক্লাসে ব্যস্ত। অন্য শিক্ষক নির্বাচন করুন।'
          : 'This teacher is busy in another class during this period. Select another teacher.',
      );
      return;
    }
    setIsSavingCell(true);
    setCellError(null);
    try {
      const payload = {
        subject_id: cellForm.subjectId,
        teacher_membership_id: Number(cellForm.teacherMembershipId),
        period_id: cellForm.periodId,
        weekday: Number(cellForm.weekday),
      };
      if (editingId) {
        await timetableService.updateAssignment(editingId, payload);
        closeEntryDialog();
        await loadGrid();
        showSuccess(isBn ? 'রুটিন এন্ট্রি সফলভাবে আপডেট হয়েছে।' : 'Timetable entry updated.');
      } else {
        await timetableService.createAssignment({
          academic_year_id: activeYearId,
          class_id: cellForm.classId,
          ...payload,
        });
        closeEntryDialog();
        await loadGrid();
        showSuccess(isBn ? 'রুটিন এন্ট্রি সফলভাবে তৈরি হয়েছে।' : 'Timetable entry created.');
      }
    } catch (err) {
      const message = getApiErrorMessage(err, isBn ? 'bn' : 'en', 'Save failed');
      const localized = isBn
        ? `রুটিন সংরক্ষণ ব্যর্থ: ${message}`
        : `Failed to save timetable entry: ${message}`;
      setCellError(localized);
      showFeedback(null, localized);
    } finally {
      setIsSavingCell(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await timetableService.deleteAssignment(id);
      await loadGrid();
      showSuccess(isBn ? 'রুটিন এন্ট্রি মুছে ফেলা হয়েছে।' : 'Timetable entry removed.');
    } catch (err) {
      const message = getApiErrorMessage(err, isBn ? 'bn' : 'en', 'Delete failed');
      showFeedback(null, isBn ? `মুছে ফেলা ব্যর্থ: ${message}` : `Delete failed: ${message}`);
    }
  };

  const teachingTeachers = teachers.filter(
    (teacher) => teacher.role === 'TEACHER' || teacher.role === 'HEAD_TEACHER',
  );

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'সাপ্তাহিক ক্লাস' : 'Weekly classes'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(assignments.length, isBn ? 'bn' : 'en')}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'সক্রিয় পিরিয়ড' : 'Active periods'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(periods.filter((item) => item.is_active).length, isBn ? 'bn' : 'en')}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="p-4">
            <p className="text-xs text-slate-500">{isBn ? 'শিক্ষক' : 'Teachers'}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatNumber(
                new Set(assignments.map((item) => item.teacher_membership_id)).size,
                isBn ? 'bn' : 'en',
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      {isLeadership && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label={isBn ? 'রুটিন প্রকার' : 'Timetable view'}
            className="inline-flex rounded-lg border border-slate-200 p-1 dark:border-slate-700"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'class'}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'class'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
              onClick={() => setViewMode('class')}
            >
              {isBn ? 'শ্রেণিভিত্তিক' : 'Class-wise'}
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'teacher'}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'teacher'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
              onClick={() => setViewMode('teacher')}
            >
              {isBn ? 'শিক্ষকভিত্তিক' : 'Teacher-wise'}
            </button>
          </div>
          <Button variant="primary" className="h-10 gap-1.5" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>{isBn ? 'রুটিন এন্ট্রি যোগ করুন' : 'Add timetable entry'}</span>
          </Button>
        </div>
      )}

      {isLeadership && viewMode === 'class' && (
        <div className="flex flex-wrap gap-2">
          {classes.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={selectedClassId === item.id}
              onClick={() => setSelectedClassId(item.id)}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                selectedClassId === item.id
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}

      {isLeadership && viewMode === 'teacher' && (
        <div className="w-full sm:w-72">
          <Select
            id="timetable-teacher-filter"
            label={isBn ? 'শিক্ষক নির্বাচন করুন' : 'Select teacher'}
            value={selectedTeacherId}
            onChange={(event) => setSelectedTeacherId(event.target.value)}
            options={teachingTeachers.map((teacher) => ({
              value: String(teacher.membership_id),
              label: isBn
                ? teacher.name_bn || teacher.name_en || teacher.phone_number
                : teacher.name_en || teacher.name_bn || teacher.phone_number,
            }))}
            placeholder={
              teachingTeachers.length === 0
                ? isBn
                  ? 'কোনো শিক্ষক পাওয়া যায়নি'
                  : 'No teachers found'
                : isBn
                  ? 'শিক্ষক নির্বাচন করুন'
                  : 'Select a teacher'
            }
          />
        </div>
      )}

      {!isLeadership && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isBn ? 'আপনার নিজস্ব রুটিন নিচে দেখানো হচ্ছে।' : 'Only your own routine is shown below.'}
        </p>
      )}

      {isLoading || isLoadingGrid || awaitingGrid ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>{isBn ? 'রুটিন লোড হচ্ছে...' : 'Loading timetable...'}</span>
        </div>
      ) : visiblePeriods.length === 0 && assignments.length === 0 ? (
        <EmptyState
          title={isBn ? 'এই রুটিনে কোনো ক্লাস নেই' : 'No classes in this routine'}
          description={
            canManage
              ? isBn
                ? 'পিরিয়ড সংখ্যা নির্বাচন করে সাপ্তাহিক রুটিন তৈরি করুন।'
                : 'Choose the period count to build the weekly routine.'
              : isBn
                ? 'এখনো কোনো রুটিন এন্ট্রি যোগ করা হয়নি।'
                : 'No timetable entries have been added yet.'
          }
          icon={<CalendarDays className="h-6 w-6" />}
          actionLabel={canManage ? (isBn ? 'রুটিন তৈরি করুন' : 'Create routine') : undefined}
          onAction={canManage ? openSetup : undefined}
        />
      ) : (
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-bold">
              {isLeadership && viewMode === 'class'
                ? classes.find((item) => item.id === selectedClassId)?.name
                : isLeadership && viewMode === 'teacher'
                  ? teachingTeachers.find(
                      (teacher) => String(teacher.membership_id) === selectedTeacherId,
                    )?.name_bn ||
                    teachingTeachers.find(
                      (teacher) => String(teacher.membership_id) === selectedTeacherId,
                    )?.name_en
                  : isBn
                    ? 'আমার রুটিন'
                    : 'My routine'}
            </CardTitle>
            {canManage && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">
                  <Clock3 className="mr-1 h-3 w-3" />
                  {isBn ? 'পিরিয়ড হেডারে ক্লিক করে সম্পাদনা' : 'Click a period header to edit'}
                </Badge>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-pressed={showInactivePeriods}
                  onClick={() => setShowInactivePeriods((prev) => !prev)}
                >
                  {isBn ? 'নিষ্ক্রিয় পিরিয়ড' : 'Inactive periods'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={openPeriodCreate}
                  disabled={isSavingTimes || isSavingPeriod}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  {isBn ? 'পিরিয়ড যোগ' : 'Add period'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={openSetup}
                  disabled={isSavingTimes}
                >
                  {isBn ? 'পিরিয়ড সংখ্যা' : 'Period count'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => void handleSaveTimes()}
                  disabled={Object.keys(timeDrafts).length === 0 || isSavingTimes}
                >
                  {isSavingTimes
                    ? isBn
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : isBn
                      ? 'সময় সংরক্ষণ'
                      : 'Save times'}
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="border border-slate-200 px-2 py-2 text-left dark:border-slate-700"
                    >
                      {isBn ? 'পিরিয়ড' : 'Period'}
                    </th>
                    <th
                      scope="col"
                      className="border border-slate-200 px-2 py-2 text-left dark:border-slate-700"
                    >
                      {isBn ? 'শুরু' : 'Start'}
                    </th>
                    <th
                      scope="col"
                      className="border border-slate-200 px-2 py-2 text-left dark:border-slate-700"
                    >
                      {isBn ? 'শেষ' : 'End'}
                    </th>
                    {WEEKDAYS.map((day) => (
                      <th
                        key={day.value}
                        scope="col"
                        className="border border-slate-200 px-2 py-2 text-left dark:border-slate-700"
                      >
                        {isBn ? day.bn : day.en}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visiblePeriods.map((period) => {
                    const draft = timeValue(period);
                    return (
                      <tr key={period.id}>
                        <th
                          scope="row"
                          className="border border-slate-200 p-1 text-left font-medium dark:border-slate-700"
                        >
                          <button
                            type="button"
                            aria-label={`${isBn ? 'পিরিয়ড সম্পাদনা' : 'Edit period'}: ${period.name}`}
                            disabled={!canManage}
                            onClick={() => openPeriodEdit(period)}
                            className="group flex min-h-[44px] w-full flex-col items-start justify-center gap-0.5 rounded px-2 py-1 text-left transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:hover:bg-slate-800/60 dark:disabled:hover:bg-transparent"
                          >
                            <span className="flex items-center gap-1.5">
                              <span>{period.name}</span>
                              <Pencil
                                className="h-3 w-3 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                                aria-hidden="true"
                              />
                            </span>
                            <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                              {draft.start_time}–{draft.end_time}
                            </span>
                          </button>
                          {!period.is_active && (
                            <Badge variant="warning" size="sm" className="ml-2">
                              {isBn ? 'নিষ্ক্রিয়' : 'Inactive'}
                            </Badge>
                          )}
                        </th>
                        <td className="border border-slate-200 p-1 dark:border-slate-700">
                          <Input
                            type="time"
                            aria-label={`${period.name} ${isBn ? 'শুরু' : 'start'}`}
                            value={draft.start_time}
                            disabled={!canManage || isSavingTimes}
                            onInput={(event) =>
                              handleTimeChange(period, 'start_time', event.currentTarget.value)
                            }
                            className="h-8 min-h-8 px-1 text-xs"
                          />
                        </td>
                        <td className="border border-slate-200 p-1 dark:border-slate-700">
                          <Input
                            type="time"
                            aria-label={`${period.name} ${isBn ? 'শেষ' : 'end'}`}
                            value={draft.end_time}
                            disabled={!canManage || isSavingTimes}
                            onInput={(event) =>
                              handleTimeChange(period, 'end_time', event.currentTarget.value)
                            }
                            className="h-8 min-h-8 px-1 text-xs"
                          />
                        </td>
                        {WEEKDAYS.map((day) => {
                          const row = assignmentAt(day.value, period.id);
                          if (!row) {
                            return (
                              <td
                                key={day.value}
                                className="border border-slate-200 p-1 dark:border-slate-700"
                              >
                                {canManage ? (
                                  <button
                                    type="button"
                                    aria-label={`${isBn ? day.bn : day.en} · ${period.name} · ${
                                      isBn ? 'রুটিন যোগ করুন' : 'Add timetable entry'
                                    }`}
                                    onClick={() => openCell(day.value, period.id)}
                                    className="flex min-h-[44px] w-full items-center justify-center rounded text-lg text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-emerald-950/40"
                                  >
                                    +
                                  </button>
                                ) : (
                                  <div
                                    aria-label={isBn ? 'খালি পিরিয়ড' : 'Free period'}
                                    className="flex min-h-[44px] w-full items-center justify-center text-xs text-slate-300 dark:text-slate-700"
                                  >
                                    —
                                  </div>
                                )}
                              </td>
                            );
                          }
                          return (
                            <td
                              key={day.value}
                              className="border border-slate-200 p-1 align-top dark:border-slate-700"
                            >
                              <div
                                className={`rounded border border-emerald-200/70 bg-emerald-50 p-2 dark:border-emerald-800/60 dark:bg-emerald-950/60 ${
                                  canManage
                                    ? 'cursor-pointer transition-colors hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50'
                                    : ''
                                }`}
                                onClick={canManage ? () => openEditCell(row) : undefined}
                              >
                                <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-200">
                                  {row.subject_name}
                                </p>
                                <p className="mt-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                                  {viewMode === 'teacher'
                                    ? row.class_name || '—'
                                    : row.teacher_name || '—'}
                                </p>
                                {canManage && (
                                  <button
                                    type="button"
                                    aria-label={isBn ? 'রুটিন এন্ট্রি মুছুন' : 'Delete timetable entry'}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      void handleDelete(row.id);
                                    }}
                                    className="mt-1 text-rose-600 hover:text-rose-700 dark:text-rose-400"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {assignedPeriodIds.size !== visiblePeriods.length && canManage && (
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? '+ চিহ্নিত ঘরে ক্লিক করে বিষয় ও শিক্ষক নির্বাচন করুন।'
                  : 'Click a + cell to choose a subject and teacher.'}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={isSetupOpen} onOpenChange={setIsSetupOpen}>
        <DialogContent onClose={() => setIsSetupOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'পিরিয়ড সংখ্যা নির্বাচন' : 'Select period count'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'এই সংখ্যা অনুযায়ী সাপ্তাহিক রুটিনের সারি তৈরি হবে। সময় পরে সম্পাদনা করা যাবে।'
                : 'Rows will be generated for this many periods. Times can be edited afterwards.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSetup} className="space-y-3">
            <Input
              type="number"
              min={1}
              max={12}
              aria-label={isBn ? 'পিরিয়ড সংখ্যা' : 'Period count'}
              value={periodCount}
              onChange={(event) => setPeriodCount(event.target.value)}
              required
            />
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              {isBn
                ? 'পিরিয়ডের সময় সারা প্রতিষ্ঠানের উপস্থিতিতেও ব্যবহৃত হয়। সময় পরিবর্তন সব শ্রেণিকে প্রভাবিত করবে।'
                : 'Period times are shared with attendance across the institution; changes affect every class.'}
            </p>
            {setupError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {setupError}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsSetupOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isSettingUp}>
                {isSettingUp
                  ? isBn
                    ? 'তৈরি হচ্ছে...'
                    : 'Creating...'
                  : isBn
                    ? 'রুটিন তৈরি করুন'
                    : 'Create routine'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={periodDialogOpen} onOpenChange={setPeriodDialogOpen}>
        <DialogContent onClose={() => setPeriodDialogOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {periodDialogMode === 'create'
                ? isBn
                  ? 'নতুন পিরিয়ড'
                  : 'New period'
                : isBn
                  ? 'পিরিয়ড সম্পাদনা'
                  : 'Edit period'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'পিরিয়ডের নাম, সময় ও অবস্থা পরিবর্তন করুন। সময় পরিবর্তন সারা প্রতিষ্ঠানের উপস্থিতিতে প্রভাবিত করবে।'
                : 'Change the period name, times and status. Time changes affect attendance across the institution.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePeriodSubmit} className="space-y-3">
            <Input
              id="period-name"
              label={isBn ? 'পিরিয়ডের নাম' : 'Period name'}
              value={periodForm.name}
              onChange={(event) => {
                setPeriodForm((prev) => ({ ...prev, name: event.target.value }));
                setPeriodFormError(null);
              }}
              disabled={isSavingPeriod}
              required
            />
            <Input
              id="period-number"
              type="number"
              min={1}
              label={isBn ? 'পিরিয়ড নম্বর' : 'Period number'}
              value={periodForm.periodNumber}
              onChange={(event) => {
                setPeriodForm((prev) => ({ ...prev, periodNumber: event.target.value }));
                setPeriodFormError(null);
              }}
              disabled={isSavingPeriod}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                id="period-start"
                type="time"
                label={isBn ? 'শুরু' : 'Start time'}
                value={periodForm.start_time}
                onChange={(event) => {
                  setPeriodForm((prev) => ({ ...prev, start_time: event.target.value }));
                  setPeriodFormError(null);
                }}
                disabled={isSavingPeriod}
                required
              />
              <Input
                id="period-end"
                type="time"
                label={isBn ? 'শেষ' : 'End time'}
                value={periodForm.end_time}
                onChange={(event) => {
                  setPeriodForm((prev) => ({ ...prev, end_time: event.target.value }));
                  setPeriodFormError(null);
                }}
                disabled={isSavingPeriod}
                required
              />
            </div>
            <Checkbox
              id="period-active"
              checked={periodForm.isActive}
              onChange={(event) =>
                setPeriodForm((prev) => ({ ...prev, isActive: event.target.checked }))
              }
              label={isBn ? 'সক্রিয় পিরিয়ড' : 'Active period'}
              description={
                isBn
                  ? 'নিষ্ক্রিয় করলে পিরিয়ডটি রুটিন ও উপস্থিতিতে দেখাবে না, তবে তথ্য থেকে যাবে।'
                  : 'Deactivated periods are hidden from the routine and attendance, but their data is kept.'
              }
              disabled={isSavingPeriod}
            />
            {periodFormError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {periodFormError}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              {periodDialogMode === 'edit' && (
                <Button
                  type="button"
                  variant="destructive"
                  className="mr-auto"
                  disabled={isSavingPeriod}
                  onClick={() =>
                    setDeleteConfirmPeriod(
                      periods.find((item) => item.id === periodForm.id) ?? null,
                    )
                  }
                >
                  <Trash2 className="mr-1 h-4 w-4" />
                  {isBn ? 'মুছুন' : 'Delete'}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setPeriodDialogOpen(false)}
                disabled={isSavingPeriod}
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" isLoading={isSavingPeriod}>
                {isBn ? 'সংরক্ষণ' : 'Save'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={deleteConfirmPeriod !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteConfirmPeriod(null);
        }}
        title={isBn ? 'পিরিয়ড মুছবেন?' : 'Delete this period?'}
        description={
          isBn
            ? `${deleteConfirmPeriod?.name ?? ''} স্থায়ীভাবে মুছে ফেলা হবে। রুটিন বা উপস্থিতিতে ব্যবহৃত পিরিয়ড মুছা যায় না — সেক্ষেত্রে পিরিয়ডটি নিষ্ক্রিয় করুন।`
            : `${deleteConfirmPeriod?.name ?? ''} will be permanently deleted. Periods used in the timetable or attendance cannot be deleted — deactivate them instead.`
        }
        confirmLabel={isBn ? 'মুছে ফেলুন' : 'Delete'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
        variant="danger"
        isLoading={isDeletingPeriod}
        onConfirm={handleDeletePeriod}
      />

      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            closeEntryDialog();
          }
        }}
      >
        <DialogContent onClose={closeEntryDialog}>
          <DialogHeader>
            <DialogTitle>
              {editingId
                ? isBn
                  ? 'রুটিন এন্ট্রি সম্পাদনা'
                  : 'Edit Timetable Entry'
                : isBn
                  ? 'রুটিন এন্ট্রি তৈরি'
                  : 'Create Timetable Entry'}
            </DialogTitle>
            <DialogDescription>
              {cellMode
                ? isBn
                  ? 'বিষয় ও শিক্ষক নির্বাচন করুন।'
                  : 'Select subject and teacher.'
                : isBn
                  ? 'শ্রেণি, বিষয়, শিক্ষক, পিরিয়ড ও বার নির্বাচন করুন।'
                  : 'Select class, subject, teacher, period and weekday.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCell} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {!cellMode && (
                <>
                  <Select
                    aria-label={isBn ? 'শিক্ষাবর্ষ' : 'Academic year'}
                    value={activeYearId}
                    onChange={() => undefined}
                    options={academicYears.map((year) => ({ value: year.id, label: year.name }))}
                    disabled
                  />
                  <Select
                    aria-label={isBn ? 'শ্রেণি' : 'Class'}
                    value={cellForm.classId}
                    onChange={(event) => handleCellClassChange(event.target.value)}
                    options={classes.map((item) => ({ value: item.id, label: item.name }))}
                  />
                </>
              )}
              <Select
                aria-label={isBn ? 'বিষয়' : 'Subject'}
                value={cellForm.subjectId}
                onChange={(event) => handleCellSubjectChange(event.target.value)}
                options={linksForClass(cellForm.classId).map((link) => ({
                  value: link.subject_id,
                  label: link.subject_code
                    ? `${link.subject_name} (${link.subject_code})`
                    : link.subject_name,
                }))}
                placeholder={
                  linksForClass(cellForm.classId).length === 0
                    ? isBn
                      ? 'এই শ্রেণিতে বিষয় যুক্ত নেই'
                      : 'No subjects linked to this class'
                    : isBn
                      ? 'বিষয় নির্বাচন করুন'
                      : 'Select a subject'
                }
              />
              <Select
                aria-label={isBn ? 'শিক্ষক' : 'Teacher'}
                value={cellForm.teacherMembershipId}
                onChange={(event) => {
                  setCellForm((prev) => ({ ...prev, teacherMembershipId: event.target.value }));
                  setCellError(null);
                }}
                options={teachersForLink(cellForm.classId, cellForm.subjectId).map((teacher) => {
                  const isBusy = busyTeacherIds.has(teacher.teacher_membership_id);
                  return {
                    value: String(teacher.teacher_membership_id),
                    label: isBusy
                      ? `${teacher.teacher_name} — ${
                          isBn ? 'এই পিরিয়ডে অন্য ক্লাসে ব্যস্ত' : 'Busy in another class this period'
                        }`
                      : teacher.teacher_name,
                    disabled: isBusy,
                  };
                })}
                placeholder={
                  eligibleTeachers.length === 0
                    ? isBn
                      ? 'এই পিরিয়ডে কোনো শিক্ষক পাওয়া যায়নি'
                      : 'No teacher available in this period'
                    : isBn
                      ? 'শিক্ষক নির্বাচন করুন'
                      : 'Select a teacher'
                }
              />
              {!isCheckingConflicts && selectedLink && eligibleTeachers.length === 0 && (
                <div className="col-span-2 rounded-lg border border-amber-200 bg-amber-50 p-2 dark:border-amber-900/60 dark:bg-amber-950/30">
                  <p className="mb-2 text-[11px] text-amber-800 dark:text-amber-200">
                    {isBn
                      ? 'এই বিষয়ে কোনো শিক্ষক নেই বা সব শিক্ষক ব্যস্ত। এখনই একজন শিক্ষক যোগ করুন।'
                      : 'No teacher is assigned to this subject, or all are busy. Assign one now.'}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={openAssignTeacher}
                    disabled={assignableTeachers.length === 0}
                    className="gap-1"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {isBn ? 'নতুন শিক্ষক যোগ করুন' : 'Assign a new teacher'}
                  </Button>
                </div>
              )}
              {!cellMode && (
                <>
                  <Select
                    aria-label={isBn ? 'পিরিয়ড' : 'Period'}
                    value={cellForm.periodId}
                    onChange={(event) => {
                      setConflicts([]);
                      setCellForm((prev) => ({ ...prev, periodId: event.target.value }));
                      setCellError(null);
                    }}
                    placeholder={
                      periods.length === 0
                        ? isBn
                          ? 'কোনো পিরিয়ড যোগ করা হয়নি'
                          : 'No periods configured'
                        : undefined
                    }
                    options={periods.map((period) => ({
                      value: period.id,
                      label: `${period.name} (${period.start_time.slice(0, 5)}–${period.end_time.slice(0, 5)})`,
                    }))}
                  />
                  <Select
                    aria-label={isBn ? 'বার' : 'Weekday'}
                    value={cellForm.weekday}
                    onChange={(event) => {
                      setConflicts([]);
                      setCellForm((prev) => ({ ...prev, weekday: event.target.value }));
                      setCellError(null);
                    }}
                    options={WEEKDAYS.map((day) => ({
                      value: String(day.value),
                      label: isBn ? day.bn : day.en,
                    }))}
                  />
                </>
              )}
            </div>
            {!cellMode && isCheckingConflicts && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBn ? 'শিক্ষকের ব্যস্ততা যাচাই করা হচ্ছে...' : 'Checking teacher availability...'}
              </p>
            )}
            {!cellMode && !isCheckingConflicts && busyTeacherIds.size > 0 && (
              <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                {isBn
                  ? `${busyTeacherIds.size} জন শিক্ষক এই পিরিয়ডে অন্য ক্লাসে ব্যস্ত—তাদের নির্বাচন করা যাবে না।`
                  : `${busyTeacherIds.size} teacher(s) are busy in another class this period and cannot be selected.`}
              </p>
            )}
            {cellError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{cellError}</span>
              </div>
            )}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={closeEntryDialog}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isSavingCell}>
                {isSavingCell
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : editingId
                    ? isBn
                      ? 'পরিবর্তন সংরক্ষণ করুন'
                      : 'Save changes'
                    : isBn
                      ? 'সংরক্ষণ করুন'
                      : 'Save entry'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isAssignTeacherOpen} onOpenChange={setIsAssignTeacherOpen}>
        <DialogContent onClose={() => setIsAssignTeacherOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'এই বিষয়ে শিক্ষক যোগ করুন' : 'Assign teacher to this subject'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'নির্বাচিত শিক্ষক এই শ্রেণির বিষয়ে যোগ হবে এবং পরে রুটিনে ব্যবহার করা যাবে।'
                : 'The selected teacher will be added to this class subject and can then be scheduled.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssignTeacher} className="space-y-3">
            <Select
              id="new-subject-teacher"
              aria-label={isBn ? 'নতুন শিক্ষক' : 'New teacher'}
              value={newTeacherId}
              onChange={(event) => setNewTeacherId(event.target.value)}
              options={assignableTeachers.map((teacher) => ({
                value: String(teacher.membership_id),
                label: isBn
                  ? teacher.name_bn || teacher.name_en || teacher.phone_number
                  : teacher.name_en || teacher.name_bn || teacher.phone_number,
              }))}
              placeholder={
                assignableTeachers.length === 0
                  ? isBn
                    ? 'যোগ করার মতো শিক্ষক নেই'
                    : 'No assignable teachers left'
                  : isBn
                    ? 'শিক্ষক নির্বাচন করুন'
                    : 'Select a teacher'
              }
              disabled={isAssigningTeacher}
            />
            {assignTeacherError && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {assignTeacherError}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAssignTeacherOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isAssigningTeacher}>
                {isAssigningTeacher
                  ? isBn
                    ? 'যোগ হচ্ছে...'
                    : 'Assigning...'
                  : isBn
                    ? 'যোগ করুন'
                    : 'Assign'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
