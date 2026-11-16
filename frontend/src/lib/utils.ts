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
