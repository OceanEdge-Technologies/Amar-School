/**
 * Amar School Design Tokens & Visual Identity System (OCE-104)
 *
 * Systematic design tokens covering:
 * - Semantic Color System (Brand, Accent, Neutral, Status, Role Accents)
 * - Typography System (Bangla & English font stacks, responsive scales, weights)
 * - Spacing & Sizing Scale (4px base grid, touch target minimums)
 * - Border Radii & Elevation (shadow layers, modal hierarchies)
 * - Responsive Breakpoints (Mobile, Tablet, Desktop, Wide)
 * - Role Visual Accents (for all 6 Release One roles)
 * - Accessibility Standards (WCAG 2.2 AA contrast ratios >= 4.5:1)
 */

export const COLOR_TOKENS = {
  // Primary Brand: Emerald (Growth, Education, Trust in Bangladesh context)
  brand: {
    50: '#ecfdf5',
    100: '#d1fae5',
    200: '#a7f3d0',
    300: '#6ee7b7',
    400: '#34d399',
    500: '#10b981',
    600: '#059669', // Primary brand color
    700: '#047857',
    800: '#065f46',
    900: '#064e3b',
    950: '#022c22',
  },
  // Secondary / Coaching Accent: Teal
  accent: {
    50: '#f0fdfa',
    100: '#ccfbf1',
    200: '#99f6e4',
    300: '#5eead4',
    400: '#2dd4bf',
    500: '#14b8a6',
    600: '#0d9488',
    700: '#0f766e',
    800: '#115e59',
    900: '#134e4a',
    950: '#042f2e',
  },
  // Neutral Scale: Slate (Crisp contrast on high-DPI and mobile screens)
  neutral: {
    50: '#f8fafc', // Page background
    100: '#f1f5f9', // Card / sub-surface
    200: '#e2e8f0', // Borders & dividers
    300: '#cbd5e1', // Disabled borders
    400: '#94a3b8', // Muted text / placeholders
    500: '#64748b', // Secondary icons / captions
    600: '#475569', // Subtext / secondary labels
    700: '#334155', // Body text
    800: '#1e293b', // Headers / prominent text
    900: '#0f172a', // Primary high-contrast text
    950: '#020617', // Deep contrast text
  },
  // Semantic Status Tokens
  status: {
    success: {
      light: '#ecfdf5',
      border: '#a7f3d0',
      text: '#065f46',
      solid: '#059669',
    },
    warning: {
      light: '#fffbeb',
      border: '#fde68a',
      text: '#92400e',
      solid: '#d97706',
    },
    danger: {
      light: '#fff1f2',
      border: '#fecdd3',
      text: '#9f1239',
      solid: '#e11d48',
    },
    info: {
      light: '#f0f9ff',
      border: '#bae6fd',
      text: '#075985',
      solid: '#0284c7',
    },
  },
} as const;

/**
 * Role-Specific Visual Identity & Palette Mappings
 * Covers all six approved Release One roles without assuming a single dashboard.
 */
export const ROLE_THEME_TOKENS = {
  HEAD_TEACHER: {
    name: 'Head Teacher',
    nameBn: 'প্রধান শিক্ষক',
    primary: '#047857', // Deep Emerald
    bg: '#ecfdf5',
    border: '#a7f3d0',
    text: '#065f46',
    badgeVariant: 'primary' as const,
    institutionType: 'SCHOOL' as const,
    description: 'Executive institutional governance, class promotions, and compliance authority.',
    descriptionBn: 'প্রাতিষ্ঠানিক প্রশাসনিক পরিচালনা, শিক্ষার্থী প্রমোশন ও সার্বিক অনুমোদন কর্তৃপক্ষ।',
  },
  COACHING_DIRECTOR: {
    name: 'Coaching Director',
    nameBn: 'কোচিং পরিচালক',
    primary: '#0f766e', // Deep Teal
    bg: '#f0fdfa',
    border: '#99f6e4',
    text: '#115e59',
    badgeVariant: 'accent' as const,
    institutionType: 'COACHING_CENTER' as const,
    description: 'Solo coaching administration, batch scheduling, and enrollment management.',
    descriptionBn: 'একক কোচিং সেন্টারের সার্বিক পরিচালনা, ব্যাচ সিডিউল ও শিক্ষার্থী ব্যবস্থাপনা।',
  },
  ASSISTANT_HEAD_TEACHER: {
    name: 'Assistant Head Teacher',
    nameBn: 'সহকারী প্রধান শিক্ষক',
    primary: '#4338ca', // Indigo
    bg: '#eef2ff',
    border: '#c7d2fe',
    text: '#3730a3',
    badgeVariant: 'indigo' as const,
    institutionType: 'SCHOOL' as const,
    description: 'Academic coordination, curriculum schedules, and leave approval workflows.',
    descriptionBn: 'একাডেমিক সমন্বয়, ক্লাসের রুটিন ও শিক্ষক-কর্মচারী ছুটির অনুমোদন।',
  },
  TEACHER: {
    name: 'Teacher',
    nameBn: 'শিক্ষক',
    primary: '#0d9488', // Teal
    bg: '#f0fdfa',
    border: '#99f6e4',
    text: '#115e59',
    badgeVariant: 'teal' as const,
    institutionType: 'BOTH' as const,
    description:
      'Daily attendance marking, grade entry, homework, and student observation records.',
    descriptionBn: 'দৈনিক ক্লাসের উপস্থিতি গ্রহণ, ফলাফল ও মার্কস প্রদান এবং শিক্ষার্থীদের মূল্যায়ন।',
  },
  AUTHORIZED_STAFF: {
    name: 'Authorized Staff',
    nameBn: 'অনুমোদিত স্টাফ',
    primary: '#b45309', // Amber / Brown
    bg: '#fffbeb',
    border: '#fde68a',
    text: '#92400e',
    badgeVariant: 'amber' as const,
    institutionType: 'BOTH' as const,
    description:
      'Institutional registry, student admissions, registration approvals, and parent inquiries.',
    descriptionBn: 'রেজিস্ট্রার কার্যক্রম, ভর্তি ও রেজিস্ট্রেশন আবেদন যাচাই এবং অভিভাবক যোগাযোগ।',
  },
  STUDENT: {
    name: 'Student',
    nameBn: 'শিক্ষার্থী',
    primary: '#6d28d9', // Purple / Violet
    bg: '#f5f3ff',
    border: '#ddd6fe',
    text: '#5b21b6',
    badgeVariant: 'violet' as const,
    institutionType: 'BOTH' as const,
    description: 'Self-attendance review, exam report cards, class notes, and institution notices.',
    descriptionBn: 'ব্যক্তিগত উপস্থিতি পর্যালোচনা, পরীক্ষার মার্কশিট, ক্লাস নোট ও রুটিন দেখা।',
  },
} as const;

