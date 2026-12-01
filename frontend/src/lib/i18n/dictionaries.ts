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
    all: string;
    clear: string;
    clearFilters: string;
    selected: string;
    rowsPerPage: string;
    density: string;
    densityNormal: string;
    densityCompact: string;
    selectDate: string;
    startDate: string;
    endDate: string;
    today: string;
    yesterday: string;
  };
  navigation: {
    dashboard: string;
    academic: string;
    students: string;
    teachers: string;
    attendance: string;
    timetable: string;
    feedback: string;
    exams: string;
    leave: string;
    notes: string;
    documents: string;
    reports: string;
    batches: string;
    classes: string;
    subjects: string;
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
    unauthorized: string;
    unauthorizedDesc: string;
    switchRole: string;
    currentRole: string;
    availableRoutes: string;
    backToHome: string;
    backToDashboard: string;
    routeNotAllowed: string;
    roleBasedAccessNotice: string;
  };
  routeShells: {
    dashboardTitle: string;
    dashboardDesc: string;
    academicTitle: string;
    academicDesc: string;
    batchesTitle: string;
    batchesDesc: string;
    classesTitle: string;
    classesDesc: string;
    subjectsTitle: string;
    subjectsDesc: string;
    studentsTitle: string;
    studentsDesc: string;
    teachersTitle: string;
    teachersDesc: string;
    attendanceTitle: string;
    attendanceDesc: string;
    examsTitle: string;
    examsDesc: string;
    leavesTitle: string;
    leavesDesc: string;
    notesTitle: string;
    notesDesc: string;
    documentsTitle: string;
    documentsDesc: string;
    reportsTitle: string;
    reportsDesc: string;
    settingsTitle: string;
    settingsDesc: string;
    unauthorizedTitle: string;
    unauthorizedDesc: string;
    pageNotFoundTitle: string;
    pageNotFoundDesc: string;
    shellVerifiedBadge: string;
    capabilitiesTitle: string;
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
    successTitle: string;
    successDescription: string;
    confirmTitle: string;
    confirmDescription: string;
    inlineErrorTitle: string;
  };
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    phoneLabel: string;
    phonePlaceholder: string;
    pinLabel: string;
    pinPlaceholder: string;
    showPin: string;
    hidePin: string;
    rememberPhone: string;
    forgotPin: string;
    loginButton: string;
    noAccount: string;
    registerNow: string;
    haveAccount: string;
    loginNow: string;
    otpTitle: string;
    otpSubtitle: string;
    otpSentTo: string;
    resendIn: string;
    resendOtp: string;
    resendSuccess: string;
    otpAlreadySent: string;
    otpSameCodeResent: string;
    otpAttemptsExhausted: string;
    otpLastResendUsed: string;
    otpSmsDelayNotice: string;
    otpProviderAccepted: string;
    otpDeliveryUnconfirmed: string;
    otpDeliveryConfirmed: string;
    otpDispatchFailed: string;
    otpTooManyRequests: string;
    editPhone: string;
    verifyButton: string;
    registerTitle: string;
    registerSubtitle: string;
    fullNameBn: string;
    fullNameEn: string;
    institutionLabel: string;
    selectInstitution: string;
    roleLabel: string;
    selectRole: string;
    confirmPinLabel: string;
    confirmPinPlaceholder: string;
    registerButton: string;
    pendingTitle: string;
    pendingSubtitle: string;
    pendingNotice: string;
    refNumber: string;
    submissionDate: string;
    backToLogin: string;
    contactSupport: string;
    invalidPhone: string;
    invalidPin: string;
    pinMismatch: string;
    invalidOtp: string;
    otpExpired: string;
    loginFailed: string;
    secNote: string;
  };
  dashboard: {
    overviewTitle: string;
    overviewDesc: string;
    attendanceRate: string;
    viewAll: string;
    todayAttendance: string;
    classBreakdown: string;
    classBreakdownDesc: string;
    batchesToday: string;
    batchesTodayDesc: string;
    pendingApprovals: string;
    pendingApprovalsDesc: string;
    approve: string;
    reject: string;
    approved: string;
    rejected: string;
    recentActivity: string;
    recentActivityDesc: string;
    quickActions: string;
    quickActionsDesc: string;
    mySchedule: string;
    myScheduleDesc: string;
    studentRoutine: string;
    studentRoutineDesc: string;
    latestResults: string;
    latestResultsDesc: string;
    classNotes: string;
    classNotesDesc: string;
    download: string;
    loadingDashboard: string;
    emptyDashboardTitle: string;
    emptyDashboardDesc: string;
    errorDashboardTitle: string;
    errorDashboardDesc: string;
    retry: string;
    stateNormal: string;
    stateLoading: string;
    stateEmpty: string;
    stateError: string;
    stateSwitcherTitle: string;
  };
  features: {
    students: {
      title: string;
      description: string;
      enrollStudent: string;
      studentDirectory: string;
      studentDetails: string;
      rollNumber: string;
      guardianPhone: string;
    };
    teachers: {
      title: string;
      description: string;
      addTeacher: string;
      designation: string;
      subjects: string;
      workload: string;
    };
    classes: {
      title: string;
      description: string;
      addClass: string;
      sections: string;
      roomNumber: string;
      classTeacher: string;
    };
    batches: {
      title: string;
      description: string;
      createBatch: string;
      capacity: string;
      schedule: string;
      leadInstructor: string;
    };
    academic: {
      title: string;
      description: string;
      academicYears: string;
      holidays: string;
      activeYearNotice: string;
      addAcademicYear: string;
    };
    attendance: {
      title: string;
      description: string;
      markAllPresent: string;
      submitAttendance: string;
      confirmSubmit: string;
      smsAlertNotice: string;
    };
    leaves: {
      title: string;
      description: string;
      applyLeave: string;
      pendingTab: string;
      historyTab: string;
      approve: string;
      reject: string;
    };
    exams: {
      title: string;
      description: string;
      createExam: string;
      enterMarks: string;
      publishResults: string;
      publishApprovalGate: string;
      draftOnlyNotice: string;
    };
    notes: {
      title: string;
      description: string;
      uploadHandout: string;
      downloadFile: string;
      fileSize: string;
    };
    documents: {
      title: string;
      description: string;
      uploadDocument: string;
      verifyDocument: string;
      restrictedDeleteNotice: string;
    };
    reports: {
      title: string;
      description: string;
      attendanceAnalytics: string;
      gradeDistribution: string;
      exportPdf: string;
      exportExcel: string;
    };
    settings: {
      title: string;
      description: string;
      institutionProfile: string;
      smsQuota: string;
      planEntitlements: string;
      saveChanges: string;
    };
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
      all: 'সব',
      clear: 'মুছুন',
      clearFilters: 'ফিল্টার রিসেট',
      selected: 'বাছাইকৃত',
      rowsPerPage: 'প্রতি পৃষ্ঠায়',
      density: 'ঘনত্ব',
      densityNormal: 'স্বাভাবিক',
      densityCompact: 'ঘন',
      selectDate: 'তারিখ নির্বাচন',
      startDate: 'শুরুর তারিখ',
      endDate: 'শেষের তারিখ',
      today: 'আজ',
      yesterday: 'গতকাল',
    },
    navigation: {
      dashboard: 'ড্যাশবোর্ড',
      academic: 'একাডেমিক কাঠামো',
      students: 'শিক্ষার্থী ব্যবস্থাপনা',
      teachers: 'শিক্ষক ও স্টাফ',
      attendance: 'উপস্থিতি',
      timetable: 'শ্রেণি রুটিন',
      feedback: 'প্রতিক্রিয়া ও পর্যবেক্ষণ',
      exams: 'পরীক্ষা ও ফলাফল',
      leave: 'ছুটির আবেদন',
      notes: 'ক্লাস নোট ও ডকুমেন্টস',
      documents: 'নথিপত্র ও সার্টিফিকেট',
      reports: 'রিপোর্ট ও বিশ্লেষণ',
      batches: 'কোচিং ব্যাচ',
      classes: 'শ্রেণি ও শাখা',
      subjects: 'বিষয় তালিকা',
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
      unauthorized: 'অননুমোদিত প্রবেশাধিকার',
      unauthorizedDesc: 'আপনার বর্তমান রোলের জন্য এই রুটটি অনুমোদিত নয়।',
      switchRole: 'রোল পরিবর্তন করুন',
      currentRole: 'বর্তমান রোল',
      availableRoutes: 'অনুমোদিত রুটসমূহ',
      backToHome: 'হোমে ফিরুন',
      backToDashboard: 'ড্যাশবোর্ডে ফিরুন',
      routeNotAllowed: 'বর্তমান রোল বা প্রতিষ্ঠান কাঠামোর সাথে এই রুটটি সামঞ্জস্যপূর্ণ নয়।',
      roleBasedAccessNotice: 'সার্ভার-সাইড রোল ও পারমিশন ম্যাট্রিক্স (D04) দ্বারা সুরক্ষিত।',
    },
    routeShells: {
      dashboardTitle: 'ড্যাশবোর্ড ওভারভিউ',
      dashboardDesc: 'প্রতিষ্ঠানের সামগ্রিক সারসংক্ষেপ এবং দৈনিক কার্যক্রমের কেন্দ্রবিন্দু।',
      academicTitle: 'একাডেমিক কাঠামো',
      academicDesc: 'শিক্ষাবর্ষ, শ্রেণি, শাখা ও ছুটির ক্যালেন্ডার ব্যবস্থাপনা।',
      batchesTitle: 'কোচিং ব্যাচ ব্যবস্থাপনা',
      batchesDesc: 'কোচিং সেন্টারের ব্যাচ শিডিউল, আসন ও শিক্ষার্থী অন্তর্ভুক্তি।',
      classesTitle: 'শ্রেণি ও শাখা',
      classesDesc: 'বিদ্যালয়ের শ্রেণি তালিকা, রোল ও বিভাগীয় বিন্যাস।',
      subjectsTitle: 'বিষয় তালিকা',
      subjectsDesc: 'প্রতিষ্ঠানের বিষয় তৈরি, হালনাগাদ ও শিক্ষক বরাদ্দ ব্যবস্থাপনা।',
      studentsTitle: 'শিক্ষার্থী ব্যবস্থাপনা',
      studentsDesc: 'শিক্ষার্থী তালিকা, ভর্তি তথ্য, অভিভাবক ও প্রোফাইল ব্যবস্থাপনা।',
      teachersTitle: 'শিক্ষক ও স্টাফ তালিকা',
      teachersDesc: 'অনুমোদিত শিক্ষক, বিষয় শিক্ষক ও স্টাফ পরিচিতি নির্দেশিকা।',
      attendanceTitle: 'দৈনিক উপস্থিতি',
      attendanceDesc: 'শিক্ষার্থী ও শিক্ষক উপস্থিতি রেকর্ড এবং তাৎক্ষণিক অনুপস্থিতি পর্যবেক্ষণ।',
      examsTitle: 'পরীক্ষা ও ফলাফল',
      examsDesc: 'টার্ম পরীক্ষা, মূল্যায়ন, গ্রেডিং শিট ও ফলাফল প্রস্তুতকরণ।',
      leavesTitle: 'ছুটির আবেদন ও অনুমোদন',
      leavesDesc: 'শিক্ষার্থী ও শিক্ষকদের ছুটির আবেদন পর্যালোচনা ও অনুমোদন প্রক্রিয়া।',
      notesTitle: 'ক্লাস নোট ও স্টাডি মেটেরিয়াল',
      notesDesc: 'শ্রেণিভিত্তিক পাঠ্য উপকরণ ও ডিজিটাল নোট ভাণ্ডার।',
      documentsTitle: 'সংরক্ষিত নথিপত্র ও সার্টিফিকেট',
      documentsDesc: 'প্রত্যয়নপত্র, প্রশংসাপত্র ও গুরুত্বপূর্ণ প্রাতিষ্ঠানিক ফাইল আর্কাইভ।',
      reportsTitle: 'রিপোর্ট ও বিশ্লেষণ',
      reportsDesc: 'উপস্থিতি হার, পরীক্ষার ফলাফল ও প্রাতিষ্ঠানিক পরিসংখ্যান রিপোর্ট।',
      settingsTitle: 'প্রতিষ্ঠান সেটিংস',
      settingsDesc: 'প্রাতিষ্ঠানিক প্রোফাইল, একাডেমিক নিয়ম ও কনফিগারেশন সেটিংস।',
      unauthorizedTitle: 'অননুমোদিত প্রবেশাধিকার (৪০৩)',
      unauthorizedDesc: 'আপনার বর্তমান রোল বা প্রতিষ্ঠানের জন্য এই পৃষ্ঠাটি দেখার অনুমতি নেই।',
      pageNotFoundTitle: 'পৃষ্ঠাটি খুঁজে পাওয়া যায়নি (৪০৪)',
      pageNotFoundDesc: 'আপনি যে পৃষ্ঠাটি অনুসন্ধান করছেন তা স্থানান্তরিত হয়েছে অথবা সঠিক নয়।',
      shellVerifiedBadge: 'M6.4 রুট শেল যাচাইকৃত',
      capabilitiesTitle: 'এই সেকশনে আপনার রোলের অনুমোদিত ক্ষমতা',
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
      successTitle: 'সফলভাবে সম্পন্ন হয়েছে',
      successDescription: 'আপনার অনুরোধটি সফলভাবে প্রক্রিয়াকরণ করা হয়েছে।',
      confirmTitle: 'আপনি কি নিশ্চিত?',
      confirmDescription: 'এই পদক্ষেপটি অপরিবর্তনীয়। আপনি কি নিশ্চিত যে আপনি এটি চালিয়ে যেতে চান?',
      inlineErrorTitle: 'ত্রুটি',
    },
    auth: {
      loginTitle: 'লগইন করুন',
      loginSubtitle: 'আপনার প্রতিষ্ঠান ও অ্যাকাউন্টে প্রবেশ করতে মোবাইল নম্বর ও পিন দিন',
      phoneLabel: 'মোবাইল নম্বর',
      phonePlaceholder: '০১XXXXXXXXX',
      pinLabel: '৬ ডিজিটের পিন',
      pinPlaceholder: '••••••',
      showPin: 'পিন দেখুন',
      hidePin: 'পিন লুকান',
      rememberPhone: 'মোবাইল নম্বর মনে রাখুন',
      forgotPin: 'পিন ভুলে গেছেন?',
      loginButton: 'লগইন',
      noAccount: 'কোনো অ্যাকাউন্ট নেই?',
      registerNow: 'নিবন্ধন করুন',
      haveAccount: 'ইতিমধ্যে অ্যাকাউন্ট আছে?',
      loginNow: 'লগইন করুন',
      otpTitle: 'ওটিপি যাচাইকরণ',
      otpSubtitle: 'নিরাপত্তা নিশ্চিত করতে প্রেরিত ৬ ডিজিটের ওটিপি কোডটি লিখুন',
      otpSentTo: 'কোড পাঠানো হয়েছে',
      resendIn: 'সেকেন্ড পর পুনরায় পাঠানো যাবে',
      resendOtp: 'কোড পুনরায় পাঠান',
      resendSuccess: 'একই ওটিপি কোড আবার পাঠানো হয়েছে',
      otpAlreadySent:
        'আপনার কোড ইতিমধ্যে পাঠানো হয়েছে। এখনই প্রাপ্ত কোডটি দিয়ে যাচাই করুন। {seconds} সেকেন্ড পর আবার পাঠানো যাবে।',
      otpSameCodeResent: 'একই কোড আবার পাঠানো হয়েছে। আগের SMS-এর কোডটিও ব্যবহার করতে পারবেন।',
      otpAttemptsExhausted:
        'অনেকবার OTP অনুরোধ করা হয়েছে। অনুগ্রহ করে আগের SMS-এ পাওয়া OTP দিয়ে চেষ্টা করুন — মাঝে মাঝে মেসেজ পৌঁছাতে কয়েক মিনিট সময় লাগে। বর্তমান কোডের মেয়াদ শেষ হলে নতুন কোড চাওয়া যাবে।',
      otpLastResendUsed:
        'এই কোডের জন্য সর্বোচ্চ ৩ বার SMS পাঠানো হয়েছে। অনুগ্রহ করে আগের SMS-এ পাওয়া OTP ব্যবহার করুন — কোডের মেয়াদ শেষ না হওয়া পর্যন্ত এটি বৈধ।',
      otpSmsDelayNotice:
        'SMS পৌঁছাতে কয়েক মিনিট সময় লাগতে পারে। বারবার পাঠানোর দরকার নেই — একই OTP বৈধ থাকবে।',
      otpProviderAccepted:
        'SMS প্রোভাইডার অনুরোধ গ্রহণ করেছে। হ্যান্ডসেটে পৌঁছানো এখনো নিশ্চিত নয়; সাধারণত ৩০–৬০ সেকেন্ডের মধ্যে আসে।',
      otpDeliveryUnconfirmed:
        'এখনো ডেলিভারি নিশ্চিত হয়নি। SMS না এলে কাউন্টডাউন শেষে আবার পাঠাতে পারেন।',
      otpDeliveryConfirmed: 'SMS সফলভাবে পৌঁছেছে।',
      otpDispatchFailed: 'SMS প্রোভাইডার কোডটি পাঠাতে পারেনি। {seconds} সেকেন্ড পর আবার চেষ্টা করুন।',
      otpTooManyRequests:
        'অনেকবার অনুরোধ করা হয়েছে। অনুগ্রহ করে {seconds} সেকেন্ড অপেক্ষা করুন। আগে কোনো কোড পেয়ে থাকলে সেটি এখনই ব্যবহার করতে পারেন।',
      editPhone: 'নম্বর পরিবর্তন করুন',
      verifyButton: 'যাচাই ও প্রবেশ',
      registerTitle: 'নতুন অ্যাকাউন্ট আবেদন',
      registerSubtitle: 'আমার স্কুলে শিক্ষক, স্টাফ বা শিক্ষার্থী হিসেবে আবেদন করুন',
      fullNameBn: 'পূর্ণ নাম (বাংলায়)',
      fullNameEn: 'পূর্ণ নাম (ইংরেজিতে)',
      institutionLabel: 'প্রতিষ্ঠান নির্বাচন',
      selectInstitution: 'আপনার প্রতিষ্ঠান বেছে নিন',
      roleLabel: 'আবেদিত ভূমিকা',
      selectRole: 'ভূমিকা নির্বাচন করুন',
      confirmPinLabel: 'পিন নিশ্চিত করুন',
      confirmPinPlaceholder: '••••••',
      registerButton: 'আবেদন জমা দিন',
      pendingTitle: 'আবেদন পর্যালোচনার জন্য জমা হয়েছে',
      pendingSubtitle: 'আপনার রেজিস্ট্রেশন সফলভাবে জমা হয়েছে এবং অনুমোদনের অপেক্ষায় রয়েছে।',
      pendingNotice:
        'আপনার প্রতিষ্ঠানের প্রধান শিক্ষক বা কোচিং পরিচালক আপনার আবেদন যাচাই করে অনুমোদন করবেন। অনুমোদন সম্পন্ন হলে আপনি এসএমএস নোটিফিকেশন পাবেন।',
      refNumber: 'রেফারেন্স নম্বর',
      submissionDate: 'জমার তারিখ ও সময়',
      backToLogin: 'লগইন পেজে ফিরুন',
      contactSupport: 'সহায়তা কেন্দ্র',
      invalidPhone: 'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)',
      invalidPin: 'পিন অবশ্যই ৬ ডিজিটের সংখ্যা হতে হবে',
      pinMismatch: 'দুই ঘরের পিন নম্বর মেলেনি',
      invalidOtp: '৬ ডিজিটের সঠিক ওটিপি কোড দিন',
      otpExpired: 'ওটিপি কোডের মেয়াদ শেষ হয়েছে। পুনরায় কোড চান।',
      loginFailed: 'মোবাইল নম্বর অথবা পিন সঠিক নয়',
      secNote: 'আমরা কখনো আপনার পিন বা পাসওয়ার্ড কারো সাথে শেয়ার করতে বলি না।',
    },
    dashboard: {
      overviewTitle: 'ড্যাশবোর্ড সামগ্রিক চিত্র',
      overviewDesc: 'আজকের গুরুত্বপূর্ণ তথ্য, নোটিশ ও দ্রুত নেভিগেশন',
      attendanceRate: 'উপস্থিতি হার',
      viewAll: 'সবগুলো দেখুন',
      todayAttendance: 'আজকের উপস্থিতি',
      classBreakdown: 'শ্রেণিভিত্তিক উপস্থিতি বিশ্লেষণ',
      classBreakdownDesc: 'প্রতিটি শ্রেণির মোট শিক্ষার্থী ও উপস্থিতির হার',
      batchesToday: 'আজকের চলমান কোচিং ব্যাচ',
      batchesTodayDesc: 'সময়সূচি, ধারণক্ষমতা ও ব্যাচ উপস্থিতি',
      pendingApprovals: 'সিদ্ধান্ত ও অনুমোদন অপেক্ষমাণ',
      pendingApprovalsDesc: 'আপনার পর্যালোচনার অপেক্ষায় থাকা আবেদন ও নোটিশ',
      approve: 'অনুমোদন করুন',
      reject: 'বাতিল করুন',
      approved: 'অনুমোদিত',
      rejected: 'বাতিলকৃত',
      recentActivity: 'সাম্প্রতিক কার্যক্রম',
      recentActivityDesc: 'প্রতিষ্ঠানের সর্বশেষ হাজিরা, নোটিশ ও প্রশাসনিক কার্যক্রম',
      quickActions: 'দ্রুত কার্যক্রম',
      quickActionsDesc: 'নিয়মিত কাজের প্রধান শর্টকাট',
      mySchedule: 'আজকের পাঠদান রুটিন',
      myScheduleDesc: 'পিরিয়ডভিত্তিক ক্লাস, বিষয় ও শ্রেণিকক্ষ',
      studentRoutine: 'আজকের ক্লাস রুটিন',
      studentRoutineDesc: 'আমার শ্রেণির বিষয়, শিক্ষক ও সময়সূচি',
      latestResults: 'সাম্প্রতিক পরীক্ষার ফলাফল',
      latestResultsDesc: 'প্রকাশিত টার্ম পরীক্ষার নম্বর ও গ্রেড শিট',
      classNotes: 'ক্লাস নোট ও লেকচার শিট',
      classNotesDesc: 'শিক্ষকদের শেয়ারকৃত ডিজিটাল পাঠ্য সহায়িকা',
      download: 'ডাউনলোড',
      loadingDashboard: 'ড্যাশবোর্ড তথ্য লোড হচ্ছে...',
      emptyDashboardTitle: 'কোনো তথ্য নেই',
      emptyDashboardDesc: 'এই মুহূর্তে প্রদর্শনের জন্য কোনো ড্যাশবোর্ড তথ্য পাওয়া যায়নি।',
      errorDashboardTitle: 'ড্যাশবোর্ড তথ্য লোড করা যায়নি',
      errorDashboardDesc: 'সার্ভার থেকে তথ্য আনতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।',
      retry: 'পুনরায় চেষ্টা করুন',
      stateNormal: 'স্বাভাবিক ড্যাশবোর্ড',
      stateLoading: 'স্কেলিটন লোডিং',
      stateEmpty: 'খালি অবস্থা',
      stateError: 'ত্রুটি অবস্থা',
      stateSwitcherTitle: 'ড্যাশবোর্ড ইউআই অবস্থা পরীক্ষা (M6 Review Harness)',
    },
    features: {
      students: {
        title: 'শিক্ষার্থী ব্যবস্থাপনা',
        description: 'শিক্ষার্থী তালিকা, নতুন ভর্তি এবং বিস্তারিত তথ্য ও নথিপত্র',
        enrollStudent: 'নতুন শিক্ষার্থী ভর্তি',
        studentDirectory: 'শিক্ষার্থী তালিকা',
        studentDetails: 'শিক্ষার্থীর বিস্তারিত প্রোফাইল',
        rollNumber: 'রোল নম্বর',
        guardianPhone: 'অভিভাবকের মোবাইল নম্বর',
      },
      teachers: {
        title: 'শিক্ষক ও অনুষদ ব্যবস্থাপনা',
        description: 'শিক্ষকদের পদবি, দায়িত্বপ্রাপ্ত বিষয় ও ক্লাসের তালিকা',
        addTeacher: 'নতুন শিক্ষক যুক্ত করুন',
        designation: 'পদবি',
        subjects: 'দায়িত্বপ্রাপ্ত বিষয়সমূহ',
        workload: 'সাপ্তাহিক ক্লাসের চাপ',
      },
      classes: {
        title: 'শ্রেণি ও শাখা ব্যবস্থাপনা',
        description: 'বিদ্যালয়ের শ্রেণি, শাখা, কক্ষ নম্বর ও শ্রেণি শিক্ষক পরিচালনা',
        addClass: 'নতুন শ্রেণি যুক্ত করুন',
        sections: 'শাখা তালিকা',
        roomNumber: 'কক্ষ নম্বর',
        classTeacher: 'শ্রেণি শিক্ষক',
      },
      batches: {
        title: 'কোচিং ব্যাচ ব্যবস্থাপনা',
        description: 'কোচিং সেন্টারের বিষয়ভিত্তিক ব্যাচ, সময়সূচি ও আসন বণ্টন',
        createBatch: 'নতুন ব্যাচ তৈরি করুন',
        capacity: 'আসন ধারণক্ষমতা',
        schedule: 'সাপ্তাহিক রুটিন',
        leadInstructor: 'প্রধান প্রশিক্ষক',
      },
      academic: {
        title: 'শিক্ষাবর্ষ ও ছুটির ক্যালেন্ডার',
        description: 'সক্রিয় শিক্ষাবর্ষ নির্ধারণ (D29 নীতি) এবং সরকারি ও প্রাতিষ্ঠানিক ছুটির দিন',
        academicYears: 'শিক্ষাবর্ষ সমূহ',
        holidays: 'ছুটির তালিকা',
        activeYearNotice:
          'একক সক্রিয় শিক্ষাবর্ষ নীতি: একটি শিক্ষাবর্ষ সক্রিয় করলে অন্যান্য সকল বর্ষ নিষ্ক্রিয় হবে।',
        addAcademicYear: 'নতুন শিক্ষাবর্ষ যুক্ত করুন',
      },
      attendance: {
        title: 'দৈনিক উপস্থিতি খাতা',
        description: 'শ্রেণিভিত্তিক ডিজিটাল উপস্থিতি গ্রহণ ও স্বয়ংক্রিয় অভিভাবক সতর্কবার্তা',
        markAllPresent: 'সবাইকে উপস্থিত চিহ্নিত করুন',
        submitAttendance: 'উপস্থিতি নিশ্চিত করুন',
        confirmSubmit: 'উপস্থিতি সাবমিট নিশ্চিতকরণ',
        smsAlertNotice: 'অনুপস্থিত শিক্ষার্থীদের অভিভাবকদের মোবাইলে স্বয়ংক্রিয় এসএমএস অ্যালার্ট চলে যাবে।',
      },
      leaves: {
        title: 'ছুটির আবেদন ও অনুমোদন',
        description: 'শিক্ষক ও শিক্ষার্থীদের ছুটির আবেদন গ্রহণ ও প্রাতিষ্ঠানিক পর্যালোচনা',
        applyLeave: 'ছুটির জন্য আবেদন করুন',
        pendingTab: 'অপেক্ষমাণ আবেদন',
        historyTab: 'পূর্ববর্তী ছুটির ইতিহাস',
        approve: 'অনুমোদন দিন',
        reject: 'প্রত্যাখ্যান করুন',
      },
      exams: {
        title: 'পরীক্ষা ও ফলাফল প্রকাশনা',
        description: 'পরীক্ষার সময়সূচি তৈরি, নম্বর এন্ট্রি এবং ফলাফল প্রকাশ অনুমোদন (PERM-T009)',
        createExam: 'নতুন পরীক্ষা নির্ধারণ করুন',
        enterMarks: 'নম্বর এন্ট্রি ও ড্রাফট সংরক্ষণ',
        publishResults: 'ফলাফল প্রকাশ করুন',
        publishApprovalGate:
          'প্রধান শিক্ষক / কোচিং পরিচালকের অনুমোদন ব্যতীত ফলাফল সাধারণ শিক্ষার্থীদের নিকট প্রকাশ করা যাবে না।',
        draftOnlyNotice: 'শিক্ষকগণ শুধুমাত্র ড্রাফট হিসেবে নম্বর এন্ট্রি ও হালনাগাদ করতে পারেন।',
      },
      notes: {
        title: 'শ্রেণি নোট ও সহায়ক উপকরণ',
        description: 'শিক্ষকদের প্রণীত লেকচার শিট, হ্যান্ডআউট ও ডিজিটাল সহায়ক সামগ্রী',
        uploadHandout: 'নোট বা হ্যান্ডআউট আপলোড করুন',
        downloadFile: 'ফাইল ডাউনলোড করুন',
        fileSize: 'ফাইলের আকার',
      },
      documents: {
        title: 'সংরক্ষিত শিক্ষার্থী নথিপত্র',
        description: 'জন্মনিবন্ধন, প্রশংসাপত্র, টিসি ও জাতীয় পরিচয়পত্রের ডিজিটাল মহাফেজখানা',
        uploadDocument: 'নথি আপলোড করুন',
        verifyDocument: 'নথি যাচাই সম্পন্ন করুন',
        restrictedDeleteNotice:
          'নিরাপত্তা নীতিমালা (D04): শুধুমাত্র প্রতিষ্ঠান প্রধান স্থায়ীভাবে নথি মুছে ফেলতে পারেন।',
      },
      reports: {
        title: 'প্রাতিষ্ঠানিক প্রতিবেদন ও বিশ্লেষণ',
        description: 'উপস্থিতি প্রবণতা, ফলাফল বিশ্লেষণ ও প্রশাসনিক রিপোর্ট ডাউনলোড',
        attendanceAnalytics: 'মাসিক উপস্থিতি পরিসংখ্যান',
        gradeDistribution: 'গ্রেডভিত্তিক ফলাফল বণ্টন',
        exportPdf: 'পিডিএফ রিপোর্ট ডাউনলোড',
        exportExcel: 'এক্সেল রিপোর্ট ডাউনলোড',
      },
      settings: {
        title: 'প্রতিষ্ঠান সেটিংস ও সাবস্ক্রিপশন',
        description: 'প্রাতিষ্ঠানিক প্রোফাইল, এসএমএস গেটওয়ে কোটা এবং রিলিজ ওয়ান প্যাকেজ সুবিধা',
        institutionProfile: 'প্রাতিষ্ঠানিক প্রোফাইল তথ্য',
        smsQuota: 'এসএমএস গেটওয়ে ব্যালেন্স',
        planEntitlements: 'প্যাকেজ এনটাইটেলমেন্ট (বেসিক বনাম প্রিমিয়াম এআই)',
        saveChanges: 'পরিবর্তনসমূহ সংরক্ষণ করুন',
      },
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
      all: 'All',
      clear: 'Clear',
      clearFilters: 'Clear Filters',
      selected: 'Selected',
      rowsPerPage: 'Rows per page',
      density: 'Density',
      densityNormal: 'Normal',
      densityCompact: 'Compact',
      selectDate: 'Select Date',
      startDate: 'Start Date',
      endDate: 'End Date',
      today: 'Today',
      yesterday: 'Yesterday',
    },
    navigation: {
      dashboard: 'Dashboard',
      academic: 'Academic Structure',
      students: 'Student Management',
      teachers: 'Teachers & Staff',
      attendance: 'Attendance',
      timetable: 'Timetable',
      feedback: 'Feedback & Observations',
      exams: 'Exams & Results',
      leave: 'Leave Requests',
      notes: 'Notes & Documents',
      documents: 'Documents & Certificates',
      reports: 'Reports & Analytics',
      batches: 'Coaching Batches',
      classes: 'Classes & Sections',
      subjects: 'Subjects',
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
      unauthorized: 'Access Denied',
      unauthorizedDesc: 'This route is not permitted for your current role.',
      switchRole: 'Switch Role',
      currentRole: 'Current Role',
      availableRoutes: 'Allowed Routes',
      backToHome: 'Back to Home',
      backToDashboard: 'Back to Dashboard',
      routeNotAllowed:
        'This route is not permitted for your current role or institution structure.',
      roleBasedAccessNotice: 'Protected by server-side Role & Permission Matrix (D04).',
    },
    routeShells: {
      dashboardTitle: 'Dashboard Overview',
      dashboardDesc:
        'Central hub for institutional summaries, announcements, and daily operations.',
      academicTitle: 'Academic Structure',
      academicDesc: 'Manage academic years, classes, sections, and the holiday calendar.',
      batchesTitle: 'Coaching Batches',
      batchesDesc: 'Manage coaching center batches, schedules, seat caps, and enrollments.',
      classesTitle: 'Classes & Sections',
      classesDesc: 'School class rosters, section divisions, and student class allocations.',
      subjectsTitle: 'Subject Catalogue',
      subjectsDesc: 'Create and maintain institution subjects and assign them to teachers.',
      studentsTitle: 'Student Management',
      studentsDesc: 'Student directory, admissions, guardian linkages, and student profiles.',
      teachersTitle: 'Teachers & Staff',
      teachersDesc: 'Institutional faculty and administrative staff directory.',
      attendanceTitle: 'Attendance Management',
      attendanceDesc: 'Daily attendance marking, summary tracking, and real-time absence alerts.',
      examsTitle: 'Exams & Results',
      examsDesc: 'Term examinations, assessments, grading sheets, and report card generation.',
      leavesTitle: 'Leave Management',
      leavesDesc: 'Review, approve, or reject student and faculty leave applications.',
      notesTitle: 'Class Notes & Materials',
      notesDesc: 'Subject lecture handouts, syllabus guides, and digital study materials.',
      documentsTitle: 'Protected Documents',
      documentsDesc: 'Official certificates, testimonials, and institutional archives.',
      reportsTitle: 'Reports & Analytics',
      reportsDesc: 'Institutional attendance trends, exam performance summaries, and analytics.',
      settingsTitle: 'Institution Settings',
      settingsDesc: 'Institutional profile, operational rules, and system configuration.',
      unauthorizedTitle: 'Access Denied (403)',
      unauthorizedDesc:
        'Your current role or institution type is not authorized to access this page.',
      pageNotFoundTitle: 'Page Not Found (404)',
      pageNotFoundDesc: 'The page you are looking for does not exist or has been moved.',
      shellVerifiedBadge: 'M6.4 Route Shell Verified',
      capabilitiesTitle: 'Authorized Capabilities for Your Role in This Section',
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
      successTitle: 'Action Completed',
      successDescription: 'Your request has been successfully processed.',
      confirmTitle: 'Are you sure?',
      confirmDescription: 'This action cannot be undone. Are you sure you want to proceed?',
      inlineErrorTitle: 'Error',
    },
    auth: {
      loginTitle: 'Sign In to Amar School',
      loginSubtitle: 'Enter your mobile number and 6-digit PIN to access your account',
      phoneLabel: 'Mobile Number',
      phonePlaceholder: '01XXXXXXXXX',
      pinLabel: '6-Digit PIN',
      pinPlaceholder: '••••••',
      showPin: 'Show PIN',
      hidePin: 'Hide PIN',
      rememberPhone: 'Remember mobile number',
      forgotPin: 'Forgot PIN?',
      loginButton: 'Sign In',
      noAccount: "Don't have an account?",
      registerNow: 'Apply for Registration',
      haveAccount: 'Already have an account?',
      loginNow: 'Sign in here',
      otpTitle: 'OTP Verification',
      otpSubtitle: 'Enter the 6-digit security verification code sent to your phone',
      otpSentTo: 'Code sent to',
      resendIn: 'seconds to resend code',
      resendOtp: 'Resend Code',
      resendSuccess: 'The same OTP code has been resent',
      otpAlreadySent:
        'A code has already been sent to your number. You can use it now. Resend available in {seconds}s.',
      otpSameCodeResent:
        'The same code has been resent. You can also use the code from the earlier SMS.',
      otpAttemptsExhausted:
        'Too many OTP attempts. Please use the OTP from the previous SMS — sometimes the message takes a few minutes to arrive. You can request a new code after the current code expires.',
      otpLastResendUsed:
        'The maximum of 3 SMS messages has been sent for this code. Please use the OTP from the previous SMS — it remains valid until expiry.',
      otpSmsDelayNotice:
        'SMS can take a few minutes to arrive. Please don’t resend repeatedly — the same OTP remains valid.',
      otpProviderAccepted:
        'The SMS provider accepted the request. Handset delivery is not confirmed yet; it usually arrives within 30–60 seconds.',
      otpDeliveryUnconfirmed:
        'Delivery is not confirmed yet. If the SMS has not arrived, you can resend when the countdown ends.',
      otpDeliveryConfirmed: 'SMS delivered successfully.',
      otpDispatchFailed:
        'The SMS provider could not send the code. Please try again in {seconds} seconds.',
      otpTooManyRequests:
        'Too many requests. Please wait {seconds} seconds. If you already received a code, you can still use it.',
      editPhone: 'Change phone number',
      verifyButton: 'Verify & Continue',
      registerTitle: 'Account Registration Request',
      registerSubtitle: 'Apply for a teacher, staff, or student account at your institution',
      fullNameBn: 'Full Name (Bangla)',
      fullNameEn: 'Full Name (English)',
      institutionLabel: 'Select Institution',
      selectInstitution: 'Choose your school or coaching center',
      roleLabel: 'Requested Role',
      selectRole: 'Select your role',
      confirmPinLabel: 'Confirm 6-Digit PIN',
      confirmPinPlaceholder: '••••••',
      registerButton: 'Submit Application',
      pendingTitle: 'Registration Awaiting Approval',
      pendingSubtitle:
        'Your application has been received and is awaiting administrator verification.',
      pendingNotice:
        'Your institution Head Teacher or Coaching Director will verify and approve your account. You will receive an SMS notification upon approval.',
      refNumber: 'Reference Number',
      submissionDate: 'Submission Date & Time',
      backToLogin: 'Return to Sign In',
      contactSupport: 'Contact Support',
      invalidPhone: 'Enter a valid 11-digit Bangladeshi mobile number (e.g. 017XXXXXXXX)',
      invalidPin: 'PIN must be exactly 6 digits',
      pinMismatch: 'PINs do not match',
      invalidOtp: 'Enter a valid 6-digit OTP code',
      otpExpired: 'OTP code has expired. Please request a new code.',
      loginFailed: 'Incorrect mobile number or PIN',
      secNote: 'Never share your PIN with anyone. Amar School will never ask for your PIN.',
    },
    dashboard: {
      overviewTitle: 'Dashboard Overview',
      overviewDesc: 'Key operational metrics, notices, and quick actions for today',
      attendanceRate: 'Attendance Rate',
      viewAll: 'View All',
      todayAttendance: "Today's Attendance",
      classBreakdown: 'Class-by-Class Attendance',
      classBreakdownDesc: 'Total students and attendance rates per class',
      batchesToday: "Today's Active Coaching Batches",
      batchesTodayDesc: 'Schedule, capacity, and session attendance',
      pendingApprovals: 'Pending Approvals & Decisions',
      pendingApprovalsDesc: 'Applications awaiting your review',
      approve: 'Approve',
      reject: 'Reject',
      approved: 'Approved',
      rejected: 'Rejected',
      recentActivity: 'Recent Activities',
      recentActivityDesc: 'Recent attendance, notices, and operations',
      quickActions: 'Quick Actions',
      quickActionsDesc: 'Shortcuts to frequent daily workflows',
      mySchedule: "Today's Teaching Schedule",
      myScheduleDesc: 'Period breakdown, subjects, and room allocations',
      studentRoutine: "Today's Class Routine",
      studentRoutineDesc: 'My class subjects, teachers, and timings',
      latestResults: 'Recent Exam Results',
      latestResultsDesc: 'Published term marks and grade sheets',
      classNotes: 'Class Handouts & Notes',
      classNotesDesc: 'Study aids and handouts shared by teachers',
      download: 'Download',
      loadingDashboard: 'Loading dashboard metrics...',
      emptyDashboardTitle: 'No Data Available',
      emptyDashboardDesc: 'There are currently no dashboard items to display.',
      errorDashboardTitle: 'Failed to Load Dashboard',
      errorDashboardDesc: 'Could not fetch dashboard metrics. Please retry.',
      retry: 'Try Again',
      stateNormal: 'Populated',
      stateLoading: 'Skeleton Loading',
      stateEmpty: 'Empty State',
      stateError: 'Error State',
      stateSwitcherTitle: 'Dashboard UI State Simulator (M6 Harness)',
    },
    features: {
      students: {
        title: 'Student Management',
        description: 'Student directory, admissions, detailed profiles and archival records',
        enrollStudent: 'Enroll New Student',
        studentDirectory: 'Student Directory',
        studentDetails: 'Student Detailed Profile',
        rollNumber: 'Roll Number',
        guardianPhone: 'Guardian Phone Number',
      },
      teachers: {
        title: 'Faculty & Teachers',
        description: 'Teacher designations, assigned subjects, and teaching workload',
        addTeacher: 'Add New Teacher',
        designation: 'Designation',
        subjects: 'Assigned Subjects',
        workload: 'Weekly Class Load',
      },
      classes: {
        title: 'Classes & Sections',
        description: 'School grades, sections, room numbers and assigned class teachers',
        addClass: 'Add New Class',
        sections: 'Sections List',
        roomNumber: 'Room Number',
        classTeacher: 'Class Teacher',
      },
      batches: {
        title: 'Coaching Batches',
        description: 'Coaching center subject batches, schedules, and seat capacity',
        createBatch: 'Create New Batch',
        capacity: 'Seat Capacity',
        schedule: 'Weekly Schedule',
        leadInstructor: 'Lead Instructor',
      },
      academic: {
        title: 'Academic Calendar & Holidays',
        description: 'Active academic year policy (D29) and national/institutional holidays',
        academicYears: 'Academic Years',
        holidays: 'Holiday Calendar',
        activeYearNotice:
          'Single Active Year Policy: Activating an academic year deactivates all others automatically.',
        addAcademicYear: 'Add Academic Year',
      },
      attendance: {
        title: 'Daily Attendance Roster',
        description: 'Class-based digital attendance recording with automated guardian SMS alerts',
        markAllPresent: 'Mark All Present',
        submitAttendance: 'Submit Attendance',
        confirmSubmit: 'Confirm Attendance Submission',
        smsAlertNotice: 'Automated SMS alerts will be dispatched to guardians of absent students.',
      },
      leaves: {
        title: 'Leave Applications & Approvals',
        description: 'Teacher and student leave requests with institutional review workflows',
        applyLeave: 'Apply for Leave',
        pendingTab: 'Pending Applications',
        historyTab: 'Leave History & Archive',
        approve: 'Approve',
        reject: 'Reject',
      },
      exams: {
        title: 'Examinations & Result Publishing',
        description:
          'Exam scheduling, marks drafting, and Head Teacher publication approval gate (PERM-T009)',
        createExam: 'Schedule New Exam',
        enterMarks: 'Enter Marks (Draft)',
        publishResults: 'Publish Results',
        publishApprovalGate:
          'Results cannot be published to students without explicit Head Teacher or Coaching Director approval.',
        draftOnlyNotice: 'Teachers enter and update marks as draft only.',
      },
      notes: {
        title: 'Class Handouts & Study Materials',
        description: 'Teacher-uploaded lecture notes, handouts, and digital study aids',
        uploadHandout: 'Upload Note / Handout',
        downloadFile: 'Download File',
        fileSize: 'File Size',
      },
      documents: {
        title: 'Student Document Archive',
        description: 'Birth certificates, transfer certificates, transcripts, and NID repository',
        uploadDocument: 'Upload Document',
        verifyDocument: 'Verify Document',
        restrictedDeleteNotice:
          'Security Policy (D04): Only the Head Teacher can permanently delete archival documents.',
      },
      reports: {
        title: 'Institutional Reports & Analytics',
        description: 'Attendance trend analysis, grade distribution, and document export',
        attendanceAnalytics: 'Monthly Attendance Analytics',
        gradeDistribution: 'Grade Distribution Breakdown',
        exportPdf: 'Download PDF Report',
        exportExcel: 'Download Excel Report',
      },
      settings: {
        title: 'Settings & Plan Entitlements',
        description: 'Institution profile, SMS gateway balance, and Release One plan entitlements',
        institutionProfile: 'Institution Profile Information',
        smsQuota: 'SMS Gateway Balance',
        planEntitlements: 'Package Entitlements (Basic vs Premium AI)',
        saveChanges: 'Save Changes',
      },
    },
  },
};

export function getDictionary(locale: Locale = 'bn'): Dictionary {
  return dictionaries[locale] || dictionaries.bn;
}
