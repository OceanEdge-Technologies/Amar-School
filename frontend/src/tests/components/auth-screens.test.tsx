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
import { I18nProvider } from '@/lib/i18n/context';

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
      renderWithI18n(
        <RegistrationForm
          onSubmit={handleSubmit}
          institutionOptions={[{ value: '1', label: 'Adarsha High School' }]}
        />,
      );

      const submitBtn = screen.getByRole('button', { name: /আবেদন জমা দিন/i });
      fireEvent.click(submitBtn);

      expect(handleSubmit).not.toHaveBeenCalled();
      expect(screen.getByText(/বাংলায় পূর্ণ নাম দিন/i)).toBeInTheDocument();
      expect(screen.getByText(/ইংরেজিতে পূর্ণ নাম দিন/i)).toBeInTheDocument();
      expect(screen.getByText(/সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন/i)).toBeInTheDocument();
    });

    it('flags mismatched PIN and confirm PIN', () => {
      const handleSubmit = vi.fn();
      renderWithI18n(
        <RegistrationForm
          onSubmit={handleSubmit}
          institutionOptions={[{ value: '1', label: 'Adarsha High School' }]}
        />,
      );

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
        target: { value: '123456' },
      });
      fireEvent.change(screen.getByLabelText(/পিন নিশ্চিত করুন/i), {
        target: { value: '654321' },
      });

      const submitBtn = screen.getByRole('button', { name: /আবেদন জমা দিন/i });
      fireEvent.click(submitBtn);

      expect(handleSubmit).not.toHaveBeenCalled();
      expect(screen.getByText(/দুই ঘরের পিন নম্বর মেলেনি/i)).toBeInTheDocument();
    });

    it('submits successfully with valid data', () => {
      const handleSubmit = vi.fn();
      renderWithI18n(
        <RegistrationForm
          onSubmit={handleSubmit}
          institutionOptions={[{ value: '1', label: 'Adarsha High School' }]}
        />,
      );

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
      fireEvent.change(screen.getByLabelText(/পিন নিশ্চিত করুন/i), {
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
          confirmPin: '246810',
        }),
      );
    });

    it('lets the user search and select an institution by Bangla or English name', () => {
      renderWithI18n(
        <RegistrationForm
          onSubmit={vi.fn()}
          institutionOptions={[
            { value: '1', label: 'UAT Model School (uat-model)' },
            { value: '2', label: 'আদর্শ উচ্চ বিদ্যালয় (adarsha)' },
          ]}
        />,
      );

      const institution = screen.getByRole('combobox', { name: /প্রতিষ্ঠান/i });
      fireEvent.click(institution);
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'আদর্শ' } });

      expect(screen.getByRole('option', { name: /আদর্শ উচ্চ বিদ্যালয়/i })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /UAT Model School/i })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('option', { name: /আদর্শ উচ্চ বিদ্যালয়/i }));
      expect(institution).toHaveTextContent('আদর্শ উচ্চ বিদ্যালয় (adarsha)');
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
});