export type UserRoleType = keyof typeof ROLE_THEME_TOKENS;

/**
 * Typography Tokens
 * Standardizing font scales, line-heights, letter-spacing, and Bengali fallbacks.
 */
export const TYPOGRAPHY_TOKENS = {
  fontFamilies: {
    sans: [
      'Noto Sans Bengali',
      'Hind Siliguri',
      'Kalpurush',
      'system-ui',
      '-apple-system',
      'BlinkMacSystemFont',
      'Segoe UI',
      'Roboto',
      'sans-serif',
    ].join(', '),
    mono: [
      'JetBrains Mono',
      'Fira Code',
      'ui-monospace',
      'SFMono-Regular',
      'Menlo',
      'Monaco',
      'Consolas',
      'monospace',
    ].join(', '),
  },
  fontSizes: {
    xs: { fontSize: '0.75rem', lineHeight: '1rem', label: '12px (Meta/Tag)' },
    sm: { fontSize: '0.875rem', lineHeight: '1.25rem', label: '14px (Table/Form text)' },
    base: { fontSize: '1rem', lineHeight: '1.5rem', label: '16px (Body text)' },
    lg: { fontSize: '1.125rem', lineHeight: '1.75rem', label: '18px (Card Header)' },
    xl: { fontSize: '1.25rem', lineHeight: '1.75rem', label: '20px (Modal Title)' },
    '2xl': { fontSize: '1.5rem', lineHeight: '2rem', label: '24px (Page Title)' },
    '3xl': { fontSize: '1.875rem', lineHeight: '2.25rem', label: '30px (Section Title)' },
    '4xl': { fontSize: '2.25rem', lineHeight: '2.5rem', label: '36px (Hero Title)' },
  },
  fontWeights: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
  },
} as const;

/**
 * Spacing, Touch Target, and Layout Tokens
 * Built on a strict 4px grid.
 */
export const SPACING_TOKENS = {
  gridBase: 4, // 4px base
  scale: {
    0.5: '2px',
    1: '4px',
    1.5: '6px',
    2: '8px',
    2.5: '10px',
    3: '12px',
    4: '16px',
    5: '20px',
    6: '24px',
    8: '32px',
    10: '40px',
    12: '48px',
    16: '64px',
    20: '80px',
  },
  touchTarget: {
    minWidth: '44px',
    minHeight: '44px',
    recommended: '48px',
    note: 'Ensures effortless tapping for teachers and staff using mobile devices in classroom environments.',
  },
  layout: {
    containerMax: '1280px', // max-w-7xl
    sidebarWidth: '260px',
    headerHeight: '64px',
    mobileHeaderHeight: '56px',
  },
} as const;

/**
 * Border Radii Tokens
 */
export const RADIUS_TOKENS = {
  none: '0px',
  sm: '4px', // 0.25rem - Badges, mini tags
  md: '8px', // 0.5rem - Inputs, action buttons
  lg: '12px', // 0.75rem - Cards, panels, dialogs
  xl: '16px', // 1rem - Hero banners, modal containers
  full: '9999px', // Circular avatars, pill badges
} as const;

/**
 * Elevation & Shadow Tokens
 */
export const ELEVATION_TOKENS = {
  none: 'none',
  sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
  lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
  xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
} as const;

/**
 * Responsive Breakpoint Tokens
 */
export const BREAKPOINT_TOKENS = {
  sm: '640px', // Mobile landscape / small tablets
  md: '768px', // Portrait tablets / large phones
  lg: '1024px', // Laptops / desktop applications
  xl: '1280px', // Standard desktop screens
  '2xl': '1536px', // Wide monitors
} as const;

/**
 * Motion Tokens (with reduced motion guarantees)
 */
export const MOTION_TOKENS = {
  durations: {
    fast: '150ms',
    normal: '250ms',
    slow: '350ms',
  },
  easings: {
    standard: 'cubic-bezier(0.4, 0, 0.2, 1)',
    out: 'cubic-bezier(0, 0, 0.2, 1)',
    in: 'cubic-bezier(0.4, 0, 1, 1)',
  },
  reducedMotionFallback: '0.01ms',
} as const;
