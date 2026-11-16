# Amar School — Authentication, OTP Verification, and Registration Approval Screens (M6.3 / OCE-99)

**Specification Reference:** PRD Section 7 (Roles & Access), D01, D04, D08, D30, D31, D32, D33, D34, DEC-07  
**Linear Issue:** OCE-99 (M6.3: Implement Login, OTP and Registration Approval Screens)  
**Parent Issue:** OCE-96 (Milestone 6: Frontend Development)  
**Implementation Date:** 2026-11-16  

---

## 1. Overview & Business Context

Amar School serves non-technical educational administrators, teachers, staff, students, and coaching directors across Bangladesh. For Milestone 6.3 (OCE-99), the canonical frontend (`frontend/`) implements responsive, accessible, Bangla-first authentication and onboarding screens adhering strictly to the approved design tokens (D31), component library (D32), and layout foundations (D33).

In accordance with PRD Section 7 and approved decisions (DEC-07):
1. **Primary Authentication Credential:** Bangladeshi 11-digit mobile number (`013`–`019`) combined with a 6-digit numeric PIN.
2. **Two-Factor / High-Risk Verification:** 6-digit one-time password (OTP) dispatch with automatic focus progression, clipboard paste support, and a 60-second cooldown timer.
3. **Institutional Onboarding Flow:** Self-registration requests specify role, institution, and dual-language names (Bangla and English).
4. **Approval Gate (DEC-07):** In Amar School, self-registration is never instantaneous; an applicant's account enters a **Pending Approval** state requiring verification and activation by the institution's Head Teacher or Coaching Director before any tenant access is granted.

---

## 2. Core Architecture & Components

The authentication UI is organized under `frontend/src/components/auth/` and exposed via Next.js 15 App Router route group `frontend/src/app/(auth)/`:

```
frontend/src/
├── app/(auth)/
│   ├── layout.tsx                     # Auth route group layout embedding AuthLayout
│   ├── login/page.tsx                 # /login route
│   ├── verify-otp/page.tsx            # /verify-otp route (with Suspense wrapper)
│   ├── register/page.tsx              # /register route
│   └── registration-pending/page.tsx  # /registration-pending route (with Suspense wrapper)
└── components/auth/
    ├── auth-layout.tsx                # Brand header, trust badges, language switcher
    ├── login-form.tsx                 # Phone/PIN login form with remember-phone
    ├── otp-verification.tsx           # 6-slot OTP input with paste & countdown timer
    ├── registration-form.tsx          # Dual-language account registration form
    ├── registration-pending.tsx       # Approval status card with reference ID copy
    ├── auth-showcase.tsx              # Interactive demonstration harness
    └── index.ts                       # Barrel export
```

---

## 3. Screen Specifications & Implementation Details

### 3.1 `LoginForm` (`login-form.tsx`)
- **Phone Number Input:**
  - Auto-normalizes Bangladeshi prefixes (`+880` or `880`).
  - Validates 11-digit operator prefixes (`013`, `014`, `015`, `016`, `017`, `018`, `019`).
  - Sets `autocomplete="tel"`, `inputMode="numeric"`, and accessible label.
- **PIN Input:**
  - Strictly 6-digit numeric validation (`^\d{6}$`).
  - Password masking with accessible toggle button (`eye` / `eye-off`) to inspect digits.
- **Remember Mobile Number Checkbox:**
  - **Security Invariant:** Strictly persists the phone number only to `localStorage.setItem('amar_school_remembered_phone', phone)`. Plaintext PIN is **NEVER** stored in browser storage (`localStorage` / `sessionStorage`).
  - Pre-fills remembered phone on subsequent visits; clears storage if user unchecks it.
- **Actions:**
  - Primary "লগইন করুন" (Login) submit button with loading indicator.
  - "পিন ভুলে গেছেন?" (Forgot PIN?) helper link / callback.
  - "নতুন অ্যাকাউন্ট আবেদন করুন" (Register) navigation link.

### 3.2 `OTPVerification` (`otp-verification.tsx`)
- **6-Slot Digit Input:**
  - Six discrete input boxes with monospace font, centered alignment, and large tap targets ($48\text{px}\times 44\text{px}$).
  - Automatically advances focus to the next slot upon typing a digit.
  - Backspace navigates to and clears the previous slot automatically.
  - Full clipboard paste handling: pasting a 6-digit code fills all 6 slots and focuses the submit button.
- **Cooldown & Resend Timer:**
  - 60-second cooldown interval with countdown displayed in localized Bengali numerals (e.g. `৫৮ সেকেন্ড পর পুনরায় পাঠানো যাবে`).
  - Upon reaching zero, smoothly replaces the countdown text with an active "কোড পুনরায় পাঠান" (Resend Code) button.
  - Prevents rapid spam clicking with loading state and localized confirmation alert ("নতুন ওটিপি কোড পাঠানো হয়েছে").
