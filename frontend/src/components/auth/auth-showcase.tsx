'use client';

import React from 'react';
import { LoginForm } from './login-form';
import { OTPVerification } from './otp-verification';
import { RegistrationForm, RegistrationFormData } from './registration-form';
import { RegistrationPending } from './registration-pending';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';

type AuthStep = 'login' | 'otp' | 'register' | 'pending';

export function AuthShowcase() {
  const { dict, locale } = useI18n();
  const isBn = locale === 'bn';

  const [currentStep, setCurrentStep] = React.useState<AuthStep>('login');
  const [activePhone, setActivePhone] = React.useState('01711000001');
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [registeredData, setRegisteredData] = React.useState<RegistrationFormData | null>(null);

  const handleLoginSubmit = async (data: {
    phone: string;
    pin: string;
    rememberPhone: boolean;
  }) => {
    setIsSubmitting(true);
    setAuthError(null);

    // Simulate authentication check against fixture
    await new Promise((r) => setTimeout(r, 600));
    setIsSubmitting(false);

    if (data.pin !== '123456') {
      setAuthError(
        isBn ? 'ভুল পিন নম্বর প্রদান করা হয়েছে (টেস্ট পিন: 123456)' : 'Invalid PIN (Test PIN: 123456)',
      );
      return;
    }

    setActivePhone(data.phone);
    setCurrentStep('otp');
  };

  const handleOtpVerify = async (otp: string) => {
    setIsSubmitting(true);
    setAuthError(null);

    await new Promise((r) => setTimeout(r, 600));
    setIsSubmitting(false);

    if (otp !== '123456') {
      setAuthError(
        isBn ? 'ভুল ওটিপি কোড (টেস্ট কোড: 123456)' : 'Invalid OTP code (Test OTP: 123456)',
      );
      return;
    }

    alert(
      isBn
        ? 'ওটিপি যাচাই সফল! (M7 API ইন্টিগ্রেশন সম্পন্ন হবে)'
        : 'OTP Verified successfully! (M7 will connect real session)',
    );
  };

  const handleRegisterSubmit = async (data: RegistrationFormData) => {
    setIsSubmitting(true);
    setAuthError(null);

    await new Promise((r) => setTimeout(r, 600));
    setIsSubmitting(false);

    setRegisteredData(data);
    setActivePhone(data.phone);
    setCurrentStep('pending');
  };

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isBn
                ? 'লগইন, ওটিপি ও রেজিস্ট্রেশন অনুমোদন ফ্লো (OCE-99)'
                : 'Login, OTP and Registration Approval Screens (OCE-99)'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isBn
                ? 'মোবাইল নম্বর ও পিন লগইন, ৬-ডিজিট ওটিপি কোড এন্ট্রি, রেজিস্ট্রেশন আবেদন ও অ্যাডমিন অনুমোদন স্ট্যাটাস।'
                : 'Mobile & PIN authentication, 6-digit OTP entry, registration request, and admin approval pending states.'}
            </p>
          </div>

          {/* Flow Stepper Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900">
            <Button
              size="sm"
              variant={currentStep === 'login' ? 'primary' : 'ghost'}
              onClick={() => {
                setCurrentStep('login');
                setAuthError(null);
              }}
              className="h-8 text-xs"
            >
              {isBn ? '১. লগইন' : '1. Login'}
            </Button>
            <Button
              size="sm"
              variant={currentStep === 'otp' ? 'primary' : 'ghost'}
              onClick={() => {
                setCurrentStep('otp');
                setAuthError(null);
              }}
              className="h-8 text-xs"
            >
              {isBn ? '২. ওটিপি যাচাই' : '2. OTP Verify'}
            </Button>
            <Button
              size="sm"
              variant={currentStep === 'register' ? 'primary' : 'ghost'}
              onClick={() => {
                setCurrentStep('register');
                setAuthError(null);
              }}
              className="h-8 text-xs"
            >
              {isBn ? '৩. নিবন্ধন' : '3. Register'}
            </Button>
            <Button
              size="sm"
              variant={currentStep === 'pending' ? 'primary' : 'ghost'}
              onClick={() => {
                setCurrentStep('pending');
                setAuthError(null);
              }}
              className="h-8 text-xs"
            >
              {isBn ? '৪. অপেক্ষমাণ' : '4. Pending'}
            </Button>
          </div>
        </div>
      </div>

      {/* Main Preview Container */}
      <Card className="border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40">
        <CardContent className="flex justify-center p-6 sm:p-10">
          <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 shadow-lg sm:p-8 dark:border-slate-800 dark:bg-slate-900">
            {currentStep === 'login' && (
              <div className="space-y-4">
                <div className="mb-6 space-y-1 text-center">
                  <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    {dict.auth.loginTitle}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {dict.auth.loginSubtitle}
                  </p>
                </div>
                <LoginForm
                  defaultPhone={activePhone}
                  onSubmit={handleLoginSubmit}
                  isLoading={isSubmitting}
                  errorMessage={authError}
                  onClearError={() => setAuthError(null)}
                  onForgotPassword={(ph) => {
                    if (ph) setActivePhone(ph);
                    setCurrentStep('otp');
                  }}
                  onRegister={() => setCurrentStep('register')}
                />
              </div>
            )}

            {currentStep === 'otp' && (
              <div className="space-y-4">
                <div className="mb-4 space-y-1 text-center">
                  <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    {dict.auth.otpTitle}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {dict.auth.otpSubtitle}
                  </p>
                </div>
                <OTPVerification
                  phone={activePhone}
                  onVerify={handleOtpVerify}
                  onResendOtp={async () => {
                    await new Promise((r) => setTimeout(r, 400));
                  }}
                  onEditPhone={() => setCurrentStep('login')}
                  isLoading={isSubmitting}
                  errorMessage={authError}
                  onClearError={() => setAuthError(null)}
                />
              </div>
            )}

            {currentStep === 'register' && (
              <div className="space-y-4">
                <div className="mb-4 space-y-1 text-center">
                  <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    {dict.auth.registerTitle}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {dict.auth.registerSubtitle}
                  </p>
                </div>
                <RegistrationForm
                  onSubmit={handleRegisterSubmit}
                  isLoading={isSubmitting}
                  errorMessage={authError}
                  onClearError={() => setAuthError(null)}
                  onLogin={() => setCurrentStep('login')}
                />
              </div>
            )}

            {currentStep === 'pending' && (
              <RegistrationPending
                phone={registeredData?.phone || activePhone}
                institutionName={
                  registeredData?.institutionId === 'inst-003'
                    ? 'উচ্চতর গণিত ও বিজ্ঞান কোচিং'
                    : 'আদর্শ উচ্চ বিদ্যালয়'
                }
                onBackToLogin={() => setCurrentStep('login')}
              />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
