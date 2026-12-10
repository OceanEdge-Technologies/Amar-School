'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { OTPVerification, OTPResendResult } from '@/components/auth/otp-verification';
import { useI18n } from '@/lib/i18n/context';
import { authService } from '@/lib/api/auth-service';
import { getApiErrorMessage, isApiError } from '@/lib/api/errors';
import { OtpStatusData } from '@/lib/api/types';

function VerifyOTPContent() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBn = locale === 'bn';

  const phone = searchParams?.get('phone') || '01711000001';
  const purpose =
    (searchParams?.get('purpose') as 'LOGIN' | 'REGISTRATION' | 'RESET_PIN' | 'PIN_RESET') ||
    'LOGIN';
  const challengeId = searchParams?.get('challenge_id') || undefined;
  const institutionId = searchParams?.get('institution_id') || '';
  const institutionName = searchParams?.get('institution_name') || '';
  const institutionType = searchParams?.get('institution_type') || '';
  const mode = searchParams?.get('mode') || '';
  const role = searchParams?.get('role') || '';
  const schoolCode = searchParams?.get('school_code') || '';
  const queryCooldown = Number(searchParams?.get('cooldown') || '') || 300;
  const hasQueryCooldown = Boolean(searchParams?.get('cooldown'));
  const queryNotice = searchParams?.get('notice');

  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [devOtp, setDevOtp] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<OtpStatusData | null>(null);
  const [initialCooldown, setInitialCooldown] = React.useState(queryCooldown);
  const initializedRef = React.useRef(false);

  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem('amar_school_dev_otp');
      if (!raw) return;
      const parsed = JSON.parse(raw) as { phone?: string; code?: string };
      if (parsed.phone === phone && parsed.code) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDevOtp(parsed.code);
      }
    } catch {
      // Ignore unavailable session storage.
    }
  }, [phone]);

  React.useEffect(() => {
    if (!challengeId) return;

    let cancelled = false;

    const loadStatus = async () => {
      try {
        const response = await authService.getOtpStatus({
          challengeId,
          phoneNumber: phone,
        });
        if (cancelled) return;
        setStatus(response.data);
        if (!initializedRef.current) {
          initializedRef.current = true;
          if (!hasQueryCooldown) {
            setInitialCooldown(
              Math.max(0, response.data.cooldown_remaining_seconds || queryCooldown),
            );
          }
        }
      } catch {
        // Status is best-effort; the verification form still works without it.
      }
    };

    void loadStatus();
    const interval = window.setInterval(loadStatus, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [challengeId, phone, queryCooldown, hasQueryCooldown]);

  const deliveryMessage = React.useMemo(() => {
    if (!status) return null;

    if (queryNotice === 'exhausted') {
      return { tone: 'warning' as const, text: dict.auth.otpAttemptsExhausted };
    }
    if (status.challenge_status === 'EXPIRED') {
      return { tone: 'error' as const, text: dict.auth.otpExpired };
    }
    if (status.attempts_exhausted) {
      return { tone: 'warning' as const, text: dict.auth.otpLastResendUsed };
    }
    if (status.delivery_state === 'FAILED' || status.delivery_state === 'REJECTED') {
      return {
        tone: 'error' as const,
        text: dict.auth.otpDispatchFailed.replace(
          '{seconds}',
          String(status.cooldown_remaining_seconds),
        ),
      };
    }
    if (status.delivery_state === 'DELIVERED') {
      return { tone: 'success' as const, text: dict.auth.otpDeliveryConfirmed };
    }
    if (status.delivery_state === 'UNCONFIRMED') {
      return { tone: 'warning' as const, text: dict.auth.otpDeliveryUnconfirmed };
    }
    if (status.delivery_state === 'SUBMITTED') {
      return { tone: 'info' as const, text: dict.auth.otpProviderAccepted };
    }
    return null;
  }, [status, dict, queryNotice]);

  const handleVerify = async (otp: string) => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await authService.verifyOtp({
        phone_number: phone,
        otp_code: otp,
        purpose,
        challenge_id: challengeId,
      });

      try {
        sessionStorage.removeItem('amar_school_dev_otp');
      } catch {
        // Ignore unavailable session storage.
      }

      if (purpose === 'REGISTRATION') {
        const token = res.data?.verification_token || res.verification_token || '';
        const params = new URLSearchParams({
          phone,
          token,
        });
        if (institutionId) params.set('institution_id', institutionId);
        if (institutionName) params.set('institution_name', institutionName);
        if (institutionType) params.set('institution_type', institutionType);
        if (mode) params.set('mode', mode);
        if (role) params.set('role', role);
        if (schoolCode) params.set('school_code', schoolCode);
        router.push(`/register?${params.toString()}`);
      } else if (purpose === 'PIN_RESET' || purpose === 'RESET_PIN') {
        const token = res.data?.verification_token || res.verification_token || '';
        router.push(
          `/reset-pin?phone=${encodeURIComponent(phone)}&token=${encodeURIComponent(token)}`,
        );
      } else {
        router.push('/dashboard');
      }
    } catch (err: unknown) {
      if (isApiError(err)) {
        if (err.status === 429) {
          setErrorMessage(
            dict.auth.otpTooManyRequests.replace('{seconds}', String(err.retryAfterSeconds || 300)),
          );
        } else {
          setErrorMessage(getApiErrorMessage(err, isBn ? 'bn' : 'en'));
        }
      } else {
        setErrorMessage(isBn ? 'ভুল ওটিপি কোড প্রদান করা হয়েছে।' : 'Invalid OTP code.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async (): Promise<OTPResendResult> => {
    try {
      const response = await authService.requestOtp({
        phone_number: phone,
        purpose,
        challenge_id: challengeId,
        institution_id: institutionId ? Number(institutionId) : undefined,
      });

      if (response.data?.dev_otp_code) {
        setDevOtp(response.data.dev_otp_code);
        try {
          sessionStorage.setItem(
            'amar_school_dev_otp',
            JSON.stringify({ phone, code: response.data.dev_otp_code }),
          );
        } catch {
          // Ignore unavailable session storage.
        }
      }

      const data = response.data;
      let message = dict.auth.resendSuccess;
      if (data.reused && data.dispatched) {
        message = dict.auth.otpSameCodeResent;
      } else if (data.attempts_exhausted) {
        message = dict.auth.otpAttemptsExhausted;
      } else if (data.failed) {
        message = dict.auth.otpDispatchFailed.replace(
          '{seconds}',
          String(data.cooldown_remaining_seconds),
        );
      } else if (data.reused && !data.dispatched) {
        message = dict.auth.otpAlreadySent.replace(
          '{seconds}',
          String(data.cooldown_remaining_seconds),
        );
      }

      return {
        message,
        cooldownSeconds: data.cooldown_remaining_seconds,
        resetDigits: false,
      };
    } catch (err: unknown) {
      if (isApiError(err)) {
        if (err.status === 429) {
          const seconds = err.retryAfterSeconds || 300;
          return {
            message: dict.auth.otpTooManyRequests.replace('{seconds}', String(seconds)),
            cooldownSeconds: seconds,
            resetDigits: false,
          };
        }
        return {
          message: getApiErrorMessage(err, isBn ? 'bn' : 'en'),
          cooldownSeconds: 300,
          resetDigits: false,
        };
      }
      return {
        message: isBn
          ? 'কোড পাঠানো যায়নি। আবার চেষ্টা করুন।'
          : 'Could not resend the code. Please try again.',
        cooldownSeconds: 300,
        resetDigits: false,
      };
    }
  };

  const deliveryToneClass =
    deliveryMessage?.tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
      : deliveryMessage?.tone === 'error'
        ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
        : deliveryMessage?.tone === 'warning'
          ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
          : 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200';

  return (
    <div className="space-y-4">
      <div className="mb-6 space-y-1 text-center">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          {dict.auth.otpTitle}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{dict.auth.otpSubtitle}</p>
      </div>

      {devOtp && (
        <div
          role="status"
          className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200"
        >
          <span className="font-semibold">{isBn ? 'ডেভেলপমেন্ট OTP:' : 'Development OTP:'}</span>{' '}
          <span className="font-mono text-base font-bold tracking-widest">{devOtp}</span>
          <p className="mt-1 text-[11px] text-sky-700 dark:text-sky-300">
            {isBn
              ? 'লোকাল টেস্টের সুবিধার জন্য দেখানো হচ্ছে। প্রোডাকশনে এই কোড দেখা যাবে না।'
              : 'Shown only in local development. This code is never returned in production.'}
          </p>
        </div>
      )}

      {deliveryMessage && (
        <div role="status" className={`rounded-xl border px-4 py-3 text-xs ${deliveryToneClass}`}>
          {deliveryMessage.text}
        </div>
      )}

      {status?.challenge_status === 'PENDING' && !status.attempts_exhausted && (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
          {dict.auth.otpSmsDelayNotice}
        </p>
      )}

      <OTPVerification
        key={`otp-${challengeId || phone}-${initialCooldown}`}
        phone={phone}
        onVerify={handleVerify}
        onResendOtp={handleResendOtp}
        onEditPhone={() =>
          router.push(
            purpose === 'REGISTRATION'
              ? '/register'
              : purpose === 'PIN_RESET' || purpose === 'RESET_PIN'
                ? '/reset-pin'
                : '/login',
          )
        }
        isLoading={isLoading}
        errorMessage={errorMessage}
        onClearError={() => setErrorMessage(null)}
        cooldownSeconds={initialCooldown}
        resendDisabled={Boolean(
          status &&
          (status.attempts_exhausted ||
            ['EXPIRED', 'FAILED_MAX_ATTEMPTS', 'INVALIDATED'].includes(status.challenge_status)),
        )}
        resendDisabledMessage={
          status?.attempts_exhausted
            ? queryNotice === 'exhausted'
              ? dict.auth.otpAttemptsExhausted
              : dict.auth.otpLastResendUsed
            : status?.challenge_status === 'EXPIRED' ||
                status?.challenge_status === 'FAILED_MAX_ATTEMPTS' ||
                status?.challenge_status === 'INVALIDATED'
              ? dict.auth.otpExpired
              : undefined
        }
      />
    </div>
  );
}

export default function VerifyOTPPage() {
  return (
    <React.Suspense
      fallback={<div className="p-8 text-center text-xs text-slate-400">Loading...</div>}
    >
      <VerifyOTPContent />
    </React.Suspense>
  );
}
