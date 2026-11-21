import { describe, expect, it } from 'vitest';
import { API_ENDPOINTS, resolveEndpointPath } from '../../lib/api/endpoints';

describe('API Endpoints Registry & Backend Availability (M7.1 / OCE-78)', () => {
  it('correctly resolves parameterized URL templates', () => {
    const template = '/institutions/:institutionId/memberships/:id/approve/';
    const resolved = resolveEndpointPath(template, {
      institutionId: 'inst-101',
      id: 42,
    });
    expect(resolved).toBe('/institutions/inst-101/memberships/42/approve/');
  });

  it('validates all registered endpoints have valid paths, methods and status', () => {
    const endpointEntries = Object.entries(API_ENDPOINTS);
    expect(endpointEntries.length).toBeGreaterThan(20);

    for (const [key, def] of endpointEntries) {
      expect(def.path.startsWith('/')).toBe(true);
      expect(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).toContain(def.method);
      expect(['VERIFIED_AVAILABLE', 'PENDING_BACKEND_M5']).toContain(def.status);
      expect(def.description).toBeDefined();
      expect(def.description.length).toBeGreaterThan(5);

      if (def.status === 'PENDING_BACKEND_M5') {
        expect(def.linearDependency).toBeDefined();
        expect(def.linearDependency).toMatch(/^OCE-\d+$/);
      }
    }
  });

  it('verifies verified available endpoints cover M3, M4 and M5.1 foundational services', () => {
    const available = Object.values(API_ENDPOINTS).filter((e) => e.status === 'VERIFIED_AVAILABLE');
    const availablePaths = available.map((e) => e.path);

    // M3 Auth & Users
    expect(availablePaths).toContain('/auth/login/');
    expect(availablePaths).toContain('/auth/refresh/');
    expect(availablePaths).toContain('/auth/me/');
    expect(availablePaths).toContain('/auth/otp/verify/');
    expect(availablePaths).toContain('/users/');

    // M3 Institutions
    expect(availablePaths).toContain('/institutions/');
    expect(availablePaths).toContain('/institutions/current/');

    // M5.1 Academic structure & M5.2 Students
    expect(availablePaths).toContain('/academic-years/');
    expect(availablePaths).toContain('/classes/');
    expect(availablePaths).toContain('/holidays/');
    expect(availablePaths).toContain('/enrollments/');
    expect(availablePaths).toContain('/students/');
    expect(availablePaths).toContain('/teachers/');
    expect(availablePaths).toContain('/subjects/');

    // M4 Shared services
    expect(availablePaths).toContain('/notifications/in-app/');
    expect(availablePaths).toContain('/notifications/devices/');

    // M5 notes (OCE-47)
    expect(availablePaths).toContain('/notes/');
    expect(availablePaths).toContain('/notes/:id/');
    expect(availablePaths).toContain('/notes/:id/download/');

    // M5 student documents (OCE-48)
    expect(availablePaths).toContain('/documents/');
    expect(availablePaths).toContain('/documents/:id/');
    expect(availablePaths).toContain('/documents/:id/download/');

    // M5 attendance (OCE-40)
    expect(availablePaths).toContain('/attendance/');
    expect(availablePaths).toContain('/attendance/bulk/');
    expect(availablePaths).toContain('/attendance/periods/');
    expect(availablePaths).toContain('/attendance/summary/');

    // M5 exams setup (OCE-41)
    expect(availablePaths).toContain('/exams/');
    expect(availablePaths).toContain('/exam-types/');

    // M5 leave (OCE-46)
    expect(availablePaths).toContain('/leave-applications/');
    expect(availablePaths).toContain('/leave-applications/:id/');

    // M5 timetable (OCE-57)
    expect(availablePaths).toContain('/timetables/');
    expect(availablePaths).toContain('/timetables/:id/');

    // M5 feedback (OCE-53)
    expect(availablePaths).toContain('/feedback/teacher/');
    expect(availablePaths).toContain('/feedback/observations/');

    // M5 student CSV import (OCE-51)
    expect(availablePaths).toContain('/students/import/preview/');
    expect(availablePaths).toContain('/students/import/commit/');

    // M5 teacher CSV import (OCE-52)
    expect(availablePaths).toContain('/teachers/import/preview/');
    expect(availablePaths).toContain('/teachers/import/commit/');

    // M5 reports (OCE-49)
    expect(availablePaths).toContain('/reports/summary/');
    expect(availablePaths).toContain('/reports/attendance/monthly/');

    // M5 AI tools (OCE-54)
    expect(availablePaths).toContain('/ai/questions/');
    expect(availablePaths).toContain('/ai/notes/analyze/');
  });

  it('verifies all pending endpoints trace to actual pending M5 backend issues', () => {
    const pending = Object.values(API_ENDPOINTS).filter((e) => e.status === 'PENDING_BACKEND_M5');

    const expectedDependencies: Record<string, string> = {
      MARKS_RESULTS_APPROVAL: 'OCE-42',
      SUBSCRIPTION_ENTITLEMENTS: 'OCE-50',
    };

    for (const [key, expectedIssue] of Object.entries(expectedDependencies)) {
      const endpointDef = API_ENDPOINTS[key as keyof typeof API_ENDPOINTS];
      expect(endpointDef).toBeDefined();
      expect(endpointDef.status).toBe('PENDING_BACKEND_M5');
      if ('linearDependency' in endpointDef) {
        expect(endpointDef.linearDependency).toBe(expectedIssue);
      }
    }
  });
});
