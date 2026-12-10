'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Lock, Phone, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InlineError } from '@/components/feedback/inline-error';
import { useI18n } from '@/lib/i18n/context';
import { authService } from '@/lib/api/auth-service';
import { getApiErrorMessage, isApiError } from '@/lib/api/errors';

const BD_OPERATOR_PREFIXES = ['013', '014', '015', '016', '017', '018', '019'];

function ResetPinContent() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBn = locale === 'bn';

  const verificationToken = searchParams?.get('token') || '';
  const verifiedPhone = searchParams?.get('phone') || '';

  const [phone, setPhone] = React.useState(verifiedPhone);
  const [pin, setPin] = React.useState('');
  const [confirmPin, setConfirmPin] = React.useState('');
  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const validatePhone = (value: string): boolean => {
    const cleaned = value.replace(/\D/g, '');
    const normalized = cleaned.startsWith('880') ? cleaned.slice(2) : cleaned;
    if (normalized.length !== 11 || !BD_OPERATOR_PREFIXES.includes(normalized.slice(0, 3))) {
      setErrorMessage(dict.auth.invalidPhone);
      return false;
    }
    return true;
  };

  const handleRequestOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!validatePhone(phone)) return;

    setIsLoading(true);
    try {
      const response = await authService.requestOtp({
        phone_number: phone,
        purpose: 'PIN_RESET',
      });
      if (response.data?.dev_otp_code) {
        try {
          sessionStorage.setItem(
            'amar_school_dev_otp',
            JSON.stringify({ phone, code: response.data.dev_otp_code }),
          );
        } catch {
          // Ignore unavailable session storage.
        }
      }
      const params = new URLSearchParams({
        phone,
        purpose: 'PIN_RESET',
        challenge_id: response.data?.challenge_id || '',
      });
      if (response.data?.cooldown_remaining_seconds !== undefined) {
        params.set('cooldown', String(response.data.cooldown_remaining_seconds));
      }
      if (response.data?.attempts_exhausted) {
        params.set('notice', 'exhausted');
      }
      router.push(`/verify-otp?${params.toString()}`);
    } catch (err) {
      if (isApiError(err) && err.status === 429) {
        setErrorMessage(
          (isBn
            ? 'অনেকবার অনুরোধ করা হয়েছে। অনুগ্রহ করে {seconds} সেকেন্ড অপেক্ষা করুন। আগে কোনো কোড পেয়ে থাকলে সেটি এখনই ব্যবহার করতে পারেন।'
            : 'Too many requests. Please wait {seconds} seconds. If you already received a code, you can still use it.'
          ).replace('{seconds}', String(err.retryAfterSeconds || 300)),
        );
      } else {
        setErrorMessage(
          isApiError(err)
            ? getApiErrorMessage(
                err,
                isBn ? 'bn' : 'en',
                isBn
                  ? 'OTP পাঠানো যায়নি। আবার চেষ্টা করুন।'
                  : 'Could not send the OTP. Please try again.',
              )
            : isBn
              ? 'OTP পাঠানো যায়নি। আবার চেষ্টা করুন।'
              : 'Could not send the OTP. Please try again.',
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!/^\d{6}$/.test(pin)) {
      setErrorMessage(dict.auth.invalidPin);
      return;
    }
    if (new Set(pin).size === 1 || '0123456789'.includes(pin) || '9876543210'.includes(pin)) {
      setErrorMessage(
        isBn
          ? 'পিনটি খুব সহজ (যেমন ১২৩৪৫৬ বা ১১১১১১)। অন্য একটি ৬ সংখ্যার পিন দিন।'
          : 'That PIN is too easy (e.g. 123456 or 111111). Choose another 6-digit PIN.',
      );
      return;
    }
    if (pin !== confirmPin) {
      setErrorMessage(dict.auth.pinMismatch);
      return;
    }

    setIsLoading(true);
    try {
      await authService.resetPin({
        phone_number: phone,
        new_pin: pin,
        verification_token: verificationToken,
      });
      setSuccessMessage(
        isBn
          ? 'পিন সফলভাবে পরিবর্তন হয়েছে। এখন নতুন পিন দিয়ে লগইন করুন।'
          : 'PIN changed successfully. Log in with your new PIN.',
      );
      setTimeout(() => router.push('/login'), 1200);
    } catch (err) {
      setErrorMessage(
        isApiError(err)
          ? getApiErrorMessage(
              err,
              isBn ? 'bn' : 'en',
              isBn
                ? 'পিন পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।'
                : 'Could not reset the PIN. Please try again.',
            )
          : isBn
            ? 'পিন পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not reset the PIN. Please try again.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="mb-6 space-y-1 text-center">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          {isBn ? 'পিন রিসেট করুন' : 'Reset PIN'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {verificationToken
            ? isBn
              ? 'মোবাইল নম্বর যাচাই সম্পন্ন। নতুন ৬ সংখ্যার পিন দিন।'
              : 'Phone verified. Enter a new 6-digit PIN.'
            : isBn
              ? 'আপনার নিবন্ধিত মোবাইল নম্বর দিন। SMS কোড যাচাইয়ের পর নতুন পিন দিতে পারবেন।'
              : 'Enter your registered mobile number. Verify the SMS code, then set a new PIN.'}
        </p>
      </div>

      {errorMessage && (
        <InlineError
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
          dismissLabel={dict.common.cancel}
        />
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {!verificationToken ? (
        <form onSubmit={handleRequestOtp} className="space-y-4" noValidate>
          <Input
            id="reset-phone"
            type="tel"
            inputMode="tel"
            label={dict.auth.phoneLabel}
            placeholder={dict.auth.phonePlaceholder}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            leftIcon={<Phone className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            disabled={isLoading}
            required
          />
          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            className="h-11 w-full text-base font-semibold"
          >
            <span>{isBn ? 'OTP পাঠান' : 'Send OTP'}</span>
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <form onSubmit={handleReset} className="space-y-4" noValidate>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
            <span className="font-mono font-semibold">{phone}</span>
          </div>
          <Input
            id="reset-new-pin"
            type="password"
            inputMode="numeric"
            maxLength={6}
            label={dict.auth.pinLabel}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
            leftIcon={<Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            disabled={isLoading}
            required
          />
          <Input
            id="reset-confirm-pin"
            type="password"
            inputMode="numeric"
            maxLength={6}
            label={dict.auth.confirmPinLabel}
            value={confirmPin}
            onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
            leftIcon={<Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            disabled={isLoading}
            required
          />
          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            className="h-11 w-full text-base font-semibold"
          >
            <span>{isBn ? 'পিন সংরক্ষণ করুন' : 'Save New PIN'}</span>
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      )}

      <div className="border-t border-slate-100 pt-3 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
        <button
          type="button"
          onClick={() => router.push('/login')}
          className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
        >
          {dict.auth.backToLogin}
        </button>
      </div>
    </div>
  );
}

export default function ResetPinPage() {
  return (
    <React.Suspense
      fallback={<div className="p-8 text-center text-xs text-slate-400">Loading...</div>}
    >
      <ResetPinContent />
    </React.Suspense>
  );
}
