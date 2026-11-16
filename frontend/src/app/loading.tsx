import { LoadingState } from '@/components/feedback/loading-state';

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <LoadingState message="আমার স্কুল লোড হচ্ছে..." />
    </div>
  );
}