- **Edit Phone Callback:**
  - Displays masked/target phone number with an inline "নম্বর পরিবর্তন করুন" (Change Number) action.

### 3.3 `RegistrationForm` (`registration-form.tsx`)
- **Applicant Data Fields:**
  - Full name in Bengali (`পূর্ণ নাম (বাংলায়)`).
  - Full name in English (`পূর্ণ নাম (ইংরেজিতে)`).
  - 11-digit Bangladeshi mobile number with operator validation.
  - Target institution selection (pre-populated with active registered institutions).
  - Target role selection (`TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`, `HEAD_TEACHER`, `COACHING_DIRECTOR`).
  - 6-digit PIN and Confirm PIN inputs with mismatch validation.
- **Form Validation:**
  - Immediate inline validation for empty required fields, invalid phone formats, non-6-digit PINs, and mismatched PIN confirmations.
  - Non-technical, friendly error messages in Bengali and English.

### 3.4 `RegistrationPending` (`registration-pending.tsx`)
- **Approval Gate (DEC-07):**
  - Displays an application reference identifier (e.g. `REG-2026-89412`) with one-click clipboard copy.
  - Displays masked phone number (`017****0001`) and targeted institution name.
  - Explains the governance process: "আপনার আবেদনটি সফলভাবে জমা হয়েছে। প্রতিষ্ঠানের প্রধান শিক্ষক বা কোচিং পরিচালক আপনার আবেদন যাচাই করে অনুমোদন করবেন।" (Your application has been submitted successfully. The institution's Head Teacher or Coaching Director will verify and approve your account.)
  - Primary button to return to the Login screen.

### 3.5 `AuthLayout` (`auth-layout.tsx`)
- Provides an immersive, distraction-free branding container with emerald-tinted gradient backdrop, security badge ("জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড অনুমোদিত প্ল্যাটফর্ম"), institutional trust indicators, and top-right language switcher pill (`বাংলা` / `English`).

---

## 4. Security & Compliance Invariants

| Security Invariant | Implementation Mechanism | Enforcement |
| :----------------- | :----------------------- | :---------- |
| **No Plaintext PIN in Storage** | Only phone number is saved to `localStorage` under `amar_school_remembered_phone`. PIN is never read into or written to storage. | Automated Vitest test assertions in `auth-screens.test.tsx` verifying `localStorage.getItem('amar_school_remembered_pin') === null` and `localStorage.getItem('pin') === null`. |
| **Server-Side Authorization Boundary** | No sensitive institutional tenant data is returned or decrypted in browser state prior to approved authentication. | Architectural constraint (D03, D18, DEC-07). |
| **Phone Number Standardization** | Cleaned and validated against Bangladeshi MNO prefixes (`013` to `019`). | Regex validation pattern `^(01[3-9]\d{8})$`. |
| **App Router Suspense Safety** | Client components consuming `useSearchParams()` (`verify-otp` and `registration-pending`) are wrapped in `<React.Suspense>`. | Prevents client-side de-optimization during Next.js static generation. |

---

## 5. Accessibility & WCAG 2.2 AA Verification

All authentication screens and primitives were validated using **axe-core** automated audit rules:
- **Form Controls & Labels:** Explicit `<label htmlFor="...">` attributes linked to input IDs; `aria-invalid` set dynamically upon validation errors; `aria-describedby` referencing error messages.
- **Color Contrast:** Emerald brand buttons (`#059669` / `#047857`) and text tokens exceed 4.5:1 contrast against light and dark backgrounds.
- **Keyboard Navigation:** Full tab order flow across inputs, OTP slots, buttons, and dialogs.
- **Touch Targets:** All buttons, inputs, and checkboxes maintain minimum touch targets of $\ge 44\text{px}$ (`min-h-[44px]`).
- **Axe-Core Test Suite:** 27 axe-core test suites in `frontend/src/tests/a11y/accessibility.test.tsx` with **0 violations**.

---

## 6. Verification Evidence

- **Vitest Unit & Component Tests:** 11 test files, 125 tests passing (100%).
  - `src/tests/components/auth-screens.test.tsx`: 19 tests covering login validation, PIN visibility toggle, remember-phone security, OTP digit auto-advance, OTP clipboard paste, countdown timer & resend, registration matching PINs, and pending screen display.
  - `src/tests/a11y/accessibility.test.tsx`: 27 automated axe-core test suites passing.
- **Code Quality:**
  - TypeScript: `pnpm type-check` (`tsc --noEmit`) $\to$ 0 errors.
  - ESLint: `pnpm lint` $\to$ 0 errors, 0 warnings.
  - Prettier: `pnpm format` $\to$ all files formatted.
- **Production Build:** Next.js 15 static export (`pnpm build`) compiled successfully with all static routes generated.
- **Backend Monorepo Checks:** 601 pytest tests passing, Ruff lint and format clean, Django migrations clean.
