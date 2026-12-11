'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { UserRole, AuthUser, ROLES } from '@/types/roles';
import { InstitutionType, INSTITUTION_TYPES } from '@/types/institutions';
import { getNavItemsForRole } from '@/config/navigation';
import { apiClient } from '@/lib/api/client';
import { authService } from '@/lib/api/auth-service';
import { isApiError } from '@/lib/api/errors';
import {
  InstitutionMembershipRecord,
  LoginResponse,
  UserPermissionsResponse,
  UserRecord,
} from '@/lib/api/types';

export type SessionStatus =
  | 'INITIALIZING'
  | 'AUTHENTICATED'
  | 'UNAUTHENTICATED'
  | 'EXPIRED'
  | 'PENDING_APPROVAL'
  | 'NO_MEMBERSHIP'
  | 'PAYMENT_REQUIRED';

export interface SessionContextType {
  user: AuthUser;
  currentRole: UserRole;
  institutionType: InstitutionType;
  institutionName: string;
  institutionLogo?: string | null;
  institutionId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionStatus: SessionStatus;
  memberships: InstitutionMembershipRecord[];
  activeMembership: InstitutionMembershipRecord | null;
  permissions: string[];
  isPlatformAdmin: boolean;
  switchRole: (role: UserRole, institutionType?: InstitutionType) => void;
  switchInstitution: (institutionId: string | number) => Promise<void>;
  setInstitutionType: (type: InstitutionType) => void;
  isRouteAllowed: (pathname: string) => boolean;
  login: (phone: string, pin: string) => Promise<LoginResponse>;
  logout: (allDevices?: boolean) => Promise<void>;
  refreshSession: () => Promise<boolean>;
}

export const SAMPLE_USERS: Record<UserRole, AuthUser> = {
  HEAD_TEACHER: {
    id: 'usr-ht-01',
    phone_number: '01711000001',
    name: 'মাওলানা রফিকুল ইসলাম',
    role: 'HEAD_TEACHER',
    institution_id: 'inst-sch-01',
    institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
    institution_type: 'SCHOOL',
    is_active: true,
  },
  COACHING_DIRECTOR: {
    id: 'usr-cd-01',
    phone_number: '01711000002',
    name: 'তানভীর আহমেদ',
    role: 'COACHING_DIRECTOR',
    institution_id: 'inst-coa-01',
    institution_name: 'অগ্রণী সাইন্স কোচিং',
    institution_type: 'COACHING_CENTER',
    is_active: true,
  },
  ASSISTANT_HEAD_TEACHER: {
    id: 'usr-aht-01',
    phone_number: '01711000003',
    name: 'নাসরিন সুলতানা',
    role: 'ASSISTANT_HEAD_TEACHER',
    institution_id: 'inst-sch-01',
    institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
    institution_type: 'SCHOOL',
    is_active: true,
  },
  TEACHER: {
    id: 'usr-tch-01',
    phone_number: '01711000004',
    name: 'আহমেদ জিয়া',
    role: 'TEACHER',
    institution_id: 'inst-sch-01',
    institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
    institution_type: 'SCHOOL',
    is_active: true,
  },
  AUTHORIZED_STAFF: {
    id: 'usr-stf-01',
    phone_number: '01711000005',
    name: 'বিল্লাল হোসেন (প্রধান সহকারী)',
    role: 'AUTHORIZED_STAFF',
    institution_id: 'inst-sch-01',
    institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
    institution_type: 'SCHOOL',
    is_active: true,
  },
  STUDENT: {
    id: 'usr-stu-01',
    phone_number: '01711000006',
    name: 'সাকিব হাসান (রোল: ০১)',
    role: 'STUDENT',
    institution_id: 'inst-sch-01',
    institution_name: 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
    institution_type: 'SCHOOL',
    is_active: true,
  },
};

/**
 * Approved Post-Login Redirect Mapping for Release One.
 * All six approved roles land on /dashboard with role-specific widgets and navigation.
 */
export function getPostLoginRedirect(
  role: UserRole,
  _institutionType: InstitutionType = 'SCHOOL',
): string {
  switch (role) {
    case 'HEAD_TEACHER':
    case 'COACHING_DIRECTOR':
    case 'ASSISTANT_HEAD_TEACHER':
    case 'TEACHER':
    case 'AUTHORIZED_STAFF':
    case 'STUDENT':
    default:
      return '/dashboard';
  }
}

/**
 * Checks if a specific pathname is accessible for a given role and institution type.
 * Server-side authorization remains authoritative (D18 / M7).
 */
