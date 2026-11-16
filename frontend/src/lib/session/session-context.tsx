'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { UserRole, AuthUser, ROLES } from '@/types/roles';
import { InstitutionType, INSTITUTION_TYPES } from '@/types/institutions';
import { getNavItemsForRole } from '@/config/navigation';

export interface SessionContextType {
  user: AuthUser;
  currentRole: UserRole;
  institutionType: InstitutionType;
  institutionName: string;
  switchRole: (role: UserRole, institutionType?: InstitutionType) => void;
  setInstitutionType: (type: InstitutionType) => void;
  isRouteAllowed: (pathname: string) => boolean;
  logout: () => void;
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

const SessionContext = React.createContext<SessionContextType | undefined>(undefined);

export interface SessionProviderProps {
  children: React.ReactNode;
  initialRole?: UserRole;
  initialInstitutionType?: InstitutionType;
}

export function SessionProvider({
  children,
  initialRole = 'HEAD_TEACHER',
  initialInstitutionType,
}: SessionProviderProps) {
  const router = useRouter();
  const [currentRole, setCurrentRole] = React.useState<UserRole>(initialRole);
  const [institutionType, setInstType] = React.useState<InstitutionType>(
    initialInstitutionType || (initialRole === 'COACHING_DIRECTOR' ? 'COACHING_CENTER' : 'SCHOOL'),
  );

  const currentUser = React.useMemo(() => {
    const base = SAMPLE_USERS[currentRole] || SAMPLE_USERS.HEAD_TEACHER;
    return {
      ...base,
      institution_type: institutionType,
      institution_name:
        institutionType === 'COACHING_CENTER' ? 'অগ্রণী সাইন্স কোচিং' : 'মিরপুর আদর্শ উচ্চ বিদ্যালয়',
    };
  }, [currentRole, institutionType]);

  const switchRole = React.useCallback((role: UserRole, targetInstType?: InstitutionType) => {
    setCurrentRole(role);
    if (targetInstType) {
      setInstType(targetInstType);
    } else if (role === 'COACHING_DIRECTOR') {
      setInstType('COACHING_CENTER');
    } else if (role === 'HEAD_TEACHER' || role === 'ASSISTANT_HEAD_TEACHER') {
      setInstType('SCHOOL');
    }
  }, []);

  const setInstitutionType = React.useCallback((type: InstitutionType) => {
    setInstType(type);
  }, []);

  const isRouteAllowed = React.useCallback(
    (pathname: string) => {
      return isRouteAccessible(pathname, currentRole, institutionType);
    },
    [currentRole, institutionType],
  );

  const logout = React.useCallback(() => {
    // In M6 prototype, resetting session leads to login
    router.push('/login');
  }, [router]);

  const value = React.useMemo<SessionContextType>(
    () => ({
      user: currentUser,
      currentRole,
      institutionType,
      institutionName: currentUser.institution_name,
      switchRole,
      setInstitutionType,
      isRouteAllowed,
      logout,
    }),
    [
      currentUser,
      currentRole,
      institutionType,
      switchRole,
      setInstitutionType,
      isRouteAllowed,
      logout,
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
