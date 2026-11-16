# Amar School — Frontend Application (M6)

The canonical frontend application for **Amar School (আমার স্কুল)**, built with Next.js (App Router), TypeScript, and Tailwind CSS.

Amar School is designed specifically for Bangladeshi educational institutions, supporting both **Formal Schools** (Primary, High School, College) and **Solo Coaching Centers**.

---

## Architecture & Technology Stack

- **Framework:** Next.js 15 (App Router with Server & Client Component separation)
- **Language:** TypeScript 5.9 (Strict mode enabled)
- **Styling:** Tailwind CSS v4 with custom brand tokens, reduced-motion compliance, and mobile-first responsiveness
- **Icons:** Lucide React
- **Validation:** Zod 4 for runtime environment variable and schema validation
- **Testing:** Vitest 5, React Testing Library, and `@testing-library/jest-dom`
- **Accessibility:** WCAG 2.2 AA verified with automated `axe-core` tests
- **Code Quality:** ESLint 9 (Flat Config with `eslint-config-next`) & Prettier

---

## Directory Structure

```text
frontend/
├── .env.example              # Safe environment variable template
├── eslint.config.mjs         # ESLint 9 Flat Configuration
├── next.config.mjs           # Next.js runtime configuration
├── package.json              # Package manifest and script definitions
├── pnpm-lock.yaml            # Deterministic dependency lockfile
├── postcss.config.mjs        # PostCSS with @tailwindcss/postcss
├── tsconfig.json             # TypeScript strict configuration & path aliases
├── vitest.config.ts          # Vitest testing and coverage configuration
└── src/
    ├── app/                  # Next.js App Router (pages, layouts, routes)
    │   ├── error.tsx         # Global error boundary
    │   ├── globals.css       # Tailwind entry point and typography
    │   ├── layout.tsx        # Root layout with i18n & layout wrappers
    │   ├── loading.tsx       # Root suspense loading fallback
    │   ├── not-found.tsx     # Custom 404 page in Bangla & English
    │   └── page.tsx          # Landing / foundational showcase
    ├── components/           # Reusable component hierarchy
    │   ├── feedback/         # EmptyState, ErrorState, LoadingState
    │   ├── layout/           # Navbar, Footer, AppShell, Navigation
    │   └── ui/               # Accessible core primitives (Button, Card, Badge, Input, Skeleton)
    ├── fixtures/             # Isolated typed mock fixtures for M6 development
    ├── lib/                  # Utilities and infrastructure
    │   ├── env.ts            # Zod-validated environment configuration
    │   ├── utils.ts          # Class merging (`cn`) utility
    │   ├── i18n/             # Bangla/English dictionaries & React context
    │   └── tokens/           # Design tokens & visual identity system (OCE-104)
    ├── tests/                # Test suites
    │   ├── a11y/             # axe-core automated accessibility tests
    │   ├── components/       # Unit tests for UI primitives
    │   ├── i18n/             # Dictionary completeness tests
    │   ├── tokens/           # Design token & contrast ratio tests (OCE-104)
    │   └── setup.ts          # Vitest global setup
    └── types/                # TypeScript interfaces and API contract models
        ├── api.ts            # D07/OpenAPI response envelopes and models
        ├── institutions.ts   # SCHOOL vs COACHING_CENTER types
        └── roles.ts          # Approved Release One roles
```

---

## Local Development Setup

### Prerequisites

- Node.js `>= 20.0.0` (tested on Node 22 / 26)
- `pnpm` `>= 9.0.0`

### 1. Install Dependencies

```bash
cd frontend
pnpm install
```

### 2. Environment Configuration

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

### 3. Run Development Server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Verification & Quality Commands

Every PR and CI run enforces the following checks:

| Command              | Purpose                                             |
| :------------------- | :-------------------------------------------------- |
| `pnpm lint`          | Runs ESLint 9 across all code with zero warnings    |
| `pnpm format`        | Verifies formatting with Prettier                   |
| `pnpm format:fix`    | Automatically formats codebase with Prettier        |
| `pnpm type-check`    | Runs TypeScript compilation check (`tsc --noEmit`)  |
| `pnpm test`          | Runs unit, component, and accessibility test suites |
| `pnpm test:coverage` | Runs test coverage analysis with v8 provider        |
| `pnpm test:a11y`     | Runs WCAG 2.2 AA accessibility audit via `axe-core` |
| `pnpm build`         | Executes Next.js optimized production build         |

---

## Key Principles & Guidelines

### 1. Bangladesh-First Usability & Bangla Localization

- Bangla is a first-class language, not an afterthought. Real Bangla strings and terminology are used throughout all screens and components.
- System font fallbacks explicitly support Bengali typefaces (`Noto Sans Bengali`, `Hind Siliguri`, `Kalpurush`).

### 2. Server-Side Authorization Boundary

- Server-side tenant isolation and role permissions (enforced by Django backend) remain the sole authority.
- The browser never bypasses security checks or makes tenant-violating assumptions.

### 3. Fixture Boundary (M6 vs M7)

- During **Milestone 6**, screens and user flows are developed from scratch using typed fixtures in `src/fixtures/` aligned with the approved D07 API specifications.
- During **Milestone 7**, these fixtures will be systematically wired up to the live Django REST Framework backend endpoints with session cookies and CSRF protections.
