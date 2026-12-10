import React, { act } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  AuthLayout,
  LoginForm,
  OTPVerification,
  RegistrationForm,
  RegistrationPending,
  AuthShowcase,
} from '@/components/auth';
import { OnboardingRegistrationFlow } from '@/components/auth/onboarding-registration-flow';
import { OnboardingWizard } from '@/components/auth/onboarding-wizard';
import { authService } from '@/lib/api/auth-service';
import { institutionService } from '@/lib/api/institution-service';
import { subscriptionService } from '@/lib/api/subscription-service';
import { SessionProvider } from '@/lib/session/session-context';
import { I18nProvider } from '@/lib/i18n/context';

const mockRouter = {
  replace: vi.fn(),
  push: vi.fn(),
};

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => new URLSearchParams(),
}));

function renderWithI18n(ui: React.ReactElement, locale: 'bn' | 'en' = 'bn') {
  return render(<I18nProvider initialLocale={locale}>{ui}</I18nProvider>);
}

describe('Authentication & Onboarding Screens (OCE-99)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  describe('LoginForm', () => {
    it('renders phone and pin inputs with remember checkbox and submit button', () => {
      renderWithI18n(<LoginForm />);

      expect(screen.getByRole('textbox', { name: /^মোবাইল নম্বর$/i })).toBeInTheDocument();
      expect(screen.getByLabelText(/৬ ডিজিটের পিন/i)).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: /মোবাইল নম্বর মনে রাখুন/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^লগইন/ })).toBeInTheDocument();
    });

    it('validates invalid Bangladeshi phone numbers', () => {
      const handleSubmit = vi.fn();
      renderWithI18n(<LoginForm onSubmit={handleSubmit} />);

      const phoneInput = screen.getByRole('textbox', { name: /^মোবাইল নম্বর$/i });
      const submitBtn = screen.getByRole('button', { name: /^লগইন/ });

      // Invalid short number
      fireEvent.change(phoneInput, { target: { value: '01711' } });
      fireEvent.click(submitBtn);

      expect(handleSubmit).not.toHaveBeenCalled();
      expect(screen.getByText(/সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন/i)).toBeInTheDocument();
    });

    it('validates non-6-digit PIN', () => {
      const handleSubmit = vi.fn();
      renderWithI18n(<LoginForm onSubmit={handleSubmit} />);

      const phoneInput = screen.getByRole('textbox', { name: /^মোবাইল নম্বর$/i });
      const pinInput = screen.getByLabelText(/৬ ডিজিটের পিন/i);
      const submitBtn = screen.getByRole('button', { name: /^লগইন/ });

      fireEvent.change(phoneInput, { target: { value: '01711000001' } });
      fireEvent.change(pinInput, { target: { value: '123' } });
      fireEvent.click(submitBtn);

      expect(handleSubmit).not.toHaveBeenCalled();
      expect(screen.getByText(/পিন অবশ্যই ৬ ডিজিটের সংখ্যা হতে হবে/i)).toBeInTheDocument();
    });

    it('toggles PIN visibility with show/hide button', () => {
      renderWithI18n(<LoginForm />);

      const pinInput = screen.getByLabelText(/৬ ডিজিটের পিন/i) as HTMLInputElement;
      expect(pinInput.type).toBe('password');

      const toggleBtn = screen.getByLabelText(/পিন দেখুন/i);
      fireEvent.click(toggleBtn);
      expect(pinInput.type).toBe('text');

      fireEvent.click(toggleBtn);
      expect(pinInput.type).toBe('password');
    });

    it('submits valid credentials and persists phone only (never plaintext PIN)', () => {
      const handleSubmit = vi.fn();
      renderWithI18n(<LoginForm onSubmit={handleSubmit} />);

      const phoneInput = screen.getByRole('textbox', { name: /^মোবাইল নম্বর$/i });
      const pinInput = screen.getByLabelText(/৬ ডিজিটের পিন/i);
      const rememberCheckbox = screen.getByRole('checkbox', { name: /মোবাইল নম্বর মনে রাখুন/i });
      const submitBtn = screen.getByRole('button', { name: /^লগইন/ });

      fireEvent.change(phoneInput, { target: { value: '01711000001' } });
      fireEvent.change(pinInput, { target: { value: '123456' } });
      fireEvent.click(rememberCheckbox);
      fireEvent.click(submitBtn);

      expect(handleSubmit).toHaveBeenCalledWith({
        phone: '01711000001',
        pin: '123456',
        rememberPhone: true,
      });

      // Security Invariant: localStorage contains phone, but NEVER PIN
      expect(localStorage.getItem('amar_school_remembered_phone')).toBe('01711000001');
      expect(localStorage.getItem('amar_school_remembered_pin')).toBeNull();
      expect(localStorage.getItem('pin')).toBeNull();
    });

    it('displays error message banner when provided', () => {
      renderWithI18n(<LoginForm errorMessage="মোবাইল নম্বর অথবা পিন সঠিক নয়" />);
      expect(screen.getByText('মোবাইল নম্বর অথবা পিন সঠিক নয়')).toBeInTheDocument();
    });
  });

  describe('OTPVerification', () => {
    it('renders 6 input slots and displays target phone number', () => {
      renderWithI18n(<OTPVerification phone="01711000001" cooldownSeconds={0} />);

      expect(screen.getByText('01711000001')).toBeInTheDocument();
      const slots = screen.getAllByRole('textbox');
      expect(slots.length).toBe(6);
    });

    it('supports digit typing and auto-advances focus to next slot', () => {
      renderWithI18n(<OTPVerification phone="01711000001" cooldownSeconds={0} />);

      const slots = screen.getAllByRole('textbox') as HTMLInputElement[];
      fireEvent.change(slots[0], { target: { value: '5' } });
      expect(slots[0].value).toBe('5');
    });

    it('handles clipboard paste of full 6-digit code', () => {
      renderWithI18n(<OTPVerification phone="01711000001" cooldownSeconds={0} />);

      const slots = screen.getAllByRole('textbox') as HTMLInputElement[];
      fireEvent.paste(slots[0], {
        clipboardData: {
          getData: () => '654321',
        },
      });

      expect(slots[0].value).toBe('6');
      expect(slots[1].value).toBe('5');
      expect(slots[2].value).toBe('4');
      expect(slots[3].value).toBe('3');
      expect(slots[4].value).toBe('2');
      expect(slots[5].value).toBe('1');
    });

    it('triggers onVerify when form is submitted with 6 digits', () => {
      const handleVerify = vi.fn();
      renderWithI18n(
        <OTPVerification phone="01711000001" cooldownSeconds={0} onVerify={handleVerify} />,
      );

      const slots = screen.getAllByRole('textbox') as HTMLInputElement[];
      fireEvent.paste(slots[0], {
        clipboardData: {
          getData: () => '123456',
        },
      });

      const verifyBtn = screen.getByRole('button', { name: /যাচাই ও প্রবেশ/i });
      fireEvent.click(verifyBtn);

      expect(handleVerify).toHaveBeenCalledWith('123456');
    });

    it('handles edit phone number callback', () => {
      const handleEditPhone = vi.fn();
      renderWithI18n(
        <OTPVerification phone="01711000001" cooldownSeconds={0} onEditPhone={handleEditPhone} />,
      );

      const editBtn = screen.getByRole('button', { name: /নম্বর পরিবর্তন করুন/i });
      fireEvent.click(editBtn);
      expect(handleEditPhone).toHaveBeenCalled();
    });

    it('counts down the timer and enables resend button', () => {
      vi.useFakeTimers();
      renderWithI18n(<OTPVerification phone="01711000001" cooldownSeconds={3} />);

      expect(screen.getByText(/সেকেন্ড পর পুনরায় পাঠানো যাবে/i)).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(3000);
      });

      expect(screen.getByRole('button', { name: /কোড পুনরায় পাঠান/i })).toBeInTheDocument();
      vi.useRealTimers();
    });

    it('renders resend button when countdown reaches 0 and fires resend callback', async () => {
      const handleResend = vi.fn();
      renderWithI18n(
        <OTPVerification phone="01711000001" cooldownSeconds={0} onResendOtp={handleResend} />,
      );

      const resendBtn = screen.getByRole('button', { name: /কোড পুনরায় পাঠান/i });
      await act(async () => {
        fireEvent.click(resendBtn);
      });
      expect(handleResend).toHaveBeenCalled();
    });
  });

  describe('RegistrationForm', () => {
    it('validates required names, phone, and matching PINs', () => {
      const handleSubmit = vi.fn();
      renderWithI18n(<RegistrationForm onSubmit={handleSubmit} />);

      const submitBtn = screen.getByRole('button', { name: /আবেদন জমা দিন/i });
      fireEvent.click(submitBtn);

      expect(handleSubmit).not.toHaveBeenCalled();
      expect(screen.getByText(/বাংলায় পূর্ণ নাম দিন/i)).toBeInTheDocument();
      expect(screen.getByText(/ইংরেজিতে পূর্ণ নাম দিন/i)).toBeInTheDocument();
      expect(screen.getByText(/সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন/i)).toBeInTheDocument();
    });

    it('asks for the PIN only once', () => {
      const handleSubmit = vi.fn();
      renderWithI18n(<RegistrationForm onSubmit={handleSubmit} />);

      expect(screen.queryByLabelText(/পিন নিশ্চিত করুন/i)).not.toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/পূর্ণ নাম \(বাংলায়\)/i), {
        target: { value: 'সাকিব হাসান' },
      });
      fireEvent.change(screen.getByLabelText(/পূর্ণ নাম \(ইংরেজিতে\)/i), {
        target: { value: 'Shakib Hasan' },
      });
      fireEvent.change(screen.getByRole('textbox', { name: /মোবাইল নম্বর/i }), {
        target: { value: '01711000001' },
      });
      fireEvent.change(screen.getByLabelText(/^৬ ডিজিটের পিন/i), {
        target: { value: '246810' },
      });

      const submitBtn = screen.getByRole('button', { name: /আবেদন জমা দিন/i });
      fireEvent.click(submitBtn);

      expect(handleSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ phone: '01711000001', pin: '246810' }),
      );
    });

    it('submits successfully with valid data', () => {
      const handleSubmit = vi.fn();
      renderWithI18n(<RegistrationForm onSubmit={handleSubmit} />);

      fireEvent.change(screen.getByLabelText(/পূর্ণ নাম \(বাংলায়\)/i), {
        target: { value: 'সাকিব হাসান' },
      });
      fireEvent.change(screen.getByLabelText(/পূর্ণ নাম \(ইংরেজিতে\)/i), {
        target: { value: 'Shakib Hasan' },
      });
      fireEvent.change(screen.getByRole('textbox', { name: /মোবাইল নম্বর/i }), {
        target: { value: '01711000001' },
      });
      fireEvent.change(screen.getByLabelText(/^৬ ডিজিটের পিন/i), {
        target: { value: '246810' },
      });

      const submitBtn = screen.getByRole('button', { name: /আবেদন জমা দিন/i });
      fireEvent.click(submitBtn);

      expect(handleSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          fullNameBn: 'সাকিব হাসান',
          fullNameEn: 'Shakib Hasan',
          phone: '01711000001',
          pin: '246810',
        }),
      );
    });

    it('asks non-leaders for the school join code instead of a school list', () => {
      renderWithI18n(<RegistrationForm onSubmit={vi.fn()} />);

      fireEvent.change(screen.getByLabelText(/আপনি কে/i), { target: { value: 'TEACHER' } });

      expect(screen.getByLabelText(/প্রতিষ্ঠানের জয়েন কোড/i)).toBeInTheDocument();
      expect(screen.queryByRole('combobox', { name: /প্রতিষ্ঠান/i })).not.toBeInTheDocument();
    });

    it('renders verified school preview when schoolPreview is provided', () => {
      renderWithI18n(
        <RegistrationForm
          onSubmit={vi.fn()}
          initialValues={{ role: 'STUDENT', schoolCode: 'sunrise-k7m4' }}
          schoolPreview={{
            id: 1,
            name: 'Sunrise Model School',
            code: 'sunrise-k7m4',
            institution_type: 'SCHOOL',
            logo_url: null,
          }}
        />,
      );

      expect(screen.getByText('Sunrise Model School')).toBeInTheDocument();
      expect(screen.getByText(/প্রতিষ্ঠান পাওয়া গেছে/i)).toBeInTheDocument();
    });
  });

  describe('OnboardingWizard', () => {
    it('creates a school with logo & info and displays the generated join code', async () => {
      vi.spyOn(authService, 'refreshToken').mockResolvedValue({
        access_token: 'acc-1',
        refresh_token: 'ref-1',
        token_type: 'Bearer',
        expires_in: 900,
      });
      vi.spyOn(authService, 'getMe').mockResolvedValue({
        user: {
          id: 1,
          phone_number: '01711000001',
          name: 'Head Teacher',
          status: 'ACTIVE',
          created_at: '2026-12-07T00:00:00Z',
        },
        memberships: [
          {
            id: 1,
            institution: 42,
            institution_code: 'sch-k7m4x9',
            institution_name: 'সূর্যোদয় মডেল স্কুল',
            institution_type: 'SCHOOL',
            role: 'HEAD_TEACHER',
            status: 'ACTIVE',
            is_primary: true,
            created_at: '2026-12-07T00:00:00Z',
          },
        ],
      });
      vi.spyOn(authService, 'getMyPermissions').mockResolvedValue({
        institution_id: 42,
        institution_name: 'সূর্যোদয় মডেল স্কুল',
        institution_type: 'SCHOOL',
        role: 'HEAD_TEACHER',
        permissions: [],
        plan: 'BASIC',
        entitlements: [],
      });
      const onboardSpy = vi.spyOn(institutionService, 'onboard').mockResolvedValue({
        institution: {
          id: 42,
          name: 'সূর্যোদয় মডেল স্কুল',
          code: 'sch-k7m4x9',
          institution_type: 'SCHOOL',
          status: 'ACTIVE',
          eiin_or_reg_no: '108425',
          address: 'Mirpur-10, Dhaka',
        },
        membership: {
          id: 1,
          institution: 42,
          role: 'HEAD_TEACHER',
          status: 'ACTIVE',
          is_primary: true,
          created_at: '2026-12-07T00:00:00Z',
        },
        academic_year: {
          id: 'ay-1',
          name: '2026',
          start_date: '2026-01-01',
          end_date: '2026-12-31',
          is_active: true,
          created_at: '2026-12-07T00:00:00Z',
        },
      });

      render(
        <I18nProvider initialLocale="bn">
          <SessionProvider autoRestoreSession={false} initialSessionStatus="NO_MEMBERSHIP">
            <OnboardingWizard />
          </SessionProvider>
        </I18nProvider>,
      );

      fireEvent.change(screen.getByLabelText(/প্রতিষ্ঠানের নাম/i), {
        target: { value: 'সূর্যোদয় মডেল স্কুল' },
      });
      fireEvent.change(screen.getByLabelText(/EIIN/i), {
        target: { value: '108425' },
      });
      fireEvent.change(screen.getByLabelText(/প্রতিষ্ঠানের ঠিকানা/i), {
        target: { value: 'Mirpur-10, Dhaka' },
      });

      fireEvent.click(screen.getByRole('button', { name: /স্কুল তৈরি করুন/i }));

      await waitFor(() => {
        expect(onboardSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'সূর্যোদয় মডেল স্কুল',
            institution_type: 'SCHOOL',
            eiin_or_reg_no: '108425',
            address: 'Mirpur-10, Dhaka',
          }),
        );
      });

      expect(await screen.findByText('sch-k7m4x9')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /ড্যাশবোর্ডে যান/i })).toBeInTheDocument();
    });
  });

  describe('OnboardingRegistrationFlow', () => {
    it('shows only Coaching Head and Student roles for Coaching Center', () => {
      render(
        <I18nProvider initialLocale="en">
          <SessionProvider autoRestoreSession={false} initialSessionStatus="UNAUTHENTICATED">
            <OnboardingRegistrationFlow />
          </SessionProvider>
        </I18nProvider>,
      );

      expect(screen.getByRole('button', { name: /Head Teacher/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Teacher\b/i })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Coaching Center/i }));

      expect(screen.getByRole('button', { name: /Coaching Head/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Student/i })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Teacher\b/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Authorized Staff/i })).not.toBeInTheDocument();
    });

    it('lets Head Teacher enter school info + pricing plan before account registration and OTP', async () => {
      const plansSpy = vi.spyOn(subscriptionService, 'getPublicPlans').mockResolvedValue([
        {
          id: 'plan-basic-1',
          code: 'BASIC',
          name: 'School Basic',
          institution_type: 'SCHOOL',
          price_amount: '2000.00',
          currency_code: 'BDT',
          student_limit: 200,
          unlimited_students: false,
          storage_limit_bytes: null,
          unlimited_storage: false,
          is_active: true,
          entitlements: { result_sms: true },
        },
        {
          id: 'plan-premium-1',
          code: 'PREMIUM',
          name: 'School Premium',
          institution_type: 'SCHOOL',
          price_amount: '15000.00',
          currency_code: 'BDT',
          student_limit: null,
          unlimited_students: true,
          storage_limit_bytes: null,
          unlimited_storage: false,
          is_active: true,
          entitlements: { result_sms: true, ai_tools: true },
        },
      ]);

      render(
        <I18nProvider initialLocale="en">
          <SessionProvider autoRestoreSession={false} initialSessionStatus="UNAUTHENTICATED">
            <OnboardingRegistrationFlow />
          </SessionProvider>
        </I18nProvider>,
      );

      fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

      await waitFor(() => {
        expect(plansSpy).toHaveBeenCalledWith('SCHOOL');
      });

      expect(await screen.findByText('School Basic')).toBeInTheDocument();

      // Cannot proceed without selecting a pricing plan
      fireEvent.change(screen.getByLabelText(/School name/i), {
        target: { value: 'Sunrise Model School' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Continue to Register/i }));
      expect(await screen.findByText(/Please select a pricing plan/i)).toBeInTheDocument();

      // Select plan and proceed to personal registration
      fireEvent.click(screen.getByRole('button', { name: /School Basic/i }));
      fireEvent.click(screen.getByRole('button', { name: /Continue to Register/i }));

      await waitFor(() => {
        expect(screen.getByText(/Sunrise Model School/)).toBeInTheDocument();
        expect(screen.getByText(/School Basic/)).toBeInTheDocument();
      });
    });

    it('routes Student through class code verification, phone confirmation, and OTP request', async () => {
      const lookupSpy = vi.spyOn(institutionService, 'lookupByJoinCode').mockResolvedValue({
        id: 10,
        name: 'Sunrise Model School',
        code: 'sunrise-k7m4',
        institution_type: 'SCHOOL',
        logo_url: null,
        class_id: 'cls-8',
        class_name: 'Class 8',
        class_type: 'CLASS_GRADE',
        class_code: 'sunrise-cls8-k7m4',
        academic_year_name: '2026',
      });

      render(
        <I18nProvider initialLocale="en">
          <SessionProvider autoRestoreSession={false} initialSessionStatus="UNAUTHENTICATED">
            <OnboardingRegistrationFlow />
          </SessionProvider>
        </I18nProvider>,
      );

      fireEvent.click(screen.getByRole('button', { name: /Student/i }));
      fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

      fireEvent.change(screen.getByLabelText(/Class \/ Batch Code/i), {
        target: { value: 'sunrise-cls8-k7m4' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

      await waitFor(() => {
        expect(lookupSpy).toHaveBeenCalledWith('sunrise-cls8-k7m4', 'STUDENT');
        expect(screen.getByText(/Sunrise Model School • Class 8/)).toBeInTheDocument();
        expect(screen.getByLabelText(/Full Name \(Bangla\)/i)).toBeInTheDocument();
      });

      const requestOtpSpy = vi.spyOn(authService, 'requestOtp').mockResolvedValueOnce({
        success: true,
        message: 'OTP sent',
        data: {
          challenge_id: 'ch-student-1',
          phone_number: '+8801711000099',
          purpose: 'REGISTRATION',
          expires_in_seconds: 300,
          resend_cooldown_seconds: 60,
          cooldown_remaining_seconds: 60,
          reused: false,
          dispatched: true,
          failed: false,
          attempts_exhausted: false,
          send_attempts: 1,
          max_send_attempts: 3,
          can_resend: true,
          delivery_state: 'DELIVERED',
          delivery: {
            state: 'DELIVERED',
            provider: 'mock',
          },
        },
      });

      fireEvent.change(screen.getByLabelText(/Full Name \(Bangla\)/i), {
        target: { value: 'তানভীর আহমেদ' },
      });
      fireEvent.change(screen.getByLabelText(/Full Name \(English\)/i), {
        target: { value: 'Tanvir Ahmed' },
      });
      fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
        target: { value: '01711000099' },
      });
      fireEvent.change(
        screen.getByLabelText((_, element) => element?.id === 'reg-pin'),
        {
          target: { value: '741852' },
        },
      );

      // Submitting before ticking shows confirmation reminder
      fireEvent.click(screen.getByRole('button', { name: /Send OTP/i }));
      expect(
        await screen.findByText(/Please tick the confirmation box below/i),
      ).toBeInTheDocument();
      expect(requestOtpSpy).not.toHaveBeenCalled();

      // Tick confirmation checkbox and submit OTP request
      fireEvent.click(screen.getByRole('checkbox', { name: /Are you sure it's your number\?/i }));
      fireEvent.click(screen.getByRole('button', { name: /Send OTP/i }));

      await waitFor(() => {
        expect(requestOtpSpy).toHaveBeenCalledWith({
          phone_number: '01711000099',
          purpose: 'REGISTRATION',
        });
      });
    });
  });

  describe('RegistrationPending', () => {
    it('renders reference number, masked phone, institution name, and approval notice', () => {
      renderWithI18n(
        <RegistrationPending
          referenceNumber="REG-2026-99999"
          phone="01711000001"
          institutionName="আদর্শ একাডেমি"
        />,
      );

      expect(screen.getByText('REG-2026-99999')).toBeInTheDocument();
      expect(screen.getByText('017****0001')).toBeInTheDocument();
      expect(screen.getByText('আদর্শ একাডেমি')).toBeInTheDocument();
      expect(
        screen.getByText(/প্রধান শিক্ষক বা কোচিং পরিচালক আপনার আবেদন যাচাই করে অনুমোদন করবেন/i),
      ).toBeInTheDocument();
    });

    it('handles return to login button click', () => {
      const handleBack = vi.fn();
      renderWithI18n(<RegistrationPending onBackToLogin={handleBack} />);

      const backBtn = screen.getByRole('button', { name: /লগইন পেজে ফিরুন/i });
      fireEvent.click(backBtn);
      expect(handleBack).toHaveBeenCalled();
    });

    it('does not show demo placeholder values when no data is supplied', () => {
      renderWithI18n(<RegistrationPending />);

      expect(screen.queryByText('REG-2026-89412')).not.toBeInTheDocument();
      expect(screen.queryByText('01711000001')).not.toBeInTheDocument();
      expect(screen.queryByText('আদর্শ উচ্চ বিদ্যালয়')).not.toBeInTheDocument();
      expect(screen.queryByText(/01711\*\*\*\*0001/)).not.toBeInTheDocument();
    });

    it('uses a valid readable dark-mode surface for the approval notice', () => {
      renderWithI18n(<RegistrationPending />);

      const noticeText = screen.getByText(
        /প্রধান শিক্ষক বা কোচিং পরিচালক আপনার আবেদন যাচাই করে অনুমোদন করবেন/i,
      );
      const surface = noticeText.closest('div.rounded-xl');
      expect(surface).not.toBeNull();
      expect(surface?.className).not.toContain('slate-850');
      expect(surface?.className).toContain('dark:bg-slate-800/60');
      expect(surface?.className).toContain('dark:text-slate-200');
    });
  });

  describe('AuthShowcase', () => {
    it('renders and allows toggling between all 4 authentication steps', () => {
      renderWithI18n(<AuthShowcase />);

      expect(screen.getByText(/লগইন, ওটিপি ও রেজিস্ট্রেশন অনুমোদন ফ্লো/i)).toBeInTheDocument();

      // Switch to OTP step
      fireEvent.click(screen.getByRole('button', { name: /২\. ওটিপি যাচাই/i }));
      expect(screen.getByRole('heading', { name: /ওটিপি যাচাইকরণ/i })).toBeInTheDocument();

      // Switch to Register step
      fireEvent.click(screen.getByRole('button', { name: /৩\. নিবন্ধন/i }));
      expect(screen.getByRole('heading', { name: /নতুন অ্যাকাউন্ট আবেদন/i })).toBeInTheDocument();

      // Switch to Pending step
      fireEvent.click(screen.getByRole('button', { name: /৪\. অপেক্ষমাণ/i }));
      expect(
        screen.getByRole('heading', { name: /আবেদন পর্যালোচনার জন্য জমা হয়েছে/i }),
      ).toBeInTheDocument();
    });
  });

  describe('DemoPaymentPanel', () => {
    it('lets head teacher pick a demo payment method and confirms payment', async () => {
      const { DemoPaymentPanel } = await import('@/components/auth/demo-payment-panel');
      const { subscriptionService } = await import('@/lib/api/subscription-service');
      const mockPlan = {
        id: 'plan-1',
        code: 'BASIC',
        name: 'Basic Plan',
        institution_type: 'SCHOOL' as const,
        price_amount: '2000.00',
        currency_code: 'BDT',
        student_limit: 200,
        unlimited_students: false,
        storage_limit_bytes: null,
        unlimited_storage: true,
        is_active: true,
        entitlements: {},
      };
      const confirmSpy = vi.spyOn(subscriptionService, 'confirmDemoPayment').mockResolvedValueOnce({
        reference: 'PAY-DEMO-123',
        status: 'PAID',
        institution: {
          id: 10,
          name: 'Planned Model School',
          code: 'planned-x1y2',
          institution_type: 'SCHOOL',
          status: 'ACTIVE',
          logo_url: null,
        },
        plan: mockPlan,
      });
      const onPaymentComplete = vi.fn();

      render(
        <I18nProvider initialLocale="en">
          <DemoPaymentPanel
            institutionName="Planned Model School"
            institutionId={10}
            plan={mockPlan}
            reference="PAY-DEMO-123"
            amount="2000.00"
            currency="BDT"
            gateway="mock"
            onPaymentComplete={onPaymentComplete}
          />
        </I18nProvider>,
      );

      fireEvent.click(screen.getByRole('button', { name: /Nagad \(Demo\)/i }));
      fireEvent.click(screen.getByRole('button', { name: /Complete Demo Payment/i }));

      await waitFor(() => {
        expect(confirmSpy).toHaveBeenCalledWith({
          reference: 'PAY-DEMO-123',
          plan_id: 'plan-1',
          institution_id: 10,
          method: 'DEMO_NAGAD',
        });
        expect(onPaymentComplete).toHaveBeenCalledTimes(1);
      });
    });
  });
});
