'use client';

import React from 'react';
import Link from 'next/link';
import { Phone, Lock, Eye, EyeOff, ArrowRight, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InlineError } from '@/components/feedback/inline-error';
import { useI18n } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

export interface LoginFormProps {
  onSubmit?: (data: { phone: string; pin: string; rememberPhone: boolean }) => void | Promise<void>;
  isLoading?: boolean;
  errorMessage?: string | null;
  noticeMessage?: string | null;
  noticeTone?: 'success' | 'warning';
  onClearError?: () => void;
  onForgotPassword?: (phone?: string) => void;
  onRegister?: () => void;
  defaultPhone?: string;
  className?: string;
}

const BD_OPERATOR_PREFIXES = ['013', '014', '015', '016', '017', '018', '019'];

export function LoginForm({
  onSubmit,
  isLoading = false,
  errorMessage,
  noticeMessage,
  noticeTone = 'success',
  onClearError,
  onForgotPassword,
  onRegister,
  defaultPhone = '',
  className,
}: LoginFormProps) {
  const { dict, locale } = useI18n();
  const [phone, setPhone] = React.useState(defaultPhone);
  const [pin, setPin] = React.useState('');
  const [showPin, setShowPin] = React.useState(false);
  const [rememberPhone, setRememberPhone] = React.useState(false);
  const [phoneError, setPhoneError] = React.useState<string | null>(null);
  const [pinError, setPinError] = React.useState<string | null>(null);

  // Load remembered phone from localStorage on mount (security invariant: NEVER store PIN)
  React.useEffect(() => {
    try {
      const savedPhone = localStorage.getItem('amar_school_remembered_phone');
      if (savedPhone && !defaultPhone) {
        queueMicrotask(() => {
          setPhone(savedPhone);
          setRememberPhone(true);
        });
      }
    } catch {
      // Storage access blocked or SSR
    }
  }, [defaultPhone]);

  const validatePhone = (val: string): boolean => {
    const cleaned = val.replace(/\D/g, '');
    let normalized = cleaned;
    if (cleaned.startsWith('880')) {
      normalized = cleaned.slice(2);
    }

    if (normalized.length !== 11) {
      setPhoneError(dict.auth.invalidPhone);
      return false;
    }

    const prefix = normalized.slice(0, 3);
    if (!BD_OPERATOR_PREFIXES.includes(prefix)) {
      setPhoneError(dict.auth.invalidPhone);
      return false;
    }

    setPhoneError(null);
    return true;
  };

  const validatePin = (val: string): boolean => {
    if (!/^\d{6}$/.test(val)) {
      setPinError(dict.auth.invalidPin);
      return false;
    }
    setPinError(null);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearError?.();

    const isPhoneValid = validatePhone(phone);
    const isPinValid = validatePin(pin);

    if (!isPhoneValid || !isPinValid) {
      return;
    }

    // Persist remembered phone only
    try {
      if (rememberPhone) {
        localStorage.setItem('amar_school_remembered_phone', phone);
      } else {
        localStorage.removeItem('amar_school_remembered_phone');
      }
    } catch {
      // Ignore storage errors
    }

    if (onSubmit) {
      await onSubmit({ phone, pin, rememberPhone });
    }
  };

  return (
    <form onSubmit={handleSubmit} className={cn('space-y-5', className)} noValidate>
      {/* Informational Notice (registration success, expired session) */}
      {noticeMessage && !errorMessage && (
        <div
          role="status"
          className={cn(
            'flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm',
            noticeTone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200',
          )}
        >
          {noticeTone === 'success' ? (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
          ) : (
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
          )}
          <p className="font-medium">{noticeMessage}</p>
        </div>
      )}

      {/* Top Error Alert */}
      {errorMessage && (
        <InlineError
          message={errorMessage}
          onDismiss={onClearError}
          dismissLabel={dict.common.cancel}
        />
      )}

      {/* Mobile Number Input */}
      <div>
        <Input
          id="login-phone"
          type="tel"
          inputMode="tel"
          label={dict.auth.phoneLabel}
          placeholder={dict.auth.phonePlaceholder}
          value={phone}
          onChange={(e) => {
            const raw = e.target.value;
            setPhone(raw);
            if (phoneError) validatePhone(raw);
          }}
          leftIcon={<Phone className="h-4 w-4 text-slate-400" aria-hidden="true" />}
          error={phoneError || undefined}
          disabled={isLoading}
          required
          autoComplete="tel"
        />
      </div>

      {/* 6-Digit PIN Input */}
      <div>
        <div className="relative">
          <Input
            id="login-pin"
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            maxLength={6}
            label={dict.auth.pinLabel}
            placeholder={dict.auth.pinPlaceholder}
            value={pin}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/\D/g, '').slice(0, 6);
              setPin(cleaned);
              if (pinError) validatePin(cleaned);
            }}
            leftIcon={<Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                aria-label={showPin ? dict.auth.hidePin : dict.auth.showPin}
                className="rounded p-1 text-slate-400 hover:text-slate-600 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:hover:text-slate-200"
              >
                {showPin ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
            error={pinError || undefined}
            disabled={isLoading}
            required
            autoComplete="current-password"
          />
        </div>
      </div>

      {/* Remember Phone & Forgot PIN */}
      <div className="flex items-center justify-between pt-1 text-xs">
        <Checkbox
          id="remember-phone"
          label={
            <span className="text-xs text-slate-700 dark:text-slate-300">
              {dict.auth.rememberPhone}
            </span>
          }
          checked={rememberPhone}
          onChange={(e) => setRememberPhone(e.target.checked)}
          disabled={isLoading}
        />

        {onForgotPassword ? (
          <button
            type="button"
            onClick={() => onForgotPassword(phone)}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            {dict.auth.forgotPin}
          </button>
        ) : (
          <Link
            href="/reset-pin"
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            {dict.auth.forgotPin}
          </Link>
        )}
      </div>

      {/* Submit Button */}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        isLoading={isLoading}
        className="h-11 w-full text-base font-semibold shadow-md"
      >
        <span>{dict.auth.loginButton}</span>
        <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
      </Button>

      {/* Registration Callout */}
      <div className="border-t border-slate-100 pt-3 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
        <span>{dict.auth.noAccount} </span>
        {onRegister ? (
          <button
            type="button"
            onClick={onRegister}
            className="ml-1 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            {dict.auth.registerNow}
          </button>
        ) : (
          <Link
            href="/register"
            className="ml-1 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            {dict.auth.registerNow}
          </Link>
        )}
      </div>
    </form>
  );
}
