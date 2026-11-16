'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { UserRole } from '@/types/roles';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Users,
  GraduationCap,
  School,
  Building2,
  Calendar,
  Clock,
  Award,
  BookOpen,
  FileText,
  BarChart2,
  Settings,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';

import { StudentsWorkflow } from './students-workflow';
import { TeachersWorkflow } from './teachers-workflow';
import { ClassesWorkflow } from './classes-workflow';
import { BatchesWorkflow } from './batches-workflow';
import { AcademicWorkflow } from './academic-workflow';
import { AttendanceWorkflow } from './attendance-workflow';
import { LeavesWorkflow } from './leaves-workflow';
import { ExamsWorkflow } from './exams-workflow';
import { NotesWorkflow } from './notes-workflow';
import { DocumentsWorkflow } from './documents-workflow';
import { ReportsWorkflow } from './reports-workflow';
import { SettingsWorkflow } from './settings-workflow';

export type FeatureTabKey =
  | 'students'
  | 'teachers'
  | 'classes'
  | 'batches'
  | 'academic'
  | 'attendance'
  | 'leaves'
  | 'exams'
  | 'notes'
  | 'documents'
  | 'reports'
  | 'settings';

interface FeatureTabMeta {
  key: FeatureTabKey;
  labelBn: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  scopeNoteBn: string;
}

const FEATURE_TABS: FeatureTabMeta[] = [
  {
    key: 'students',
    labelBn: 'শিক্ষার্থী ডিরেক্টরি',
    labelEn: 'Students',
    icon: Users,
    scopeNoteBn: 'শিক্ষার্থী ভর্তি, তথ্যভুক্তি ও প্রোফাইল ব্যবস্থাপনা',
  },
  {
    key: 'teachers',
    labelBn: 'শিক্ষক ও স্টাফ',
    labelEn: 'Teachers & Staff',
    icon: GraduationCap,
    scopeNoteBn: 'অনুমোদিত শিক্ষক কাঠামো, পদবি ও বিষয় বণ্টন',
  },
  {
    key: 'classes',
    labelBn: 'শ্রেণি ও শাখা',
    labelEn: 'Classes & Sections',
    icon: School,
    scopeNoteBn: 'বিদ্যালয় মডেলের জন্য শ্রেণি, শাখা ও শ্রেণি শিক্ষক',
  },
  {
    key: 'batches',
    labelBn: 'কোচিং ব্যাচ',
    labelEn: 'Coaching Batches',
    icon: Building2,
    scopeNoteBn: 'কোচিং সেন্টারের ব্যাচ শিডিউল ও আসন সক্ষমতা ট্র্যাকিং',
  },
  {
    key: 'academic',
    labelBn: 'শিক্ষাবর্ষ ও ক্যালেন্ডার',
    labelEn: 'Academic & Calendar',
    icon: Calendar,
    scopeNoteBn: 'ADR D29 একক সক্রিয় শিক্ষাবর্ষ ও সরকারি ছুটির তালিকা',
  },
  {
    key: 'attendance',
    labelBn: 'দৈনিক উপস্থিতি',
    labelEn: 'Daily Attendance',
    icon: Clock,
    scopeNoteBn: '৪-মুখী উপস্থিতি ট্র্যাকিং ও অভিভাবক এসএমএস ইন্টিগ্রেশন',
  },
  {
    key: 'leaves',
    labelBn: 'ছুটি অনুমোদন',
    labelEn: 'Leave Approvals',
    icon: Calendar,
    scopeNoteBn: 'শিক্ষার্থী ও শিক্ষক ছুটির আবেদন এবং কর্তৃপক্ষের অনুমোদন',
  },
  {
    key: 'exams',
    labelBn: 'পরীক্ষা ও ফলাফল',
    labelEn: 'Exams & Results',
    icon: Award,
    scopeNoteBn: 'নম্বর প্রদান ও প্রধান শিক্ষকের গেটেড প্রকাশনা (PERM-T009)',
  },
  {
    key: 'notes',
    labelBn: 'পাঠ সহায়ক নোটস',
    labelEn: 'Class Notes',
    icon: BookOpen,
    scopeNoteBn: 'বিষয়ভিত্তিক লেকচার নোট ও হ্যান্ডআউট রিপোজিটরি',
  },
  {
    key: 'documents',
    labelBn: 'সংরক্ষিত নথি',
    labelEn: 'Restricted Docs',
    icon: FileText,
    scopeNoteBn: 'D04 কেরানি পরিধি: স্টাফ আপলোড ও প্রধান শিক্ষক কর্তৃক মোচন',
  },
  {
    key: 'reports',
    labelBn: 'অ্যাকাডেমিক রিপোর্টস',
    labelEn: 'Analytics & Reports',
    icon: BarChart2,
    scopeNoteBn: 'মাসিক উপস্থিতি ট্রেন্ড ও পরীক্ষার গ্রেড বিন্যাস রিপোর্ট',
  },
  {
    key: 'settings',
    labelBn: 'প্রতিষ্ঠান ও প্ল্যান',
    labelEn: 'Settings & Plan',
    icon: Settings,
    scopeNoteBn: 'প্রতিষ্ঠান প্রোফাইল ও Basic বনাম Premium AI সুবিধা',
  },
];

