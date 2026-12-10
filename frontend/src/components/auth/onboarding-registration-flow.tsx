'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  Hash,
  ImagePlus,
  Link2,
  Lock,
  Mail,
  MapPin,
  Phone,
  School,
  ShieldCheck,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { authService } from '@/lib/api/auth-service';
import { institutionService, JoinCodeLookupResponse } from '@/lib/api/institution-service';
import { subscriptionService } from '@/lib/api/subscription-service';
import { getApiErrorMessage } from '@/lib/api/errors';
import { useSession } from '@/lib/session/session-context';
import { cn, resolveMediaUrl } from '@/lib/utils';
import type { InstitutionType } from '@/types/institutions';
import type { OnboardingPaymentInfo, PublicPlanRecord, RegisterResponse } from '@/lib/api/types';
import type { Role } from '@/types/roles';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InlineError } from '@/components/feedback/inline-error';
import { DemoPaymentPanel } from './demo-payment-panel';
import { OTPVerification, OTPResendResult } from './otp-verification';
import { PricingPlanSelector } from './pricing-plan-selector';

type FlowStep = 'role' | 'school_setup' | 'join_code' | 'account' | 'otp' | 'payment' | 'done';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
const BD_OPERATOR_PREFIXES = ['013', '014', '015', '016', '017', '018', '019'];

const SCHOOL_ROLES: Role[] = ['HEAD_TEACHER', 'TEACHER', 'AUTHORIZED_STAFF', 'STUDENT'];
const COACHING_ROLES: Role[] = ['COACHING_DIRECTOR', 'STUDENT'];

function isLeaderRole(role: Role): boolean {
  return role === 'HEAD_TEACHER' || role === 'COACHING_DIRECTOR';
}

function formatRegistrationApiError(err: unknown, isBn: boolean, fallback: string): string {
  return getApiErrorMessage(err, isBn ? 'bn' : 'en', fallback);
}

