export type Locale = 'bn' | 'en';

export interface Dictionary {
  common: {
    appName: string;
    tagline: string;
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    create: string;
    confirm: string;
    back: string;
    search: string;
    filter: string;
    viewAll: string;
    refresh: string;
    exportCsv: string;
    importCsv: string;
    actions: string;
    status: string;
    date: string;
  };
  navigation: {
    dashboard: string;
    academic: string;
    students: string;
    teachers: string;
    attendance: string;
    exams: string;
    leave: string;
    notes: string;
    documents: string;
    reports: string;
    batches: string;
    classes: string;
    notifications: string;
    collapseSidebar: string;
    expandSidebar: string;
    openMenu: string;
    closeMenu: string;
    quickNav: string;
    mainMenu: string;
    settings: string;
    profile: string;
    logout: string;
  };
  roles: {
    HEAD_TEACHER: string;
    COACHING_DIRECTOR: string;
    ASSISTANT_HEAD_TEACHER: string;
    TEACHER: string;
    AUTHORIZED_STAFF: string;
    STUDENT: string;
  };
  institutions: {
    SCHOOL: string;
    COACHING_CENTER: string;
  };
  status: {
    active: string;
    pending: string;
    inactive: string;
    graduated: string;
    transferred: string;
    expelled: string;
    present: string;
    absent: string;
    late: string;
    leave: string;
  };
  feedback: {
    loading: string;
    noDataTitle: string;
    noDataDescription: string;
    errorTitle: string;
    errorDescription: string;
    accessDeniedTitle: string;
    accessDeniedDescription: string;
    tryAgain: string;
  };
}

