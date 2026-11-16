'use client';

import React from 'react';
import { useI18n } from '@/lib/i18n/context';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  SAMPLE_ACADEMIC_YEARS,
  SAMPLE_CLASSES_AND_BATCHES,
  SAMPLE_HOLIDAYS,
} from '@/fixtures/sample-academic';
import {
  School,
  Building2,
  Users,
  Calendar,
  CheckCircle2,
  BookOpen,
  ArrowRight,
} from 'lucide-react';
import { TokenShowcase } from '@/components/ui/token-showcase';
import { ComponentShowcase } from '@/components/ui/component-showcase';
import { ShellShowcase } from '@/components/layout/shell-showcase';
import { RoleNavigationShowcase } from '@/components/layout/role-navigation-showcase';
import { DashboardShowcase } from '@/components/dashboard/dashboard-showcase';
import { FeaturesShowcase } from '@/components/features/features-showcase';
import { DataDenseShowcase } from '@/components/patterns/data-dense-showcase';
import { AuthShowcase } from '@/components/auth/auth-showcase';

export default function HomePage() {
  const { dict } = useI18n();

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 lg:px-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-900 p-8 text-white shadow-lg sm:p-12">
        <div className="relative z-10 max-w-3xl space-y-4">
          <Badge
            variant="outline"
            className="border-emerald-300 bg-emerald-900/50 text-emerald-100"
          >
            Frontend Architecture — Milestone 6.1
          </Badge>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
            {dict.common.appName}
          </h1>
          <p className="text-lg leading-relaxed font-normal text-emerald-100 sm:text-xl">
            {dict.common.tagline}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button
              variant="primary"
              className="bg-white font-semibold text-emerald-900 shadow-md hover:bg-emerald-50"
            >
              <span>সিস্টেম ওভারভিউ</span>
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              className="border-emerald-300/40 text-white hover:bg-emerald-700/50"
            >
              ডকুমেন্টেশন দেখুন
            </Button>
          </div>
        </div>
      </section>

      {/* Institution Models Supported */}
      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            সমর্থিত প্রতিষ্ঠান ও ভূমিকা (Supported Institutions & Roles)
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            PRD v1.1 ও D04 অনুসারে বিদ্যালয় ও কোচিং সেন্টারের জন্য পৃথক ও সুনির্দিষ্ট ভূমিকা।
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* School Model */}
          <Card className="border-t-4 border-t-emerald-600">
            <CardHeader>
              <div className="flex items-center gap-2">
                <School className="h-6 w-6 text-emerald-600" />
                <CardTitle>{dict.institutions.SCHOOL} (Formal School)</CardTitle>
              </div>
              <CardDescription>
                প্রাথমিক, মাধ্যমিক ও উচ্চ মাধ্যমিক বিদ্যালয়ের প্রাতিষ্ঠানিক প্রশাসনিক কাঠামো।
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                প্রযোজ্য ভূমিকা (Applicable Roles)
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="default">{dict.roles.HEAD_TEACHER}</Badge>
                <Badge variant="default">{dict.roles.ASSISTANT_HEAD_TEACHER}</Badge>
                <Badge variant="default">{dict.roles.TEACHER}</Badge>
                <Badge variant="default">{dict.roles.AUTHORIZED_STAFF}</Badge>
                <Badge variant="default">{dict.roles.STUDENT}</Badge>
              </div>
            </CardContent>
          </Card>

          {/* Coaching Model */}
          <Card className="border-t-4 border-t-teal-600">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Building2 className="h-6 w-6 text-teal-600" />
                <CardTitle>{dict.institutions.COACHING_CENTER} (Solo Coaching Center)</CardTitle>
              </div>
              <CardDescription>
                একক পরিচালক দ্বারা পরিচালিত প্রাইভেট ও একাডেমিক কোচিং সেন্টার।
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                প্রযোজ্য ভূমিকা (Applicable Roles)
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="default">{dict.roles.COACHING_DIRECTOR}</Badge>
                <Badge variant="default">{dict.roles.TEACHER}</Badge>
                <Badge variant="default">{dict.roles.AUTHORIZED_STAFF}</Badge>
                <Badge variant="default">{dict.roles.STUDENT}</Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* M5 Domain Integration & Typed Contract Previews */}
      <section className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              একাডেমিক কাঠামো প্রিভিউ (Academic Structure M5.1 Contracts)
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              M5.1 ব্যাকএন্ড কন্ট্রাক্টের সাথে সামঞ্জস্যপূর্ণ টাইপড ও টেস্টেড ডেটা স্ট্রাকচার।
            </p>
          </div>
          <Badge variant="outline" className="self-start sm:self-auto">
            M6 Client-Side Typed Fixtures
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Academic Years */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-emerald-600" />
                <CardTitle className="text-base">শিক্ষাবর্ষ (Academic Years)</CardTitle>
              </div>
              <CardDescription>একটি প্রতিষ্ঠানে এক সময়ে কেবল একটি সক্রিয় বর্ষ</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {SAMPLE_ACADEMIC_YEARS.map((year) => (
                <div
                  key={year.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {year.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {year.start_date} হতে {year.end_date}
                    </p>
                  </div>
                  <Badge variant={year.is_active ? 'success' : 'default'}>
                    {year.is_active ? dict.status.active : dict.status.inactive}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Classes & Batches */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-teal-600" />
                <CardTitle className="text-base">শ্রেণি ও ব্যাচ (Classes & Batches)</CardTitle>
              </div>
              <CardDescription>স্কুলের জন্য শ্রেণি ও কোচিংয়ের জন্য ব্যাচ</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {SAMPLE_CLASSES_AND_BATCHES.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      ক্রম: {item.display_order} •{' '}
                      {item.structure_type === 'CLASS_GRADE' ? 'শ্রেণি' : 'কোচিং ব্যাচ'}
                    </p>
                  </div>
                  <Badge variant="outline">ভবিষ্যৎ সেকশন প্রস্তুত</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Holidays */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <CardTitle className="text-base">ছুটির দিনপঞ্জি (Institution Holidays)</CardTitle>
              </div>
              <CardDescription>প্রতিষ্ঠান-নির্দিষ্ট অনুমোদিত ছুটির তালিকা</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {SAMPLE_HOLIDAYS.map((holiday) => (
                <div
                  key={holiday.id}
                  className="space-y-1 rounded-lg border border-slate-100 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {holiday.title}
                  </p>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>তারিখ: {holiday.start_date}</span>
                    <Badge variant="default">ছুটি</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Login, OTP and Registration Approval Screens (OCE-99) */}
      <section>
        <AuthShowcase />
      </section>

      {/* Role-Based Navigation & Route Shells (OCE-100) */}
      <section>
        <RoleNavigationShowcase />
      </section>

      {/* Release One Feature Screens and Workflows (OCE-102) */}
      <section>
        <FeaturesShowcase />
      </section>

      {/* Role-Specific Dashboards and Overview Screens (OCE-101) */}
      <section>
        <DashboardShowcase />
      </section>

      {/* Data-Dense Interaction Patterns and UI State Components (OCE-107) */}
      <section>
        <DataDenseShowcase />
      </section>

      {/* Responsive Application Shell and Navigation Primitives (OCE-106) */}
      <section>
        <ShellShowcase />
      </section>

      {/* Accessible Core Component Library Showcase (OCE-105) */}
      <section>
        <ComponentShowcase />
      </section>

      {/* Design Tokens & Visual Identity Showcase (OCE-104) */}
      <section>
        <TokenShowcase />
      </section>

      {/* Architectural Principles & Guarantees */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
          <Users className="h-5 w-5 text-emerald-600" />
          স্থাপত্য ও প্ল্যাটফর্ম নীতিমালা (Core Architectural Principles)
        </h3>
        <div className="grid grid-cols-1 gap-4 text-sm text-slate-600 sm:grid-cols-2 lg:grid-cols-4 dark:text-slate-300">
          <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
            <h4 className="mb-1 font-semibold text-slate-800 dark:text-slate-100">
              ১. সার্ভার-সাইড অনুমোদন
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ব্রাউজারে কোনো সিকিউরিটি রুল বা টেন্যান্ট বাইপাস নেই। ব্যাকএন্ডেই প্রতিটি কল অথোরাইজড।
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
            <h4 className="mb-1 font-semibold text-slate-800 dark:text-slate-100">
              ২. বাংলা ভাষা প্রাধান্য
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              বাংলা ও ইংরেজি দ্বিভাষিক ইন্টারফেস, সহজে পাঠযোগ্য টাইপোগ্রাফি ও স্পষ্ট পরিভাষা।
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
            <h4 className="mb-1 font-semibold text-slate-800 dark:text-slate-100">
              ৩. এক্সেসিবিলিটি (WCAG 2.2 AA)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              কিবোর্ড নেভিগেশন, পর্যাপ্ত কনট্রাস্ট এবং রিডিউসড-মোশন সমর্থন সংহত।
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
            <h4 className="mb-1 font-semibold text-slate-800 dark:text-slate-100">
              ৪. শূন্য ক্লাউড নির্ভরতা
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              স্থানীয় ডেভেলপমেন্ট ও সিআই সম্পূর্ণ অফলাইন ও সেলফ-হোস্টেড সক্ষম।
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
