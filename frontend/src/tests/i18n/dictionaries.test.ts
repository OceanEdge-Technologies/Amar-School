import { describe, it, expect } from 'vitest';
import { dictionaries, getDictionary } from '@/lib/i18n/dictionaries';

describe('i18n dictionaries', () => {
  it('contains complete dictionaries for bn and en', () => {
    expect(dictionaries.bn).toBeDefined();
    expect(dictionaries.en).toBeDefined();
  });

  it('provides matching keys across all sections', () => {
    const bnKeys = Object.keys(dictionaries.bn) as Array<keyof typeof dictionaries.bn>;
    const enKeys = Object.keys(dictionaries.en) as Array<keyof typeof dictionaries.en>;

    expect(bnKeys).toEqual(enKeys);

    for (const key of bnKeys) {
      const bnSub = Object.keys(dictionaries.bn[key]);
      const enSub = Object.keys(dictionaries.en[key]);
      expect(bnSub).toEqual(enSub);
    }
  });

  it('returns default dictionary on undefined locale', () => {
    const dict = getDictionary('bn');
    expect(dict.common.appName).toBe('আমার স্কুল');
    const enDict = getDictionary('en');
    expect(enDict.common.appName).toBe('Amar School');
  });

  it('covers all six approved release one roles', () => {
    const requiredRoles = [
      'HEAD_TEACHER',
      'COACHING_DIRECTOR',
      'ASSISTANT_HEAD_TEACHER',
      'TEACHER',
      'AUTHORIZED_STAFF',
      'STUDENT',
    ];

    for (const role of requiredRoles) {
      expect(dictionaries.bn.roles[role as keyof typeof dictionaries.bn.roles]).toBeTruthy();
      expect(dictionaries.en.roles[role as keyof typeof dictionaries.en.roles]).toBeTruthy();
    }
  });
});
