'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Check, Copy, Loader2, School, Users } from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import { institutionService } from '@/lib/api/institution-service';
import { isApiError } from '@/lib/api/errors';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/feedback/inline-error';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

type Step = 'school' | 'class' | 'done';

/**
 * Post-sign-up onboarding for a Head Teacher / Coaching Director.
 *
 * Step 1 creates the institution (school name + type), step 2 creates the
 * first class, then the user goes to the dashboard. The institution code
 * shown at the end is the join code shared with teachers and students.
 */
export function OnboardingWizard() {
  const router = useRouter();
  const { locale } = useI18n();
  const { sessionStatus, refreshSession } = useSession();
  const isBn = locale === 'bn';

  const [step, setStep] = React.useState<Step>('school');
  const [schoolName, setSchoolName] = React.useState('');
  const [schoolType, setSchoolType] = React.useState<'SCHOOL' | 'COACHING_CENTER'>('SCHOOL');
  const [className, setClassName] = React.useState('');
  const [joinCode, setJoinCode] = React.useState('');
  const [academicYearId, setAcademicYearId] = React.useState('');
  const [institutionId, setInstitutionId] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (sessionStatus === 'UNAUTHENTICATED' || sessionStatus === 'EXPIRED') {
      router.replace('/login?redirect=%2Fonboarding');
    } else if (sessionStatus === 'PENDING_APPROVAL') {
      router.replace('/registration-pending');
    } else if (sessionStatus === 'AUTHENTICATED' && institutionId === null) {
      // Already has a school — no onboarding needed.
      router.replace('/dashboard');
    }
  }, [sessionStatus, institutionId, router]);

  const handleCreateSchool = async (event: React.FormEvent) => {
    event.preventDefault();
    if (schoolName.trim().length < 2) {
      setError(isBn ? 'প্রতিষ্ঠানের নাম লিখুন।' : 'Enter the institution name.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const result = await institutionService.onboard({
        name: schoolName.trim(),
        institution_type: schoolType,
      });
      setJoinCode(result.institution.code);
      setAcademicYearId(result.academic_year?.id ?? '');
      setInstitutionId(result.institution.id);
      await refreshSession();
      setStep('class');
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'প্রতিষ্ঠান তৈরি করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not create the institution. Please try again.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateClass = async (event: React.FormEvent) => {
    event.preventDefault();
    if (className.trim().length < 1) {
      setError(isBn ? 'ক্লাসের নাম লিখুন।' : 'Enter the class name.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await academicService.createClass(
        {
          name: className.trim(),
          class_type: schoolType === 'COACHING_CENTER' ? 'COACHING_BATCH' : 'CLASS_GRADE',
          academic_year: academicYearId,
        },
        institutionId ? { institutionId } : undefined,
      );
      setStep('done');
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'ক্লাস তৈরি করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not create the class. Please try again.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(joinCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable — the code is still visible to copy manually.
    }
  };

  if (sessionStatus === 'INITIALIZING') {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{isBn ? 'লোড হচ্ছে…' : 'Loading…'}</span>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span
            className={
              step === 'school'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-400 dark:text-slate-500'
            }
          >
            1. {isBn ? 'প্রতিষ্ঠান' : 'School'}
          </span>
          <span>→</span>
          <span
            className={
              step === 'class'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-400 dark:text-slate-500'
            }
          >
            2. {isBn ? 'ক্লাস' : 'Class'}
          </span>
          <span>→</span>
          <span className={step === 'done' ? 'text-emerald-700 dark:text-emerald-400' : ''}>
            3. {isBn ? 'ড্যাশবোর্ড' : 'Dashboard'}
          </span>
        </div>

        {error && (
          <div className="mb-4">
            <InlineError message={error} onDismiss={() => setError(null)} />
          </div>
        )}

        {step === 'school' && (
          <form onSubmit={handleCreateSchool} className="space-y-4">
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'আপনার প্রতিষ্ঠান তৈরি করুন' : 'Create your institution'}
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'আপনার স্কুল বা কোচিং সেন্টারের নাম ও ধরন দিন।'
                  : 'Enter the name and type of your school or coaching center.'}
              </p>
            </div>
            <Input
              id="onboard-school-name"
              label={isBn ? 'প্রতিষ্ঠানের নাম' : 'Institution name'}
              placeholder={isBn ? 'যেমন: সূর্যোদয় মডেল স্কুল' : 'e.g. Sunrise Model School'}
              value={schoolName}
              onChange={(event) => setSchoolName(event.target.value)}
              leftIcon={<Building2 className="h-4 w-4 text-slate-400" aria-hidden="true" />}
              disabled={isSaving}
              required
            />
            <Select
              id="onboard-school-type"
              label={isBn ? 'প্রতিষ্ঠানের ধরন' : 'Institution type'}
              value={schoolType}
              onChange={(event) =>
                setSchoolType(event.target.value as 'SCHOOL' | 'COACHING_CENTER')
              }
              options={[
                { value: 'SCHOOL', label: isBn ? 'স্কুল' : 'School' },
                { value: 'COACHING_CENTER', label: isBn ? 'কোচিং সেন্টার' : 'Coaching center' },
              ]}
              disabled={isSaving}
            />
            <Button type="submit" variant="primary" className="w-full" disabled={isSaving}>
              {isSaving ? (isBn ? 'তৈরি হচ্ছে…' : 'Creating…') : isBn ? 'চালিয়ে যান' : 'Continue'}
            </Button>
          </form>
        )}

        {step === 'class' && (
          <form onSubmit={handleCreateClass} className="space-y-4">
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'প্রথম ক্লাস তৈরি করুন' : 'Create your first class'}
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'শিক্ষার্থী ও রুটিন সাজাতে একটি ক্লাস (বা ব্যাচ) যোগ করুন।'
                  : 'Add one class (or batch) to start organising students and the routine.'}
              </p>
            </div>
            <Input
              id="onboard-class-name"
              label={schoolType === 'COACHING_CENTER' ? (isBn ? 'ব্যাচের নাম' : 'Batch name') : isBn ? 'ক্লাসের নাম' : 'Class name'}
              placeholder={
                schoolType === 'COACHING_CENTER'
                  ? isBn
                    ? 'যেমন: HSC পদার্থবিজ্ঞান ব্যাচ'
                    : 'e.g. HSC Physics Batch'
                  : isBn
                    ? 'যেমন: ষষ্ঠ শ্রেণি'
                    : 'e.g. Class 6'
              }
              value={className}
              onChange={(event) => setClassName(event.target.value)}
              leftIcon={<Users className="h-4 w-4 text-slate-400" aria-hidden="true" />}
              disabled={isSaving}
              required
            />
            <Button type="submit" variant="primary" className="w-full" disabled={isSaving}>
              {isSaving
                ? isBn
                  ? 'তৈরি হচ্ছে…'
                  : 'Creating…'
                : isBn
                  ? 'ক্লাস তৈরি করে এগিয়ে যান'
                  : 'Create class and continue'}
            </Button>
          </form>
        )}

        {step === 'done' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Check className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {isBn ? 'সব প্রস্তুত!' : 'All set!'}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'আপনার প্রতিষ্ঠান ও ক্লাস তৈরি হয়েছে।'
                    : 'Your institution and class are ready.'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                {isBn ? 'প্রতিষ্ঠানের জয়েন কোড' : 'School join code'}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="rounded-lg bg-white px-3 py-1.5 font-mono text-sm font-bold text-emerald-800 dark:bg-slate-900 dark:text-emerald-300">
                  {joinCode}
                </code>
                <Button type="button" size="sm" variant="outline" onClick={handleCopyCode} className="gap-1">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
                </Button>
              </div>
              <p className="mt-2 text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                {isBn
                  ? 'শিক্ষক ও শিক্ষার্থীদের এই কোডটি দিন — তারা নিবন্ধনের সময় এটি দিয়ে যোগ দিতে পারবে।'
                  : 'Share this code with teachers and students so they can join during sign-up.'}
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              className="w-full gap-2"
              onClick={() => router.replace('/dashboard')}
            >
              <School className="h-4 w-4" />
              {isBn ? 'ড্যাশবোর্ডে যান' : 'Go to dashboard'}
            </Button>
          </div>
        )}
    </div>
  );
}
