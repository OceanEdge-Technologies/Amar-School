'use client';

import React from 'react';
import { Check, CreditCard, Lock, School, ShieldCheck, Smartphone } from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { DemoPaymentConfirmResponse, subscriptionService } from '@/lib/api/subscription-service';
import { isApiError } from '@/lib/api/errors';
import type { PublicPlanRecord } from '@/lib/api/types';
import { cn, resolveMediaUrl, toBengaliNumeral } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/feedback/inline-error';

export interface DemoPaymentPanelProps {
  institutionName: string;
  institutionLogoUrl?: string | null;
  institutionId?: number;
  plan: PublicPlanRecord;
  reference: string;
  amount: string;
  currency: string;
  gateway?: string;
  onPaymentComplete: (result: DemoPaymentConfirmResponse) => void | Promise<void>;
}

type DemoMethod = 'DEMO_BKASH' | 'DEMO_NAGAD' | 'DEMO_CARD';

function formatAmount(amount: string, currency: string, isBn: boolean): string {
  const num = Number(amount);
  const formatted = Number.isFinite(num) ? num.toLocaleString('en-US') : amount;
  const symbol = currency === 'BDT' ? '৳' : `${currency} `;
  return `${symbol}${isBn ? toBengaliNumeral(formatted) : formatted}`;
}

export function DemoPaymentPanel({
  institutionName,
  institutionLogoUrl = null,
  institutionId,
  plan,
  reference,
  amount,
  currency,
  gateway = 'mock',
  onPaymentComplete,
}: DemoPaymentPanelProps) {
  const { locale } = useI18n();
  const isBn = locale === 'bn';

  const [method, setMethod] = React.useState<DemoMethod>('DEMO_BKASH');
  const [isPaying, setIsPaying] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const isDemo = gateway !== 'eps';
  const resolvedLogo = resolveMediaUrl(institutionLogoUrl);

  const demoMethods: Array<{
    id: DemoMethod;
    labelBn: string;
    labelEn: string;
    hintBn: string;
    hintEn: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'DEMO_BKASH',
      labelBn: 'বিকাশ (ডেমো)',
      labelEn: 'bKash (Demo)',
      hintBn: 'তাৎক্ষণিক ডেমো পেমেন্ট অনুমোদন',
      hintEn: 'Instant simulated mobile wallet approval',
      icon: <Smartphone className="h-4 w-4 text-pink-600 dark:text-pink-400" />,
    },
    {
      id: 'DEMO_NAGAD',
      labelBn: 'নগদ (ডেমো)',
      labelEn: 'Nagad (Demo)',
      hintBn: 'তাৎক্ষণিক ডেমো পেমেন্ট অনুমোদন',
      hintEn: 'Instant simulated mobile wallet approval',
      icon: <Smartphone className="h-4 w-4 text-orange-600 dark:text-orange-400" />,
    },
    {
      id: 'DEMO_CARD',
      labelBn: 'কার্ড / ব্যাংক (ডেমো)',
      labelEn: 'Card / Bank (Demo)',
      hintBn: 'ভিসা / মাস্টারকার্ড ডেমো সিমুলেশন',
      hintEn: 'Simulated Visa / Mastercard checkout',
      icon: <CreditCard className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />,
    },
  ];

  const handleConfirm = async () => {
    setIsPaying(true);
    setError(null);
    try {
      if (isDemo) {
        const result = await subscriptionService.confirmDemoPayment({
          reference,
          plan_id: plan.id,
          institution_id: institutionId,
          method,
        });
        await onPaymentComplete(result);
      } else {
        const checkout = await subscriptionService.startCheckout({
          plan_id: plan.id,
          institution_id: institutionId,
        });
        if (typeof window !== 'undefined' && checkout.checkout_url) {
          window.location.href = checkout.checkout_url;
        }
      }
    } catch (err) {
      setError(
        isApiError(err)
          ? err.getUserMessage(isBn ? 'bn' : 'en')
          : isBn
            ? 'পেমেন্ট সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not complete payment. Please try again.',
      );
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <InlineError message={error} onDismiss={() => setError(null)} />}

      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center gap-3">
          {resolvedLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolvedLogo}
              alt={institutionName}
              className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <School className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
              {institutionName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{plan.name}</p>
          </div>
          <div className="text-right">
            <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-400">
              {formatAmount(amount, currency, isBn)}
            </p>
            <p className="font-mono text-[10px] text-slate-400">#{reference.slice(-8)}</p>
          </div>
        </div>
      </div>

      {isDemo && (
        <>
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">
                {isBn
                  ? 'ডেমো পেমেন্ট গেটওয়ে সক্রিয়'
                  : 'Demo Payment Mode (No Live Gateway Credentials)'}
              </p>
              <p className="mt-0.5 text-[11px] opacity-90">
                {isBn
                  ? 'ড্যাশবোর্ড ও জয়েন কোড চালু করতে নিচের যেকোনো ডেমো মাধ্যম দিয়ে পেমেন্ট সম্পন্ন করুন।'
                  : 'Complete this simulated payment to activate your school, unlock the join code, and enter the dashboard.'}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {isBn ? 'ডেমো পেমেন্ট মাধ্যম বেছে নিন' : 'Choose Demo Payment Method'}
            </p>
            {demoMethods.map((item) => {
              const selected = method === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isPaying}
                  aria-pressed={selected}
                  onClick={() => setMethod(item.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all focus:ring-2 focus:ring-emerald-500 focus:outline-none',
                    selected
                      ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-950/40'
                      : 'border-slate-200 bg-white hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-700',
                  )}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
                    {item.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {isBn ? item.labelBn : item.labelEn}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn ? item.hintBn : item.hintEn}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                      selected
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800',
                    )}
                  >
                    {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      <Button
        type="button"
        variant="primary"
        size="lg"
        className="w-full gap-2"
        isLoading={isPaying}
        onClick={handleConfirm}
      >
        <Lock className="h-4 w-4" aria-hidden="true" />
        <span>
          {isDemo
            ? isBn
              ? `পেমেন্ট সম্পন্ন করুন (${formatAmount(amount, currency, isBn)})`
              : `Complete Demo Payment (${formatAmount(amount, currency, isBn)})`
            : isBn
              ? 'EPS পেমেন্টে এগিয়ে যান'
              : 'Proceed to EPS Checkout'}
        </span>
      </Button>
    </div>
  );
}
