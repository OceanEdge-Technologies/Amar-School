'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { teacherService } from '@/lib/api/teacher-service';
import { TeacherDirectoryRecord } from '@/lib/api/types';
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
import { BookOpen, CheckCircle2, Pencil, Plus, RefreshCw, Trash2, UserPlus, X } from 'lucide-react';

interface SubjectItem {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
}

interface TeacherOption {
  profileId: string;
  name: string;
  subjects: string[];
}

const MANAGE_ROLES = ['HEAD_TEACHER', 'COACHING_DIRECTOR', 'AUTHORIZED_STAFF'];

export function SubjectsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();
  const canManage = MANAGE_ROLES.includes(currentRole);

  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const [assignSelection, setAssignSelection] = useState<Record<string, string>>({});

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editing, setEditing] = useState<SubjectItem | null>(null);
  const [formData, setFormData] = useState({ name: '', code: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [subjectData, teacherData] = await Promise.all([
        teacherService.getSubjects(),
        teacherService.getTeachers({ limit: 200 }),
      ]);
      setSubjects(
        subjectData.results.map((subject) => ({
          id: subject.id,
          name: subject.name,
          code: subject.code,
          isActive: subject.is_active,
        })),
      );
      setTeachers(
        teacherData.results
          .filter((teacher: TeacherDirectoryRecord) => Boolean(teacher.profile_id))
          .map((teacher: TeacherDirectoryRecord) => ({
            profileId: teacher.profile_id as string,
            name: isBn
              ? teacher.name_bn || teacher.name_en || teacher.phone_number
              : teacher.name_en || teacher.name_bn || teacher.phone_number,
            subjects: teacher.subjects.map((subject) => subject.id),
          })),
      );
    } catch (err) {
      setLoadError(
        isBn
          ? `বিষয়ের তালিকা লোড করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not load subjects: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setIsLoading(false);
    }
  }, [isBn]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setFormData({ name: '', code: '' });
    setFormError(null);
    setIsCreateOpen(true);
  };

  const openEdit = (subject: SubjectItem) => {
    setFormData({ name: subject.name, code: subject.code });
    setFormError(null);
    setEditing(subject);
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = formData.name.trim();
    if (!name) {
      setFormError(isBn ? 'বিষয়ের নাম দিন।' : 'Enter the subject name.');
      return;
    }
    setBusyId('create');
    setActionError(null);
    try {
      await teacherService.createSubject({ name, code: formData.code.trim() });
      setIsCreateOpen(false);
      setSuccessMessage(isBn ? `"${name}" বিষয়টি যুক্ত হয়েছে।` : `Subject "${name}" added.`);
      await loadData();
    } catch (err) {
      setFormError(
        isBn
          ? `বিষয় তৈরি করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not create subject: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    const name = formData.name.trim();
    if (!name) {
      setFormError(isBn ? 'বিষয়ের নাম দিন।' : 'Enter the subject name.');
      return;
    }
    setBusyId(editing.id);
    try {
      await teacherService.updateSubject(editing.id, { name, code: formData.code.trim() });
      setSuccessMessage(
        isBn ? 'বিষয়ের তথ্য হালনাগাদ হয়েছে।' : 'Subject details updated successfully.',
      );
      setEditing(null);
      await loadData();
    } catch (err) {
      setFormError(
        isBn
          ? `হালনাগাদ করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not update: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (subject: SubjectItem) => {
    setBusyId(subject.id);
    setActionError(null);
    try {
      if (subject.isActive) {
        await teacherService.deactivateSubject(subject.id);
        setSuccessMessage(
          isBn ? `"${subject.name}" নিষ্ক্রিয় করা হয়েছে।` : `"${subject.name}" deactivated.`,
        );
      } else {
        await teacherService.updateSubject(subject.id, { is_active: true });
        setSuccessMessage(
          isBn ? `"${subject.name}" পুনরায় সক্রিয় হয়েছে।` : `"${subject.name}" reactivated.`,
        );
      }
      await loadData();
    } catch (err) {
      setActionError(
        isBn
          ? `পরিবর্তন সংরক্ষণ করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not save the change: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleAssign = async (subject: SubjectItem) => {
    const profileId = assignSelection[subject.id];
    if (!profileId) {
      setActionError(isBn ? 'আগে একজন শিক্ষক নির্বাচন করুন।' : 'Select a teacher first.');
      return;
    }
    setBusyId(subject.id);
    setActionError(null);
    try {
      await teacherService.assignSubject(profileId, subject.id);
      setAssignSelection((prev) => ({ ...prev, [subject.id]: '' }));
      setSuccessMessage(
        isBn ? `"${subject.name}" শিক্ষককে বরাদ্দ করা হয়েছে।` : `"${subject.name}" assigned.`,
      );
      await loadData();
    } catch (err) {
      setActionError(
        isBn
          ? `বরাদ্দ করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not assign: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleUnassign = async (subject: SubjectItem, profileId: string) => {
    setBusyId(subject.id);
    setActionError(null);
    try {
      await teacherService.unassignSubject(profileId, subject.id);
      setSuccessMessage(isBn ? 'বরাদ্দ বাতিল করা হয়েছে।' : 'Subject assignment removed.');
      await loadData();
    } catch (err) {
      setActionError(
        isBn
          ? `বরাদ্দ বাতিল করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Could not remove assignment: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const filteredSubjects = subjects.filter((subject) => {
    if (!showInactive && !subject.isActive) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return subject.name.toLowerCase().includes(query) || subject.code.toLowerCase().includes(query);
  });

  const activeCount = subjects.filter((subject) => subject.isActive).length;
  const assignedTeachersFor = (subjectId: string) =>
    teachers.filter((teacher) => teacher.subjects.includes(subjectId));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="bg-primary/10 text-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <CardTitle>{isBn ? 'বিষয় তালিকা' : 'Subject Catalogue'}</CardTitle>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {isBn
                  ? 'প্রতিষ্ঠানের বিষয় তৈরি করুন, হালনাগাদ করুন এবং শিক্ষকদের বরাদ্দ করুন।'
                  : 'Create and maintain institution subjects and assign them to teachers.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => void loadData()} disabled={isLoading}>
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="ml-2">{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
            </Button>
            {canManage && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                <span className="ml-2">{isBn ? 'নতুন বিষয়' : 'New Subject'}</span>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn ? 'মোট বিষয়' : 'Total subjects'}
              </p>
              <p className="text-lg font-semibold">{subjects.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn ? 'সক্রিয়' : 'Active'}
              </p>
              <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                {activeCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn ? 'নিষ্ক্রিয়' : 'Inactive'}
              </p>
              <p className="text-lg font-semibold text-slate-500">
                {subjects.length - activeCount}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1">
              <Input
                aria-label={isBn ? 'বিষয় খুঁজুন' : 'Search subjects'}
                placeholder={isBn ? 'নাম বা কোড দিয়ে খুঁজুন...' : 'Search by name or code...'}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Checkbox
                checked={showInactive}
                onChange={(event) => setShowInactive(event.target.checked)}
                aria-label={isBn ? 'নিষ্ক্রিয় বিষয়ও দেখান' : 'Show inactive subjects'}
              />
              {isBn ? 'নিষ্ক্রিয় বিষয়ও দেখান' : 'Show inactive'}
            </label>
          </div>
        </CardContent>
      </Card>

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {actionError}
        </div>
      )}

      {isLoading && subjects.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500">
            {isBn ? 'বিষয়ের তালিকা লোড হচ্ছে...' : 'Loading subjects...'}
          </CardContent>
        </Card>
      )}

      {loadError && !isLoading && (
        <Card>
          <CardContent className="space-y-3 p-6">
            <p className="text-sm text-red-600 dark:text-red-400">{loadError}</p>
            <Button variant="outline" onClick={() => void loadData()}>
              {isBn ? 'আবার চেষ্টা করুন' : 'Try again'}
            </Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !loadError && filteredSubjects.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <BookOpen className="h-10 w-10 text-slate-300 dark:text-slate-700" />
            <p className="text-sm font-medium">
              {subjects.length === 0
                ? isBn
                  ? 'এখনো কোনো বিষয় তৈরি হয়নি।'
                  : 'No subjects yet.'
                : isBn
                  ? 'আপনার খোঁজার সাথে কোনো বিষয় মেলেনি।'
                  : 'No subject matches your search.'}
            </p>
            {subjects.length === 0 && canManage && (
              <>
                <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'প্রথম বিষয়টি তৈরি করুন। এরপর পরীক্ষা, নোট, রুটিন ও শিক্ষক বরাদ্দে এটি ব্যবহার করা যাবে।'
                    : 'Create the first subject. It will then be available for exams, notes, timetable and teacher assignment.'}
                </p>
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  <span className="ml-2">
                    {isBn ? 'প্রথম বিষয় তৈরি করুন' : 'Create first subject'}
                  </span>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredSubjects.map((subject) => {
          const assigned = assignedTeachersFor(subject.id);
          const availableTeachers = teachers.filter(
            (teacher) => !teacher.subjects.includes(subject.id),
          );
          return (
            <Card key={subject.id}>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {subject.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {subject.code
                        ? isBn
                          ? `কোড: ${subject.code}`
                          : `Code: ${subject.code}`
                        : isBn
                          ? 'কোড নেই'
                          : 'No code'}
                    </p>
                  </div>
                  <Badge variant={subject.isActive ? 'default' : 'secondary'}>
                    {subject.isActive ? (isBn ? 'সক্রিয়' : 'Active') : isBn ? 'নিষ্ক্রিয়' : 'Inactive'}
                  </Badge>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                    {isBn ? 'বরাদ্দকৃত শিক্ষক' : 'Assigned teachers'}
                  </p>
                  {assigned.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isBn
                        ? 'এখনো কোনো শিক্ষককে বরাদ্দ করা হয়নি।'
                        : 'Not assigned to any teacher yet.'}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {assigned.map((teacher) => (
                        <span
                          key={teacher.profileId}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200"
                        >
                          {teacher.name}
                          {canManage && (
                            <button
                              type="button"
                              aria-label={
                                isBn
                                  ? `${teacher.name} থেকে বরাদ্দ বাতিল করুন`
                                  : `Remove assignment from ${teacher.name}`
                              }
                              onClick={() => void handleUnassign(subject, teacher.profileId)}
                              disabled={busyId === subject.id}
                              className="rounded-full p-0.5 text-slate-400 transition hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950/50"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {canManage && subject.isActive && availableTeachers.length > 0 && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Select
                      aria-label={isBn ? 'শিক্ষক নির্বাচন করুন' : 'Select teacher'}
                      options={availableTeachers.map((teacher) => ({
                        value: teacher.profileId,
                        label: teacher.name,
                      }))}
                      placeholder={isBn ? 'শিক্ষক নির্বাচন করুন' : 'Select teacher'}
                      value={assignSelection[subject.id] || ''}
                      onChange={(event) =>
                        setAssignSelection((prev) => ({
                          ...prev,
                          [subject.id]: event.target.value,
                        }))
                      }
                    />
                    <Button
                      variant="outline"
                      onClick={() => void handleAssign(subject)}
                      disabled={busyId === subject.id || !assignSelection[subject.id]}
                    >
                      <UserPlus className="h-4 w-4" />
                      <span className="ml-2">{isBn ? 'বরাদ্দ করুন' : 'Assign'}</span>
                    </Button>
                  </div>
                )}

                {canManage && (
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(subject)}>
                      <Pencil className="h-4 w-4" />
                      <span className="ml-2">{isBn ? 'সম্পাদনা' : 'Edit'}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleToggleActive(subject)}
                      disabled={busyId === subject.id}
                      className={
                        subject.isActive
                          ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40'
                          : 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40'
                      }
                    >
                      {subject.isActive ? (
                        <>
                          <Trash2 className="h-4 w-4" />
                          <span className="ml-2">{isBn ? 'নিষ্ক্রিয় করুন' : 'Deactivate'}</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-4 w-4" />
                          <span className="ml-2">{isBn ? 'সক্রিয় করুন' : 'Reactivate'}</span>
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন বিষয় তৈরি করুন' : 'Create New Subject'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'নতুন বিষয় প্রতিষ্ঠানের তালিকায় যুক্ত হবে এবং পরীক্ষা, নোট ও রুটিনে ব্যবহার করা যাবে।'
                : 'The new subject will be added to the institution catalogue and available for exams, notes and timetable.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label
                htmlFor="subject-name"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'বিষয়ের নাম *' : 'Subject name *'}
              </label>
              <Input
                id="subject-name"
                value={formData.name}
                onChange={(event) => setFormData((prev) => ({ ...prev, name: event.target.value }))}
                placeholder={isBn ? 'যেমন: গণিত' : 'e.g. Mathematics'}
              />
            </div>
            <div>
              <label
                htmlFor="subject-code"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'কোড (ঐচ্ছিক)' : 'Code (optional)'}
              </label>
              <Input
                id="subject-code"
                value={formData.code}
                onChange={(event) => setFormData((prev) => ({ ...prev, code: event.target.value }))}
                placeholder="MATH"
              />
            </div>
            {formError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {formError}
              </p>
            )}
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                disabled={busyId === 'create'}
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" disabled={busyId === 'create'}>
                {busyId === 'create'
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                    ? 'বিষয় তৈরি করুন'
                    : 'Create subject'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isBn ? 'বিষয় সম্পাদনা' : 'Edit Subject'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? `"${editing?.name || ''}" বিষয়ের নাম ও কোড হালনাগাদ করুন।`
                : `Update the name and code of "${editing?.name || ''}".`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4">
            <div>
              <label
                htmlFor="edit-subject-name"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'বিষয়ের নাম *' : 'Subject name *'}
              </label>
              <Input
                id="edit-subject-name"
                value={formData.name}
                onChange={(event) => setFormData((prev) => ({ ...prev, name: event.target.value }))}
              />
            </div>
            <div>
              <label
                htmlFor="edit-subject-code"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'কোড (ঐচ্ছিক)' : 'Code (optional)'}
              </label>
              <Input
                id="edit-subject-code"
                value={formData.code}
                onChange={(event) => setFormData((prev) => ({ ...prev, code: event.target.value }))}
              />
            </div>
            {formError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {formError}
              </p>
            )}
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(null)}
                disabled={Boolean(busyId)}
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" disabled={Boolean(busyId)}>
                {isBn ? 'হালনাগাদ করুন' : 'Save changes'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
