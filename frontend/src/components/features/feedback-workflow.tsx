'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { feedbackService } from '@/lib/api/feedback-service';
import { academicService } from '@/lib/api/academic-service';
import { teacherService } from '@/lib/api/teacher-service';
import {
  AcademicClassRecord,
  AcademicYearRecord,
  ClassQualityObservationRecord,
  FeedbackSummaryRow,
  SubjectRecord,
  TeacherDirectoryRecord,
  TeacherFeedbackRecord,
} from '@/lib/api/types';
import { formatNumber } from '@/lib/i18n/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/feedback/empty-state';
import {
  MessageSquare,
  Star,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ClipboardCheck,
  Send,
} from 'lucide-react';

const LEADERSHIP_ROLES = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'COACHING_DIRECTOR'];
const RATING_KEYS = ['clarity', 'helpfulness', 'pace', 'conduct', 'effectiveness'] as const;
type RatingKey = (typeof RATING_KEYS)[number];

function ratingLabel(key: RatingKey, isBn: boolean): string {
  const labels: Record<RatingKey, { bn: string; en: string }> = {
    clarity: { bn: 'স্পষ্টতা', en: 'Clarity' },
    helpfulness: { bn: 'সহায়তা', en: 'Helpfulness' },
    pace: { bn: 'গতি', en: 'Pace' },
    conduct: { bn: 'আচরণ', en: 'Conduct' },
    effectiveness: { bn: 'কার্যকারিতা', en: 'Effectiveness' },
  };
  return labels[key][isBn ? 'bn' : 'en'];
}

function statusBadge(status: string, isBn: boolean) {
  if (status === 'APPROVED')
    return <Badge variant="success">{isBn ? 'অনুমোদিত' : 'Approved'}</Badge>;
  if (status === 'REJECTED')
    return (
      <Badge variant="outline" className="border-rose-300 text-rose-700">
        {isBn ? 'প্রত্যাখ্যাত' : 'Rejected'}
      </Badge>
    );
  return (
    <Badge variant="outline" className="border-amber-300 text-amber-700">
      {isBn ? 'অপেক্ষমাণ' : 'Pending'}
    </Badge>
  );
}

