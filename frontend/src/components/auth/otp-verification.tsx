'use client';

import React from 'react';
import { ArrowRight, RotateCcw, Edit2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/feedback/inline-error';
import { useI18n } from '@/lib/i18n/context';
import { toBengaliNumeral, cn } from '@/lib/utils';

export interface OTPResendResult {
  message?: string;
  cooldownSeconds?: number;
  resetDigits?: boolean;
}

export interface OTPVerificationProps {
  phone: string;
  onVerify?: (otp: string) => void | Promise<void>;
  onResendOtp?: () => Promise<OTPResendResult | void>;
  onEditPhone?: () => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
  cooldownSeconds?: number;
  resendDisabled?: boolean;
  resendDisabledMessage?: string;
  className?: string;
}

export function OTPVerification({
  phone,
  onVerify,
  onResendOtp,
  onEditPhone,
  isLoading = false,
  errorMessage,
  onClearError,
  cooldownSeconds = 300,
  resendDisabled = false,
  resendDisabledMessage,
  className,
}: OTPVerificationProps) {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const [digits, setDigits] = React.useState<string[]>(['', '', '', '', '', '']);
  const [secondsRemaining, setSecondsRemaining] = React.useState(cooldownSeconds);
  const [isResending, setIsResending] = React.useState(false);
  const [resendNotification, setResendNotification] = React.useState<string | null>(null);

  const inputRefs = React.useRef<(HTMLInputElement | null)[]>([]);

  // Timer countdown
  React.useEffect(() => {
    if (secondsRemaining <= 0) return;
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [secondsRemaining]);

  // Focus first input on mount
  React.useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const formatNum = (num: number) => (isBn ? toBengaliNumeral(num) : String(num));

  const handleChange = (index: number, value: string) => {
    onClearError?.();
    setResendNotification(null);

    // Keep only numbers
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    const lastDigit = clean.slice(-1);
    setDigits((prev) => {
      const next = [...prev];
      next[index] = lastDigit;
      return next;
    });

    // Auto-advance to next input
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    onClearError?.();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;

    const newDigits = [...digits];
    for (let i = 0; i < 6; i++) {
      newDigits[i] = pasted[i] || '';
    }
    setDigits(newDigits);

    const nextFocusIndex = Math.min(pasted.length, 5);
    inputRefs.current[nextFocusIndex]?.focus();
  };

  const fullOtp = digits.join('');
  const isComplete = fullOtp.length === 6;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isComplete) return;
    if (onVerify) {
      await onVerify(fullOtp);
    }
  };

  const handleResend = async () => {
    if (secondsRemaining > 0 || isResending || resendDisabled) return;
    setIsResending(true);
    try {
      if (onResendOtp) {
        const result = await onResendOtp();
        if (result) {
          setResendNotification(result.message || dict.auth.resendSuccess);
          setSecondsRemaining(result.cooldownSeconds ?? cooldownSeconds);
          if (result.resetDigits !== false) {
            setDigits(['', '', '', '', '', '']);
            inputRefs.current[0]?.focus();
          }
          return;
        }
      }
      setSecondsRemaining(cooldownSeconds);
      setResendNotification(dict.auth.resendSuccess);
      setDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } finally {
      setIsResending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={cn('space-y-6', className)} noValidate>
      {/* Target Phone Banner */}
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
        <div>
          <span className="text-slate-500 dark:text-slate-400">{dict.auth.otpSentTo}: </span>
          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{phone}</span>
        </div>
        {onEditPhone && (
          <button
            type="button"
            onClick={onEditPhone}
            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400"
          >
            <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{dict.auth.editPhone}</span>
          </button>
        )}
      </div>

      {/* Error & Info Alerts */}
      {errorMessage && (
        <InlineError
          message={errorMessage}
          onDismiss={onClearError}
          dismissLabel={dict.common.cancel}
        />
      )}

      {resendNotification && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          {resendNotification}
        </div>
      )}

      {/* 6 Digit Input Fields */}
      <div className="space-y-2">
        <label className="block text-center text-xs font-semibold tracking-wider text-slate-700 uppercase dark:text-slate-300">
          {dict.auth.otpTitle}
        </label>
        <div className="flex items-center justify-center gap-2 sm:gap-3">
          {digits.map((digit, index) => (
            <input
              key={`otp-slot-${index}`}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={1}
              value={digit}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={handlePaste}
              disabled={isLoading}
              aria-label={`OTP Digit ${index + 1}`}
              className={cn(
                'h-12 w-11 rounded-lg border bg-white text-center font-mono text-xl font-bold shadow-xs transition-all sm:h-14 sm:w-12',
                'focus:border-transparent focus:ring-2 focus:ring-emerald-500 focus:outline-none',
                'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400',
                'dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800',
                digit
                  ? 'border-emerald-600 dark:border-emerald-500'
                  : 'border-slate-300 dark:border-slate-700',
              )}
            />
          ))}
        </div>
      </div>

      {/* Verify Button */}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        isLoading={isLoading}
        disabled={!isComplete || isLoading}
        className="h-11 w-full text-base font-semibold shadow-md"
      >
        <span>{dict.auth.verifyButton}</span>
        <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
      </Button>

      {/* Resend Cooldown Countdown */}
      <div className="border-t border-slate-100 pt-2 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
        {resendDisabled ? (
          <p className="mx-auto max-w-sm text-amber-700 dark:text-amber-300">
            {resendDisabledMessage || dict.auth.otpAttemptsExhausted}
          </p>
        ) : secondsRemaining > 0 ? (
          <p>
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
              {formatNum(secondsRemaining)}
            </span>{' '}
            {dict.auth.resendIn}
          </p>
        ) : (
          <button
            type="button"
            onClick={handleResend}
            disabled={isResending}
            className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400"
          >
            <RotateCcw
              className={cn('h-3.5 w-3.5', isResending && 'animate-spin')}
              aria-hidden="true"
            />
            <span>{dict.auth.resendOtp}</span>
          </button>
        )}
      </div>
    </form>
  );
}
