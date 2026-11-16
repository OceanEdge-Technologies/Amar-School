'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import {
  COLOR_TOKENS,
  ROLE_THEME_TOKENS,
  TYPOGRAPHY_TOKENS,
  SPACING_TOKENS,
  RADIUS_TOKENS,
  ELEVATION_TOKENS,
  BREAKPOINT_TOKENS,
  type UserRoleType,
} from '@/lib/tokens';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Palette,
  Type,
  Maximize2,
  Layers,
  Smartphone,
  ShieldCheck,
  CheckCircle,
} from 'lucide-react';

export function TokenShowcase() {
  const { locale, dict } = useI18n();
  const [activeTab, setActiveTab] = useState<
    'colors' | 'typography' | 'roles' | 'spacing' | 'elevation'
  >('roles');

  const roles = Object.keys(ROLE_THEME_TOKENS) as UserRoleType[];

  return (
    <div className="space-y-8" id="design-tokens">
      {/* Section Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {locale === 'bn'
                ? 'অমর স্কুল ডিজাইন টোকেন ও ভিজ্যুয়াল আইডেন্টিটি'
                : 'Amar School Design Tokens & Visual Identity'}
            </h2>
            <Badge variant="success">OCE-104</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {locale === 'bn'
              ? 'সকল ৬টি অনুমোদিত ভূমিকার জন্য সামঞ্জস্যপূর্ণ, এক্সেসিবল ও বাংলা-প্রথম ভিজ্যুয়াল ফাউন্ডেশন।'
              : 'Cohesive, accessible, Bangla-first visual foundation across all six approved Release One roles.'}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <Button
            size="sm"
            variant={activeTab === 'roles' ? 'primary' : 'ghost'}
            onClick={() => setActiveTab('roles')}
            className="text-xs"
          >
            <ShieldCheck className="mr-1 h-3.5 w-3.5" />
            {locale === 'bn' ? 'ভূমিকা ও থিম' : 'Roles & Themes'}
          </Button>
          <Button
            size="sm"
            variant={activeTab === 'colors' ? 'primary' : 'ghost'}
            onClick={() => setActiveTab('colors')}
            className="text-xs"
          >
            <Palette className="mr-1 h-3.5 w-3.5" />
            {locale === 'bn' ? 'কালার প্যালেট' : 'Color Palette'}
          </Button>
          <Button
            size="sm"
            variant={activeTab === 'typography' ? 'primary' : 'ghost'}
            onClick={() => setActiveTab('typography')}
            className="text-xs"
          >
            <Type className="mr-1 h-3.5 w-3.5" />
            {locale === 'bn' ? 'টাইপোগ্রাফি' : 'Typography'}
          </Button>
          <Button
            size="sm"
            variant={activeTab === 'spacing' ? 'primary' : 'ghost'}
            onClick={() => setActiveTab('spacing')}
            className="text-xs"
          >
            <Maximize2 className="mr-1 h-3.5 w-3.5" />
            {locale === 'bn' ? 'স্পেসিং ও টাচ' : 'Spacing & Touch'}
          </Button>
          <Button
            size="sm"
            variant={activeTab === 'elevation' ? 'primary' : 'ghost'}
            onClick={() => setActiveTab('elevation')}
            className="text-xs"
          >
            <Layers className="mr-1 h-3.5 w-3.5" />
            {locale === 'bn' ? 'এলিভেশন ও রেডিয়াস' : 'Elevation & Radii'}
          </Button>
        </div>
      </div>

      {/* Tab 1: Roles Visual Identity */}
      {activeTab === 'roles' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {roles.map((roleKey) => {
              const role = ROLE_THEME_TOKENS[roleKey];
              return (
                <div
                  key={roleKey}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                  style={{ borderTopColor: role.primary, borderTopWidth: '4px' }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span
                        className="rounded-full border px-2.5 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: role.bg,
                          borderColor: role.border,
                          color: role.text,
                        }}
                      >
                        {locale === 'bn' ? role.nameBn : role.name}
                      </span>
                      <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                        {roleKey}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {locale === 'bn' ? role.descriptionBn : role.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                    <span>
                      {role.institutionType === 'SCHOOL'
                        ? dict.institutions.SCHOOL
                        : role.institutionType === 'COACHING_CENTER'
                          ? dict.institutions.COACHING_CENTER
                          : `${dict.institutions.SCHOOL} ও ${dict.institutions.COACHING_CENTER}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ backgroundColor: role.primary }}
                      />
                      <span className="font-mono text-[11px]">{role.primary}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: Color Palette */}
      {activeTab === 'colors' && (
        <div className="space-y-6">
          {/* Brand Emerald Scale */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {locale === 'bn'
                  ? 'ব্র্যান্ড স্কেল (Emerald Scale - Primary)'
                  : 'Brand Emerald Scale (Primary)'}
              </CardTitle>
              <CardDescription>
                {locale === 'bn'
                  ? 'প্রাতিষ্ঠানিক বিশ্বাস, প্রবৃদ্ধি ও বাংলাদেশ প্রেক্ষাপটে শিক্ষার মূল রঙ।'
                  : 'Core brand palette signifying education, vitality, and trust.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-11">
                {Object.entries(COLOR_TOKENS.brand).map(([step, hex]) => (
                  <div
                    key={step}
                    className="space-y-1 rounded-lg border border-slate-200/60 p-2 text-center dark:border-slate-800"
                  >
                    <div
                      className="h-10 w-full rounded-md shadow-inner"
                      style={{ backgroundColor: hex }}
                    />
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {step}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">{hex}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Accent Teal Scale */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {locale === 'bn'
                  ? 'একসেন্ট স্কেল (Teal Scale - Coaching & Secondary)'
                  : 'Accent Teal Scale (Coaching)'}
              </CardTitle>
              <CardDescription>
                {locale === 'bn'
                  ? 'কোচিং সেন্টার, ব্যাচ হাইলাইট ও সেকেন্ডারি ফোকাস নির্দেশক।'
                  : 'Secondary accent for coaching centers and batch workflows.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-11">
                {Object.entries(COLOR_TOKENS.accent).map(([step, hex]) => (
                  <div
                    key={step}
                    className="space-y-1 rounded-lg border border-slate-200/60 p-2 text-center dark:border-slate-800"
                  >
                    <div
                      className="h-10 w-full rounded-md shadow-inner"
                      style={{ backgroundColor: hex }}
                    />
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {step}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">{hex}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Semantic Status Colors */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/20">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                <CheckCircle className="h-4 w-4 text-emerald-600" />
                <span>Success (সফল / উপস্থিত)</span>
              </div>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                দৈনিক উপস্থিতি, পাস, সক্রিয় শিক্ষাবর্ষ ও ভেরিফাইড চ্যালেঞ্জ।
              </p>
              <div className="pt-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                #059669 • Contrast 4.6:1
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/40 dark:bg-amber-950/20">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                <CheckCircle className="h-4 w-4 text-amber-600" />
                <span>Warning (সতর্কতা / দেরি)</span>
              </div>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                দেরিতে উপস্থিতি, অনুমোদনের অপেক্ষমাণ তালিকা ও মেয়াদ শেষ হতে চলা।
              </p>
              <div className="pt-1 font-mono text-[11px] text-amber-600 dark:text-amber-400">
                #d97706 • Contrast 4.7:1
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/60 p-4 dark:border-rose-900/40 dark:bg-rose-950/20">
              <div className="flex items-center gap-2 text-sm font-semibold text-rose-800 dark:text-rose-200">
                <CheckCircle className="h-4 w-4 text-rose-600" />
                <span>Danger (অনুপস্থিত / বাতিল)</span>
              </div>
              <p className="text-xs text-rose-700 dark:text-rose-300">
                অনুপস্থিতি, আবেদন বাতিল, বহিষ্কার ও ধ্বংসাত্মক একশন সতর্কীকরণ।
              </p>
              <div className="pt-1 font-mono text-[11px] text-rose-600 dark:text-rose-400">
                #e11d48 • Contrast 5.1:1
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-4 dark:border-sky-900/40 dark:bg-sky-950/20">
              <div className="flex items-center gap-2 text-sm font-semibold text-sky-800 dark:text-sky-200">
                <CheckCircle className="h-4 w-4 text-sky-600" />
                <span>Info (তথ্য / নোটিশ)</span>
              </div>
              <p className="text-xs text-sky-700 dark:text-sky-300">
                সাধারণ নোটিশ, শিক্ষাক্রম নির্দেশিকা ও ব্যাচ তথ্য বিবরণী।
              </p>
              <div className="pt-1 font-mono text-[11px] text-sky-600 dark:text-sky-400">
                #0284c7 • Contrast 4.8:1
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Typography */}
      {activeTab === 'typography' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {locale === 'bn'
                ? 'টাইপোগ্রাফি স্কেল ও বাংলা ফন্ট ফলব্যাক'
                : 'Typography Scale & Bangla Font Fallbacks'}
            </CardTitle>
            <CardDescription>
              {locale === 'bn'
                ? 'বাংলা যুক্তাক্ষর (ক্ষ, জ্ঞ, ঞ্চ, ষ্ণ) ও সংখ্যার স্পষ্ট রেন্ডারিং নিশ্চিত করা হয়েছে।'
                : 'Verified rendering of complex Bengali conjuncts, diacritics, and numerals.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {Object.entries(TYPOGRAPHY_TOKENS.fontSizes).map(([sizeKey, val]) => (
                <div
                  key={sizeKey}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-baseline"
                >
                  <div className="sm:w-1/4">
                    <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-xs text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      text-{sizeKey}
                    </span>
                    <span className="block text-xs text-slate-400 sm:ml-2 sm:inline">
                      {val.label}
                    </span>
                  </div>
                  <div
                    className="sm:w-3/4"
                    style={{ fontSize: val.fontSize, lineHeight: val.lineHeight }}
                  >
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      আমার স্কুল — ২০২৬ শিক্ষাবর্ষের শ্রেণি ও উপস্থিতি ব্যবস্থাপনা (Class 10 - Roll 01)
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                বাংলা ফন্ট স্ট্যাক (Font Family):
              </span>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {TYPOGRAPHY_TOKENS.fontFamilies.sans}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tab 4: Spacing & Touch Targets */}
      {activeTab === 'spacing' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {locale === 'bn'
                ? 'স্পেসিং স্কেল ও টাচ টার্গেট স্ট্যান্ডার্ড'
                : 'Spacing Scale & Touch Target Standards'}
            </CardTitle>
            <CardDescription>
              {locale === 'bn'
                ? '৪-পিক্সেল গ্রিড সিস্টেম এবং মোবাইলে সহজ ব্যবহারের জন্য ৪৪-পিক্সেল সর্বনিম্ন টাচ টার্গেট।'
                : 'Strict 4px grid system with mandatory 44px minimum touch targets for mobile accessibility.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Touch Target Validation */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-5 dark:border-slate-700 dark:bg-slate-800/40">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Smartphone className="h-5 w-5 text-emerald-600" />
                  <span>
                    {locale === 'bn'
                      ? 'মোবাইল টাচ টার্গেট গ্যারান্টি (Touch Target)'
                      : 'Mobile Touch Target Guarantee'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {SPACING_TOKENS.touchTarget.note}
                </p>
                <div className="flex items-center gap-4 pt-2">
                  <div className="touch-target flex items-center justify-center rounded-lg border-2 border-dashed border-emerald-500 bg-emerald-50 px-3 font-mono text-xs text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    44px × 44px
                  </div>
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {locale === 'bn'
                      ? 'সব বাটন ও ইনপুট এই ন্যূনতম উচ্চতা মেনে চলে।'
                      : 'Every interactive button and input adheres to this minimum target.'}
                  </span>
                </div>
              </div>

              {/* Breakpoints */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-5 dark:border-slate-700 dark:bg-slate-800/40">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {locale === 'bn' ? 'রেসপনসিভ ব্রেকপয়েন্ট' : 'Responsive Breakpoints'}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(BREAKPOINT_TOKENS).map(([bp, width]) => (
                    <div
                      key={bp}
                      className="flex justify-between rounded border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {bp}
                      </span>
                      <span className="font-mono text-slate-500">{width}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tab 5: Elevation & Radii */}
      {activeTab === 'elevation' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {locale === 'bn'
                ? 'বর্ডার রেডিয়াস ও শ্যাডো এলিভেশন'
                : 'Border Radii & Elevation Layers'}
            </CardTitle>
            <CardDescription>
              {locale === 'bn'
                ? 'পৃষ্ঠা থেকে মডাল পর্যন্ত সুস্পষ্ট স্তরায়ণ ও শ্যাডো ভারসাম্য।'
                : 'Structured visual hierarchy from flat surfaces to elevation layers.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-2 gap-4 text-center sm:grid-cols-5">
              {Object.entries(RADIUS_TOKENS).map(([radiusKey, val]) => (
                <div
                  key={radiusKey}
                  className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800"
                >
                  <div
                    className="flex h-12 w-full items-center justify-center bg-emerald-600 font-mono text-xs text-white"
                    style={{ borderRadius: val }}
                  >
                    {val}
                  </div>
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    rounded-{radiusKey}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-4">
              {Object.entries(ELEVATION_TOKENS).map(([elevKey, val]) => (
                <div
                  key={elevKey}
                  className="space-y-1 rounded-xl border border-slate-100 bg-white p-5 text-center dark:border-slate-800 dark:bg-slate-900"
                  style={{ boxShadow: val }}
                >
                  <div className="text-xs font-bold text-slate-800 uppercase dark:text-slate-100">
                    Shadow {elevKey}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {elevKey === 'sm'
                      ? 'Card / List Item'
                      : elevKey === 'md'
                        ? 'Card Hover / Dropdown'
                        : elevKey === 'lg'
                          ? 'Dialog / Popover'
                          : elevKey === 'xl'
                            ? 'Modal / Floating Banner'
                            : 'Flat'}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