export function isRouteAccessible(
  pathname: string,
  role: UserRole,
  institutionType: InstitutionType = 'SCHOOL',
): boolean {
  // Public, authentication, error, and general utility routes are open
  const publicPrefixes = [
    '/login',
    '/register',
    '/verify-otp',
    '/registration-pending',
    '/onboarding',
    '/unauthorized',
  ];
  if (pathname === '/' || publicPrefixes.some((prefix) => pathname.startsWith(prefix))) {
    return true;
  }

  // Dashboard landing is universally accessible to all 6 approved roles
  if (pathname === '/dashboard') {
    return true;
  }

  // Check role and institution type against navigation configuration
  const allowedItems = getNavItemsForRole(role, institutionType);
  return allowedItems.some((item) => {
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  });
}

interface ResolvedSessionContext {
  resolvedUser: AuthUser;
  activeMemberships: InstitutionMembershipRecord[];
  pendingMemberships: InstitutionMembershipRecord[];
  primary: InstitutionMembershipRecord | null;
  isPending: boolean;
  needsPayment: boolean;
  role: UserRole;
  institutionType: InstitutionType;
  institutionId: string | null;
  institutionName: string;
  isPlatformAdmin: boolean;
}

/**
 * Resolve one consistent institution context from active and pending memberships.
 * Pending memberships are shown in a limited session, never treated as active.
 */
function resolveSessionContext(
  userRecord: UserRecord,
  memberships: InstitutionMembershipRecord[] | undefined,
  pendingRecords: InstitutionMembershipRecord[] | undefined,
): ResolvedSessionContext {
  const all = memberships || [];
  const activeMemberships = all.filter((membership) => membership.status === 'ACTIVE');
  const fromMemberships = all.filter(
    (membership) => membership.status === 'PENDING' || membership.status === 'PENDING_APPROVAL',
  );
  const candidates = [...fromMemberships, ...(pendingRecords || [])];
  const pendingMemberships = candidates.filter(
    (membership, index) => candidates.findIndex((item) => item.id === membership.id) === index,
  );

  const primary =
    activeMemberships.find((membership) => membership.is_primary) || activeMemberships[0] || null;
  const display = primary || pendingMemberships[0] || null;

  const role = (display?.role as UserRole) || 'HEAD_TEACHER';
  const institutionType: InstitutionType =
    display?.institution_type === 'COACHING_CENTER' ||
    display?.institution_name?.includes('কোচিং') ||
    role === 'COACHING_DIRECTOR'
      ? 'COACHING_CENTER'
      : 'SCHOOL';
  const isPlatformAdmin = Boolean(userRecord.is_staff || userRecord.is_superuser);
  const institutionId = display ? String(display.institution ?? display.id) : null;
  const institutionName =
    display?.institution_name || (isPlatformAdmin ? 'Amar School Platform Admin' : '');

  return {
    resolvedUser: {
      id: String(userRecord.id),
      phone_number: userRecord.phone_number,
      name: userRecord.name || 'ব্যবহারকারী',
      role,
      institution_id: institutionId || '',
      institution_name: institutionName,
      institution_type: institutionType,
      institution_logo: display?.institution_logo_url ?? null,
      is_active: userRecord.is_active !== false && userRecord.status === 'ACTIVE',
      is_staff: Boolean(userRecord.is_staff),
      is_superuser: Boolean(userRecord.is_superuser),
    },
    activeMemberships,
    pendingMemberships,
    primary,
    isPending: !primary && pendingMemberships.length > 0,
    needsPayment: Boolean(
      primary && (primary.payment_required || primary.institution_status === 'PENDING'),
    ),
    role,
    institutionType,
    institutionId,
    institutionName,
    isPlatformAdmin,
  };
}

const SessionContext = React.createContext<SessionContextType | undefined>(undefined);

export interface SessionProviderProps {
  children: React.ReactNode;
  initialRole?: UserRole;
  initialInstitutionType?: InstitutionType;
  initialUser?: AuthUser;
  initialSessionStatus?: SessionStatus;
  autoRestoreSession?: boolean;
}