export function FeaturesShowcase() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole, switchRole } = useSession();

  const [activeTab, setActiveTab] = useState<FeatureTabKey>('attendance');

  const currentMeta = FEATURE_TABS.find((t) => t.key === activeTab) || FEATURE_TABS[0];

  return (
    <div className="space-y-6">
      {/* Showcase Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="primary" className="text-xs">
              M6.6 Release One
            </Badge>
            <span className="font-mono text-xs text-slate-500">OCE-102</span>
          </div>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
            {isBn
              ? 'রিলিজ ওয়ান ফিচার স্ক্রিন ও ওয়ার্কফ্লো প্রদর্শনী'
              : 'Release One Feature Screens & Interactive Workflows'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm dark:text-slate-400">
            {isBn
              ? 'D01–D11, D04 এবং DEC-04 অনুমোদিত ১২টি মূল মডিউলের সম্পূর্ণ ইন্টারেক্টিভ ক্লায়েন্ট-সাইড ওয়ার্কফ্লো।'
              : 'Full interactive fixture-driven workflows for all 12 core Release One modules.'}
          </p>
        </div>

        {/* Role Switcher Toolbar for Reviewing Workflow Adaptations */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs dark:border-slate-800 dark:bg-slate-800/60">
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            {isBn ? 'ভূমিকা পরীক্ষণ:' : 'Test Role:'}
          </span>
          <select
            value={currentRole}
            onChange={(e) => switchRole(e.target.value as UserRole)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-2xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            aria-label={isBn ? 'ভূমিকা পরিবর্তন করুন' : 'Switch role'}
          >
            <option value="HEAD_TEACHER">প্রধান শিক্ষক (Head Teacher)</option>
            <option value="ASSISTANT_HEAD_TEACHER">সহকারী প্রধান শিক্ষক (Asst Head Teacher)</option>
            <option value="TEACHER">সহকারী শিক্ষক (Teacher)</option>
            <option value="AUTHORIZED_STAFF">অনুমোদিত স্টাফ (Staff)</option>
            <option value="STUDENT">শিক্ষার্থী (Student)</option>
            <option value="COACHING_DIRECTOR">কোচিং পরিচালক (Coaching Director)</option>
          </select>
        </div>
      </div>

      {/* 12-Module Navigation Pills */}
      <div className="flex scrollbar-thin items-center gap-1.5 overflow-x-auto pb-2">
        {FEATURE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{isBn ? tab.labelBn : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* Active Workflow Scope Banner */}
      <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
        <span className="flex items-center gap-2 font-medium">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>{currentMeta.scopeNoteBn}</span>
        </span>
        <span className="font-mono text-[11px] text-slate-400">
          Fixture-driven • M7 API Boundary Ready
        </span>
      </div>

      {/* Active Feature Workflow Component */}
      <div className="pt-2">
        {activeTab === 'students' && <StudentsWorkflow />}
        {activeTab === 'teachers' && <TeachersWorkflow />}
        {activeTab === 'classes' && <ClassesWorkflow />}
        {activeTab === 'batches' && <BatchesWorkflow />}
        {activeTab === 'academic' && <AcademicWorkflow />}
        {activeTab === 'attendance' && <AttendanceWorkflow />}
        {activeTab === 'leaves' && <LeavesWorkflow />}
        {activeTab === 'exams' && <ExamsWorkflow />}
        {activeTab === 'notes' && <NotesWorkflow />}
        {activeTab === 'documents' && <DocumentsWorkflow />}
        {activeTab === 'reports' && <ReportsWorkflow />}
        {activeTab === 'settings' && <SettingsWorkflow />}
      </div>
    </div>
  );
}
