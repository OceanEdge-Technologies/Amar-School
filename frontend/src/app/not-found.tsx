'use client';

import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="space-y-4">
        <h1 className="text-6xl font-extrabold text-slate-800 dark:text-slate-100">৪০৪</h1>
        <h2 className="text-xl font-bold text-slate-700 dark:text-slate-300">
          পৃষ্ঠাটি খুঁজে পাওয়া যায়নি (Page Not Found)
        </h2>
        <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">
          আপনি যে পৃষ্ঠাটি অনুসন্ধান করছেন তা সরানো হয়েছে অথবা লিংকটি সঠিক নয়।
        </p>
        <div className="pt-2">
          <Link href="/">
            <Button variant="primary">
              <Home className="mr-2 h-4 w-4" />
              হোমপেজে ফিরে যান
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
