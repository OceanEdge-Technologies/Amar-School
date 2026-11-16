'use client';

import React, { useEffect } from 'react';
import { ErrorState } from '@/components/feedback/error-state';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log unexpected errors safely (no sensitive data)
    console.error('Unhandled frontend application error:', error.message);
  }, [error]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6 lg:px-8">
      <ErrorState
        title="অ্যাপ্লিকেশনে ত্রুটি দেখা দিয়েছে (Application Error)"
        description={
          error.message || 'একটি অপ্রত্যাশিত সমস্যা দেখা দিয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'
        }
        onRetry={reset}
        retryLabel="পুনরায় চেষ্টা করুন (Retry)"
      />
    </div>
  );
}
