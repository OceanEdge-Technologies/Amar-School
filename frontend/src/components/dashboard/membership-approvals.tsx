'use client';

import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import {
  AcademicClassRecord,
  AcademicYearRecord,
  InstitutionMembershipRecord,
} from '@/lib/api/types';
import { isApiError } from '@/lib/api/errors';
import { Check, Clock, RefreshCw, ShieldCheck, X } from 'lucide-react';

/**
 * Live pending registration approvals (DEC-07).
 *
 * Registration creates a PENDING membership; the Head Teacher approves it here
 * so the new user can log in and use the institution workspace.
 */
export function MembershipApprovals() {
  const { dict, locale } = useI18n();
  const { institutionId } = useSession();
  const isBn = locale === 'bn';

  const [items, setItems] = React.useState<InstitutionMembershipRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<number | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [studentSetup, setStudentSetup] = React.useState<InstitutionMembershipRecord | null>(null);
  const [years, setYears] = React.useState<AcademicYearRecord[]>([]);
  const [classes, setClasses] = React.useState<AcademicClassRecord[]>([]);
  const [setupLoading, setSetupLoading] = React.useState(false);
  const [setupValues, setSetupValues] = React.useState({
    studentId: '',
    academicYearId: '',
    classGradeId: '',
    guardianName: '',
    guardianPhone: '',
  });

  const load = React.useCallback(async () => {
    if (!institutionId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const pending = await academicService.getPendingMemberships(institutionId);
      setItems(pending);
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'অপেক্ষমাণ নিবন্ধন লোড করা যায়নি।'
            : 'Could not load pending registrations.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [institutionId, isBn]);

  React.useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const decide = async (
    membership: InstitutionMembershipRecord,
    approve: boolean,
    studentPayload?: {
      student_id: string;
      academic_year_id: string;
      class_grade_id: string;
      roll_number?: string;
      guardian_name?: string;
      guardian_phone?: string;
    },
  ) => {
    if (!institutionId) return;
    setBusyId(membership.id);
    setError(null);
    setMessage(null);

    const approvedText = isBn
      ? `${membership.user_name || membership.user_phone} অনুমোদিত হয়েছে। এখন সব ফিচার চালু হয়েছে।`
      : `${membership.user_name || membership.user_phone} approved. Full access is now active.`;
    const rejectedText = isBn
      ? `${membership.user_name || membership.user_phone} প্রত্যাখ্যাত হয়েছে।`
      : `${membership.user_name || membership.user_phone} rejected.`;

    try {
      if (approve) {
        await academicService.approveMembership(
          institutionId,
          membership.id,
          studentPayload ? { student: studentPayload } : {},
        );
      } else {
        await academicService.rejectMembership(
          institutionId,
          membership.id,
          isBn ? 'প্রধান শিক্ষক কর্তৃক প্রত্যাখ্যাত।' : 'Rejected by the Head Teacher.',
        );
      }
      setItems((prev) => prev.filter((item) => item.id !== membership.id));
      if (studentPayload) setStudentSetup(null);
      setMessage(approve ? approvedText : rejectedText);
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'সিদ্ধান্ত সংরক্ষণ করা যায়নি।'
            : 'Could not save the decision.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const openStudentSetup = async (membership: InstitutionMembershipRecord) => {
    setStudentSetup(membership);
    setError(null);
    setMessage(null);
    setSetupValues({
      studentId: `ST-${membership.user || membership.id}`,
      academicYearId: '',
      classGradeId: '',
      guardianName: '',
      guardianPhone: '',
    });
    setSetupLoading(true);

    try {
      const [yearRecords, classRecords] = await Promise.all([
        academicService.getAcademicYears(),
        academicService.getClasses(),
      ]);
      setYears(yearRecords);
      setClasses(classRecords);

      const year = yearRecords.find((record) => record.is_active) || yearRecords[0];
      const matchingClass =
        classRecords.find((record) => String(record.academic_year) === String(year?.id)) ||
        classRecords[0];
      setSetupValues((prev) => ({
        ...prev,
        academicYearId: year?.id || '',
        classGradeId: matchingClass?.id || '',
      }));
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'শ্রেণি ও শিক্ষাবর্ষ লোড করা যায়নি।'
            : 'Could not load classes and academic years.',
      );
    } finally {
      setSetupLoading(false);
    }
  };

  const submitStudentApproval = async () => {
    if (!studentSetup) return;
    if (!setupValues.studentId.trim() || !setupValues.academicYearId || !setupValues.classGradeId) {
      setError(
        isBn
          ? 'শিক্ষার্থী আইডি, শিক্ষাবর্ষ ও শ্রেণি নির্বাচন করুন।'
          : 'Student ID, academic year and class are required.',
      );
      return;
    }
    await decide(studentSetup, true, {
      student_id: setupValues.studentId.trim(),
      academic_year_id: setupValues.academicYearId,
      class_grade_id: setupValues.classGradeId,
      guardian_name: setupValues.guardianName.trim(),
      guardian_phone: setupValues.guardianPhone.trim(),
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between pb-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <ShieldCheck
              className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>{isBn ? 'অপেক্ষমাণ নিবন্ধন অনুমোদন' : 'Pending Registration Approvals'}</span>
            {!isLoading && items.length > 0 && (
              <Badge variant="warning" className="ml-1">
                {items.length}
              </Badge>
            )}
          </CardTitle>
          <CardDescription className="mt-1">
            {isBn
              ? 'নতুন নিবন্ধিত শিক্ষক/স্টাফ/শিক্ষার্থীর সদস্যপদ অনুমোদন করুন। অনুমোদনের আগে তারা শুধু অপেক্ষমাণ স্ক্রিন দেখতে পারবেন।'
              : 'Approve newly registered teachers, staff and students. They can sign in to a limited waiting screen until approved.'}
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void load()}
          isLoading={isLoading}
          aria-label={isBn ? 'অপেক্ষমাণ তালিকা রিফ্রেশ' : 'Refresh pending registrations'}
        >
          <RefreshCw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </Button>
      </CardHeader>

      <CardContent className="space-y-3">
        {message && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            {message}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {isLoading ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {isBn ? 'লোড হচ্ছে…' : 'Loading…'}
          </p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-6 text-center text-slate-500 dark:border-slate-700 dark:text-slate-400">
            <Clock className="mb-2 h-7 w-7 text-slate-300 dark:text-slate-600" aria-hidden="true" />
            <p className="text-sm font-medium">
              {isBn ? 'কোনো অপেক্ষমাণ নিবন্ধন নেই' : 'No pending registrations'}
            </p>
          </div>
        ) : (
          items.map((membership) => {
            const displayName =
              membership.user_name || membership.user_phone || `#${membership.id}`;
            const roleLabel =
              dict.roles[membership.role as keyof typeof dict.roles] || membership.role;
            return (
              <div
                key={membership.id}
                className="flex flex-col gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {displayName}
                    </span>
                    <Badge variant="warning">{isBn ? 'অপেক্ষমাণ' : 'Pending'}</Badge>
                  </div>
                  <p className="font-mono text-xs text-slate-600 dark:text-slate-300">
                    {membership.user_phone}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {roleLabel}
                    {membership.institution_name ? ` • ${membership.institution_name}` : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={busyId === membership.id}
                    disabled={busyId !== null && busyId !== membership.id}
                    onClick={() => {
                      if (membership.role === 'STUDENT') {
                        void openStudentSetup(membership);
                      } else {
                        void decide(membership, true);
                      }
                    }}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {membership.role === 'STUDENT'
                        ? isBn
                          ? 'অনুমোদন ও ভর্তি'
                          : 'Approve & enroll'
                        : isBn
                          ? 'অনুমোদন'
                          : 'Approve'}
                    </span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId !== null}
                    onClick={() => void decide(membership, false)}
                    className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400"
                  >
                    <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isBn ? 'প্রত্যাখ্যান' : 'Reject'}</span>
                  </Button>
                </div>
              </div>
            );
          })
        )}

        {studentSetup && (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isBn ? 'শিক্ষার্থী ভর্তি সম্পন্ন করুন' : 'Complete student enrollment'}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {studentSetup.user_name || studentSetup.user_phone}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setStudentSetup(null)}
                aria-label={isBn ? 'বাতিল' : 'Cancel'}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            {setupLoading ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {isBn ? 'শ্রেণি তালিকা লোড হচ্ছে…' : 'Loading classes…'}
              </p>
            ) : years.length === 0 || classes.length === 0 ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                {isBn
                  ? 'অনুমোদনের আগে অ্যাকাডেমিক বছর ও শ্রেণি তৈরি করুন।'
                  : 'Create an academic year and a class before approving students.'}
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    id="approve-student-id"
                    label={isBn ? 'শিক্ষার্থী আইডি' : 'Student ID'}
                    value={setupValues.studentId}
                    onChange={(e) => setSetupValues({ ...setupValues, studentId: e.target.value })}
                    disabled={busyId !== null}
                    required
                  />
                  <Select
                    id="approve-student-year"
                    label={isBn ? 'শিক্ষাবর্ষ' : 'Academic year'}
                    value={setupValues.academicYearId}
                    onChange={(e) => {
                      const nextYear = e.target.value;
                      const firstClass = classes.find(
                        (record) => String(record.academic_year) === nextYear,
                      );
                      setSetupValues({
                        ...setupValues,
                        academicYearId: nextYear,
                        classGradeId: firstClass?.id || '',
                      });
                    }}
                    options={years.map((year) => ({ value: year.id, label: year.name }))}
                    disabled={busyId !== null}
                    required
                  />
                  <Select
                    id="approve-student-class"
                    label={isBn ? 'শ্রেণি / ব্যাচ' : 'Class / batch'}
                    value={setupValues.classGradeId}
                    onChange={(e) =>
                      setSetupValues({ ...setupValues, classGradeId: e.target.value })
                    }
                    options={classes
                      .filter(
                        (record) =>
                          !setupValues.academicYearId ||
                          String(record.academic_year) === setupValues.academicYearId,
                      )
                      .map((record) => ({ value: record.id, label: record.name }))}
                    disabled={busyId !== null}
                    required
                  />
                  <Input
                    id="approve-guardian-name"
                    label={isBn ? 'অভিভাবকের নাম (ঐচ্ছিক)' : 'Guardian name (optional)'}
                    value={setupValues.guardianName}
                    onChange={(e) =>
                      setSetupValues({ ...setupValues, guardianName: e.target.value })
                    }
                    disabled={busyId !== null}
                  />
                  <Input
                    id="approve-guardian-phone"
                    type="tel"
                    label={isBn ? 'অভিভাবকের মোবাইল (ঐচ্ছিক)' : 'Guardian phone (optional)'}
                    value={setupValues.guardianPhone}
                    onChange={(e) =>
                      setSetupValues({ ...setupValues, guardianPhone: e.target.value })
                    }
                    disabled={busyId !== null}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setStudentSetup(null)}
                    disabled={busyId !== null}
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void submitStudentApproval()}
                    isLoading={busyId === studentSetup.id}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    {isBn ? 'অনুমোদন ও ভর্তি' : 'Approve & enroll'}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