export function FeedbackWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole, user } = useSession();
  const isStudent = currentRole === 'STUDENT';
  const isTeacher = currentRole === 'TEACHER';
  const isLeadership = LEADERSHIP_ROLES.includes(currentRole);

  const [feedback, setFeedback] = useState<TeacherFeedbackRecord[]>([]);
  const [observations, setObservations] = useState<ClassQualityObservationRecord[]>([]);
  const [summary, setSummary] = useState<FeedbackSummaryRow[]>([]);
  const [teachers, setTeachers] = useState<TeacherDirectoryRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [classes, setClasses] = useState<AcademicClassRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<'moderation' | 'observations'>('moderation');

  const [feedbackForm, setFeedbackForm] = useState({
    teacherMembershipId: '',
    subjectId: '',
    academicYearId: '',
    comment: '',
    ratings: { clarity: '5', helpfulness: '5', pace: '5', conduct: '5', effectiveness: '5' },
  });
  const [observationForm, setObservationForm] = useState({
    teacherMembershipId: '',
    classId: '',
    academicYearId: '',
    observationDate: new Date().toISOString().slice(0, 10),
    observations: '',
    regularity: '',
    punctuality: '',
    syllabus: '',
    improvement: '',
  });
  const [responses, setResponses] = useState<Record<string, string>>({});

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

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    const results = await Promise.allSettled([
      feedbackService.getFeedback(),
      feedbackService.getObservations(),
      feedbackService.getSummary(),
      teacherService.getTeachers({ limit: 100 }),
      teacherService.getSubjects({ is_active: true }),
      academicService.getClasses({ is_active: true }),
      academicService.getAcademicYears(),
    ]);
    const [fb, obs, sum, tea, sub, cls, yrs] = results;
    if (fb.status === 'fulfilled') setFeedback(fb.value.results);
    if (obs.status === 'fulfilled') setObservations(obs.value.results);
    if (sum.status === 'fulfilled') setSummary(sum.value.results);
    if (tea.status === 'fulfilled') {
      setTeachers(
        tea.value.results.filter((item) => item.role === 'TEACHER' || item.role === 'HEAD_TEACHER'),
      );
    }
    if (sub.status === 'fulfilled') setSubjects(sub.value.results);
    if (cls.status === 'fulfilled') setClasses(cls.value);
    if (yrs.status === 'fulfilled') {
      setYears(yrs.value);
      const active = yrs.value.find((year) => year.is_active) ?? yrs.value[0];
      if (active) {
        setFeedbackForm((prev) => ({ ...prev, academicYearId: prev.academicYearId || active.id }));
        setObservationForm((prev) => ({
          ...prev,
          academicYearId: prev.academicYearId || active.id,
        }));
      }
    }
    const failure = results.find((result) => result.status === 'rejected');
    if (failure && failure.status === 'rejected') {
      const message = failure.reason instanceof Error ? failure.reason.message : 'Load failed';
      showFeedback(
        null,
        isBn ? `তথ্য লোড করা যায়নি: ${message}` : `Failed to load feedback data: ${message}`,
      );
    }
    setIsLoading(false);
  }, [isBn, showFeedback]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll();
  }, [loadAll]);

  const pendingFeedback = useMemo(
    () => feedback.filter((item) => item.moderation_status === 'PENDING'),
    [feedback],
  );

  const submitFeedback = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!feedbackForm.teacherMembershipId || !feedbackForm.subjectId) {
      showFeedback(null, isBn ? 'শিক্ষক ও বিষয় নির্বাচন করুন।' : 'Select a teacher and subject.');
      return;
    }
    setIsSaving(true);
    try {
      const created = await feedbackService.submitFeedback({
        teacher_membership_id: Number(feedbackForm.teacherMembershipId),
        subject_id: feedbackForm.subjectId,
        academic_year_id: feedbackForm.academicYearId,
        clarity: Number(feedbackForm.ratings.clarity),
        helpfulness: Number(feedbackForm.ratings.helpfulness),
        pace: Number(feedbackForm.ratings.pace),
        conduct: Number(feedbackForm.ratings.conduct),
        effectiveness: Number(feedbackForm.ratings.effectiveness),
        comment: feedbackForm.comment.trim(),
      });
      setFeedback((prev) => [created, ...prev]);
      showFeedback(
        isBn
          ? 'প্রতিক্রিয়া জমা হয়েছে; অনুমোদনের পর শিক্ষক তা দেখতে পাবেন।'
          : 'Feedback submitted; it becomes visible to the teacher after moderation.',
        null,
      );
      setFeedbackForm((prev) => ({ ...prev, comment: '' }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Submit failed';
      showFeedback(null, isBn ? `জমা ব্যর্থ: ${message}` : `Submit failed: ${message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const moderate = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      const updated = await feedbackService.moderateFeedback(id, { decision });
      setFeedback((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showFeedback(
        decision === 'APPROVED'
          ? isBn
            ? 'প্রতিক্রিয়া অনুমোদিত হয়েছে।'
            : 'Feedback approved.'
          : isBn
            ? 'প্রতিক্রিয়া প্রত্যাখ্যাত হয়েছে।'
            : 'Feedback rejected.',
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Moderation failed';
      showFeedback(null, isBn ? `মডারেশন ব্যর্থ: ${message}` : `Moderation failed: ${message}`);
    }
  };

  const createObservation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!observationForm.teacherMembershipId || !observationForm.classId) {
      showFeedback(null, isBn ? 'শিক্ষক ও শ্রেণি নির্বাচন করুন।' : 'Select a teacher and class.');
      return;
    }
    setIsSaving(true);
    try {
      const created = await feedbackService.createObservation({
        academic_year_id: observationForm.academicYearId,
        class_id: observationForm.classId,
        teacher_membership_id: Number(observationForm.teacherMembershipId),
        observation_date: observationForm.observationDate,
        observations: observationForm.observations.trim(),
        regularity_notes: observationForm.regularity.trim(),
        punctuality_notes: observationForm.punctuality.trim(),
        syllabus_progress_notes: observationForm.syllabus.trim(),
        improvement_plan: observationForm.improvement.trim(),
      });
      setObservations((prev) => [created, ...prev]);
      showFeedback(isBn ? 'পর্যবেক্ষণ সফলভাবে সংরক্ষিত হয়েছে।' : 'Observation saved.', null);
      setObservationForm((prev) => ({ ...prev, observations: '', improvement: '' }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Save failed';
      showFeedback(null, isBn ? `সংরক্ষণ ব্যর্থ: ${message}` : `Save failed: ${message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const respond = async (observation: ClassQualityObservationRecord) => {
    const response = responses[observation.id]?.trim();
    if (!response) return;
    try {
      const updated = await feedbackService.respondToObservation(observation.id, response);
      setObservations((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setResponses((prev) => ({ ...prev, [observation.id]: '' }));
      showFeedback(isBn ? 'উত্তর সংরক্ষিত হয়েছে।' : 'Response saved.', null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Response failed';
      showFeedback(null, isBn ? `উত্তর ব্যর্থ: ${message}` : `Response failed: ${message}`);
    }
  };

  if (!isStudent && !isTeacher && !isLeadership) {
    return (
      <Card className="border-rose-200 bg-rose-50/70 p-6 dark:border-rose-900/60 dark:bg-rose-950/30">
        <div className="flex items-start gap-4">
          <AlertCircle className="h-6 w-6 text-rose-600" />
          <p className="text-sm text-rose-800 dark:text-rose-300">
            {isBn
              ? 'প্রতিক্রিয়া ও পর্যবেক্ষণে আপনার প্রবেশাধিকার নেই।'
              : 'You do not have access to feedback and observations.'}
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

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>{isBn ? 'তথ্য লোড হচ্ছে...' : 'Loading feedback...'}</span>
        </div>
      ) : (
        <>
          {isStudent && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <MessageSquare className="h-4 w-4 text-emerald-600" />
                    {isBn ? 'শিক্ষক প্রতিক্রিয়া জমা দিন' : 'Submit Teacher Feedback'}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={submitFeedback} className="space-y-3">
                    <Select
                      aria-label={isBn ? 'শিক্ষক' : 'Teacher'}
                      value={feedbackForm.teacherMembershipId}
                      onChange={(event) =>
                        setFeedbackForm((prev) => ({
                          ...prev,
                          teacherMembershipId: event.target.value,
                        }))
                      }
                      options={[
                        { value: '', label: isBn ? 'শিক্ষক নির্বাচন করুন' : 'Select teacher' },
                        ...teachers.map((teacher) => ({
                          value: String(teacher.membership_id),
                          label: isBn ? teacher.name_bn || teacher.name_en : teacher.name_en,
                        })),
                      ]}
                    />
                    <Select
                      aria-label={isBn ? 'বিষয়' : 'Subject'}
                      value={feedbackForm.subjectId}
                      onChange={(event) =>
                        setFeedbackForm((prev) => ({ ...prev, subjectId: event.target.value }))
                      }
                      options={[
                        { value: '', label: isBn ? 'বিষয় নির্বাচন করুন' : 'Select subject' },
                        ...subjects.map((subject) => ({ value: subject.id, label: subject.name })),
                      ]}
                    />
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {RATING_KEYS.map((key) => (
                        <div key={key}>
                          <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                            {ratingLabel(key, isBn)}
                          </label>
                          <Select
                            aria-label={ratingLabel(key, isBn)}
                            value={feedbackForm.ratings[key]}
                            onChange={(event) =>
                              setFeedbackForm((prev) => ({
                                ...prev,
                                ratings: { ...prev.ratings, [key]: event.target.value },
                              }))
                            }
                            options={[1, 2, 3, 4, 5].map((value) => ({
                              value: String(value),
                              label: `${value} ${isBn ? 'স্টার' : 'star'}`,
                            }))}
                          />
                        </div>
                      ))}
                    </div>
                    <textarea
                      aria-label={isBn ? 'মন্তব্য' : 'Comment'}
                      value={feedbackForm.comment}
                      onChange={(event) =>
                        setFeedbackForm((prev) => ({ ...prev, comment: event.target.value }))
                      }
                      rows={3}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      placeholder={isBn ? 'ঐচ্ছিক মন্তব্য' : 'Optional comment'}
                    />
                    <Button type="submit" variant="primary" disabled={isSaving}>
                      <Send className="mr-1.5 h-4 w-4" />
                      {isBn ? 'প্রতিক্রিয়া জমা দিন' : 'Submit feedback'}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <CardHeader>
                  <CardTitle className="text-sm">
                    {isBn ? 'আমার প্রতিক্রিয়া' : 'My Feedback'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {feedback.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      {isBn ? 'কোনো প্রতিক্রিয়া নেই' : 'No feedback yet'}
                    </p>
                  ) : (
                    feedback.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{item.teacher_name}</span>
                          {statusBadge(item.moderation_status, isBn)}
                        </div>
                        <p className="text-slate-500">
                          {item.subject_name} • {item.academic_year_name}
                        </p>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {isTeacher && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Star className="h-4 w-4 text-amber-500" />
                    {isBn ? 'আমার প্রতিক্রিয়া সারাংশ' : 'My Feedback Summary'}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {summary.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      {isBn ? 'অনুমোদিত প্রতিক্রিয়া নেই' : 'No approved feedback yet'}
                    </p>
                  ) : (
                    summary.map((row) => (
                      <div
                        key={row.teacher_membership_id}
                        className="text-xs text-slate-600 dark:text-slate-300"
                      >
                        <p className="font-semibold">
                          {row.responses} {isBn ? 'টি প্রতিক্রিয়া' : 'responses'}
                        </p>
                        <p>
                          {RATING_KEYS.map((key) => `${ratingLabel(key, isBn)}: ${row[key]}`).join(
                            ' • ',
                          )}
                        </p>
                      </div>
                    ))
                  )}
                  <div className="mt-3 space-y-2">
                    {feedback
                      .filter((item) => item.comment)
                      .map((item) => (
                        <p
                          key={item.id}
                          className="rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800/50"
                        >
                          “{item.comment}” — {item.subject_name}
                        </p>
                      ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <ClipboardCheck className="h-4 w-4 text-sky-600" />
                    {isBn ? 'শ্রেণি পর্যবেক্ষণ' : 'Class Observations'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {observations.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      {isBn ? 'কোনো পর্যবেক্ষণ নেই' : 'No observations'}
                    </p>
                  ) : (
                    observations.map((observation) => (
                      <div
                        key={observation.id}
                        className="rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700"
                      >
                        <p className="font-semibold">
                          {observation.class_name} • {observation.observation_date}
                        </p>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">
                          {observation.observations}
                        </p>
                        {observation.improvement_plan && (
                          <p className="mt-1 text-slate-500">
                            {isBn ? 'উন্নয়ন পরিকল্পনা: ' : 'Improvement plan: '}
                            {observation.improvement_plan}
                          </p>
                        )}
                        {observation.teacher_response ? (
                          <p className="mt-1 rounded bg-slate-50 p-1.5 dark:bg-slate-800/50">
                            {isBn ? 'আমার উত্তর: ' : 'My response: '}
                            {observation.teacher_response}
                          </p>
                        ) : (
                          <div className="mt-2 flex gap-2">
                            <Input
                              aria-label={isBn ? 'পর্যবেক্ষণের উত্তর' : 'Observation response'}
                              value={responses[observation.id] ?? ''}
                              onChange={(event) =>
                                setResponses((prev) => ({
                                  ...prev,
                                  [observation.id]: event.target.value,
                                }))
                              }
                              placeholder={isBn ? 'লিখিত উত্তর' : 'Written response'}
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-9 text-xs"
                              onClick={() => respond(observation)}
                            >
                              {isBn ? 'উত্তর দিন' : 'Respond'}
                            </Button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {isLeadership && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <Button
                  variant={tab === 'moderation' ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setTab('moderation')}
                >
                  {isBn ? 'প্রতিক্রিয়া মডারেশন' : 'Feedback moderation'}
                </Button>
                <Button
                  variant={tab === 'observations' ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setTab('observations')}
                >
                  {isBn ? 'শ্রেণি পর্যবেক্ষণ' : 'Class observations'}
                </Button>
              </div>

              {tab === 'moderation' && (
                <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <CardHeader>
                    <CardTitle className="text-sm">
                      {isBn ? 'অপেক্ষমাণ প্রতিক্রিয়া' : 'Pending Feedback'} ({pendingFeedback.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {pendingFeedback.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        {isBn ? 'মডারেশনের অপেক্ষায় কিছু নেই' : 'Nothing waiting for moderation'}
                      </p>
                    ) : (
                      pendingFeedback.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold">
                                {item.student_name} → {item.teacher_name}
                              </p>
                              <p className="text-slate-500">
                                {item.subject_name} • {item.academic_year_name}
                              </p>
                              <p className="mt-1 text-slate-600 dark:text-slate-300">
                                {RATING_KEYS.map(
                                  (key) => `${ratingLabel(key, isBn)}: ${item[key]}`,
                                ).join(' • ')}
                              </p>
                              {item.comment && <p className="mt-1">“{item.comment}”</p>}
                            </div>
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs text-emerald-700"
                                onClick={() => moderate(item.id, 'APPROVED')}
                              >
                                {isBn ? 'অনুমোদন' : 'Approve'}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs text-rose-700"
                                onClick={() => moderate(item.id, 'REJECTED')}
                              >
                                {isBn ? 'প্রত্যাখ্যান' : 'Reject'}
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}

              {tab === 'observations' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        {isBn ? 'নতুন পর্যবেক্ষণ' : 'New Observation'}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <form onSubmit={createObservation} className="space-y-2">
                        <Select
                          aria-label={isBn ? 'শিক্ষক' : 'Teacher'}
                          value={observationForm.teacherMembershipId}
                          onChange={(event) =>
                            setObservationForm((prev) => ({
                              ...prev,
                              teacherMembershipId: event.target.value,
                            }))
                          }
                          options={[
                            { value: '', label: isBn ? 'শিক্ষক নির্বাচন করুন' : 'Select teacher' },
                            ...teachers.map((teacher) => ({
                              value: String(teacher.membership_id),
                              label: isBn ? teacher.name_bn || teacher.name_en : teacher.name_en,
                            })),
                          ]}
                        />
                        <Select
                          aria-label={isBn ? 'শ্রেণি' : 'Class'}
                          value={observationForm.classId}
                          onChange={(event) =>
                            setObservationForm((prev) => ({ ...prev, classId: event.target.value }))
                          }
                          options={[
                            { value: '', label: isBn ? 'শ্রেণি নির্বাচন করুন' : 'Select class' },
                            ...classes.map((item) => ({ value: item.id, label: item.name })),
                          ]}
                        />
                        <Input
                          type="date"
                          aria-label={isBn ? 'পর্যবেক্ষণের তারিখ' : 'Observation date'}
                          value={observationForm.observationDate}
                          onChange={(event) =>
                            setObservationForm((prev) => ({
                              ...prev,
                              observationDate: event.target.value,
                            }))
                          }
                        />
                        <textarea
                          aria-label={isBn ? 'পর্যবেক্ষণ' : 'Observation notes'}
                          value={observationForm.observations}
                          onChange={(event) =>
                            setObservationForm((prev) => ({
                              ...prev,
                              observations: event.target.value,
                            }))
                          }
                          rows={3}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                          placeholder={isBn ? 'শ্রেণিকক্ষ পর্যবেক্ষণ' : 'Classroom observation'}
                          required
                        />
                        <Input
                          aria-label={isBn ? 'নিয়মিততা' : 'Regularity'}
                          value={observationForm.regularity}
                          onChange={(event) =>
                            setObservationForm((prev) => ({
                              ...prev,
                              regularity: event.target.value,
                            }))
                          }
                          placeholder={isBn ? 'নিয়মিততা' : 'Regularity notes'}
                        />
                        <Input
                          aria-label={isBn ? 'সময়ানুবর্তিতা' : 'Punctuality'}
                          value={observationForm.punctuality}
                          onChange={(event) =>
                            setObservationForm((prev) => ({
                              ...prev,
                              punctuality: event.target.value,
                            }))
                          }
                          placeholder={isBn ? 'সময়ানুবর্তিতা' : 'Punctuality notes'}
                        />
                        <Input
                          aria-label={isBn ? 'সিলেবাস অগ্রগতি' : 'Syllabus progress'}
                          value={observationForm.syllabus}
                          onChange={(event) =>
                            setObservationForm((prev) => ({
                              ...prev,
                              syllabus: event.target.value,
                            }))
                          }
                          placeholder={isBn ? 'সিলেবাস অগ্রগতি' : 'Syllabus progress'}
                        />
                        <Input
                          aria-label={isBn ? 'উন্নয়ন পরিকল্পনা' : 'Improvement plan'}
                          value={observationForm.improvement}
                          onChange={(event) =>
                            setObservationForm((prev) => ({
                              ...prev,
                              improvement: event.target.value,
                            }))
                          }
                          placeholder={isBn ? 'উন্নয়ন পরিকল্পনা' : 'Improvement plan'}
                        />
                        <Button type="submit" variant="primary" disabled={isSaving}>
                          {isBn ? 'পর্যবেক্ষণ সংরক্ষণ করুন' : 'Save observation'}
                        </Button>
                      </form>
                    </CardContent>
                  </Card>

                  <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <CardHeader>
                      <CardTitle className="text-sm">
                        {isBn ? 'সাম্প্রতিক পর্যবেক্ষণ' : 'Recent Observations'}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {observations.length === 0 ? (
                        <EmptyState
                          title={isBn ? 'কোনো পর্যবেক্ষণ নেই' : 'No observations'}
                          description={
                            isBn
                              ? 'শিক্ষক পর্যবেক্ষণ যোগ করুন।'
                              : 'Create a classroom observation to get started.'
                          }
                          icon={<ClipboardCheck className="h-6 w-6" />}
                        />
                      ) : (
                        observations.map((observation) => (
                          <div
                            key={observation.id}
                            className="rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700"
                          >
                            <p className="font-semibold">
                              {observation.teacher_name} • {observation.class_name}
                            </p>
                            <p className="text-slate-500">{observation.observation_date}</p>
                            <p className="mt-1">{observation.observations}</p>
                            {observation.teacher_response && (
                              <p className="mt-1 text-emerald-700 dark:text-emerald-400">
                                {isBn ? 'শিক্ষকের উত্তর: ' : 'Teacher response: '}
                                {observation.teacher_response}
                              </p>
                            )}
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
