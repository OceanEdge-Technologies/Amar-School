# Frontend Initialization & Architecture (Milestone 6.1 / OCE-97)

## Executive Summary

As specified in Milestone 6 (Gate G4) and issue `OCE-97`, the canonical Amar School frontend application has been initialized from scratch. The application is built using Next.js 15 (App Router), TypeScript 5.9, and Tailwind CSS v4, adhering strictly to the product specifications (D01–D11, PRD Addendum v1.1, DEC-04, and DEC-05).

---

## 1. Core Architecture Decisions

### 1.1 Technology Stack Selection
- **Next.js 15 (App Router):** Clean separation of server and client components, native metadata handling, optimized streaming, and route-level error boundaries.
- **TypeScript 5.9 (Strict Mode):** End-to-end type safety, explicit interfaces matching D07 API contracts and Django domain models.
- **Tailwind CSS v4:** Modern CSS engine with `@tailwindcss/postcss`, custom theme tokens, high-contrast palette, and native support for `@media (prefers-reduced-motion: reduce)`.
- **pnpm (v12):** Fast, deterministic, space-efficient package manager with frozen lockfile validation.
- **Vitest 5 & axe-core 4:** Sub-second unit and component testing, jsdom environment, and automated WCAG 2.2 AA compliance verification.

### 1.2 Boundary Between Milestone 6 and Milestone 7
- **Milestone 6 (UI Implementation from Scratch):** Builds the full frontend application shells, role-specific dashboards, responsive forms, data tables, state handling (empty, error, loading, validation), and localization. Data is backed by isolated, typed fixtures in `src/fixtures/`.
- **Milestone 7 (API Integration):** Wires the UI components to live Django REST Framework endpoints, handling session cookies, CSRF protection, and real network state.
- **Strict Prohibition:** No business logic or tenant permissions are reimplemented in the browser. The Django server remains the sole source of truth for authorization and data validation.

---

## 2. Directory Hierarchy

```text
frontend/
├── .env.example              # Safe environment variable documentation
├── .gitignore                # Frontend-specific ignore rules
├── eslint.config.mjs         # Flat configuration extending next/core-web-vitals
├── next.config.mjs           # Strict Next.js configuration
├── package.json              # Script and dependency manifest
├── pnpm-lock.yaml            # Pinned dependency tree
├── postcss.config.mjs        # Tailwind v4 PostCSS configuration
├── README.md                 # Setup, architecture, and testing guide
├── tsconfig.json             # TypeScript compiler settings and path aliases
├── vitest.config.ts          # Vitest runner, setup, and v8 coverage settings
└── src/
    ├── app/                  # Next.js App Router
    │   ├── error.tsx         # Global error boundary
    │   ├── globals.css       # Typography, theme variables, accessibility overrides
    │   ├── layout.tsx        # Root layout with i18n & semantic HTML
    │   ├── loading.tsx       # Suspense fallback
    │   ├── not-found.tsx     # Localized 404 handler
    │   └── page.tsx          # Foundational showcase and overview page
    ├── components/
    │   ├── feedback/         # EmptyState, ErrorState, LoadingState
    │   ├── layout/           # Navbar, Footer
    │   └── ui/               # Button, Card, Badge, Input, Skeleton
    ├── fixtures/             # Isolated typed mock fixtures (Academic Year, Classes/Batches, Holidays)
    ├── lib/
    │   ├── env.ts            # Zod-validated environment config
    │   ├── utils.ts          # Class merging (`cn`) utility
    │   └── i18n/             # Dictionary definitions and React context
    ├── tests/
    │   ├── a11y/             # Automated axe-core accessibility tests
    │   ├── components/       # Unit and component interaction tests
    │   ├── i18n/             # Localization dictionary validation
    │   └── setup.ts          # Global test environment setup
    └── types/
        ├── api.ts            # D07 API contract envelopes and data types
        ├── institutions.ts   # SCHOOL vs COACHING_CENTER types
        └── roles.ts          # Approved Release One roles
```

---

## 3. Bangladesh-First Usability & Accessibility

1. **Bangla Language Priority:**
   - Standard dictionary structures for Bangla (`bn`) and English (`en`).
   - Font stack includes Bengali fallback fonts (`Noto Sans Bengali`, `Hind Siliguri`, `Kalpurush`).
   - Real, authentic Bangla terms for all institutional entities and status values.

2. **Accessibility Standards (WCAG 2.2 AA):**
   - High-contrast color combinations (minimum 4.5:1 ratio for text).
   - Clear `:focus-visible` outlines for keyboard users.
   - All interactive controls have accessible labels and semantic roles.
   - Zero axe-core accessibility violations verified via automated tests.
   - Reduced-motion support across all transitions and animations.

---

## 4. Quality Assurance & Continuous Integration

The GitHub Actions workflow (`.github/workflows/ci.yml`) now runs `frontend-quality` on every push and pull request targeting `main`:
1. `pnpm lint` (ESLint 9 Flat Config)
2. `pnpm format` (Prettier code style check)
3. `pnpm type-check` (TypeScript strict mode verification)
4. `pnpm test` (Unit, component, and accessibility test suites)
5. `pnpm build` (Next.js production build verification)
