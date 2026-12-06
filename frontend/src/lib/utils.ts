import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Converts Western digits (0-9) to Bengali digits (০-৯).
 * Non-digit characters are preserved.
 */
export function toBengaliNumeral(input: number | string): string {
  const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(input).replace(/[0-9]/g, (char) => bengaliDigits[Number(char)] ?? char);
}

/**
 * Resolves a backend media path (e.g. /media/institution_logos/...) against
 * NEXT_PUBLIC_API_BASE_URL origin when running against a separate API origin.
 */
export function resolveMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;

  const envBase =
    typeof process !== 'undefined'
      ? process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL
      : undefined;
  if (envBase && /^https?:\/\//i.test(envBase)) {
    try {
      const origin = new URL(envBase).origin;
      return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
    } catch {
      return path;
    }
  }
  return path;
}
