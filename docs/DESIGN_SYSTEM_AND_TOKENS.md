# Amar School — Design System & Visual Identity Tokens (OCE-104)

## Overview

This specification establishes the official visual identity, semantic design tokens, and accessibility foundations for the canonical Amar School frontend application (Milestone 6.2.1 / `OCE-104`).

The visual language is designed specifically for **Bangladeshi educational institutions**, catering to both **Formal Schools** (Primary, High School, College) and **Solo Coaching Centers** across all six approved Release One roles.

---

## 1. Visual Identity Principles

1. **Dignified & Institutional:**
   - Grounded in Emerald (`#059669`), representing academic growth, institutional trust, and national identity in Bangladesh.
   - Restrained surface styling using Slate neutrals to maintain calmness and high text contrast on standard LCD monitors and mobile devices.

2. **Bangla-First Usability:**
   - Designed around authentic Bengali typography with proper line-height ratios that accommodate vowel signs (কার), diacritics (হসন্ত, ঁ), and conjuncts (যুক্তাক্ষর যেমন ক্ষ, জ্ঞ, ঞ্চ, ষ্ণ).
   - System typography stack integrates `Noto Sans Bengali`, `Hind Siliguri`, and `Kalpurush` before generic fallbacks.

3. **Multi-Role Cohesion (Not Single-Dashboard):**
   - Distinct, purposeful visual accents for each of the six approved roles to immediately reinforce context without altering layout conventions or creating visual clutter.

4. **Zero-Guesswork Accessibility (WCAG 2.2 AA):**
   - Every text color pair satisfies the minimum 4.5:1 contrast ratio against its background.
   - Status indicators always combine color with an explicit icon or localized text label (never color alone).
   - All interactive controls enforce a minimum touch target of 44px × 44px.

---

## 2. Semantic Color System

### 2.1 Primary Brand Scale (Emerald)

| Step | Hex | Role in Application |
| :--- | :--- | :--- |
| **50** | `#ecfdf5` | Light badge background, table hover highlight |
| **100** | `#d1fae5` | Active selection surface, subtle banner background |
| **200** | `#a7f3d0` | Soft border, tag border |
| **500** | `#10b981` | Interactive hover highlight |
| **600** | `#059669` | **Primary Brand Color** (Buttons, active icons, brand logos) |
| **700** | `#047857` | Button hover state, high-contrast headings |
| **800** | `#065f46` | High-contrast text on brand light surfaces |
| **900** | `#064e3b` | Hero banner gradient, deep contrast elements |

### 2.2 Secondary Accent Scale (Teal)

| Step | Hex | Role in Application |
| :--- | :--- | :--- |
| **50** | `#f0fdfa` | Coaching center background highlight |
| **200** | `#99f6e4` | Coaching batch card borders |
| **600** | `#0d9488` | Coaching badges, batch action indicators |
| **700** | `#0f766e` | Coaching Director primary accent |

### 2.3 Neutral Surface Scale (Slate)

| Step | Hex | Role in Application |
| :--- | :--- | :--- |
| **50** | `#f8fafc` | Main application background |
| **100** | `#f1f5f9` | Sub-surface / card interior container |
| **200** | `#e2e8f0` | Standard card and table borders |
| **300** | `#cbd5e1` | Input default border, disabled controls |
| **400** | `#94a3b8` | Placeholder text, secondary icons |
| **500** | `#64748b` | Muted captions, helper text |
| **700** | `#334155` | Secondary text, table cells |
| **900** | `#0f172a` | Primary text, high-contrast table headers |

### 2.4 Semantic Status Colors (Tested WCAG 2.2 AA Contrast)

| Semantic State | Light BG | Border | Text | Solid Action | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Success** | `#ecfdf5` | `#a7f3d0` | `#065f46` | `#059669` | Present attendance, passed exam, verified OTP, active year |
| **Warning** | `#fffbeb` | `#fde68a` | `#92400e` | `#d97706` | Late attendance, pending approval queue, expiring term |
| **Danger** | `#fff1f2` | `#fecdd3` | `#9f1239` | `#e11d48` | Absent attendance, failed exam, rejected enrollment, destructive actions |
| **Info** | `#f0f9ff` | `#bae6fd` | `#075985` | `#0284c7` | Academic calendar notices, guidelines, batch metadata |