export function OnboardingRegistrationFlow() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, refreshSession } = useSession();
  const isBn = locale === 'bn';

  const querySchoolCode = (searchParams?.get('school_code') || '').trim();
  const queryClassCode = (searchParams?.get('class_code') || '').trim();
  const initialJoinCode = queryClassCode || querySchoolCode;
  const rawQueryRole = searchParams?.get('role') as Role | null;

  const [step, setStep] = React.useState<FlowStep>('role');
  const [institutionType, setInstitutionType] = React.useState<InstitutionType>(() =>
    rawQueryRole === 'COACHING_DIRECTOR' ? 'COACHING_CENTER' : 'SCHOOL',
  );
  const [role, setRole] = React.useState<Role>(() => {
    if (rawQueryRole && [...SCHOOL_ROLES, ...COACHING_ROLES].includes(rawQueryRole)) {
      return rawQueryRole;
    }
    if (queryClassCode) return 'STUDENT';
    return querySchoolCode ? 'TEACHER' : 'HEAD_TEACHER';
  });

  // School / Coaching setup (Step 2 for Head Teacher / Coaching Head)
  const [schoolName, setSchoolName] = React.useState('');
  const [eiinOrRegNo, setEiinOrRegNo] = React.useState('');
  const [contactPhone, setContactPhone] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [logoFile, setLogoFile] = React.useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Pricing plans
  const [plans, setPlans] = React.useState<PublicPlanRecord[]>([]);
  const [plansLoadedFor, setPlansLoadedFor] = React.useState<InstitutionType | null>(null);
  const [selectedPlan, setSelectedPlan] = React.useState<PublicPlanRecord | null>(null);
  const [planError, setPlanError] = React.useState<string | null>(null);
  const isLoadingPlans = step === 'school_setup' && plansLoadedFor !== institutionType;

  // Join code (Step 2 for Teacher/Staff -> School Code, Student -> Class Code)
  const [schoolCode, setSchoolCode] = React.useState(initialJoinCode);
  const [schoolPreview, setSchoolPreview] = React.useState<JoinCodeLookupResponse | null>(null);
  const [schoolLookupError, setSchoolLookupError] = React.useState<string | null>(null);
  const [isLookingUpSchool, setIsLookingUpSchool] = React.useState(false);
  const lookupTimerRef = React.useRef<number | null>(null);

  // Account & OTP (Step 3)
  const [fullNameBn, setFullNameBn] = React.useState('');
  const [fullNameEn, setFullNameEn] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [isPhoneConfirmed, setIsPhoneConfirmed] = React.useState(false);
  const [pin, setPin] = React.useState('');
  const [showPin, setShowPin] = React.useState(false);
  const [challengeId, setChallengeId] = React.useState<string | undefined>(undefined);
  const [devOtp, setDevOtp] = React.useState<string | null>(null);
  const [initialCooldown, setInitialCooldown] = React.useState(300);
  const [verifiedAuth, setVerifiedAuth] = React.useState<{
    phone: string;
    challengeId?: string;
    token: string;
  } | null>(null);

  // Completion & pending payment (for Head Teacher / Coaching Head)
  const [createdInstitution, setCreatedInstitution] =
    React.useState<RegisterResponse['institution']>(null);
  const [pendingPayment, setPendingPayment] = React.useState<OnboardingPaymentInfo | null>(null);
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [copiedLink, setCopiedLink] = React.useState(false);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    return () => {
      if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
    };
  }, [logoPreviewUrl]);

  React.useEffect(() => {
    return () => {
      if (lookupTimerRef.current) {
        window.clearTimeout(lookupTimerRef.current);
      }
    };
  }, []);

  // Resolve invite link (?class_code=... or ?school_code=...) automatically on mount.
  React.useEffect(() => {
    const codeToResolve = queryClassCode || querySchoolCode;
    if (codeToResolve.length < 3) return;
    let cancelled = false;
    const lookupRole = queryClassCode ? 'STUDENT' : rawQueryRole || 'TEACHER';
    institutionService
      .lookupByJoinCode(codeToResolve, lookupRole)
      .then((found) => {
        if (cancelled) return;
        setSchoolPreview(found);
        setInstitutionType(found.institution_type);
        setRole((prev) => {
          if (queryClassCode || found.class_id) return 'STUDENT';
          if (found.institution_type === 'COACHING_CENTER') return 'STUDENT';
          return isLeaderRole(prev) ? 'TEACHER' : prev;
        });
        setStep('join_code');
      })
      .catch(() => {
        if (cancelled) return;
        setSchoolPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [queryClassCode, querySchoolCode, rawQueryRole]);

  // Fetch pricing plans when entering school_setup (or when institutionType changes).
  React.useEffect(() => {
    if (step !== 'school_setup') return;
    let cancelled = false;
    subscriptionService
      .getPublicPlans(institutionType)
      .then((rows) => {
        if (cancelled) return;
        setPlans(rows);
        setPlansLoadedFor(institutionType);
        setSelectedPlan((prev) => {
          if (prev && rows.some((item) => item.id === prev.id)) return prev;
          return rows.length === 1 ? rows[0] : null;
        });
      })
      .catch(() => {
        if (cancelled) return;
        setPlans([]);
        setPlansLoadedFor(institutionType);
      });
    return () => {
      cancelled = true;
    };
  }, [step, institutionType]);

  const handleSelectInstitutionType = (nextType: InstitutionType) => {
    setInstitutionType(nextType);
    setErrorMessage(null);
    setPlanError(null);
    setSelectedPlan(null);
    if (nextType === 'COACHING_CENTER') {
      if (!COACHING_ROLES.includes(role)) {
        setRole('COACHING_DIRECTOR');
      }
    } else if (!SCHOOL_ROLES.includes(role)) {
      setRole('HEAD_TEACHER');
    }
  };

  const handleLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.type && !ALLOWED_LOGO_TYPES.includes(file.type)) {
      setErrorMessage(
        isBn
          ? 'লোগো অবশ্যই PNG, JPG, WEBP অথবা SVG ফরম্যাটের ছবি হতে হবে।'
          : 'Logo must be a PNG, JPG, WEBP, or SVG image.',
      );
      event.target.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setErrorMessage(
        isBn
          ? 'লোগোর ফাইল সাইজ ২ মেগাবাইটের বেশি হতে পারবে না।'
          : 'Logo file size must not exceed 2 MB.',
      );
      event.target.value = '';
      return;
    }
    if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreviewUrl);
    }
    setErrorMessage(null);
    setLogoFile(file);
    setLogoPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemoveLogo = () => {
    if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreviewUrl);
    }
    setLogoFile(null);
    setLogoPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const verifyJoinCode = React.useCallback(
    async (rawCode: string): Promise<JoinCodeLookupResponse | null> => {
      const cleaned = rawCode.trim();
      const isStudent = role === 'STUDENT';
      if (!cleaned) {
        setSchoolPreview(null);
        setSchoolLookupError(
          isStudent
            ? isBn
              ? 'ক্লাস / ব্যাচ কোড লিখুন।'
              : 'Please enter your class code.'
            : isBn
              ? 'প্রতিষ্ঠানের জয়েন কোড লিখুন।'
              : 'Please enter the join code.',
        );
        return null;
      }
      setIsLookingUpSchool(true);
      setSchoolLookupError(null);
      try {
        const found = await institutionService.lookupByJoinCode(cleaned, role);
        if (found.institution_type === 'COACHING_CENTER' && role !== 'STUDENT') {
          setSchoolPreview(null);
          setSchoolLookupError(
            isBn
              ? 'কোচিং সেন্টারে কেবল কোচিং প্রধান ও শিক্ষার্থী ভূমিকা রয়েছে। শিক্ষার্থী হিসেবে যোগ দিতে ভূমিকা পরিবর্তন করুন।'
              : 'Coaching centers only support Coaching Head and Student roles. Switch to Student to join.',
          );
          return null;
        }
        setSchoolPreview(found);
        return found;
      } catch (err) {
        setSchoolPreview(null);
        const fallback = isStudent
          ? isBn
            ? 'এই ক্লাস কোডে কোনো সক্রিয় শ্রেণি পাওয়া যায়নি। সঠিক ক্লাস কোড দিন।'
            : 'No active class found with this class code.'
          : isBn
            ? 'এই জয়েন কোডে কোনো প্রতিষ্ঠান পাওয়া যায়নি। সঠিক কোড দিন।'
            : 'No institution found with this join code.';
        setSchoolLookupError(formatRegistrationApiError(err, isBn, fallback));
        return null;
      } finally {
        setIsLookingUpSchool(false);
      }
    },
    [isBn, role],
  );

  const handleCodeInputChange = (nextCode: string) => {
    setSchoolCode(nextCode);
    setSchoolLookupError(null);
    if (lookupTimerRef.current) {
      window.clearTimeout(lookupTimerRef.current);
    }
    const trimmed = nextCode.trim();
    if (trimmed.length < 3) {
      setSchoolPreview(null);
      return;
    }
    lookupTimerRef.current = window.setTimeout(() => {
      void verifyJoinCode(trimmed);
    }, 350);
  };

  const handleContinueFromRole = () => {
    setErrorMessage(null);
    if (isLeaderRole(role)) {
      setStep('school_setup');
    } else {
      setStep('join_code');
    }
  };

  const handleContinueFromSchoolSetup = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setPlanError(null);
    if (schoolName.trim().length < 2) {
      setErrorMessage(
        institutionType === 'COACHING_CENTER'
          ? isBn
            ? 'কোচিং সেন্টারের নাম লিখুন।'
            : 'Enter your coaching center name.'
          : isBn
            ? 'স্কুলের নাম লিখুন।'
            : 'Enter your school name.',
      );
      return;
    }
    if (plans.length > 0 && !selectedPlan) {
      setPlanError(isBn ? 'একটি প্রাইসিং প্ল্যান নির্বাচন করুন।' : 'Please select a pricing plan.');
      return;
    }
    setStep('account');
  };

  const handleContinueFromJoinCode = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    const matched = await verifyJoinCode(schoolCode);
    if (!matched) return;
    setStep('account');
  };

  const completeRegistration = async (verificationToken?: string) => {
    const leader = isLeaderRole(role);
    const displayName = fullNameBn.trim() || fullNameEn.trim();
    const regRes = await authService.register({
      phone_number: phone,
      pin,
      name: displayName,
      name_bn: fullNameBn.trim(),
      name_en: fullNameEn.trim(),
      role,
      mode: leader ? 'create' : 'join',
      institution_name: leader ? schoolName.trim() : undefined,
      institution_type: leader ? institutionType : undefined,
      logo: leader ? logoFile : undefined,
      eiin_or_reg_no: leader ? eiinOrRegNo.trim() || undefined : undefined,
      contact_phone: leader ? contactPhone.trim() || undefined : undefined,
      contact_email: leader ? contactEmail.trim() || undefined : undefined,
      address: leader ? address.trim() || undefined : undefined,
      plan_id: leader ? selectedPlan?.id : undefined,
      plan_code: leader ? selectedPlan?.code : undefined,
      institution_code: !leader && role !== 'STUDENT' ? schoolCode.trim().toLowerCase() : undefined,
      class_code: role === 'STUDENT' ? schoolCode.trim().toLowerCase() : undefined,
      verification_token: verificationToken,
    });

    try {
      await login(phone, pin);
    } catch {
      if (!leader) {
        router.push(`/login?registered=1&phone=${encodeURIComponent(phone)}`);
        return;
      }
    }

    if (leader) {
      setCreatedInstitution(regRes.institution ?? null);
      if (regRes.payment?.required) {
        setPendingPayment(regRes.payment);
        setStep('payment');
      } else {
        setStep('done');
      }
    } else {
      router.replace('/dashboard');
    }
  };

  const handleAccountSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!fullNameBn.trim()) {
      setErrorMessage(isBn ? 'বাংলায় পূর্ণ নাম লিখুন।' : 'Bangla full name is required.');
      return;
    }
    if (!fullNameEn.trim()) {
      setErrorMessage(isBn ? 'ইংরেজিতে পূর্ণ নাম লিখুন।' : 'English full name is required.');
      return;
    }

    const cleanedPhone = phone.replace(/\D/g, '');
    const normalizedPhone = cleanedPhone.startsWith('880') ? cleanedPhone.slice(2) : cleanedPhone;
    if (
      normalizedPhone.length !== 11 ||
      !BD_OPERATOR_PREFIXES.includes(normalizedPhone.slice(0, 3))
    ) {
      setErrorMessage(dict.auth.invalidPhone);
      return;
    }

    if (!/^\d{6}$/.test(pin)) {
      setErrorMessage(dict.auth.invalidPin);
      return;
    }
    if (new Set(pin).size === 1) {
      setErrorMessage(
        isBn
          ? 'পিনে একই সংখ্যা বারবার ব্যবহার করা যাবে না (যেমন ১১১১১১)।'
          : 'PIN cannot repeat the same digit (e.g. 111111).',
      );
      return;
    }
    if ('0123456789'.includes(pin) || '9876543210'.includes(pin)) {
      setErrorMessage(
        isBn
          ? 'পিনটি ক্রমিক সংখ্যা হতে পারবে না (যেমন ১২৩৪৫৬)।'
          : 'PIN cannot be sequential (e.g. 123456).',
      );
      return;
    }

    if (!isPhoneConfirmed) {
      setIsPhoneConfirmed(true);
      return;
    }

    setIsSubmitting(true);
    try {
      const otpRes = await authService.requestOtp({
        phone_number: phone,
        purpose: 'REGISTRATION',
      });
      setVerifiedAuth(null);
      setChallengeId(otpRes.data?.challenge_id);
      setDevOtp(otpRes.data?.dev_otp_code ?? null);
      if (otpRes.data?.cooldown_remaining_seconds !== undefined) {
        setInitialCooldown(otpRes.data.cooldown_remaining_seconds);
      }
      setStep('otp');
    } catch (err) {
      setIsPhoneConfirmed(false);
      setErrorMessage(
        formatRegistrationApiError(
          err,
          isBn,
          isBn ? 'OTP পাঠানো যায়নি। আবার চেষ্টা করুন।' : 'Could not send OTP. Please try again.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyAndRegister = async (otpCode: string) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      let verificationToken =
        verifiedAuth && verifiedAuth.phone === phone && verifiedAuth.challengeId === challengeId
          ? verifiedAuth.token
          : '';

      if (!verificationToken) {
        const verifyRes = await authService.verifyOtp({
          phone_number: phone,
          otp_code: otpCode,
          purpose: 'REGISTRATION',
          challenge_id: challengeId,
        });
        verificationToken =
          verifyRes.data?.verification_token || verifyRes.verification_token || '';
        if (verificationToken) {
          setVerifiedAuth({ phone, challengeId, token: verificationToken });
        }
      }

      await completeRegistration(verificationToken);
    } catch (err) {
      setErrorMessage(
        formatRegistrationApiError(
          err,
          isBn,
          isBn
            ? 'নিবন্ধন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Registration failed. Please try again.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async (): Promise<OTPResendResult> => {
    try {
      const response = await authService.requestOtp({
        phone_number: phone,
        purpose: 'REGISTRATION',
        challenge_id: challengeId,
      });
      if (response.data?.dev_otp_code) {
        setDevOtp(response.data.dev_otp_code);
      }
      return {
        message: dict.auth.resendSuccess,
        cooldownSeconds: response.data?.cooldown_remaining_seconds ?? 300,
        resetDigits: false,
      };
    } catch (err) {
      return {
        message: getApiErrorMessage(
          err,
          isBn ? 'bn' : 'en',
          isBn ? 'কোড পাঠানো যায়নি।' : 'Could not resend code.',
        ),
        cooldownSeconds: 300,
        resetDigits: false,
      };
    }
  };

  const roleCards: Array<{
    value: Role;
    titleBn: string;
    titleEn: string;
    descBn: string;
    descEn: string;
    icon: React.ReactNode;
  }> =
    institutionType === 'SCHOOL'
      ? [
          {
            value: 'HEAD_TEACHER',
            titleBn: 'প্রধান শিক্ষক (Head Teacher)',
            titleEn: 'Head Teacher',
            descBn: 'নতুন স্কুল তৈরি করুন, প্ল্যান বেছে নিন এবং জয়েন কোড পান',
            descEn: 'Create a school, choose a pricing plan, and get a join code',
            icon: <Building2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />,
          },
          {
            value: 'TEACHER',
            titleBn: 'শিক্ষক (Teacher)',
            titleEn: 'Teacher',
            descBn: 'স্কুলের জয়েন কোড দিয়ে ড্যাশবোর্ডে যুক্ত হোন',
            descEn: 'Join your school using the join code',
            icon: <Users className="h-5 w-5 text-sky-700 dark:text-sky-400" />,
          },
          {
            value: 'AUTHORIZED_STAFF',
            titleBn: 'স্টাফ (Authorized Staff)',
            titleEn: 'Staff (Authorized Staff)',
            descBn: 'অফিস/স্টাফ হিসেবে জয়েন কোড দিয়ে যুক্ত হোন',
            descEn: 'Join your school staff using the join code',
            icon: <ShieldCheck className="h-5 w-5 text-amber-700 dark:text-amber-400" />,
          },
          {
            value: 'STUDENT',
            titleBn: 'শিক্ষার্থী (Student)',
            titleEn: 'Student',
            descBn: 'শ্রেণির ক্লাস কোড দিয়ে ড্যাশবোর্ডে প্রবেশ করুন',
            descEn: 'Join your class as a student using the class code',
            icon: <GraduationCap className="h-5 w-5 text-violet-700 dark:text-violet-400" />,
          },
        ]
      : [
          {
            value: 'COACHING_DIRECTOR',
            titleBn: 'কোচিং প্রধান (Coaching Head)',
            titleEn: 'Coaching Head',
            descBn: 'নতুন কোচিং সেন্টার তৈরি করুন, প্ল্যান বেছে নিন ও কোড পান',
            descEn: 'Create a coaching center, choose a plan, and get a join code',
            icon: <Building2 className="h-5 w-5 text-teal-700 dark:text-teal-400" />,
          },
          {
            value: 'STUDENT',
            titleBn: 'শিক্ষার্থী (Student)',
            titleEn: 'Student',
            descBn: 'কোচিং ব্যাচের ক্লাস কোড দিয়ে ড্যাশবোর্ডে প্রবেশ করুন',
            descEn: 'Join your batch using the class / batch code',
            icon: <GraduationCap className="h-5 w-5 text-violet-700 dark:text-violet-400" />,
          },
        ];

  const joinCode = createdInstitution?.code || '';
  const createdLogoUrl = resolveMediaUrl(createdInstitution?.logo_url) ?? logoPreviewUrl ?? null;

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-center">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          {step === 'role'
            ? isBn
              ? 'ভূমিকা নির্বাচন করুন'
              : 'Choose Your Role'
            : step === 'school_setup'
              ? institutionType === 'COACHING_CENTER'
                ? isBn
                  ? 'কোচিংয়ের তথ্য ও প্ল্যান'
                  : 'Coaching Info & Pricing'
                : isBn
                  ? 'স্কুলের তথ্য ও প্রাইসিং প্ল্যান'
                  : 'School Info & Pricing'
              : step === 'join_code'
                ? role === 'STUDENT'
                  ? isBn
                    ? 'ক্লাস কোড দিন'
                    : 'Enter Class Code'
                  : isBn
                    ? 'জয়েন কোড দিন'
                    : 'Enter Join Code'
                : step === 'account'
                  ? isBn
                    ? 'অ্যাকাউন্ট নিবন্ধন'
                    : 'Create Your Account'
                  : step === 'otp'
                    ? isBn
                      ? 'মোবাইল যাচাই করুন'
                      : 'Verify Mobile Number'
                    : step === 'payment'
                      ? isBn
                        ? 'প্ল্যান পেমেন্ট'
                        : 'Plan Payment'
                      : isBn
                        ? 'প্রতিষ্ঠান তৈরি সম্পন্ন!'
                        : 'School Ready!'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {step === 'role'
            ? isBn
              ? 'প্রথমে আপনার প্রতিষ্ঠানের ধরন ও ভূমিকা বেছে নিন।'
              : 'First select your institution type and role.'
            : step === 'school_setup'
              ? isBn
                ? 'আপনার প্রতিষ্ঠানের লোগো, তথ্য ও একটি প্ল্যান নির্বাচন করুন।'
                : 'Provide your school logo, basic details, and select a pricing plan.'
              : step === 'join_code'
                ? role === 'STUDENT'
                  ? isBn
                    ? 'শিক্ষক বা প্রধান শিক্ষকের কাছ থেকে পাওয়া ক্লাস/ব্যাচ কোডটি লিখুন।'
                    : 'Enter the class code shared by your teacher or head teacher.'
                  : isBn
                    ? 'প্রধান শিক্ষকের কাছ থেকে পাওয়া স্কুলের জয়েন কোডটি লিখুন।'
                    : 'Enter the school join code shared by your head teacher.'
                : step === 'account'
                  ? isBn
                    ? 'নাম, মোবাইল নম্বর এবং ৬ ডিজিটের পিন দিন।'
                    : 'Enter your name, mobile number, and 6-digit PIN.'
                  : step === 'otp'
                    ? isBn
                      ? 'আপনার মোবাইলে পাঠানো ৬ ডিজিটের কোডটি লিখুন।'
                      : 'Enter the 6-digit OTP sent to your phone.'
                    : step === 'payment'
                      ? isBn
                        ? 'প্রতিষ্ঠান চালু করতে ও ড্যাশবোর্ডে যেতে ডেমো পেমেন্ট সম্পন্ন করুন।'
                        : 'Complete demo payment to activate your school and access the dashboard.'
                      : isBn
                        ? 'আপনার প্রতিষ্ঠানের জয়েন কোড নিচে দেওয়া হলো।'
                        : 'Your school join code is ready below.'}
        </p>
      </div>

      {errorMessage && step !== 'otp' && (
        <InlineError message={errorMessage} onDismiss={() => setErrorMessage(null)} />
      )}

      {/* STEP 1: Role Selection */}
      {step === 'role' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => handleSelectInstitutionType('SCHOOL')}
              className={cn(
                'rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                institutionType === 'SCHOOL'
                  ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-800 dark:text-emerald-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200',
              )}
            >
              {isBn ? 'স্কুল (School)' : 'School'}
            </button>
            <button
              type="button"
              onClick={() => handleSelectInstitutionType('COACHING_CENTER')}
              className={cn(
                'rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                institutionType === 'COACHING_CENTER'
                  ? 'bg-white text-emerald-700 shadow-xs dark:bg-slate-800 dark:text-emerald-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200',
              )}
            >
              {isBn ? 'কোচিং সেন্টার (Coaching)' : 'Coaching Center'}
            </button>
          </div>

          {institutionType === 'COACHING_CENTER' && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2 text-[11px] text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/30 dark:text-teal-200">
              {isBn
                ? 'কোচিং সেন্টারে কেবল কোচিং প্রধান এবং শিক্ষার্থী ভূমিকা থাকে।'
                : 'Coaching centers only have Coaching Head and Student roles.'}
            </div>
          )}

          <div className="space-y-2.5">
            {roleCards.map((card) => {
              const selected = role === card.value;
              return (
                <button
                  key={card.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setRole(card.value);
                    setSchoolPreview(null);
                    setSchoolLookupError(null);
                  }}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all focus:ring-2 focus:ring-emerald-500 focus:outline-none',
                    selected
                      ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-950/40'
                      : 'border-slate-200 bg-white hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-700',
                  )}
                >
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
                    {card.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {isBn ? card.titleBn : card.titleEn}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {isBn ? card.descBn : card.descEn}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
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

          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            onClick={handleContinueFromRole}
          >
            <span>{isBn ? 'এগিয়ে যান' : 'Continue'}</span>
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>

          <div className="border-t border-slate-100 pt-3 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span>{dict.auth.haveAccount} </span>
            <Link
              href="/login"
              className="ml-1 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400"
            >
              {dict.auth.loginNow}
            </Link>
          </div>
        </div>
      )}

      {/* STEP 2A: School Info + Pricing Plan (Head Teacher / Coaching Head) */}
      {step === 'school_setup' && (
        <form onSubmit={handleContinueFromSchoolSetup} className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <label
              htmlFor="reg-school-logo"
              className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {isBn ? 'প্রতিষ্ঠানের লোগো (ঐচ্ছিক)' : 'School logo (optional)'}
            </label>
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                {logoPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoPreviewUrl}
                    alt={isBn ? 'লোগো প্রিভিউ' : 'Logo preview'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <School className="h-6 w-6 text-slate-400" aria-hidden="true" />
                )}
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <input
                  ref={fileInputRef}
                  id="reg-school-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoChange}
                  className="sr-only"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {logoFile
                        ? isBn
                          ? 'লোগো পরিবর্তন'
                          : 'Change logo'
                        : isBn
                          ? 'লোগো আপলোড'
                          : 'Upload logo'}
                    </span>
                  </Button>
                  {logoFile && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={handleRemoveLogo}
                      className="gap-1 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isBn ? 'সরান' : 'Remove'}</span>
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  {isBn
                    ? 'PNG, JPG, WEBP বা SVG (সর্বোচ্চ ২ MB)'
                    : 'PNG, JPG, WEBP, or SVG up to 2 MB'}
                </p>
              </div>
            </div>
          </div>

          <Input
            id="reg-school-name"
            label={
              institutionType === 'COACHING_CENTER'
                ? isBn
                  ? 'কোচিং সেন্টারের নাম'
                  : 'Coaching center name'
                : isBn
                  ? 'স্কুলের নাম'
                  : 'School name'
            }
            placeholder={
              institutionType === 'COACHING_CENTER'
                ? isBn
                  ? 'যেমন: অগ্রণী সাইন্স কোচিং'
                  : 'e.g. Agrani Science Coaching'
                : isBn
                  ? 'যেমন: সূর্যোদয় মডেল স্কুল'
                  : 'e.g. Sunrise Model School'
            }
            value={schoolName}
            onChange={(e) => setSchoolName(e.target.value)}
            leftIcon={<Building2 className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            required
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {institutionType === 'SCHOOL' && (
              <Input
                id="reg-school-eiin"
                label={isBn ? 'EIIN / নিবন্ধন নম্বর' : 'EIIN / Reg. No'}
                placeholder={isBn ? 'যেমন: ১০৮৪২৫' : 'e.g. 108425'}
                value={eiinOrRegNo}
                onChange={(e) => setEiinOrRegNo(e.target.value)}
                leftIcon={<Hash className="h-4 w-4 text-slate-400" aria-hidden="true" />}
              />
            )}
            <Input
              id="reg-school-phone"
              type="tel"
              inputMode="tel"
              label={isBn ? 'প্রতিষ্ঠানের ফোন' : 'Official phone'}
              placeholder={isBn ? '০১XXXXXXXXX' : '01XXXXXXXXX'}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              leftIcon={<Phone className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            />
            <Input
              id="reg-school-email"
              type="email"
              label={isBn ? 'ইমেইল (ঐচ্ছিক)' : 'Official email'}
              placeholder="info@school.edu.bd"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              leftIcon={<Mail className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            />
          </div>

          <Input
            id="reg-school-address"
            label={isBn ? 'প্রতিষ্ঠানের ঠিকানা' : 'Address'}
            placeholder={isBn ? 'যেমন: মিরপুর-১০, ঢাকা-১২১৬' : 'e.g. Mirpur-10, Dhaka-1216'}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            leftIcon={<MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />}
          />

          <PricingPlanSelector
            institutionType={institutionType}
            plans={plans}
            selectedPlanId={selectedPlan?.id ?? null}
            onSelectPlan={(plan) => {
              setSelectedPlan(plan);
              setPlanError(null);
            }}
            isLoading={isLoadingPlans}
            errorMessage={planError}
          />

          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep('role')}
              className="gap-1.5"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{isBn ? 'পেছনে' : 'Back'}</span>
            </Button>
            <Button type="submit" variant="primary" className="flex-1 gap-1.5">
              <span>{isBn ? 'নিবন্ধনে এগিয়ে যান' : 'Continue to Register'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      )}

      {/* STEP 2B: Join Code (Teacher / Staff -> School Code, Student -> Class Code) */}
      {step === 'join_code' && (
        <form onSubmit={handleContinueFromJoinCode} className="space-y-4">
          <Input
            id="reg-join-code"
            label={
              role === 'STUDENT'
                ? isBn
                  ? 'ক্লাস / ব্যাচ জয়েন কোড'
                  : 'Class / Batch Code'
                : isBn
                  ? 'প্রতিষ্ঠানের জয়েন কোড'
                  : 'School Join Code'
            }
            placeholder={
              role === 'STUDENT'
                ? isBn
                  ? 'যেমন: sunrise-cls8-k7m4'
                  : 'e.g. sunrise-cls8-k7m4'
                : isBn
                  ? 'যেমন: sunrise-k7m4'
                  : 'e.g. sunrise-k7m4'
            }
            value={schoolCode}
            onChange={(e) => handleCodeInputChange(e.target.value)}
            leftIcon={<Building className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            error={schoolLookupError || undefined}
            helperText={
              role === 'STUDENT'
                ? isBn
                  ? 'আপনার শ্রেণি বা ব্যাচের জন্য তৈরি করা ক্লাস কোডটি দিন।'
                  : 'Enter the class code generated for your class or batch.'
                : isBn
                  ? 'প্রধান শিক্ষকের কাছ থেকে পাওয়া স্কুলের জয়েন কোডটি দিন।'
                  : 'Enter the school join code shared by your head teacher.'
            }
            required
          />

          {isLookingUpSchool && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn ? 'কোড যাচাই করা হচ্ছে…' : 'Verifying code…'}
            </p>
          )}

          {!isLookingUpSchool && schoolPreview && (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              {resolveMediaUrl(schoolPreview.logo_url) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolveMediaUrl(schoolPreview.logo_url)!}
                  alt={schoolPreview.name}
                  className="h-9 w-9 rounded-lg border border-emerald-200 object-cover dark:border-emerald-800"
                />
              ) : (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  {schoolPreview.name}
                </p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  {schoolPreview.class_name
                    ? `${schoolPreview.class_name}${schoolPreview.academic_year_name ? ` (${schoolPreview.academic_year_name})` : ''}`
                    : schoolPreview.institution_type === 'COACHING_CENTER'
                      ? isBn
                        ? 'কোচিং সেন্টার যাচাই হয়েছে'
                        : 'Coaching center verified'
                      : isBn
                        ? 'স্কুল যাচাই হয়েছে'
                        : 'School verified'}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep('role')}
              className="gap-1.5"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{isBn ? 'পেছনে' : 'Back'}</span>
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="flex-1 gap-1.5"
              disabled={isLookingUpSchool}
            >
              <span>{isBn ? 'এগিয়ে যান' : 'Continue'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      )}

      {/* STEP 3: Personal Registration (Name, Phone, PIN) */}
      {step === 'account' && (
        <form onSubmit={handleAccountSubmit} className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
            <span className="font-semibold">
              {isLeaderRole(role)
                ? `${schoolName.trim()}${selectedPlan ? ` • ${selectedPlan.name}` : ''}`
                : `${schoolPreview?.name || schoolCode}${schoolPreview?.class_name ? ` • ${schoolPreview.class_name}` : ''}`}
            </span>
          </div>

          <Input
            id="reg-name-bn"
            label={dict.auth.fullNameBn}
            placeholder="যেমন: মোঃ আব্দুল করিম"
            value={fullNameBn}
            onChange={(e) => setFullNameBn(e.target.value)}
            leftIcon={<User className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            disabled={isSubmitting}
            required
          />

          <Input
            id="reg-name-en"
            label={dict.auth.fullNameEn}
            placeholder="e.g. Md. Abdul Karim"
            value={fullNameEn}
            onChange={(e) => setFullNameEn(e.target.value)}
            leftIcon={<User className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            disabled={isSubmitting}
            required
          />

          <Input
            id="reg-phone"
            type="tel"
            inputMode="tel"
            label={dict.auth.phoneLabel}
            placeholder={dict.auth.phonePlaceholder}
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setIsPhoneConfirmed(false);
            }}
            leftIcon={<Phone className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            disabled={isSubmitting}
            required
          />

          <Input
            id="reg-pin"
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            maxLength={6}
            label={dict.auth.pinLabel}
            placeholder={dict.auth.pinPlaceholder}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            leftIcon={<Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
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
            helperText={
              isBn
                ? '৬ সংখ্যার পিন (যেমন ১২৩৪৫৬ বা ১১১১১১ ব্যবহার করবেন না)।'
                : '6-digit PIN (avoid simple PINs like 123456 or 111111).'
            }
            disabled={isSubmitting}
            required
          />

          {isPhoneConfirmed && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <p className="font-semibold">
                {isBn
                  ? `আপনি কি নিশ্চিত আপনার মোবাইল নম্বর (${phone.trim()}) সঠিক?`
                  : `Are you sure your mobile number (${phone.trim()}) is correct?`}
              </p>
              <p className="mt-1">
                {isBn
                  ? 'এই অনন্য নম্বরে OTP যাচাইকরণ কোড পাঠানো হবে এবং এটি আপনার স্থায়ী লগইন নম্বর হিসেবে ব্যবহৃত হবে।'
                  : 'We will send a verification OTP to this unique number, which will be your permanent login ID.'}
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {isPhoneConfirmed ? (
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => setIsPhoneConfirmed(false)}
                className="gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{isBn ? 'নম্বর পরিবর্তন' : 'Edit Number'}</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => {
                  setIsPhoneConfirmed(false);
                  setStep(isLeaderRole(role) ? 'school_setup' : 'join_code');
                }}
                className="gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{isBn ? 'পেছনে' : 'Back'}</span>
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              className="flex-1 gap-1.5"
              isLoading={isSubmitting}
            >
              <span>
                {isPhoneConfirmed
                  ? isBn
                    ? 'হ্যাঁ, OTP পাঠান'
                    : 'Yes, Send OTP'
                  : isBn
                    ? 'যাচাই ও OTP পাঠান'
                    : 'Confirm & Send OTP'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      )}

      {/* STEP 4: Inline OTP Verification */}
      {step === 'otp' && (
        <div className="space-y-4">
          {devOtp && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <span className="font-semibold">
                {isBn ? 'ডেভেলপমেন্ট যাচাইকরণ কোড: ' : 'Development OTP code: '}
              </span>
              <code className="rounded bg-white/80 px-2 py-0.5 font-mono font-bold dark:bg-slate-900/70">
                {devOtp}
              </code>
            </div>
          )}

          <OTPVerification
            phone={phone}
            onVerify={handleVerifyAndRegister}
            onResendOtp={handleResendOtp}
            onEditPhone={() => {
              setErrorMessage(null);
              setStep('account');
            }}
            isLoading={isSubmitting}
            errorMessage={errorMessage}
            onClearError={() => setErrorMessage(null)}
            cooldownSeconds={initialCooldown}
          />
        </div>
      )}

      {/* STEP 4.5: Demo Payment Gate (Head Teacher / Coaching Head) */}
      {step === 'payment' && pendingPayment && (
        <DemoPaymentPanel
          institutionName={createdInstitution?.name || schoolName}
          institutionLogoUrl={createdInstitution?.logo_url ?? logoPreviewUrl}
          institutionId={createdInstitution?.id}
          plan={pendingPayment.plan}
          reference={pendingPayment.reference}
          amount={pendingPayment.amount}
          currency={pendingPayment.currency}
          gateway={pendingPayment.gateway}
          onPaymentComplete={async (res) => {
            setCreatedInstitution(res.institution);
            setPendingPayment(null);
            await refreshSession();
            setStep('done');
          }}
        />
      )}

      {/* STEP 5: Done (Head Teacher / Coaching Head — Generated Join Code) */}
      {step === 'done' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            {createdLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={createdLogoUrl}
                alt={createdInstitution?.name || schoolName}
                className="h-12 w-12 shrink-0 rounded-xl border border-emerald-200 object-cover dark:border-emerald-800"
              />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Check className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                {createdInstitution?.name || schoolName}
              </h3>
              {selectedPlan && (
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {selectedPlan.name}
                </p>
              )}
            </div>
          </div>

          {joinCode && (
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
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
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
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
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
              <p className="mt-2 text-[11px] text-emerald-800/90 dark:text-emerald-300/90">
                {institutionType === 'COACHING_CENTER'
                  ? isBn
                    ? 'ড্যাশবোর্ড থেকে নতুন ব্যাচ তৈরি করলে শিক্ষার্থীদের জন্য আলাদা ব্যাচ কোড তৈরি হবে।'
                    : 'Create batches in your dashboard to generate join codes for students.'
                  : isBn
                    ? 'শিক্ষক ও স্টাফদের জন্য এই স্কুল কোড ব্যবহার করুন। শিক্ষার্থীদের জন্য ড্যাশবোর্ডে শ্রেণি তৈরি করলে প্রতিটি শ্রেণির আলাদা ক্লাস কোড পাবেন।'
                    : 'Share this school code with teachers and staff. For students, create a class in the dashboard to get each class its own Class Code.'}
              </p>
            </div>
          )}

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
      )}
    </div>
  );
}
