'use client';

import React, { useState } from 'react';
import { SAMPLE_INSTITUTION_PROFILE } from '@/fixtures/sample-features';
import { InstitutionProfile } from '@/types/features';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Building2,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  MessageSquare,
  Zap,
  Info,
} from 'lucide-react';

export function SettingsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [activeTab, setActiveTab] = useState<'PROFILE' | 'ENTITLEMENTS'>('PROFILE');
  const [profile, setProfile] = useState<InstitutionProfile>(SAMPLE_INSTITUTION_PROFILE);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const canEdit = ['HEAD_TEACHER', 'COACHING_DIRECTOR'].includes(currentRole);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setToastMessage(
      isBn
        ? 'প্রতিষ্ঠান প্রোফাইল সফলভাবে আপডেট করা হয়েছে।'
        : 'Institution profile updated successfully.',
    );
    setTimeout(() => setToastMessage(null), 5000);
  };

  const smsPercent = Math.round((profile.smsQuota.used / profile.smsQuota.total) * 100);

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab('PROFILE')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'PROFILE'
              ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>{isBn ? 'প্রতিষ্ঠান প্রোফাইল ও যোগাযোগ' : 'Institution Profile'}</span>
        </button>

        <button
          onClick={() => setActiveTab('ENTITLEMENTS')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'ENTITLEMENTS'
              ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>{isBn ? 'প্ল্যান ও এআই সুবিধা (D04)' : 'Plan & AI Entitlements'}</span>
        </button>
      </div>

      {activeTab === 'PROFILE' ? (
        <div className="space-y-6">
          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'প্রাতিষ্ঠানিক পরিচিতি ও তথ্যাবলি' : 'Institutional Information'}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'প্রতিষ্ঠানের নাম (বাংলায়)' : 'Institution Name (Bangla)'}
                    </label>
                    <Input
                      value={profile.nameBn}
                      aria-label={isBn ? 'প্রতিষ্ঠানের নাম (বাংলায়)' : 'Institution Name (Bangla)'}
                      onChange={(e) => setProfile((prev) => ({ ...prev, nameBn: e.target.value }))}
                      disabled={!canEdit}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'প্রতিষ্ঠানের নাম (ইংরেজিতে)' : 'Institution Name (English)'}
                    </label>
                    <Input
                      value={profile.nameEn}
                      aria-label={isBn ? 'প্রতিষ্ঠানের নাম (ইংরেজিতে)' : 'Institution Name (English)'}
                      onChange={(e) => setProfile((prev) => ({ ...prev, nameEn: e.target.value }))}
                      disabled={!canEdit}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'EIIN বা নিবন্ধন নম্বর' : 'EIIN / Reg No'}
                    </label>
                    <Input
                      value={profile.eiinOrRegNo}
                      aria-label={isBn ? 'EIIN বা নিবন্ধন নম্বর' : 'EIIN or Registration Number'}
                      onChange={(e) =>
                        setProfile((prev) => ({ ...prev, eiinOrRegNo: e.target.value }))
                      }
                      disabled={!canEdit}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'মোবাইল নম্বর' : 'Official Phone'}
                    </label>
                    <Input
                      value={profile.phone}
                      aria-label={isBn ? 'মোবাইল নম্বর' : 'Official Phone'}
                      onChange={(e) => setProfile((prev) => ({ ...prev, phone: e.target.value }))}
                      disabled={!canEdit}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {isBn ? 'ইমেইল ঠিকানা' : 'Official Email'}
                    </label>
                    <Input
                      value={profile.email}
                      aria-label={isBn ? 'ইমেইল ঠিকানা' : 'Official Email'}
                      onChange={(e) => setProfile((prev) => ({ ...prev, email: e.target.value }))}
                      disabled={!canEdit}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isBn ? 'প্রতিষ্ঠানের ঠিকানা' : 'Address'}
                  </label>
                  <Input
                    value={profile.addressBn}
                    aria-label={isBn ? 'প্রতিষ্ঠানের ঠিকানা' : 'Address'}
                    onChange={(e) => setProfile((prev) => ({ ...prev, addressBn: e.target.value }))}
                    disabled={!canEdit}
                  />
                </div>

                {canEdit && (
                  <div className="flex justify-end pt-2">
                    <Button type="submit" variant="primary">
                      {isBn ? 'প্রোফাইল সংরক্ষণ করুন' : 'Save Profile'}
                    </Button>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>

          {/* SMS Quota Usage */}
          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
                  <MessageSquare className="h-5 w-5 text-emerald-600" />
                  <span>{isBn ? 'স্বয়ংক্রিয় অভিভাবক এসএমএস কোটা' : 'Guardian SMS Gateway'}</span>
                </CardTitle>
                <Badge variant="primary" className="text-xs">
                  {isBn ? 'সক্রিয় গেটওয়ে' : 'Active Gateway'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  {isBn ? 'ব্যবহৃত এসএমএস সংখ্যা:' : 'SMS Used:'}
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {profile.smsQuota.used} / {profile.smsQuota.total} {isBn ? 'টি' : ''} (
                  {smsPercent}%)
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${smsPercent}%` }}
                />
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'অনুপস্থিতি ও জরুরি নোটিফিকেশনের জন্য স্বয়ংক্রিয় বাংলা এসএমএস পাঠানো হয়।'
                  : 'Automated SMS alerts sent to guardians for absent attendance.'}
              </p>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Plan Entitlement Matrix Card */}
          <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? 'রিলিজ ওয়ান প্ল্যান ও ফিচার সুবিধা' : 'Release One Plan & AI Matrix'}
                  </CardTitle>
                  <p className="text-xs text-slate-500">
                    {isBn
                      ? 'D04 সেকশন ৯ ও PRD Addendum v1.1 অনুসারে অনুমোদিত সুবিধা'
                      : 'Authorized features per D04 Section 9 & PRD Addendum v1.1'}
                  </p>
                </div>
                <Badge variant="success" className="flex items-center gap-1 text-xs font-bold">
                  <Zap className="h-3 w-3" />
                  <span>PREMIUM AI ACTIVE</span>
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-6 pt-4">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {/* Basic Plan */}
                <div className="space-y-3 rounded-xl border border-slate-200 p-5 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {isBn ? 'বেসিক প্রাতিষ্ঠানিক সুবিধা (Basic)' : 'Basic Institutional Plan'}
                    </h4>
                    <Badge variant="outline" className="text-xs">
                      {isBn ? 'অন্তর্ভুক্ত' : 'Included'}
                    </Badge>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'শিক্ষার্থী ও শিক্ষক ডিরেক্টরি ব্যবস্থাপনা'
                          : 'Student & Teacher Directory'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'দৈনিক শ্রেণিভিত্তিক উপস্থিতি ট্র্যাকিং'
                          : 'Daily Class Attendance Tracking'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'পরীক্ষার নম্বর প্রদান ও রেজাল্ট প্রকাশ'
                          : 'Marks Entry & Result Publishing'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'স্টাডি নোটস ও লেকচার হ্যান্ডআউট রিপোজিটরি'
                          : 'Class Notes & Handouts Repository'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn ? 'অভিভাবকদের স্বয়ংক্রিয় এসএমএস অ্যালার্ট' : 'Automated SMS Alerts'}
                      </span>
                    </li>
                  </ul>
                </div>

                {/* Premium AI Plan */}
                <div className="space-y-3 rounded-xl border-2 border-emerald-500 bg-emerald-50/20 p-5 dark:border-emerald-500 dark:bg-emerald-950/20">
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                      <Sparkles className="h-4 w-4 text-emerald-600" />
                      <span>
                        {isBn ? 'প্রিমিয়াম এআই সুবিধা (Premium AI)' : 'Premium AI Features'}
                      </span>
                    </h4>
                    <Badge variant="success" className="text-xs">
                      {isBn ? 'সক্রিয়' : 'Active'}
                    </Badge>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'দৈনিক উপস্থিতি অসামঞ্জস্যতা সনাক্তকরণ'
                          : 'Attendance Anomaly Detection'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'শিক্ষক মূল্যায়ন ও পর্যবেক্ষণ সহায়ক অন্তর্দৃষ্টি'
                          : 'Teacher Observation Narrative Generator'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'শিক্ষার্থীর ফলাফল অগ্রগতি পর্যালোচনা'
                          : 'Student Performance Progress Insights'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {isBn
                          ? 'স্বয়ংক্রিয় বাংলা রিপোর্ট সামারি জেনারেশন'
                          : 'Automated Bangla Report Summaries'}
                      </span>
                    </li>
                  </ul>
                </div>
              </div>

              {/* DEC-04 Boundary Clarification */}
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {isBn
                      ? 'মাইলস্টোন পরিসীমা ও পরিধি নীতি (DEC-04):'
                      : 'Milestone Boundary Policy (DEC-04):'}
                  </span>
                  <p className="mt-0.5">
                    {isBn
                      ? 'ফি কালেকশন, পেমেন্ট গেটওয়ে এবং বহিরাগত অভিভাবক সেলফ-সার্ভিস পোর্টাল রিলিজ ওয়ান থেকে সুনির্দিষ্টভাবে স্থগিত রয়েছে। প্রতিষ্ঠান প্রশাসন ও শিক্ষক মূল্যায়নের ওপর প্রাধান্য দেওয়া হয়েছে।'
                      : 'Fee collection, payment gateways, and external guardian self-service portals are strictly deferred from Release One.'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