---

## 3. Role Visual Accents (All Six Release One Roles)

| Role Key | English Label | Bangla Label | Primary Accent | Scope | Workflow Focus |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `HEAD_TEACHER` | Head Teacher | প্রধান শিক্ষক | `#047857` (Emerald) | School | Governance, academic year activation, class promotions |
| `COACHING_DIRECTOR` | Coaching Director | কোচিং পরিচালক | `#0f766e` (Teal) | Coaching | Batch scheduling, student enrollment, fee records |
| `ASSISTANT_HEAD_TEACHER` | Assistant Head Teacher | সহকারী প্রধান শিক্ষক | `#4338ca` (Indigo) | School | Academic routines, section preparation, staff leave approvals |
| `TEACHER` | Teacher | শিক্ষক | `#0d9488` (Teal) | Both | Daily attendance, grade/exam marks entry, student observations |
| `AUTHORIZED_STAFF` | Authorized Staff | অনুমোদিত স্টাফ | `#b45309` (Amber) | Both | Student registration queue, admissions, identity verification |
| `STUDENT` | Student | শিক্ষার্থী | `#6d28d9` (Violet) | Both | Personal attendance log, report cards, class schedule, notes |

---

## 4. Typography Scale & Bengali Font Stacks

### Font Family Stacks

```css
/* Primary UI Sans (Bengali first) */
font-family:
  'Noto Sans Bengali', 'Hind Siliguri', 'Kalpurush', system-ui, -apple-system,
  BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;

/* Monospace (IDs, Roll Numbers, Registration Codes, OTP) */
font-family:
  'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas,
  monospace;
```

### Font Size Scale

| Token | Size | Line Height | Recommended Application |
| :--- | :--- | :--- | :--- |
| `text-xs` | 12px (0.75rem) | 16px (1.0rem) | Badges, tags, form helper descriptions, table metadata |
| `text-sm` | 14px (0.875rem) | 20px (1.25rem) | Table cell data, input values, secondary text, button text |
| `text-base` | 16px (1.0rem) | 24px (1.5rem) | Primary body copy, default card content, labels |
| `text-lg` | 18px (1.125rem) | 28px (1.75rem) | Card headers, list section headers |
| `text-xl` | 20px (1.25rem) | 28px (1.75rem) | Modal titles, drawer headers |
| `text-2xl` | 24px (1.5rem) | 32px (2.0rem) | Page titles, major dashboard stat numbers |
| `text-3xl` | 30px (1.875rem) | 36px (2.25rem) | Prominent overview titles |
| `text-4xl` | 36px (2.25rem) | 40px (2.5rem) | Hero headers, landing banners |

---

## 5. Spacing, Sizing & Touch Targets

- **Base Grid:** Strict 4px scale (`4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`, `40px`, `48px`, `64px`).
- **Mobile Touch Target:** Mandatory minimum **44px × 44px** on all clickable buttons, selects, and inputs (`.touch-target`).
- **Layout Max Width:** `1280px` (`max-w-7xl`) centered with responsive gutter padding (`px-4 sm:px-6 lg:px-8`).

---

## 6. Elevation & Radii Tokens

- **Border Radii:**
  - `rounded-sm`: 4px (micro badges, tags)
  - `rounded-md`: 8px (buttons, text inputs, dropdown options)
  - `rounded-lg`: 12px (cards, side panels, table containers)
  - `rounded-xl`: 16px (modals, hero sections)
  - `rounded-full`: 9999px (circular avatars, status pills)
- **Elevation Layers:**
  - `shadow-sm`: Subtle border depth for list items (`0 1px 2px 0 rgb(0 0 0 / 0.05)`)
  - `shadow-card`: Standard card elevation (`0 4px 6px -1px rgb(0 0 0 / 0.07)`)
  - `shadow-popover`: Dropdowns, popovers, select menus (`0 10px 15px -3px rgb(0 0 0 / 0.1)`)
  - `shadow-modal`: Dialogs, slide-over sheets (`0 20px 25px -5px rgb(0 0 0 / 0.12)`)