export const dictionaries: Record<Locale, Dictionary> = {
  bn: {
    common: {
      appName: 'আমার স্কুল',
      tagline: 'বাংলাদেশের স্কুল ও কোচিং সেন্টারের আধুনিক ম্যানেজমেন্ট প্ল্যাটফর্ম',
      save: 'সংরক্ষণ করুন',
      cancel: 'বাতিল',
      delete: 'মুছে ফেলুন',
      edit: 'সম্পাদনা',
      create: 'নতুন তৈরি করুন',
      confirm: 'নিশ্চিত করুন',
      back: 'ফিরে যান',
      search: 'অনুসন্ধান করুন...',
      filter: 'ফিল্টার',
      viewAll: 'সব দেখুন',
      refresh: 'রিফ্রেশ',
      exportCsv: 'CSV এক্সপোর্ট',
      importCsv: 'CSV ইমপোর্ট',
      actions: 'পদক্ষেপ',
      status: 'অবস্থা',
      date: 'তারিখ',
    },
    navigation: {
      dashboard: 'ড্যাশবোর্ড',
      academic: 'একাডেমিক কাঠামো',
      students: 'শিক্ষার্থী ব্যবস্থাপনা',
      teachers: 'শিক্ষক ও স্টাফ',
      attendance: 'উপস্থিতি',
      exams: 'পরীক্ষা ও ফলাফল',
      leave: 'ছুটির আবেদন',
      notes: 'ক্লাস নোট ও ডকুমেন্টস',
      documents: 'নথিপত্র ও সার্টিফিকেট',
      reports: 'রিপোর্ট ও বিশ্লেষণ',
      batches: 'কোচিং ব্যাচ',
      classes: 'শ্রেণি ও শাখা',
      notifications: 'বিজ্ঞপ্তি',
      collapseSidebar: 'সাইডবার সঙ্কুচিত করুন',
      expandSidebar: 'সাইডবার প্রসারিত করুন',
      openMenu: 'মেনু খুলুন',
      closeMenu: 'মেনু বন্ধ করুন',
      quickNav: 'দ্রুত নেভিগেশন',
      mainMenu: 'মূল মেনু',
      settings: 'প্রতিষ্ঠান সেটিংস',
      profile: 'প্রোফাইল',
      logout: 'লগআউট',
    },
    roles: {
      HEAD_TEACHER: 'প্রধান শিক্ষক',
      COACHING_DIRECTOR: 'কোচিং পরিচালক',
      ASSISTANT_HEAD_TEACHER: 'সহকারী প্রধান শিক্ষক',
      TEACHER: 'শিক্ষক',
      AUTHORIZED_STAFF: 'অনুমোদিত স্টাফ',
      STUDENT: 'শিক্ষার্থী',
    },
    institutions: {
      SCHOOL: 'বিদ্যালয়',
      COACHING_CENTER: 'কোচিং সেন্টার',
    },
    status: {
      active: 'সক্রিয়',
      pending: 'অপেক্ষমাণ',
      inactive: 'নিষ্ক্রিয়',
      graduated: 'উত্তীর্ণ / পাস',
      transferred: 'স্থানান্তরিত',
      expelled: 'বহিষ্কৃত',
      present: 'উপস্থিত',
      absent: 'অনুপস্থিত',
      late: 'দেরি',
      leave: 'ছুটি',
    },
    feedback: {
      loading: 'তথ্য লোড হচ্ছে...',
      noDataTitle: 'কোনো তথ্য পাওয়া যায়নি',
      noDataDescription: 'এই মুহূর্তে প্রদর্শনের জন্য কোনো রেকর্ড নেই।',
      errorTitle: 'সমস্যা দেখা দিয়েছে',
      errorDescription: 'অনুরোধটি সম্পন্ন করা সম্ভব হয়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
      accessDeniedTitle: 'অনুমতি নেই',
      accessDeniedDescription: 'এই অংশটি দেখার জন্য আপনার পর্যাপ্ত অনুমতি নেই।',
      tryAgain: 'আবার চেষ্টা করুন',
    },
  },
  en: {
    common: {
      appName: 'Amar School',
      tagline: 'Modern Management Platform for Bangladeshi Schools & Coaching Centers',
      save: 'Save Changes',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      create: 'Create New',
      confirm: 'Confirm',
      back: 'Go Back',
      search: 'Search...',
      filter: 'Filter',
      viewAll: 'View All',
      refresh: 'Refresh',
      exportCsv: 'Export CSV',
      importCsv: 'Import CSV',
      actions: 'Actions',
      status: 'Status',
      date: 'Date',
    },
    navigation: {
      dashboard: 'Dashboard',
      academic: 'Academic Structure',
      students: 'Student Management',
      teachers: 'Teachers & Staff',
      attendance: 'Attendance',
      exams: 'Exams & Results',
      leave: 'Leave Requests',
      notes: 'Notes & Documents',
      documents: 'Documents & Certificates',
      reports: 'Reports & Analytics',
      batches: 'Coaching Batches',
      classes: 'Classes & Sections',
      notifications: 'Notifications',
      collapseSidebar: 'Collapse Sidebar',
      expandSidebar: 'Expand Sidebar',
      openMenu: 'Open Menu',
      closeMenu: 'Close Menu',
      quickNav: 'Quick Navigation',
      mainMenu: 'Main Menu',
      settings: 'Institution Settings',
      profile: 'Profile',
      logout: 'Sign Out',
    },
    roles: {
      HEAD_TEACHER: 'Head Teacher',
      COACHING_DIRECTOR: 'Coaching Director',
      ASSISTANT_HEAD_TEACHER: 'Assistant Head Teacher',
      TEACHER: 'Teacher',
      AUTHORIZED_STAFF: 'Authorized Staff',
      STUDENT: 'Student',
    },
    institutions: {
      SCHOOL: 'School',
      COACHING_CENTER: 'Coaching Center',
    },
    status: {
      active: 'Active',
      pending: 'Pending',
      inactive: 'Inactive',
      graduated: 'Graduated',
      transferred: 'Transferred',
      expelled: 'Expelled',
      present: 'Present',
      absent: 'Absent',
      late: 'Late',
      leave: 'Leave',
    },
    feedback: {
      loading: 'Loading data...',
      noDataTitle: 'No Records Found',
      noDataDescription: 'There are no items to display at this time.',
      errorTitle: 'Something Went Wrong',
      errorDescription: 'The request could not be completed. Please try again.',
      accessDeniedTitle: 'Access Restricted',
      accessDeniedDescription: 'You do not have the required permissions to view this section.',
      tryAgain: 'Try Again',
    },
  },
};

export function getDictionary(locale: Locale = 'bn'): Dictionary {
  return dictionaries[locale] || dictionaries.bn;
}
