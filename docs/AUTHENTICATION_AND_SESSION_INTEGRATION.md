# Amar School — Authentication, Session Lifecycle & Multi-Tenant Context Integration (OCE-79)

**Milestone:** M7 — Frontend–Backend Integration (M7.2 / OCE-79)  
**Approved Architecture:** PRD Sections 3.1, 3.3, 4, 7, AUTH-001 through AUTH-007, SEC-001 through SEC-006, DEC-02, DEC-07, D08, D40, D41  
**Status:** Complete & Verified  
**Last Updated:** 2026-11-16  

---

## 1. Overview & Objectives

Milestone 7.2 (`OCE-79`) integrates the canonical Next.js App Router frontend with the versioned Django REST backend (`/api/v1/auth/*`) for authentication, session restoration, token refresh rotation, and multi-tenant context management.

### Core Architecture Principles
1. **Zero Secret Storage in Browser Persistent Storage:** Under no circumstances are PINs, passwords, JWT access tokens, or refresh tokens persisted in `localStorage` or `sessionStorage`. All tokens are managed strictly in-memory (`tokenStore`). The only value persisted to `localStorage` is an optional remembered phone number (`amar_school_remembered_phone`) if explicitly checked by the user.
2. **Transparent Silent Refresh:** Short-lived access tokens (15-minute lifetime) are silently and transparently renewed via `/api/v1/auth/refresh/` upon receiving HTTP 401, without interrupting user interactions.
3. **Replay Attack & Session Invalidation Defense:** Token refresh rotation with family-based replay attack mitigation automatically revokes compromised sessions and transitions the user state to unauthenticated.
4. **Backend-Authoritative Multi-Tenancy:** The frontend dynamically binds the `X-Institution-ID` header from the user's active verified membership. Cross-tenant access without verified membership is strictly rejected by the backend with HTTP 403 `FORBIDDEN_TENANT_ACCESS`.
5. **Release One Role & Route Protection:** Supports all six Release One roles (`HEAD_TEACHER`, `COACHING_DIRECTOR`, `ASSISTANT_HEAD_TEACHER`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`) across both School and Coaching Center tenants.

---

## 2. Integrated Architecture Components

```
┌─────────────────────────────────────────────────────────────┐
│                    Next.js App Router UI                    │
│   (LoginPage, VerifyOTPPage, RegisterPage, DashboardGroupLayout) │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                SessionContext (useSession)                  │
│    - sessionStatus: INITIALIZING / AUTHENTICATED / EXPIRED  │
│    - user, currentRole, institutionType, memberships        │
│    - login(), logout(), switchInstitution(), switchRole()   │
└──────────────┬──────────────────────────────┬───────────────┘
               │                              │
               ▼                              ▼
┌──────────────────────────────┐┌──────────────────────────────┐
│         authService          ││          tokenStore          │
│  - login(), getMe()          ││  - inMemoryAccessToken       │
│  - refreshToken()            ││  - inMemoryRefreshToken      │
│  - logout(), requestOtp()    ││  - zero storage in local/    │
│  - silentRefreshToken()      ││    sessionStorage            │
└──────────────┬───────────────┘└──────────────┬───────────────┘
               │                               │
               ▼                               │
┌──────────────────────────────────────────────▼──────────────┐
│                    ApiClient (Single Source)                │
│  - Interceptor: Auto 401 Silent Refresh & Single Retry       │
│  - Dynamic Headers: Authorization Bearer & X-Institution-ID  │
│  - credentials: "same-origin" (HttpOnly Cookie Transport)   │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                 Django REST Backend (/api/v1)               │
│  - /api/v1/auth/login/         - /api/v1/auth/me/           │
│  - /api/v1/auth/refresh/       - /api/v1/auth/me/permissions│
│  - /api/v1/auth/logout/        - /api/v1/auth/otp/request/  │
│  - /api/v1/auth/register/      - /api/v1/auth/otp/verify/   │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. Endpoints & Request/Response Contracts

| Endpoint | Method | Purpose | Response Payload | Error Codes Handled |
| :--- | :--- | :--- | :--- | :--- |
| `/api/v1/auth/login/` | `POST` | Authenticate with phone + PIN | `access_token`, `refresh_token`, `user`, `memberships` | `INVALID_CREDENTIALS` (400), `ACCOUNT_LOCKED` (429), `ACCOUNT_PENDING` (403) |
| `/api/v1/auth/refresh/` | `POST` | Rotate refresh token | `access_token`, `refresh_token`, `expires_in` | `TOKEN_INVALID` (401), `TOKEN_REPLAY_DETECTED` (401), `MISSING_TOKEN` (400) |
| `/api/v1/auth/logout/` | `POST` | Revoke session & clear cookies | `detail: "Logged out successfully."` | 200 OK regardless of token state |
| `/api/v1/auth/me/` | `GET` | Authenticated profile & memberships | `user`, `memberships` | `TOKEN_EXPIRED` (401), `TOKEN_INVALID` (401) |
| `/api/v1/auth/me/permissions/` | `GET` | Introspect role & entitlements | `institution_id`, `role`, `permissions`, `entitlements` | `FORBIDDEN_TENANT_ACCESS` (403) |
| `/api/v1/auth/otp/request/` | `POST` | Rate-limited SMS challenge | `challenge_id`, `expires_in_seconds`, `resend_cooldown_seconds` | `THROTTLED` (429), `VALIDATION_ERROR` (400) |
| `/api/v1/auth/otp/verify/` | `POST` | Verify submitted OTP | `challenge_id`, `verified: true`, `verification_token` | `INVALID_OTP` (400), `MAX_ATTEMPTS_EXCEEDED` (400) |
| `/api/v1/auth/register/` | `POST` | Register with OTP verification | `user`, `membership` | `VALIDATION_ERROR` (400) |

---

## 4. Quality Gates & Verification Evidence

- **Unit & Lifecycle Tests:** 293 tests passing (100% across 23 test files).
  - `src/tests/api/auth-service.test.ts`: 13 tests passing.
  - `src/tests/session/session-lifecycle.test.tsx`: 10 tests passing.
  - `src/tests/api/api-client.test.ts`: 12 tests passing.
- **Accessibility:** 51 axe-core component suites passing (0 violations).
- **TypeScript & ESLint:** 100% strict compliance (`tsc --noEmit` and `eslint .` clean with 0 warnings).
- **Prettier:** 100% compliant across all frontend code.
- **Next.js Production Build:** `next build` passed, generating all 22 static pages.