export function SessionProvider({
  children,
  initialRole,
  initialInstitutionType,
  initialUser,
  initialSessionStatus,
  autoRestoreSession,
}: SessionProviderProps) {
  const router = useRouter();

  // If initialRole/initialUser is provided, default to test/fixture mode
  const effectiveRole: UserRole = initialRole || initialUser?.role || 'HEAD_TEACHER';
  const effectiveInstType: InstitutionType =
    initialInstitutionType ||
    initialUser?.institution_type ||
    (effectiveRole === 'COACHING_DIRECTOR' ? 'COACHING_CENTER' : 'SCHOOL');

  const baseSample = initialUser || SAMPLE_USERS[effectiveRole] || SAMPLE_USERS.HEAD_TEACHER;

  const [currentRole, setCurrentRole] = React.useState<UserRole>(effectiveRole);
  const [institutionType, setInstType] = React.useState<InstitutionType>(effectiveInstType);
  const [institutionId, setInstId] = React.useState<string | null>(
    initialUser?.institution_id ??
      (initialRole ? (SAMPLE_USERS[effectiveRole]?.institution_id ?? null) : null),
  );
  const [user, setUser] = React.useState<AuthUser>(baseSample);
  const [memberships, setMemberships] = React.useState<InstitutionMembershipRecord[]>([]);
  const [activeMembership, setActiveMembership] =
    React.useState<InstitutionMembershipRecord | null>(null);
  const [permissions, setPermissions] = React.useState<string[]>([]);

  // Auto restore decision: in real browser, default to true unless test mode or explicitly disabled
  const shouldAutoRestore =
    autoRestoreSession ??
    (typeof window !== 'undefined' &&
      process.env.NODE_ENV !== 'test' &&
      initialRole === undefined &&
      initialUser === undefined);

  const [isLoading, setIsLoading] = React.useState<boolean>(shouldAutoRestore);
  const [isAuthenticated, setIsAuthenticated] = React.useState<boolean>(
    !shouldAutoRestore && (initialSessionStatus ?? 'AUTHENTICATED') === 'AUTHENTICATED',
  );
  const [sessionStatus, setSessionStatus] = React.useState<SessionStatus>(
    initialSessionStatus ?? (shouldAutoRestore ? 'INITIALIZING' : 'AUTHENTICATED'),
  );

  // Wire ApiClient session expiry callback
  React.useEffect(() => {
    apiClient.setOnSessionExpired(() => {
      setSessionStatus('EXPIRED');
      setIsAuthenticated(false);
    });
  }, []);

  // Wire ApiClient tenant ID provider to current institution
  React.useEffect(() => {
    apiClient.setTenantIdProvider(() => institutionId);
  }, [institutionId]);

  // Session auto-restoration effect
  React.useEffect(() => {
    if (!shouldAutoRestore) return;

    let isMounted = true;

    async function applyMe(meRes: Awaited<ReturnType<typeof authService.getMe>>) {
      if (!isMounted) return;

      const context = resolveSessionContext(
        meRes.user,
        meRes.memberships,
        meRes.pending_memberships,
      );

      setUser(context.resolvedUser);
      setCurrentRole(context.role);
      setInstType(context.institutionType);
      setInstId(context.institutionId);
      setMemberships(context.activeMemberships);
      setActiveMembership(context.primary);

      if (context.primary && context.institutionId) {
        try {
          const permRes = await authService.getMyPermissions(context.institutionId);
          setPermissions(permRes.permissions || []);
        } catch {
          setPermissions([]);
        }
      } else {
        setPermissions([]);
      }

      if (context.primary && context.institutionId) {
        try {
          const permRes = await authService.getMyPermissions(context.institutionId);
          if (isMounted) setPermissions(permRes.permissions || []);
        } catch {
          if (isMounted) setPermissions([]);
        }
      } else {
        setPermissions([]);
      }

      if (
        !context.isPlatformAdmin &&
        (context.isPending ||
          meRes.user.status === 'PENDING' ||
          meRes.user.status === 'PENDING_APPROVAL')
      ) {
        setSessionStatus('PENDING_APPROVAL');
        setIsAuthenticated(false);
      } else if (!context.primary && !context.isPlatformAdmin) {
        setSessionStatus('NO_MEMBERSHIP');
        setIsAuthenticated(false);
      } else if (context.needsPayment && !context.isPlatformAdmin) {
        setSessionStatus('PAYMENT_REQUIRED');
        setIsAuthenticated(false);
      } else {
        setSessionStatus('AUTHENTICATED');
        setIsAuthenticated(true);
      }
    }

    async function restoreSession() {
      try {
        await applyMe(await authService.getMe());
      } catch (err: unknown) {
        if (!isMounted) return;

        // Try silent refresh on 401
        if (isApiError(err) && err.status === 401) {
          const newToken = await authService.silentRefreshToken();
          if (newToken && isMounted) {
            try {
              await applyMe(await authService.getMe());
              return;
            } catch {
              // fall through to unauthenticated
            }
          }
        }

        setSessionStatus('UNAUTHENTICATED');
        setIsAuthenticated(false);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [shouldAutoRestore]);

  const switchRole = React.useCallback(
    (role: UserRole, targetInstType?: InstitutionType) => {
      setCurrentRole(role);
      let newInstType = targetInstType;
      if (!newInstType) {
        if (role === 'COACHING_DIRECTOR') {
          newInstType = 'COACHING_CENTER';
        } else if (role === 'HEAD_TEACHER' || role === 'ASSISTANT_HEAD_TEACHER') {
          newInstType = 'SCHOOL';
        } else {
          newInstType = institutionType;
        }
      }
      setInstType(newInstType);
      setUser((prev) => ({
        ...prev,
        role,
        institution_type: newInstType,
        institution_name:
          newInstType === 'COACHING_CENTER' ? 'অগ্রণী সাইন্স কোচিং' : 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
      }));
    },
    [institutionType],
  );

  const switchInstitution = React.useCallback(
    async (targetInstitutionId: string | number) => {
      const targetIdStr = String(targetInstitutionId);
      const targetIdNum = Number(targetInstitutionId);

      const found = memberships.find(
        (m) =>
          m.institution === targetIdNum ||
          m.id === targetIdNum ||
          String(m.institution) === targetIdStr,
      );

      if (!found) {
        throw new Error('You do not have active membership in the requested institution.');
      }

      const role = (found.role as UserRole) || currentRole;
      const isCoaching = found.institution_name?.includes('কোচিং') || role === 'COACHING_DIRECTOR';
      const instType: InstitutionType = isCoaching ? 'COACHING_CENTER' : 'SCHOOL';
      const instId = String(found.institution || found.id);
      const instName =
        found.institution_name ||
        (instType === 'COACHING_CENTER' ? 'অগ্রণী সাইন্স কোচিং' : 'মিরপুর আদর্শ উচ্চ বিদ্যালয়');

      setActiveMembership(found);
      setCurrentRole(role);
      setInstType(instType);
      setInstId(instId);

      setUser((prev) => ({
        ...prev,
        role,
        institution_id: instId,
        institution_name: instName,
        institution_type: instType,
        institution_logo: found.institution_logo_url ?? null,
      }));

      try {
        const permRes = await authService.getMyPermissions(instId);
        setPermissions(permRes.permissions || []);
      } catch {
        setPermissions([]);
      }
    },
    [memberships, currentRole],
  );

  const setInstitutionType = React.useCallback((type: InstitutionType) => {
    setInstType(type);
  }, []);

  const isPlatformAdmin = Boolean(user.is_staff || user.is_superuser);

  const isRouteAllowed = React.useCallback(
    (pathname: string) => {
      if (pathname === '/platform' || pathname.startsWith('/platform/')) {
        return isPlatformAdmin;
      }
      if (isPlatformAdmin && !activeMembership) {
        return pathname === '/dashboard' || pathname === '/settings';
      }
      if (sessionStatus === 'PENDING_APPROVAL') {
        return (
          pathname.startsWith('/registration-pending') || pathname === '/login' || pathname === '/'
        );
      }
      if (sessionStatus === 'NO_MEMBERSHIP' || sessionStatus === 'PAYMENT_REQUIRED') {
        return (
          pathname.startsWith('/onboarding') ||
          pathname.startsWith('/registration-pending') ||
          pathname === '/login' ||
          pathname === '/'
        );
      }
      return isRouteAccessible(pathname, currentRole, institutionType);
    },
    [sessionStatus, currentRole, institutionType, isPlatformAdmin, activeMembership],
  );

  const login = React.useCallback(async (phone: string, pin: string): Promise<LoginResponse> => {
    setIsLoading(true);
    try {
      const res = await authService.login({ phone_number: phone, pin });
      const context = resolveSessionContext(res.user, res.memberships, res.pending_memberships);

      setUser(context.resolvedUser);
      setCurrentRole(context.role);
      setInstType(context.institutionType);
      setInstId(context.institutionId);
      setMemberships(context.activeMemberships);
      setActiveMembership(context.primary);

      if (context.primary && context.institutionId) {
        try {
          const permRes = await authService.getMyPermissions(context.institutionId);
          setPermissions(permRes.permissions || []);
        } catch {
          setPermissions([]);
        }
      } else {
        setPermissions([]);
      }

      if (context.primary && context.institutionId) {
        try {
          const permRes = await authService.getMyPermissions(context.institutionId);
          setPermissions(permRes.permissions || []);
        } catch {
          setPermissions([]);
        }
      } else {
        setPermissions([]);
      }

      if (
        !context.isPlatformAdmin &&
        (context.isPending ||
          res.user.status === 'PENDING' ||
          res.user.status === 'PENDING_APPROVAL')
      ) {
        setSessionStatus('PENDING_APPROVAL');
        setIsAuthenticated(false);
      } else if (!context.primary && !context.isPlatformAdmin) {
        setSessionStatus('NO_MEMBERSHIP');
        setIsAuthenticated(false);
      } else if (context.needsPayment && !context.isPlatformAdmin) {
        setSessionStatus('PAYMENT_REQUIRED');
        setIsAuthenticated(false);
      } else {
        setSessionStatus('AUTHENTICATED');
        setIsAuthenticated(true);
      }

      return res;
    } catch (err: unknown) {
      if (isApiError(err) && (err.code === 'ACCOUNT_PENDING' || err.status === 403)) {
        setSessionStatus('PENDING_APPROVAL');
        setIsAuthenticated(false);
      } else {
        setSessionStatus('UNAUTHENTICATED');
        setIsAuthenticated(false);
      }
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = React.useCallback(
    async (allDevices?: boolean): Promise<void> => {
      setIsLoading(true);
      try {
        await authService.logout({ all_devices: allDevices });
      } catch (err) {
        console.error('Logout error:', err);
      } finally {
        setSessionStatus('UNAUTHENTICATED');
        setIsAuthenticated(false);
        setPermissions([]);
        setActiveMembership(null);
        setMemberships([]);
        setInstId(null);
        setIsLoading(false);
        router.push('/login');
      }
    },
    [router],
  );

  const refreshSession = React.useCallback(async (): Promise<boolean> => {
    try {
      const res = await authService.refreshToken();
      if (!res.access_token) return false;

      const meRes = await authService.getMe();
      const context = resolveSessionContext(
        meRes.user,
        meRes.memberships,
        meRes.pending_memberships,
      );

      setUser(context.resolvedUser);
      setCurrentRole(context.role);
      setInstType(context.institutionType);
      setInstId(context.institutionId);
      setMemberships(context.activeMemberships);
      setActiveMembership(context.primary);

      if (context.primary && context.institutionId) {
        try {
          const permRes = await authService.getMyPermissions(context.institutionId);
          setPermissions(permRes.permissions || []);
        } catch {
          setPermissions([]);
        }
      } else {
        setPermissions([]);
      }

      if (
        !context.isPlatformAdmin &&
        (context.isPending ||
          meRes.user.status === 'PENDING' ||
          meRes.user.status === 'PENDING_APPROVAL')
      ) {
        setSessionStatus('PENDING_APPROVAL');
        setIsAuthenticated(false);
        return false;
      }

      if (!context.primary && !context.isPlatformAdmin) {
        setSessionStatus('NO_MEMBERSHIP');
        setIsAuthenticated(false);
        return false;
      }

      if (context.needsPayment && !context.isPlatformAdmin) {
        setSessionStatus('PAYMENT_REQUIRED');
        setIsAuthenticated(false);
        return false;
      }

      setSessionStatus('AUTHENTICATED');
      setIsAuthenticated(true);
      return true;
    } catch {
      setSessionStatus('EXPIRED');
      setIsAuthenticated(false);
      return false;
    }
  }, []);

  const value = React.useMemo<SessionContextType>(
    () => ({
      user,
      currentRole,
      institutionType,
      institutionName: user.institution_name,
      institutionLogo: user.institution_logo ?? activeMembership?.institution_logo_url ?? null,
      institutionId,
      isAuthenticated,
      isLoading,
      sessionStatus,
      memberships,
      activeMembership,
      permissions,
      isPlatformAdmin,
      switchRole,
      switchInstitution,
      setInstitutionType,
      isRouteAllowed,
      login,
      logout,
      refreshSession,
    }),
    [
      user,
      currentRole,
      institutionType,
      institutionId,
      isAuthenticated,
      isLoading,
      sessionStatus,
      memberships,
      activeMembership,
      permissions,
      isPlatformAdmin,
      switchRole,
      switchInstitution,
      setInstitutionType,
      isRouteAllowed,
      login,
      logout,
      refreshSession,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextType {
  const context = React.useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return context;
}

export function useOptionalSession(): SessionContextType | undefined {
  return React.useContext(SessionContext);
}
