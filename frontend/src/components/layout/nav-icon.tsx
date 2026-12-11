import React from 'react';
import {
  LayoutDashboard,
  School,
  Layers,
  BookOpen,
  Users,
  UserCheck,
  CalendarCheck,
  GraduationCap,
  CalendarDays,
  FileText,
  FolderArchive,
  BarChart3,
  Settings,
  ShieldCheck,
  LucideProps,
} from 'lucide-react';
import { NavItem } from '@/config/navigation';

export interface NavIconProps extends LucideProps {
  name: NavItem['iconName'];
}

export function NavIcon({ name, ...props }: NavIconProps) {
  switch (name) {
    case 'LayoutDashboard':
      return <LayoutDashboard {...props} />;
    case 'School':
      return <School {...props} />;
    case 'Layers':
      return <Layers {...props} />;
    case 'BookOpen':
      return <BookOpen {...props} />;
    case 'Users':
      return <Users {...props} />;
    case 'UserCheck':
      return <UserCheck {...props} />;
    case 'CalendarCheck':
      return <CalendarCheck {...props} />;
    case 'GraduationCap':
      return <GraduationCap {...props} />;
    case 'CalendarDays':
      return <CalendarDays {...props} />;
    case 'FileText':
      return <FileText {...props} />;
    case 'FolderArchive':
      return <FolderArchive {...props} />;
    case 'BarChart3':
      return <BarChart3 {...props} />;
    case 'Settings':
      return <Settings {...props} />;
    case 'ShieldCheck':
      return <ShieldCheck {...props} />;
    default:
      return <LayoutDashboard {...props} />;
  }
}
