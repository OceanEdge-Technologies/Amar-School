'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useI18n } from '@/lib/i18n/context';
import { useOptionalSession } from '@/lib/session/session-context';
import {
  ArrowRight,
  BellRing,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Lock,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';

type PreviewRole = 'HEAD_TEACHER' | 'COACHING_DIRECTOR' | 'TEACHER' | 'STUDENT';

interface RolePreviewConfig {
  id: PreviewRole;
  labelBn: string;
  labelEn: string;
  institutionBn: string;
  institutionEn: string;
  badgeBn: string;
  badgeEn: string;
  metrics: Array<{
    titleBn: string;
    titleEn: string;
    valueBn: string;
    valueEn: string;
    hintBn: string;
    hintEn: string;
  }>;
  alertBn: string;
  alertEn: string;
}

const ROLE_PREVIEWS: RolePreviewConfig[] = [
  {
    id: 'HEAD_TEACHER',
    labelBn: 'প্রধান শিক্ষক',
    labelEn: 'Head Teacher',
    institutionBn: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
    institutionEn: 'Mirpur Ideal High School',
    badgeBn: 'বিদ্যালয় মোড',
    badgeEn: 'School Mode',
    metrics: [
      {
        titleBn: 'আজকের উপস্থিতি',
        titleEn: "Today's Attendance",
        valueBn: '৯৪.৮%',
        valueEn: '94.8%',
        hintBn: '১,১৮৫ / ১,২৫০ জন',
        hintEn: '1,185 / 1,250 present',
      },
      {
        titleBn: 'SMS পাঠানো হয়েছে',
        titleEn: 'SMS Dispatched',
        valueBn: '৬৫টি',
        valueEn: '65',
        hintBn: 'অনুপস্থিত অভিভাবক',
        hintEn: 'Absentee guardians',
      },
      {
        titleBn: 'অপেক্ষমাণ অনুমোদন',
        titleEn: 'Pending Approvals',
        valueBn: '৪টি',
        valueEn: '4',
        hintBn: 'ছুটি ও সদস্য আবেদন',
        hintEn: 'Leave & joins',
      },
    ],
    alertBn:
      'দশম শ্রেণি (শাখা ক)-এর হাজিরা সম্পন্ন — অনুপস্থিত শিক্ষার্থীদের অভিভাবকদের SMS পাঠানো হয়েছে।',
    alertEn: 'Class 10 (Section A) attendance submitted — automated SMS sent to absent guardians.',
  },
  {
    id: 'COACHING_DIRECTOR',
    labelBn: 'কোচিং পরিচালক',
    labelEn: 'Coaching Director',
    institutionBn: 'অগ্রণী সায়েন্স কোচিং',
    institutionEn: 'Agrani Science Coaching',
    badgeBn: 'কোচিং মোড',
    badgeEn: 'Coaching Mode',
    metrics: [
      {
        titleBn: 'সক্রিয় ব্যাচ',
        titleEn: 'Active Batches',
        valueBn: '১২টি',
        valueEn: '12',
        hintBn: 'SSC ও HSC বিজ্ঞান',
        hintEn: 'SSC & HSC Science',
      },
      {
        titleBn: 'ব্যাচ উপস্থিতি',
        titleEn: 'Batch Attendance',
        valueBn: '৯৬.২%',
        valueEn: '96.2%',
        hintBn: 'সকাল ও বিকাল শিফট',
        hintEn: 'Morning & evening',
      },
      {
        titleBn: 'মডেল টেস্ট',
        titleEn: 'Model Tests',
        valueBn: '৩টি',
        valueEn: '3',
        hintBn: 'প্রকাশের অপেক্ষায়',
        hintEn: 'Ready to publish',
      },
    ],
    alertBn:
      'HSC পদার্থবিজ্ঞান (ব্যাচ-০৩) আসন পূর্ণ হওয়ার পথে (৪৬/৫০) এবং আজকের লেকচার নোট আপলোড হয়েছে।',
    alertEn: 'HSC Physics (Batch-03) at 46/50 capacity and today’s lecture handout is live.',
  },
  {
    id: 'TEACHER',
    labelBn: 'শিক্ষক',
    labelEn: 'Teacher',
    institutionBn: 'দৈনিক পাঠদান প্যানেল',
    institutionEn: 'Daily Teaching Workspace',
    badgeBn: 'টিচার পোর্টাল',
    badgeEn: 'Teacher Portal',
    metrics: [
      {
        titleBn: 'আজকের ক্লাস',
        titleEn: "Today's Classes",
        valueBn: '৫টি',
        valueEn: '5',
        hintBn: 'পরবর্তী: গণিত (১০:৩০)',
        hintEn: 'Next: Math (10:30)',
      },
      {
        titleBn: 'হাজিরা সম্পন্ন',
        titleEn: 'Rosters Marked',
        valueBn: '৩ / ৫',
        valueEn: '3 / 5',
        hintBn: '১ ক্লিকে উপস্থিতি',
        hintEn: '1-click submission',
      },
      {
        titleBn: 'খসড়া নম্বর এন্ট্রি',
        titleEn: 'Draft Marks',
        valueBn: '৮৮%',
        valueEn: '88%',
        hintBn: 'অনুমোদনের জন্য প্রস্তুত',
        hintEn: 'Ready for review',
      },
    ],
    alertBn: 'রুটিন থেকে সরাসরি শ্রেণির হাজিরা নেওয়া এবং বাংলা এআই প্রশ্ন জেনারেটর ব্যবহারের সুবিধা।',
    alertEn: 'Take attendance directly from your daily timetable and draft quizzes with Bangla AI.',
  },
  {
    id: 'STUDENT',
    labelBn: 'শিক্ষার্থী',
    labelEn: 'Student',
    institutionBn: 'সাকিব হাসান • রোল ০১',
    institutionEn: 'Sakib Hasan • Roll 01',
    badgeBn: 'স্টুডেন্ট পোর্টাল',
    badgeEn: 'Student Portal',
    metrics: [
      {
        titleBn: 'মাসিক উপস্থিতি',
        titleEn: 'Monthly Attendance',
        valueBn: '৯৭%',
        valueEn: '97%',
        hintBn: 'নিয়মিত উপস্থিত',
        hintEn: 'Consistent record',
      },
      {
        titleBn: 'প্রকাশিত ফলাফল',
        titleEn: 'Published Results',
        valueBn: 'GPA 5.0',
        valueEn: 'GPA 5.0',
        hintBn: 'অর্ধ-বার্ষিক পরীক্ষা',
        hintEn: 'Mid-term exam',
      },
      {
        titleBn: 'ক্লাস নোটস',
        titleEn: 'Study Notes',
        valueBn: '১৮টি',
        valueEn: '18',
        hintBn: 'পিডিএফ ও হ্যান্ডআউট',
        hintEn: 'PDFs & handouts',
      },
    ],
    alertBn: 'দৈনিক ক্লাস রুটিন, শিক্ষকদের আপলোডকৃত হ্যান্ডআউট ও প্রকাশিত ফলাফল মুহূর্তেই দেখুন।',
    alertEn: 'Access daily class routines, teacher handouts, and published exam grades anytime.',
  },
];

export function LandingPage() {
  const { locale } = useI18n();
  const session = useOptionalSession();
  const isBn = locale === 'bn';
  const [selectedRole, setSelectedRole] = useState<PreviewRole>('HEAD_TEACHER');

  const isAuthenticated = Boolean(
    session?.isAuthenticated && session.sessionStatus === 'AUTHENTICATED',
  );

  const activePreview = ROLE_PREVIEWS.find((role) => role.id === selectedRole) ?? ROLE_PREVIEWS[0];

  const coreFeatures = [
    {
      icon: CalendarCheck,
      accent: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400',
      titleBn: 'ডিজিটাল হাজিরা ও অভিভাবক SMS',
      titleEn: 'Digital Attendance & Auto SMS',
      descBn:
        'শ্রেণি বা ব্যাচভিত্তিক দ্রুত উপস্থিতি গ্রহণ করুন। অনুপস্থিত শিক্ষার্থীদের অভিভাবকদের মোবাইলে স্বয়ংক্রিয়ভাবে বাংলা/ইংরেজি SMS পৌঁছে যাবে।',
      descEn:
        'Mark class or batch attendance in seconds. Guardians of absent students automatically receive instant SMS notifications.',
    },
    {
      icon: ClipboardCheck,
      accent: 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400',
      titleBn: 'পরীক্ষা, নম্বর এন্ট্রি ও অনুমোদিত ফলাফল',
      titleEn: 'Exams & Approval-Gated Results',
      descBn:
        'শিক্ষকরা খসড়া নম্বর এন্ট্রি করবেন এবং প্রধান শিক্ষক বা কোচিং পরিচালকের চূড়ান্ত অনুমোদনের পরই ফলাফল শিক্ষার্থীদের জন্য প্রকাশিত হবে।',
      descEn:
        'Teachers enter draft marks while Head Teachers or Coaching Directors control final publication approval before students see results.',
    },
    {
      icon: CalendarDays,
      accent: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400',
      titleBn: 'স্মার্ট ক্লাস রুটিন ও পিরিয়ড ম্যানেজমেন্ট',
      titleEn: 'Conflict-Free Timetable & Periods',
      descBn:
        'ক্লাস, বিষয়, কক্ষ নম্বর ও শিক্ষকের সময়সূচি অনুযায়ী গ্রিড-ভিত্তিক রুটিন তৈরি করুন এবং দ্বৈত বুকিং (কনফ্লিক্ট) এড়িয়ে চলুন।',
      descEn:
        'Build grid-based class and teacher routines with automatic busy-slot conflict detection and direct attendance links.',
    },
    {
      icon: Users,
      accent: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
      titleBn: '৬টি নির্ধারিত ভূমিকা ও টেন্যান্ট সুরক্ষা',
      titleEn: '6-Role RBAC & Tenant Isolation',
      descBn:
        'প্রতিষ্ঠান প্রধান, সহকারী প্রধান, শিক্ষক, স্টাফ ও শিক্ষার্থীর জন্য আলাদা অনুমতি কাঠামো এবং সম্পূর্ণ সার্ভার-সাইড ডেটা আইসোলেশন।',
      descEn:
        'Tailored permissions for Head Teachers, Directors, Assistant Heads, Teachers, Staff, and Students with strict tenant isolation.',
    },
    {
      icon: FileText,
      accent: 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-400',
      titleBn: 'ক্লাস নোটস ও সুরক্ষিত নথিপত্র আর্কাইভ',
      titleEn: 'Class Notes & Protected Documents',
      descBn:
        'লেকচার শিট শেয়ার করার পাশাপাশি শিক্ষার্থীর জন্মনিবন্ধন, টিসি ও প্রশংসাপত্র নিরাপদ আর্কাইভে সংরক্ষণ ও যাচাই করুন।',
      descEn:
        'Share subject handouts with students and verify birth certificates, transfer certificates, and transcripts in a protected archive.',
    },
    {
      icon: Sparkles,
      accent: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400',
      titleBn: 'বাংলা-প্রথম ইন্টারফেস ও এআই অ্যাসিস্ট্যান্ট',
      titleEn: 'Bangla-First UX & AI Assistant',
      descBn:
        'বাংলা ও ইংরেজির তাৎক্ষণিক ভাষা পরিবর্তন, বাংলা সংখ্যা-তারিখ ফরম্যাটিং এবং প্রিমিয়াম প্ল্যানে বাংলা প্রশ্ন ও নোটস সারাংশ তৈরি।',
      descEn:
        'Seamless Bangla/English switching, Bengali numerals and dates, plus AI-assisted Bangla quiz generation and note analysis.',
    },
  ];

  const onboardingSteps = [
    {
      step: isBn ? '০১' : '01',
      icon: Smartphone,
      titleBn: 'ভূমিকা নির্বাচন, তথ্য ও প্ল্যান',
      titleEn: 'Select Role, Info & Pricing Plan',
      descBn:
        'প্রথমে আপনার ভূমিকা বেছে নিন। প্রধান শিক্ষক বা কোচিং প্রধান হলে লোগো, প্রতিষ্ঠানের তথ্য ও প্রাইসিং প্ল্যান দিয়ে নিবন্ধন করে জয়েন কোড পাবেন।',
      descEn:
        'First choose your role. A Head Teacher or Coaching Head provides institution info and selects a pricing plan, registers via OTP, and receives a join code.',
    },
    {
      step: isBn ? '০২' : '02',
      icon: BookOpen,
      titleBn: 'জয়েন কোড দিয়ে ড্যাশবোর্ডে প্রবেশ',
      titleEn: 'Insert Join Code & Enter Dashboard',
      descBn:
        'স্কুলের শিক্ষক, স্টাফ ও শিক্ষার্থীরা (এবং কোচিং সেন্টারের শিক্ষার্থীরা) জয়েন কোড দিয়ে নিবন্ধন করেই সরাসরি ড্যাশবোর্ডে প্রবেশ করতে পারবেন।',
      descEn:
        'School teachers, staff, and students (or Coaching Center students) simply enter the join code, verify OTP, and go straight to the dashboard.',
    },
    {
      step: isBn ? '০৩' : '03',
      icon: BellRing,
      titleBn: 'দৈনিক হাজিরা, SMS ও ফলাফল পরিচালনা',
      titleEn: 'Run Daily Attendance, SMS & Results',
      descBn:
        'প্রতিদিনের হাজিরা, অভিভাবক SMS অ্যালার্ট, ছুটির অনুমোদন, পরীক্ষা ও রিপোর্ট এক ড্যাশবোর্ড থেকেই নিশ্চিন্তে পরিচালনা করুন।',
      descEn:
        'Manage daily attendance, guardian SMS alerts, leave requests, exams, and institutional analytics from one unified workspace.',
    },
  ];

  return (
    <div className="bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-emerald-50/80 via-white to-slate-50 pt-12 pb-16 sm:pt-16 sm:pb-24 dark:border-slate-800/80 dark:from-emerald-950/30 dark:via-slate-950 dark:to-slate-950">
        {/* Decorative background accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[56rem] -translate-x-1/2 rounded-full bg-gradient-to-tr from-emerald-200/40 via-teal-100/30 to-transparent blur-3xl dark:from-emerald-900/20 dark:via-teal-900/15"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Hero Left Content */}
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/90 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Sparkles
                  className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>
                  {isBn
                    ? 'বাংলাদেশের স্কুল ও কোচিং সেন্টারের আধুনিক প্ল্যাটফর্ম'
                    : 'Built for Bangladeshi Schools & Coaching Centers'}
                </span>
              </div>

              <h1 className="text-3xl leading-[1.18] font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl dark:text-white">
                {isBn ? (
                  <>
                    শিক্ষাপ্রতিষ্ঠান পরিচালনায়{' '}
                    <span className="text-emerald-700 dark:text-emerald-400">স্মার্ট ও বিশ্বস্ত</span>{' '}
                    ডিজিটাল সমাধান
                  </>
                ) : (
                  <>
                    Smarter Digital Operations for{' '}
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Schools & Coaching
                    </span>
                  </>
                )}
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
                {isBn
                  ? 'দৈনিক হাজিরা ও স্বয়ংক্রিয় অভিভাবক SMS অ্যালার্ট, শ্রেণি ও ব্যাচ রুটিন, পরীক্ষা-ফলাফল প্রকাশনা এবং সুরক্ষিত নথিপত্র ব্যবস্থাপনা — সবই এখন একসাথে বাংলা ও ইংরেজিতে।'
                  : 'Automate daily attendance with parent SMS alerts, manage class or coaching routines, publish approval-gated exam results, and secure student archives in Bangla & English.'}
              </p>

              {/* Hero CTAs */}
              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                {isAuthenticated ? (
                  <>
                    <Link
                      href="/dashboard"
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-base font-semibold text-white shadow-md shadow-emerald-700/20 transition-all hover:bg-emerald-800 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:outline-none"
                    >
                      <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
                      <span>{isBn ? 'ড্যাশবোর্ডে যান' : 'Go to Dashboard'}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/#features"
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <span>{isBn ? 'সুবিধাসমূহ দেখুন' : 'Explore Features'}</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/register"
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-base font-semibold text-white shadow-md shadow-emerald-700/20 transition-all hover:bg-emerald-800 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 focus-visible:outline-none"
                    >
                      <span>{isBn ? 'এখনই শুরু করুন' : 'Get Started Free'}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/login"
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <span>{isBn ? 'লগইন করুন' : 'Sign In'}</span>
                    </Link>
                  </>
                )}
              </div>

              {/* Trust Highlights */}
              <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                    {isBn ? '৬টি' : '6'}
                  </p>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {isBn ? 'রোল-ভিত্তিক পোর্টাল' : 'Role Portals'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                    OTP + PIN
                  </p>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {isBn ? 'যাচাইকৃত প্রবেশ' : 'Verified Access'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                    SMS
                  </p>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {isBn ? 'স্বয়ংক্রিয় অ্যালার্ট' : 'Instant Alerts'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                    EPS
                  </p>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {isBn ? 'পেমেন্ট সাপোর্ট' : 'Payment Ready'}
                  </p>
                </div>
              </div>
            </div>

            {/* Hero Right Interactive Dashboard Preview */}
            <div className="lg:col-span-6">
              <div className="relative rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl shadow-emerald-950/10 sm:p-6 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
                {/* Preview Window Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {isBn ? activePreview.institutionBn : activePreview.institutionEn}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isBn ? 'লাইভ ড্যাশবোর্ড প্রিভিউ' : 'Interactive Portal Preview'}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
                    {isBn ? activePreview.badgeBn : activePreview.badgeEn}
                  </span>
                </div>

                {/* Interactive Role Tabs */}
                <div
                  role="tablist"
                  aria-label={isBn ? 'ভূমিকা অনুযায়ী প্রিভিউ' : 'Preview by role'}
                  className="mt-4 flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80"
                >
                  {ROLE_PREVIEWS.map((role) => {
                    const isSelected = role.id === selectedRole;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setSelectedRole(role.id)}
                        className={`flex-1 rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap transition-all focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none ${
                          isSelected
                            ? 'bg-white text-emerald-800 shadow-xs dark:bg-slate-900 dark:text-emerald-300'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        {isBn ? role.labelBn : role.labelEn}
                      </button>
                    );
                  })}
                </div>

                {/* Preview KPI Cards */}
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {activePreview.metrics.map((metric) => (
                    <div
                      key={metric.titleEn}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {isBn ? metric.titleBn : metric.titleEn}
                      </p>
                      <p className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                        {isBn ? metric.valueBn : metric.valueEn}
                      </p>
                      <p className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                        {isBn ? metric.hintBn : metric.hintEn}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Live Alert Simulation Strip */}
                <div className="mt-4 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/40">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white">
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      {isBn ? 'তাৎক্ষণিক কার্যক্রম ও নোটিফিকেশন' : 'Real-Time Activity & SMS'}
                    </p>
                    <p className="text-xs leading-relaxed text-emerald-800 dark:text-emerald-300">
                      {isBn ? activePreview.alertBn : activePreview.alertEn}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* INSTITUTIONS MODE SECTION (SCHOOL vs COACHING) */}
      <section id="institutions" className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              {isBn ? 'দ্বৈত প্রাতিষ্ঠানিক কাঠামো' : 'Dual Institution Architecture'}
            </span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {isBn
                ? 'স্কুল এবং কোচিং সেন্টার — প্রতিটি প্রতিষ্ঠানের জন্য আলাদা কর্মপ্রবাহ'
                : 'Tailored Workflows for Both Schools & Coaching Centers'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
              {isBn
                ? 'প্রতিষ্ঠানের ধরন অনুযায়ী পুরো নেভিগেশন, পরিভাষা ও ড্যাশবোর্ড স্বয়ংক্রিয়ভাবে মানিয়ে নেয়।'
                : 'Navigation, terminology, and daily operations automatically adapt to match how your institution runs.'}
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* School Card */}
            <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md sm:p-8 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400">
                      <Building2 className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        {isBn ? 'বিদ্যালয় (School Mode)' : 'School Mode'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isBn
                          ? 'প্রাথমিক, মাধ্যমিক ও উচ্চ মাধ্যমিক বিদ্যালয়'
                          : 'Primary, Secondary & High Schools'}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    SCHOOL
                  </span>
                </div>

                <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                  {[
                    isBn
                      ? 'একক সক্রিয় শিক্ষাবর্ষ ও সরকারি ছুটির ক্যালেন্ডার'
                      : 'Single active academic year & holiday calendar',
                    isBn
                      ? 'শ্রেণি, শাখা, কক্ষ নম্বর ও শ্রেণি শিক্ষক নির্ধারণ'
                      : 'Classes, sections, room numbers & class teachers',
                    isBn
                      ? 'টার্ম পরীক্ষা ও প্রধান শিক্ষকের অনুমোদনভিত্তিক ফলাফল প্রকাশ'
                      : 'Term exams with Head Teacher result publication gate',
                    isBn
                      ? 'জন্মনিবন্ধন, টিসি ও প্রশংসাপত্রের সুরক্ষিত আর্কাইভ'
                      : 'Protected archive for birth certificates, TCs & transcripts',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 border-t border-slate-100 pt-5 dark:border-slate-800">
                <Link
                  href="/register?mode=create&institution_type=SCHOOL"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
                >
                  <span>{isBn ? 'স্কুল হিসেবে নিবন্ধন করুন' : 'Register a School'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </article>

            {/* Coaching Center Card */}
            <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md sm:p-8 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-400">
                      <GraduationCap className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        {isBn ? 'কোচিং সেন্টার (Coaching Mode)' : 'Coaching Center Mode'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isBn
                          ? 'একাডেমিক ও ভর্তি কোচিং সেন্টার'
                          : 'Academic & Admission Coaching Centers'}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                    COACHING
                  </span>
                </div>

                <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                  {[
                    isBn
                      ? 'বিষয়ভিত্তিক ব্যাচ তৈরি, আসন সংখ্যা ও প্রধান প্রশিক্ষক নির্ধারণ'
                      : 'Subject-wise batches, seat capacity & lead instructors',
                    isBn
                      ? 'ব্যাচ রুটিন ও শিফটভিত্তিক তাৎক্ষণিক হাজিরা ট্র্যাকিং'
                      : 'Batch weekly schedules & instant shift attendance tracking',
                    isBn
                      ? 'সাপ্তাহিক মডেল টেস্ট, নম্বর প্রকাশ ও অনুপস্থিতি SMS অ্যালার্ট'
                      : 'Weekly model tests, grade tracking & absence SMS alerts',
                    isBn
                      ? 'শিক্ষার্থীদের জন্য লেকচার শিট, ক্লাস নোটস ও বাংলা এআই কুইজ'
                      : 'Digital lecture handouts, class notes & Bangla AI quizzes',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 border-t border-slate-100 pt-5 dark:border-slate-800">
                <Link
                  href="/register?mode=create&institution_type=COACHING_CENTER"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
                >
                  <span>{isBn ? 'কোচিং সেন্টার নিবন্ধন করুন' : 'Register a Coaching Center'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* CORE FEATURES GRID */}
      <section
        id="features"
        className="border-y border-slate-200/80 bg-white py-16 sm:py-20 dark:border-slate-800/80 dark:bg-slate-900/40"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              {isBn ? 'সমন্বিত ডিজিটাল সুবিধাসমূহ' : 'Complete Feature Suite'}
            </span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {isBn
                ? 'দৈনন্দিন একাডেমিক ও প্রশাসনিক সব কাজ এক প্ল্যাটফর্মে'
                : 'Everything Needed for Daily Academic & Administrative Excellence'}
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {coreFeatures.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.titleEn}
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-6 transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-white hover:shadow-md dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-emerald-800 dark:hover:bg-slate-900"
                >
                  <div
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${feature.accent}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                    {isBn ? feature.titleBn : feature.titleEn}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {isBn ? feature.descBn : feature.descEn}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ONBOARDING STEPS */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              {isBn ? 'সহজ সূচনা প্রক্রিয়া' : 'Fast Onboarding'}
            </span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {isBn ? 'মাত্র ৩ ধাপে শুরু করুন ডিজিটাল যাত্রা' : 'Go Live in 3 Simple Steps'}
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {onboardingSteps.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="text-2xl font-black text-emerald-200 dark:text-emerald-900">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-bold text-slate-900 dark:text-white">
                    {isBn ? item.titleBn : item.titleEn}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {isBn ? item.descBn : item.descEn}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* PLANS & AI MATRIX */}
      <section
        id="plans"
        className="border-t border-slate-200/80 bg-white py-16 sm:py-20 dark:border-slate-800/80 dark:bg-slate-900/40"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              {isBn ? 'সাবস্ক্রিপশন ও এআই প্যাকেজ' : 'Plans & Capabilities'}
            </span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {isBn
                ? 'আপনার প্রতিষ্ঠানের প্রয়োজন অনুযায়ী প্যাকেজ বেছে নিন'
                : 'Flexible Plans Built for Every School & Coaching Center'}
            </h2>
          </div>

          <div className="mx-auto mt-12 grid max-w-5xl grid-cols-1 gap-6 md:grid-cols-2">
            {/* Basic Plan */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {isBn ? 'বেসিক প্রাতিষ্ঠানিক প্ল্যান' : 'Basic Institutional Plan'}
                  </h3>
                  <span className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {isBn ? 'কোর ফিচার' : 'Core Suite'}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {isBn
                    ? 'দৈনন্দিন বিদ্যালয় ও কোচিং পরিচালনার সকল প্রয়োজনীয় ডিজিটাল সুবিধা।'
                    : 'All essential digital tools for daily school and coaching operations.'}
                </p>

                <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                  {[
                    isBn
                      ? 'শিক্ষার্থী ও শিক্ষক ডিরেক্টরি ব্যবস্থাপনা'
                      : 'Student & Teacher Directory Management',
                    isBn
                      ? 'দৈনিক শ্রেণি ও ব্যাচভিত্তিক উপস্থিতি খাতা'
                      : 'Daily Class & Batch Attendance Tracking',
                    isBn ? 'অভিভাবকদের স্বয়ংক্রিয় SMS অ্যালার্ট' : 'Automated Guardian SMS Alerts',
                    isBn
                      ? 'পরীক্ষার নম্বর এন্ট্রি ও অনুমোদিত ফলাফল প্রকাশ'
                      : 'Marks Entry & Approval-Gated Result Publishing',
                    isBn
                      ? 'রুটিন, ছুটির আবেদন ও নথি আর্কাইভ'
                      : 'Timetable, Leave Approvals & Document Archive',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                <Link
                  href={isAuthenticated ? '/dashboard' : '/register'}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  <span>
                    {isAuthenticated
                      ? isBn
                        ? 'ড্যাশবোর্ডে যান'
                        : 'Go to Dashboard'
                      : isBn
                        ? 'বেসিক দিয়ে শুরু করুন'
                        : 'Start with Basic'}
                  </span>
                </Link>
              </div>
            </div>

            {/* Premium AI Plan */}
            <div className="relative flex flex-col justify-between rounded-2xl border-2 border-emerald-600 bg-gradient-to-b from-emerald-50/60 to-white p-6 shadow-lg shadow-emerald-900/5 sm:p-8 dark:border-emerald-500 dark:from-emerald-950/40 dark:to-slate-900">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                    <Sparkles
                      className="h-5 w-5 text-emerald-700 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <span>{isBn ? 'প্রিমিয়াম এআই প্ল্যান' : 'Premium AI Plan'}</span>
                  </h3>
                  <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                    {isBn ? 'জনপ্রিয়' : 'Recommended'}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {isBn
                    ? 'বেসিক প্ল্যানের সব সুবিধাসহ শিক্ষকদের জন্য বাংলা এআই অ্যাসিস্ট্যান্ট ও বিশ্লেষণ।'
                    : 'Everything in Basic plus Bangla AI teaching tools and automated insights.'}
                </p>

                <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-200">
                  {[
                    isBn
                      ? 'বেসিক প্রাতিষ্ঠানিক প্ল্যানের সকল সুবিধা অন্তর্ভুক্ত'
                      : 'All features included in Basic Institutional Plan',
                    isBn
                      ? 'স্বয়ংক্রিয় বাংলা কুইজ ও প্রশ্নপত্র জেনারেটর'
                      : 'Automated Bangla Quiz & Question Generator',
                    isBn
                      ? 'ক্লাস নোটস থেকে এআই সারাংশ ও মূল ধারণা বিশ্লেষণ'
                      : 'Study Notes AI Summary & Key Concept Extraction',
                    isBn
                      ? 'দৈনিক উপস্থিতি অসামঞ্জস্যতা সনাক্তকরণ (Anomaly)'
                      : 'Attendance Anomaly Detection Alerts',
                    isBn
                      ? 'স্বয়ংক্রিয় বাংলা রিপোর্ট সামারি জেনারেশন'
                      : 'Automated Bangla Report Summary Generation',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                <Link
                  href={isAuthenticated ? '/settings' : '/register'}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800"
                >
                  <span>
                    {isAuthenticated
                      ? isBn
                        ? 'প্ল্যান ম্যানেজ করুন'
                        : 'Manage Plan in Settings'
                      : isBn
                        ? 'এখনই শুরু করুন'
                        : 'Get Started Now'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* EPS PAYMENT GATEWAY SECTION (using Checkout-Page-Pay_with_EPS.png) */}
      <section
        id="payments"
        className="border-t border-slate-200/80 bg-slate-50 py-16 sm:py-20 dark:border-slate-800/80 dark:bg-slate-950"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10 lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-4 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isBn ? 'নিরাপদ ডিজিটাল পেমেন্ট গেটওয়ে' : 'Trusted Digital Payment Support'}
                </span>
              </div>

              <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                {isBn
                  ? 'EPS (Easy Payment System) এর মাধ্যমে সহজ ও নিরাপদ পেমেন্ট'
                  : 'Pay Seamlessly via EPS (Easy Payment System)'}
              </h2>

              <p className="text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                {isBn
                  ? 'বাংলাদেশের জনপ্রিয় সকল কার্ড, মোবাইল ব্যাংকিং এবং ইন্টারনেট ব্যাংকিং চ্যানেলের মাধ্যমে নিরাপদ লেনদেনের পূর্ণ সমর্থন।'
                  : 'Supports all major Bangladeshi debit/credit cards, mobile financial services (MFS), and bank apps through EPS verified checkout.'}
              </p>

              <div className="flex flex-wrap gap-2 pt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                {[
                  'VISA',
                  'Mastercard',
                  'American Express',
                  isBn ? 'বিকাশ (bKash)' : 'bKash',
                  isBn ? 'নগদ (Nagad)' : 'Nagad',
                  isBn ? 'রকেট (Rocket)' : 'Rocket',
                  'DBBL Nexus',
                  'Cellfin & Upay',
                ].map((channel) => (
                  <span
                    key={channel}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {channel}
                  </span>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="space-y-4 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/60 via-white to-teal-50/50 p-5 sm:p-6 dark:border-emerald-900/50 dark:from-slate-950 dark:via-slate-900 dark:to-emerald-950/30">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Lock
                      className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    {isBn ? 'চেকআউট পেমেন্ট গেটওয়ে' : 'Checkout Payment Gateway'}
                  </span>
                  <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    {isBn ? 'SSL এনক্রিপ্টেড' : 'SSL Secured'}
                  </span>
                </div>

                <div className="overflow-hidden rounded-xl bg-white p-2 shadow-xs">
                  <Image
                    src="/images/eps/checkout-pay-with-eps.png"
                    alt={
                      isBn
                        ? 'EPS পেমেন্ট গেটওয়ে: ভিসা, মাস্টারকার্ড, অ্যামেক্স, বিকাশ, নগদ, রকেট ও অন্যান্য'
                        : 'Pay with EPS: VISA, Mastercard, American Express, bKash, Nagad, Rocket and others'
                    }
                    width={4036}
                    height={696}
                    unoptimized
                    className="h-auto w-full object-contain"
                  />
                </div>

                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'টাকা (৳) ভিত্তিক তাৎক্ষণিক পেমেন্ট ভেরিফিকেশন ও ডিজিটাল রসিদ সুবিধা।'
                    : 'Instant BDT (৳) transaction verification with digital payment confirmation.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CTA BANNER */}
      <section className="pb-16 sm:pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700 px-6 py-12 text-center text-white shadow-xl sm:px-12 sm:py-16">
            <div className="relative mx-auto max-w-2xl space-y-5">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                {isBn
                  ? 'আজই আপনার স্কুল বা কোচিং সেন্টার ডিজিটালাইজ করুন'
                  : 'Ready to Modernize Your School or Coaching Center?'}
              </h2>
              <p className="text-sm leading-relaxed text-emerald-50 sm:text-base">
                {isBn
                  ? 'মোবাইল নম্বর ও ওটিপি যাচাইয়ের মাধ্যমে কয়েক মিনিটেই অ্যাকাউন্ট তৈরি করে আপনার প্রতিষ্ঠানের কার্যক্রম শুরু করুন।'
                  : 'Launch your institution workspace in minutes with secure OTP verification and role-based dashboards.'}
              </p>
              <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
                {isAuthenticated ? (
                  <Link
                    href="/dashboard"
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-base font-bold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-50"
                  >
                    <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
                    <span>{isBn ? 'ড্যাশবোর্ডে যান' : 'Go to Dashboard'}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/register"
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-base font-bold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-50"
                    >
                      <span>{isBn ? 'শুরু করুন' : 'Get Started'}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/login"
                      className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/40 bg-emerald-900/30 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-emerald-900/50"
                    >
                      {isBn ? 'লগইন করুন' : 'Sign In'}
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
