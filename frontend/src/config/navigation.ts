import { UserRole } from '@/types/roles';
import { InstitutionType } from '@/types/institutions';
import { Dictionary } from '@/lib/i18n/dictionaries';

export type NavSection = 'main' | 'academic' | 'management' | 'system';

export interface NavItem {
  id: string;
  href: string;
  titleKey: keyof Dictionary['navigation'];
  titleBn: string;
  titleEn: string;
  iconName:
    | 'LayoutDashboard'
    | 'School'
    | 'Layers'
    | 'BookOpen'
    | 'Users'
    | 'UserCheck'
    | 'CalendarCheck'
    | 'GraduationCap'
    | 'CalendarDays'
    | 'FileText'
    | 'FolderArchive'
    | 'BarChart3'
    | 'Settings'
    | 'MessageSquare';
  roles: UserRole[];
  institutionTypes?: InstitutionType[];
  section: NavSection;
  badge?: {
    count?: number;
    labelBn?: string;
    labelEn?: string;
    variant?: 'default' | 'primary' | 'warning' | 'success';
  };
  quickNav?: boolean; // Displayed on mobile quick bar
}

export const NAVIGATION_ITEMS: NavItem[] = [
  // MAIN SECTION
  {
    id: 'dashboard',
    href: '/dashboard',
    titleKey: 'dashboard',
    titleBn: 'ড্যাশবোর্ড',
    titleEn: 'Dashboard',
    iconName: 'LayoutDashboard',
    roles: [
      'HEAD_TEACHER',
      'COACHING_DIRECTOR',
      'ASSISTANT_HEAD_TEACHER',
      'TEACHER',
      'AUTHORIZED_STAFF',
      'STUDENT',
    ],
    section: 'main',
    quickNav: true,
  },

  // ACADEMIC SECTION
  {
    id: 'academic',
    href: '/academic',
    titleKey: 'academic',
    titleBn: 'একাডেমিক কাঠামো',
    titleEn: 'Academic Structure',
    iconName: 'School',
    roles: ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER'],
    institutionTypes: ['SCHOOL'],
    section: 'academic',
  },
  {
    id: 'batches',
    href: '/batches',
    titleKey: 'batches',
    titleBn: 'কোচিং ব্যাচ',
    titleEn: 'Coaching Batches',
    iconName: 'Layers',
    roles: ['COACHING_DIRECTOR', 'TEACHER'],
    institutionTypes: ['COACHING_CENTER'],
    section: 'academic',
    quickNav: true,
  },
  {
    id: 'classes',
    href: '/classes',
    titleKey: 'classes',
    titleBn: 'শ্রেণি ও শাখা',
    titleEn: 'Classes & Sections',
    iconName: 'School',
    roles: ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'TEACHER'],
    institutionTypes: ['SCHOOL'],
    section: 'academic',
  },
  {
    id: 'subjects',
    href: '/subjects',
    titleKey: 'subjects',
    titleBn: 'বিষয় তালিকা',
    titleEn: 'Subjects',
    iconName: 'BookOpen',
    roles: [
      'HEAD_TEACHER',
      'COACHING_DIRECTOR',
      'ASSISTANT_HEAD_TEACHER',
      'AUTHORIZED_STAFF',
      'TEACHER',
    ],
    section: 'academic',
  },
  {
    id: 'students',
    href: '/students',
    titleKey: 'students',
    titleBn: 'শিক্ষার্থী ব্যবস্থাপনা',
    titleEn: 'Student Management',
    iconName: 'Users',
    roles: [
      'HEAD_TEACHER',
      'COACHING_DIRECTOR',
      'ASSISTANT_HEAD_TEACHER',
      'TEACHER',
      'AUTHORIZED_STAFF',
    ],
    section: 'academic',
    quickNav: true,
  },
  {
    id: 'teachers',
    href: '/teachers',
    titleKey: 'teachers',
    titleBn: 'শিক্ষক ও স্টাফ',
    titleEn: 'Teachers & Staff',
    iconName: 'UserCheck',
    roles: [
      'HEAD_TEACHER',
      'COACHING_DIRECTOR',
      'ASSISTANT_HEAD_TEACHER',
      'AUTHORIZED_STAFF',
      'TEACHER',
    ],
    section: 'academic',
  },
  {
    id: 'timetable',
    href: '/timetable',
    titleKey: 'timetable',
    titleBn: 'শ্রেণি রুটিন',
    titleEn: 'Timetable',
    iconName: 'CalendarDays',
    roles: ['HEAD_TEACHER', 'COACHING_DIRECTOR', 'ASSISTANT_HEAD_TEACHER', 'TEACHER', 'STUDENT'],
    section: 'academic',
  },
  {
    id: 'attendance',
    href: '/attendance',
    titleKey: 'attendance',
    titleBn: 'উপস্থিতি',
    titleEn: 'Attendance',
    iconName: 'CalendarCheck',
    roles: [
      'HEAD_TEACHER',
      'COACHING_DIRECTOR',
      'ASSISTANT_HEAD_TEACHER',
      'TEACHER',
      'AUTHORIZED_STAFF',
      'STUDENT',
    ],
    section: 'academic',
    quickNav: true,
  },
  {
    id: 'feedback',
    href: '/feedback',
    titleKey: 'feedback',
    titleBn: 'প্রতিক্রিয়া ও পর্যবেক্ষণ',
    titleEn: 'Feedback & Observations',
    iconName: 'MessageSquare',
    roles: ['HEAD_TEACHER', 'COACHING_DIRECTOR', 'ASSISTANT_HEAD_TEACHER', 'TEACHER', 'STUDENT'],
    section: 'academic',
  },
  {
    id: 'exams',
    href: '/exams',
    titleKey: 'exams',
    titleBn: 'পরীক্ষা ও ফলাফল',
    titleEn: 'Exams & Results',
    iconName: 'GraduationCap',
    roles: ['HEAD_TEACHER', 'COACHING_DIRECTOR', 'ASSISTANT_HEAD_TEACHER', 'TEACHER', 'STUDENT'],
    section: 'academic',
    quickNav: true,
  },

  // MANAGEMENT & OPERATIONS
  {
    id: 'leaves',
    href: '/leaves',
    titleKey: 'leave',
    titleBn: 'ছুটির আবেদন',
    titleEn: 'Leave Requests',
    iconName: 'CalendarDays',
    roles: ['HEAD_TEACHER', 'COACHING_DIRECTOR', 'ASSISTANT_HEAD_TEACHER', 'TEACHER', 'STUDENT'],
    section: 'management',
    badge: {
      count: 3,
      labelBn: '৩টি অপেক্ষমাণ',
      labelEn: '3 Pending',
      variant: 'warning',
    },
  },
  {
    id: 'notes',
    href: '/notes',
    titleKey: 'notes',
    titleBn: 'ক্লাস নোট ও ডকুমেন্টস',
    titleEn: 'Notes & Documents',
    iconName: 'FileText',
    roles: ['TEACHER', 'STUDENT', 'HEAD_TEACHER', 'COACHING_DIRECTOR'],
    section: 'management',
  },
  {
    id: 'documents',
    href: '/documents',
    titleKey: 'documents',
    titleBn: 'নথিপত্র ও সার্টিফিকেট',
    titleEn: 'Documents & Certificates',
    iconName: 'FolderArchive',
    roles: ['HEAD_TEACHER', 'AUTHORIZED_STAFF'],
    institutionTypes: ['SCHOOL'],
    section: 'management',
  },
  {
    id: 'reports',
    href: '/reports',
    titleKey: 'reports',
    titleBn: 'রিপোর্ট ও বিশ্লেষণ',
    titleEn: 'Reports & Analytics',
    iconName: 'BarChart3',
    roles: ['HEAD_TEACHER', 'COACHING_DIRECTOR', 'ASSISTANT_HEAD_TEACHER'],
    section: 'management',
  },

  // SYSTEM / CONFIGURATION
  {
    id: 'settings',
    href: '/settings',
    titleKey: 'settings',
    titleBn: 'প্রতিষ্ঠান সেটিংস',
    titleEn: 'Institution Settings',
    iconName: 'Settings',
    roles: ['HEAD_TEACHER', 'COACHING_DIRECTOR'],
    section: 'system',
  },
];

/**
 * Filter navigation items based on active role and institution type.
 */
export function getNavItemsForRole(
  role: UserRole,
  institutionType: InstitutionType = 'SCHOOL',
): NavItem[] {
  return NAVIGATION_ITEMS.filter((item) => {
    // 1. Check if role is authorized
    const isRoleAuthorized = item.roles.includes(role);
    if (!isRoleAuthorized) return false;

    // 2. Check institution type compatibility if specified
    if (item.institutionTypes && !item.institutionTypes.includes(institutionType)) {
      return false;
    }

    return true;
  });
}

/**
 * Filter items for mobile quick bottom bar (max 4-5 items).
 */
export function getQuickNavItems(
  role: UserRole,
  institutionType: InstitutionType = 'SCHOOL',
): NavItem[] {
  const roleItems = getNavItemsForRole(role, institutionType);
  return roleItems.filter((item) => item.quickNav).slice(0, 4);
}
