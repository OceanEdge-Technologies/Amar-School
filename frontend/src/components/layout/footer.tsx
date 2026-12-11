'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/context';
import { useOptionalSession } from '@/lib/session/session-context';
import { ShieldCheck } from 'lucide-react';

export function Footer() {
  const pathname = usePathname();
  const { dict, locale } = useI18n();
  const session = useOptionalSession();
  const isBn = locale === 'bn';

  // In App Router, AppShell and AuthLayout provide full-screen layouts on application routes
  if (pathname !== '/' && !pathname.startsWith('/showcase')) {
    return null;
  }

  const isAuthenticated = Boolean(
    session?.isAuthenticated && session.sessionStatus === 'AUTHENTICATED',
  );

  const epsAlt = isBn
    ? 'EPS (Easy Payment System) অনুমোদিত পেমেন্ট মাধ্যম: ভিসা, মাস্টারকার্ড, অ্যামেক্স, বিকাশ, নগদ, রকেট, উপায়, সেলফিন ও অন্যান্য'
    : 'Verified by EPS (Easy Payment System): VISA, Mastercard, American Express, DBBL Nexus, Cellfin, Rocket, bKash, tap, meghna pay, Nagad, mCash, Upay, and OK Wallet';

  return (
    <footer className="border-t border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Brand Summary */}
          <div className="space-y-3 md:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/ecd066d5-d2f2-46aa-bbaa-9f27a1eadb6b.jpeg"
                alt=""
                className="h-9 w-auto max-w-[116px] shrink-0 rounded-lg border border-slate-200 bg-white object-contain px-1.5 py-0.5 shadow-xs dark:border-slate-700"
              />
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {dict.common.appName}
              </span>
            </Link>
            <p className="max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {isBn
                ? 'বাংলাদেশের বিদ্যালয় ও একক কোচিং সেন্টারের জন্য নিরাপদ, বাংলা-প্রথম ডিজিটাল শিক্ষা ব্যবস্থাপনা প্ল্যাটফর্ম।'
                : 'A secure, Bangla-first digital education management platform purpose-built for Bangladeshi schools and solo coaching centers.'}
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isBn
                  ? 'টেন্যান্ট আইসোলেটেড ও রোল-ভিত্তিক নিরাপত্তা'
                  : 'Tenant-Isolated & RBAC Enforced'}
              </span>
            </div>
          </div>

          {/* Platform Links */}
          <div className="space-y-3 md:col-span-3 md:col-start-7">
            <h3 className="text-xs font-bold tracking-wider text-slate-900 uppercase dark:text-slate-100">
              {isBn ? 'প্ল্যাটফর্ম' : 'Platform'}
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  href="/#features"
                  className="transition-colors hover:text-emerald-700 dark:hover:text-emerald-400"
                >
                  {isBn ? 'প্রধান সুবিধাসমূহ' : 'Core Features'}
                </Link>
              </li>
              <li>
                <Link
                  href="/#institutions"
                  className="transition-colors hover:text-emerald-700 dark:hover:text-emerald-400"
                >
                  {isBn ? 'স্কুল ও কোচিং মোড' : 'School & Coaching Modes'}
                </Link>
              </li>
              <li>
                <Link
                  href="/#plans"
                  className="transition-colors hover:text-emerald-700 dark:hover:text-emerald-400"
                >
                  {isBn ? 'প্ল্যান ও এআই সুবিধা' : 'Plans & AI Tools'}
                </Link>
              </li>
              <li>
                <Link
                  href="/#payments"
                  className="transition-colors hover:text-emerald-700 dark:hover:text-emerald-400"
                >
                  {isBn ? 'ইপিএস পেমেন্ট গেটওয়ে' : 'EPS Payment Gateway'}
                </Link>
              </li>
            </ul>
          </div>

          {/* Account Links */}
          <div className="space-y-3 md:col-span-3">
            <h3 className="text-xs font-bold tracking-wider text-slate-900 uppercase dark:text-slate-100">
              {isBn ? 'অ্যাকাউন্ট' : 'Account'}
            </h3>
            <ul className="space-y-2 text-sm">
              {isAuthenticated ? (
                <li>
                  <Link
                    href="/dashboard"
                    className="font-semibold text-emerald-700 transition-colors hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
                  >
                    {isBn ? 'ড্যাশবোর্ডে যান' : 'Go to Dashboard'}
                  </Link>
                </li>
              ) : (
                <>
                  <li>
                    <Link
                      href="/register"
                      className="font-semibold text-emerald-700 transition-colors hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
                    >
                      {isBn ? 'শুরু করুন (নিবন্ধন)' : 'Get Started'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/login"
                      className="transition-colors hover:text-emerald-700 dark:hover:text-emerald-400"
                    >
                      {isBn ? 'লগইন করুন' : 'Sign In'}
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/reset-pin"
                      className="transition-colors hover:text-emerald-700 dark:hover:text-emerald-400"
                    >
                      {isBn ? 'পিন রিসেট করুন' : 'Reset PIN'}
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>

        {/* EPS Payment Gateway Footer Banner (Responsive + Light/Dark Variants) */}
        <div className="mt-10 border-t border-slate-200 pt-8 dark:border-slate-800">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              {isBn ? 'অনুমোদিত ডিজিটাল পেমেন্ট মাধ্যমসমূহ' : 'Accepted Digital Payment Channels'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'ভেরিফায়েড বাই EPS (Easy Payment System)'
                : 'Verified by EPS (Easy Payment System)'}
            </span>
          </div>

          {/* Light Theme EPS Banners */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xs sm:p-3 dark:hidden">
            <div className="hidden md:block">
              <Image
                src="/images/eps/footer-desktop-light.png"
                alt={epsAlt}
                width={7826}
                height={402}
                unoptimized
                className="h-auto w-full object-contain"
              />
            </div>
            <div className="block md:hidden">
              <Image
                src="/images/eps/footer-mobile-light.png"
                alt={epsAlt}
                width={4338}
                height={780}
                unoptimized
                className="h-auto w-full object-contain"
              />
            </div>
          </div>

          {/* Dark Theme EPS Banners */}
          <div className="hidden overflow-hidden rounded-xl border border-emerald-900/60 bg-[#0b2e1f] p-2 shadow-xs sm:p-3 dark:block">
            <div className="hidden md:block">
              <Image
                src="/images/eps/footer-desktop-dark.png"
                alt={epsAlt}
                width={7832}
                height={402}
                unoptimized
                className="h-auto w-full object-contain"
              />
            </div>
            <div className="block md:hidden">
              <Image
                src="/images/eps/footer-mobile-dark.png"
                alt={epsAlt}
                width={4327}
                height={760}
                unoptimized
                className="h-auto w-full object-contain"
              />
            </div>
          </div>
        </div>

        {/* Bottom Copyright Row */}
        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row dark:border-slate-800/80 dark:text-slate-400">
          <p>
            © {new Date().getFullYear()} {dict.common.appName} (amarschool.xyz).{' '}
            {isBn ? 'সর্বস্বত্ব সংরক্ষিত।' : 'All rights reserved.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
            <span>{isBn ? 'সার্ভার-সাইড অথোরাইজেশন' : 'Server-Side Authorization'}</span>
            <span aria-hidden="true">•</span>
            <span>{isBn ? 'বাংলা ও ইংরেজি সাপোর্ট' : 'Bangla & English Ready'}</span>
            <span aria-hidden="true">•</span>
            <span>{isBn ? 'বাংলাদেশী শিক্ষাপ্রতিষ্ঠানের জন্য নির্মিত' : 'Built for Bangladesh'}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
