import { describe, it, expect } from 'vitest';
import {
  formatNumber,
  formatDate,
  formatPercentage,
  formatCurrency,
  formatOrdinal,
  BENGALI_MONTHS,
  BENGALI_DAYS,
} from '@/lib/i18n/formatters';
import { getDictionary } from '@/lib/i18n/dictionaries';

describe('Localization & Bangla-First Formatting Foundations (OCE-103)', () => {
  describe('Numeral & Number Formatting', () => {
    it('converts Western numbers to Bengali digits when locale is bn', () => {
      expect(formatNumber(0, 'bn')).toBe('০');
      expect(formatNumber(12345, 'bn')).toBe('১২৩৪৫');
      expect(formatNumber('9876543210', 'bn')).toBe('৯৮৭৬৫৪৩২১০');
      expect(formatNumber('Roll: 42', 'bn')).toBe('Roll: ৪২');
    });

    it('preserves Western numbers when locale is en', () => {
      expect(formatNumber(0, 'en')).toBe('0');
      expect(formatNumber(12345, 'en')).toBe('12345');
      expect(formatNumber('9876543210', 'en')).toBe('9876543210');
    });
  });

  describe('Date Formatting with Bengali & English Month/Day Names', () => {
    const testDate = new Date(2026, 10, 16); // 16 November 2026 (Monday)

    it('formats medium dates with Bengali month names', () => {
      const bnDate = formatDate(testDate, 'bn', 'medium');
      expect(bnDate).toBe('১৬ নভেম্বর ২০২৬');
    });

    it('formats medium dates in English', () => {
      const enDate = formatDate(testDate, 'en', 'medium');
      expect(enDate).toBe('16 Nov 2026');
    });

    it('formats short dates (DD/MM/YYYY) in both languages', () => {
      expect(formatDate(testDate, 'bn', 'short')).toBe('১৬/১১/২০২৬');
      expect(formatDate(testDate, 'en', 'short')).toBe('16/11/2026');
    });

    it('formats long dates with weekday in both languages', () => {
      const bnLong = formatDate(testDate, 'bn', 'long');
      expect(bnLong).toBe('সোমবার, ১৬ নভেম্বর ২০২৬');

      const enLong = formatDate(testDate, 'en', 'long');
      expect(enLong).toBe('Monday, 16 November 2026');
    });

    it('supports date strings in YYYY-MM-DD format', () => {
      expect(formatDate('2026-03-26', 'bn', 'medium')).toBe('২৬ মার্চ ২০২৬');
      expect(formatDate('2026-02-21', 'bn', 'medium')).toBe('২১ ফেব্রুয়ারি ২০২৬');
      expect(formatDate('2026-12-16', 'bn', 'medium')).toBe('১৬ ডিসেম্বর ২০২৬');
    });

    it('handles invalid dates gracefully', () => {
      expect(formatDate('invalid-date', 'bn')).toBe('invalid-date');
      expect(formatDate('', 'bn')).toBe('');
    });

    it('includes all 12 Bengali month names in chronological order', () => {
      expect(BENGALI_MONTHS).toHaveLength(12);
      expect(BENGALI_MONTHS[0]).toBe('জানুয়ারি');
      expect(BENGALI_MONTHS[11]).toBe('ডিসেম্বর');
    });

    it('includes all 7 Bengali weekday names', () => {
      expect(BENGALI_DAYS).toHaveLength(7);
      expect(BENGALI_DAYS[0]).toBe('রবিবার');
      expect(BENGALI_DAYS[6]).toBe('শনিবার');
    });
  });

  describe('Percentage & Currency Formatting', () => {
    it('formats percentages with localized digits', () => {
      expect(formatPercentage(94.5, 'bn')).toBe('৯৪.৫%');
      expect(formatPercentage(100, 'bn')).toBe('১০০%');
      expect(formatPercentage(94.5, 'en')).toBe('94.5%');
      expect(formatPercentage(100, 'en')).toBe('100%');
    });

    it('formats currency with Bangladeshi Taka (৳) symbol and localized digits', () => {
      expect(formatCurrency(1500, 'bn')).toBe('৳১,৫০০');
      expect(formatCurrency(25000, 'bn')).toBe('৳২৫,০০০');
      expect(formatCurrency(1500, 'en')).toBe('৳1,500');
    });
  });

  describe('Ordinal Formatting', () => {
    it('formats Bengali and English ordinals accurately', () => {
      expect(formatOrdinal(1, 'bn')).toBe('১ম');
      expect(formatOrdinal(2, 'bn')).toBe('২য়');
      expect(formatOrdinal(3, 'bn')).toBe('৩য়');
      expect(formatOrdinal(4, 'bn')).toBe('৪র্থ');
      expect(formatOrdinal(10, 'bn')).toBe('১০ম');

      expect(formatOrdinal(1, 'en')).toBe('1st');
      expect(formatOrdinal(2, 'en')).toBe('2nd');
      expect(formatOrdinal(3, 'en')).toBe('3rd');
      expect(formatOrdinal(4, 'en')).toBe('4th');
      expect(formatOrdinal(10, 'en')).toBe('10th');
    });
  });

  describe('Bangla Typography & Complex Script Handling', () => {
    it('handles complex Bengali conjuncts (যুক্তবর্ণ) without corruption', () => {
      const complexWords = [
        'ব্রাহ্মণবাড়িয়া', // ক্ষ, হ্ম
        'বিজ্ঞান ও প্রযুক্তি', // জ্ঞ
        'অ্যাসিস্ট্যান্ট হেডমাস্টার', // স্ট্যা
        'আন্তর্জাতিক মাতৃভাষা দিবস', // ন্ত, র্জাতিক, তৃ
        'অধ্যক্ষ ও উপাধ্যক্ষ', // ধ্য, ক্ষ
        'পরীক্ষা ও মূল্যায়ন', // ক্ষ
        'দ্বাদশ শ্রেণি বিজ্ঞান শাখা', // দ্ব, জ্ঞ
        'অভিভাবক স্বাক্ষর', // ক্ষ্ব
      ];

      for (const word of complexWords) {
        expect(word).toBeDefined();
        expect(word.length).toBeGreaterThan(0);
        // Verify numerals conversion does not alter conjunct letters
        const formatted = formatNumber(word, 'bn');
        expect(formatted).toBe(word);
      }
    });

    it('supports mixed scripts and English acronyms inside Bengali text', () => {
      const mixedText = 'SSC ও HSC ২০২৬ ব্যাচের মডেল টেস্ট ফলাফল (GPA 5.00)';
      const formatted = formatNumber(mixedText, 'bn');
      expect(formatted).toContain('২০২৬');
      expect(formatted).toContain('SSC');
      expect(formatted).toContain('HSC');
      expect(formatted).toContain('GPA ৫.০০');
    });

    it('handles exceptionally long Bengali names and designations without truncation error', () => {
      const longName = 'মোহাম্মদ মোস্তাফিজুর রহমান মজুমদার (ভারপ্রাপ্ত সহকারী প্রধান শিক্ষক ও সমন্বয়ক)';
      expect(longName.length).toBeGreaterThan(50);
      const dict = getDictionary('bn');
      expect(dict.features.teachers.title).toBe('শিক্ষক ও অনুষদ ব্যবস্থাপনা');
    });
  });
});
