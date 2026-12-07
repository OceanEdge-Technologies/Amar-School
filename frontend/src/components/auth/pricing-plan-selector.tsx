'use client';

import React from 'react';
import { Check, Loader2, Sparkles } from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { cn, toBengaliNumeral } from '@/lib/utils';
import type { PublicPlanRecord } from '@/lib/api/types';

export interface PricingPlanSelectorProps {
  institutionType: 'SCHOOL' | 'COACHING_CENTER';
  plans: PublicPlanRecord[];
  selectedPlanId: string | null;
  onSelectPlan: (plan: PublicPlanRecord) => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  disabled?: boolean;
}

function formatPrice(amount: string, currency: string, isBn: boolean): string {
  const num = Number(amount);
  const formatted = Number.isFinite(num) ? num.toLocaleString('en-US') : amount;
  const symbol = currency === 'BDT' ? '৳' : `${currency} `;
  return `${symbol}${isBn ? toBengaliNumeral(formatted) : formatted}`;
}

export function PricingPlanSelector({
  institutionType,
  plans,
  selectedPlanId,
  onSelectPlan,
  isLoading = false,
  errorMessage = null,
  disabled = false,
}: PricingPlanSelectorProps) {
  const { locale } = useI18n();
  const isBn = locale === 'bn';

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{isBn ? 'প্রাইসিং প্ল্যান লোড হচ্ছে…' : 'Loading pricing plans…'}</span>
      </div>
    );
  }

  if (plans.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {isBn ? 'প্রাইসিং প্ল্যান নির্বাচন করুন *' : 'Select Pricing Plan *'}
        </span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {institutionType === 'COACHING_CENTER'
            ? isBn
              ? 'কোচিং সেন্টার প্ল্যান'
              : 'Coaching Plan'
            : isBn
              ? 'স্কুল প্ল্যান'
              : 'School Plans'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {plans.map((plan) => {
          const isSelected = selectedPlanId === plan.id;
          const isPremium = plan.code === 'PREMIUM' || Boolean(plan.entitlements?.ai_tools);
          const studentCapLabel = plan.unlimited_students
            ? isBn
              ? 'অসীম শিক্ষার্থী'
              : 'Unlimited students'
            : plan.student_limit !== null
              ? isBn
                ? `সর্বোচ্চ ${toBengaliNumeral(plan.student_limit)} জন শিক্ষার্থী`
                : `Up to ${plan.student_limit} students`
              : isBn
                ? 'কোর ফিচার অন্তর্ভুক্ত'
                : 'Core features included';

          return (
            <button
              key={plan.id}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => onSelectPlan(plan)}
              className={cn(
                'flex w-full items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-all focus:ring-2 focus:ring-emerald-500 focus:outline-none',
                isSelected
                  ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-950/40'
                  : 'border-slate-200 bg-white hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-700',
              )}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {plan.name}
                  </span>
                  {isPremium && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                      <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                      {isBn ? 'AI + SMS' : 'AI + SMS'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{studentCapLabel}</p>
                {plan.entitlements?.ai_tools && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    {isBn
                      ? 'বাংলা AI প্রশ্ন ও নোট বিশ্লেষণ + তাৎক্ষণিক অনুপস্থিতি SMS'
                      : 'Bangla AI tools + immediate absence SMS'}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {formatPrice(plan.price_amount, plan.currency_code, isBn)}
                </span>
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full border',
                    isSelected
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800',
                  )}
                >
                  {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {errorMessage && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMessage}</p>
      )}
    </div>
  );
}
