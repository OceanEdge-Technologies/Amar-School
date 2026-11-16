import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="w-full space-y-4 p-4" aria-busy="true" aria-live="polite">
      <div className="flex items-center space-x-4">
        <Skeleton className="h-12 w-12 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-4 w-1/4" />
        </div>
      </div>
      <div className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
      <p className="text-center text-xs text-slate-400">{message}</p>
    </div>
  );
}
