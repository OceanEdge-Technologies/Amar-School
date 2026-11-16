import { toBengaliNumeral } from '@/lib/utils';
import type { Locale } from './dictionaries';

/**
 * Bengali month names in Gregorian calendar order (January to December).
 */
export const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
] as const;

export const ENGLISH_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * Bengali day names in standard order (Sunday to Saturday).
 */
export const BENGALI_DAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
] as const;

export const ENGLISH_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/**
 * Formats a number or numeric string according to the active locale.
 * When locale is 'bn', returns numerals in Bengali script (০-৯).
 * When locale is 'en', returns numerals in Western Arabic digits (0-9).
 */
export function formatNumber(value: number | string, locale: Locale): string {
  if (locale === 'bn') {
    return toBengaliNumeral(value);
  }
  return String(value);
}

/**
 * Formats a date string (YYYY-MM-DD or ISO) or Date object according to the active locale.
 * Options allow 'short' (e.g. 16/11/2026 or ১৬/১১/২০২৬),
 * 'medium' (e.g. 16 Nov 2026 or ১৬ নভেম্বর ২০২৬),
 * or 'long' (e.g. Monday, 16 November 2026 or সোমবার, ১৬ নভেম্বর ২০২৬).
 */
export function formatDate(
  input: Date | string,
  locale: Locale,
  style: 'short' | 'medium' | 'long' = 'medium',
): string {
  if (!input) return '';

  let date: Date;
  if (typeof input === 'string') {
    // Parse YYYY-MM-DD or standard ISO
    const parts = input.split('T')[0].split('-');
    if (parts.length === 3) {
      date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    } else {
      date = new Date(input);
    }
  } else {
    date = input;
  }

  if (isNaN(date.getTime())) {
    return String(input);
  }

  const day = date.getDate();
  const monthIdx = date.getMonth();
  const year = date.getFullYear();
  const dayIdx = date.getDay();

  if (locale === 'bn') {
    const bnDay = toBengaliNumeral(day);
    const bnMonth = BENGALI_MONTHS[monthIdx];
    const bnYear = toBengaliNumeral(year);

    if (style === 'short') {
      const bnMonthNum = toBengaliNumeral(String(monthIdx + 1).padStart(2, '0'));
      const paddedDay = toBengaliNumeral(String(day).padStart(2, '0'));
      return `${paddedDay}/${bnMonthNum}/${bnYear}`;
    }

    if (style === 'long') {
      const bnDayName = BENGALI_DAYS[dayIdx];
      return `${bnDayName}, ${bnDay} ${bnMonth} ${bnYear}`;
    }

    // Default medium: e.g. ১৬ নভেম্বর ২০২৬
    return `${bnDay} ${bnMonth} ${bnYear}`;
  }

  // English formatting
  if (style === 'short') {
    const paddedMonth = String(monthIdx + 1).padStart(2, '0');
    const paddedDay = String(day).padStart(2, '0');
    return `${paddedDay}/${paddedMonth}/${year}`;
  }

  if (style === 'long') {
    const enDayName = ENGLISH_DAYS[dayIdx];
    const enMonth = ENGLISH_MONTHS[monthIdx];
    return `${enDayName}, ${day} ${enMonth} ${year}`;
  }

  const enShortMonth = ENGLISH_MONTHS[monthIdx].slice(0, 3);
  return `${day} ${enShortMonth} ${year}`;
}

/**
 * Formats a percentage value (e.g. 94.5 -> '৯৪.৫%' in bn, '94.5%' in en).
 */
export function formatPercentage(value: number, locale: Locale, decimals = 1): string {
  const formatted = value.toFixed(decimals);
  // Remove trailing .0 if present for integers
  const clean = formatted.endsWith('.0') ? value.toFixed(0) : formatted;
  if (locale === 'bn') {
    return `${toBengaliNumeral(clean)}%`;
  }
  return `${clean}%`;
}

/**
 * Formats an amount in Bangladeshi Taka (BDT / ৳).
 */
export function formatCurrency(amount: number, locale: Locale): string {
  const formatted = amount.toLocaleString('en-US');
  if (locale === 'bn') {
    return `৳${toBengaliNumeral(formatted)}`;
  }
  return `৳${formatted}`;
}

/**
 * Formats ordinal rankings (1st -> ১ম, 2nd -> ২য়, 3rd -> ৩য়, etc.).
 */
export function formatOrdinal(value: number, locale: Locale): string {
  if (locale === 'bn') {
    const bnNum = toBengaliNumeral(value);
    switch (value) {
      case 1:
        return `${bnNum}ম`;
      case 2:
      case 3:
        return `${bnNum}য়`;
      case 4:
        return `${bnNum}র্থ`;
      default:
        return `${bnNum}ম`;
    }
  }

  const suffix = ['th', 'st', 'nd', 'rd'];
  const mod = value % 100;
  return `${value}${suffix[(mod - 20) % 10] || suffix[mod] || suffix[0]}`;
}

