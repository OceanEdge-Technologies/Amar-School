import { describe, it, expect } from 'vitest';
import {
  COLOR_TOKENS,
  ROLE_THEME_TOKENS,
  TYPOGRAPHY_TOKENS,
  SPACING_TOKENS,
  RADIUS_TOKENS,
  ELEVATION_TOKENS,
  BREAKPOINT_TOKENS,
  MOTION_TOKENS,
  type UserRoleType,
} from '@/lib/tokens';

describe('Design Tokens & Visual Identity (OCE-104)', () => {
  describe('Semantic Color System', () => {
    it('defines complete brand scale (50-950) with valid hex codes', () => {
      const steps = [
        '50',
        '100',
        '200',
        '300',
        '400',
        '500',
        '600',
        '700',
        '800',
        '900',
        '950',
      ] as const;
      for (const step of steps) {
        expect(COLOR_TOKENS.brand[step]).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
      expect(COLOR_TOKENS.brand[600]).toBe('#059669'); // Core emerald brand
    });

    it('defines complete accent and neutral scales with valid hex codes', () => {
      const steps = [
        '50',
        '100',
        '200',
        '300',
        '400',
        '500',
        '600',
        '700',
        '800',
        '900',
        '950',
      ] as const;
      for (const step of steps) {
        expect(COLOR_TOKENS.accent[step]).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(COLOR_TOKENS.neutral[step]).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });

    it('defines status colors with light, border, text, and solid values', () => {
      const statuses = ['success', 'warning', 'danger', 'info'] as const;
      for (const status of statuses) {
        const token = COLOR_TOKENS.status[status];
        expect(token.light).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(token.border).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(token.text).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(token.solid).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });
  });

  describe('Role-Specific Visual Identity', () => {
    const requiredRoles: UserRoleType[] = [
      'HEAD_TEACHER',
      'COACHING_DIRECTOR',
      'ASSISTANT_HEAD_TEACHER',
      'TEACHER',
      'AUTHORIZED_STAFF',
      'STUDENT',
    ];

    it('defines theme tokens for all six approved Release One roles', () => {
      for (const roleKey of requiredRoles) {
        const theme = ROLE_THEME_TOKENS[roleKey];
        expect(theme).toBeDefined();
        expect(theme.name).toBeTruthy();
        expect(theme.nameBn).toBeTruthy();
        expect(theme.primary).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(theme.bg).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(theme.border).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(theme.text).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(theme.description).toBeTruthy();
        expect(theme.descriptionBn).toBeTruthy();
      }
    });

    it('maps roles accurately to institution models (School vs Coaching Center)', () => {
      expect(ROLE_THEME_TOKENS.HEAD_TEACHER.institutionType).toBe('SCHOOL');
      expect(ROLE_THEME_TOKENS.COACHING_DIRECTOR.institutionType).toBe('COACHING_CENTER');
      expect(ROLE_THEME_TOKENS.ASSISTANT_HEAD_TEACHER.institutionType).toBe('SCHOOL');
      expect(ROLE_THEME_TOKENS.TEACHER.institutionType).toBe('BOTH');
      expect(ROLE_THEME_TOKENS.AUTHORIZED_STAFF.institutionType).toBe('BOTH');
      expect(ROLE_THEME_TOKENS.STUDENT.institutionType).toBe('BOTH');
    });
  });

  describe('Typography System', () => {
    it('includes Bengali font stack with appropriate fallbacks', () => {
      const sansStack = TYPOGRAPHY_TOKENS.fontFamilies.sans;
      expect(sansStack).toContain('Noto Sans Bengali');
      expect(sansStack).toContain('Hind Siliguri');
      expect(sansStack).toContain('Kalpurush');
    });

    it('provides paired font sizes and line heights across the full scale', () => {
      const sizes = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl'] as const;
      for (const size of sizes) {
        const config = TYPOGRAPHY_TOKENS.fontSizes[size];
        expect(config.fontSize).toBeTruthy();
        expect(config.lineHeight).toBeTruthy();
        expect(config.label).toBeTruthy();
      }
    });
  });

  describe('Spacing, Touch Targets & Layout', () => {
    it('adheres to 4px base grid system', () => {
      expect(SPACING_TOKENS.gridBase).toBe(4);
    });

    it('enforces minimum 44px touch target for mobile usability', () => {
      expect(parseInt(SPACING_TOKENS.touchTarget.minWidth, 10)).toBeGreaterThanOrEqual(44);
      expect(parseInt(SPACING_TOKENS.touchTarget.minHeight, 10)).toBeGreaterThanOrEqual(44);
    });

    it('defines standard responsive breakpoints', () => {
      expect(BREAKPOINT_TOKENS.sm).toBe('640px');
      expect(BREAKPOINT_TOKENS.md).toBe('768px');
      expect(BREAKPOINT_TOKENS.lg).toBe('1024px');
      expect(BREAKPOINT_TOKENS.xl).toBe('1280px');
      expect(BREAKPOINT_TOKENS['2xl']).toBe('1536px');
    });
  });

  describe('Border Radii, Elevation & Motion', () => {
    it('defines radii from sm to full', () => {
      expect(RADIUS_TOKENS.sm).toBe('4px');
      expect(RADIUS_TOKENS.md).toBe('8px');
      expect(RADIUS_TOKENS.lg).toBe('12px');
      expect(RADIUS_TOKENS.full).toBe('9999px');
    });

    it('defines hierarchical elevation shadows', () => {
      expect(ELEVATION_TOKENS.sm).toBeTruthy();
      expect(ELEVATION_TOKENS.md).toBeTruthy();
      expect(ELEVATION_TOKENS.lg).toBeTruthy();
      expect(ELEVATION_TOKENS.xl).toBeTruthy();
    });

    it('includes motion tokens with reduced-motion fallback', () => {
      expect(MOTION_TOKENS.durations.normal).toBe('250ms');
      expect(MOTION_TOKENS.reducedMotionFallback).toBe('0.01ms');
    });
  });
});
