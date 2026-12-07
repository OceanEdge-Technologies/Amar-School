'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Link2, Loader2, School } from 'lucide-react';
import { AuthLayout } from '@/components/auth/auth-layout';
import { DemoPaymentPanel } from '@/components/auth/demo-payment-panel';
import { PricingPlanSelector } from '@/components/auth/pricing-plan-selector';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/feedback/inline-error';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import {
  DemoPaymentConfirmResponse,
  PendingPaymentResponse,
  subscriptionService,
} from '@/lib/api/subscription-service';
import type { PublicPlanRecord } from '@/lib/api/types';
import { resolveMediaUrl } from '@/lib/utils';

export default function OnboardingPaymentPage() {
  const router = useRouter();
  const { locale } = useI18n();
  const { sessionStatus, refreshSession } = useSession();
  const isBn = locale === 'bn';

  const [pendingData, setPendingData] = React.useState<PendingPaymentResponse | null>(null);
  const [hasLoaded, setHasLoaded] = React.useState(false);
  const [selectedPlan, setSelectedPlan] = React.useState<PublicPlanRecord | null>(null);
  const [activated, setActivated] = React.useState<DemoPaymentConfirmResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);

  React.useEffect(() => {
    if (sessionStatus === 'UNAUTHENTICATED' || sessionStatus === 'EXPIRED') {
      router.replace('/login?redirect=%2Fonboarding%2Fpayment');
    } else if (sessionStatus === 'NO_MEMBERSHIP') {
      router.replace('/onboarding');
    } else if (sessionStatus === 'AUTHENTICATED' && !activated) {
      router.replace('/dashboard');
    }
  }, [sessionStatus, activated, router]);

  React.useEffect(() => {
    if (sessionStatus !== 'PAYMENT_REQUIRED') return;
    let cancelled = false;
    subscriptionService
      .getPendingPayment()
      .then((res) => {
        if (cancelled) return;
        setPendingData(res);
        setSelectedPlan(res.plan ?? res.available_plans?.[0] ?? null);
        setHasLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setError(isBn ? 'পেমেন্টের তথ্য লোড করা যায়নি।' : 'Could not load pending payment details.');
        setHasLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionStatus, isBn]);

  const activePlan = selectedPlan ?? pendingData?.plan ?? null;
  const joinCode = activated?.institution.code || '';
  const logoUrl = resolveMediaUrl(activated?.institution.logo_url);

  return (
    <AuthLayout
      title={
        activated
          ? isBn
            ? 'পেমেন্ট সম্পন্ন!'
            : 'Payment Complete!'
          : isBn
            ? 'প্ল্যান পেমেন্ট সম্পন্ন করুন'
            : 'Complete Plan Payment'
      }
      subtitle={
        activated
          ? isBn
            ? 'আপনার প্রতিষ্ঠান সক্রিয় হয়েছে। এখন জয়েন কোড শেয়ার করুন ও ড্যাশবোর্ডে যান।'
            : 'Your school is active. Share your join code or continue to the dashboard.'
          : isBn
            ? 'ড্যাশবোর্ডে প্রবেশ করার আগে নির্বাচিত প্রাইসিং প্ল্যানের পেমেন্ট সম্পন্ন করুন।'
            : 'Complete payment for your selected plan to activate your school and access the dashboard.'
      }
    >
      {sessionStatus === 'INITIALIZING' ||
      (sessionStatus === 'PAYMENT_REQUIRED' && !hasLoaded && !activated) ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{isBn ? 'লোড হচ্ছে…' : 'Loading…'}</span>
        </div>
      ) : activated ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={activated.institution.name}
                className="h-12 w-12 shrink-0 rounded-xl border border-emerald-200 object-cover dark:border-emerald-800"
              />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Check className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                {activated.institution.name}
              </h2>
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {activated.plan.name}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              {isBn ? 'প্রতিষ্ঠানের জয়েন কোড' : 'School join code'}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="rounded-lg border border-emerald-200 bg-white px-3.5 py-2 font-mono text-base font-bold tracking-wide text-emerald-800 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300">
                {joinCode}
              </code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(joinCode);
                    setCopiedCode(true);
                    window.setTimeout(() => setCopiedCode(false), 2000);
                  } catch {
                    // Clipboard unavailable.
                  }
                }}
                className="gap-1"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>
                  {copiedCode ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কোড কপি' : 'Copy Code'}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (typeof window === 'undefined') return;
                  const url = `${window.location.origin}/register?school_code=${encodeURIComponent(joinCode)}`;
                  try {
                    await navigator.clipboard.writeText(url);
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 2000);
                  } catch {
                    // Clipboard unavailable.
                  }
                }}
                className="gap-1"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>
                  {copiedLink
                    ? isBn
                      ? 'লিংক কপি'
                      : 'Link Copied'
                    : isBn
                      ? 'ইনভাইট লিংক'
                      : 'Invite Link'}
                </span>
              </Button>
            </div>
          </div>

          <Button
            type="button"
            variant="primary"
            className="w-full gap-2"
            onClick={() => router.replace('/dashboard')}
          >
            <School className="h-4 w-4" />
            <span>{isBn ? 'ড্যাশবোর্ডে যান' : 'Go to dashboard'}</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {error && <InlineError message={error} onDismiss={() => setError(null)} />}

          {pendingData?.available_plans && pendingData.available_plans.length > 1 && (
            <PricingPlanSelector
              institutionType={pendingData.institution?.institution_type || 'SCHOOL'}
              plans={pendingData.available_plans}
              selectedPlanId={activePlan?.id ?? null}
              onSelectPlan={(plan) => setSelectedPlan(plan)}
            />
          )}

          {pendingData?.institution && activePlan && (
            <DemoPaymentPanel
              institutionName={pendingData.institution.name}
              institutionLogoUrl={pendingData.institution.logo_url}
              institutionId={pendingData.institution.id}
              plan={activePlan}
              reference={pendingData.payment?.provider_reference || 'DEMO'}
              amount={activePlan.price_amount}
              currency={activePlan.currency_code}
              gateway={pendingData.gateway}
              onPaymentComplete={async (res) => {
                setActivated(res);
                await refreshSession();
              }}
            />
          )}
        </div>
      )}
    </AuthLayout>
  );
}
