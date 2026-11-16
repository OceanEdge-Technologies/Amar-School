'use client';

import React, { useState, useMemo } from 'react';
import { SAMPLE_TEACHERS } from '@/fixtures/sample-features';
import { TeacherRecord } from '@/types/features';
import { UserRole } from '@/types/roles';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { StatusIndicator } from '@/components/ui/status-indicator';
import { EmptyState } from '@/components/feedback/empty-state';
import {
  Search,
  UserPlus,
  Eye,
  GraduationCap,
  BookOpen,
  Phone,
  CheckCircle2,
  Users,
} from 'lucide-react';

export function TeachersWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [teachers, setTeachers] = useState<TeacherRecord[]>(SAMPLE_TEACHERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('ALL');

  const [selectedTeacher, setSelectedTeacher] = useState<TeacherRecord | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addSuccessMessage, setAddSuccessMessage] = useState<string | null>(null);

  // Add form state
  const [formData, setFormData] = useState({
    nameBn: '',
    nameEn: '',
    phone: '',
    role: 'TEACHER' as UserRole,
    roleTitleBn: 'সহকারী শিক্ষক',
    roleTitleEn: 'Assistant Teacher',
    subjects: '',
    classesAssigned: '',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Head Teacher and Assistant Head Teacher can add staff per D04
  const canManageTeachers = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER'].includes(currentRole);

  const filteredTeachers = useMemo(() => {
    return teachers.filter((t) => {
      const matchesSearch =
        searchQuery.trim() === '' ||
        t.nameBn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.nameEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.phone.includes(searchQuery) ||
        t.subjects.some((s) => s.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesRole = selectedRole === 'ALL' || t.role === selectedRole;

      return matchesSearch && matchesRole;
    });
  }, [teachers, searchQuery, selectedRole]);

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleAddTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!formData.nameBn.trim()) {
      errors.nameBn = isBn ? 'শিক্ষক/স্টাফের বাংলা নাম আবশ্যক' : 'Bangla name is required';
    }
    if (!formData.nameEn.trim()) {
      errors.nameEn = isBn ? 'শিক্ষক/স্টাফের ইংরেজি নাম আবশ্যক' : 'English name is required';
    }
    if (!formData.phone.trim() || !/^01[3-9]\d{8}$/.test(formData.phone.trim())) {
      errors.phone = isBn
        ? 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন'
        : 'Valid 11-digit mobile number required';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const newTeacher: TeacherRecord = {
      id: `tch-${Date.now()}`,
      nameBn: formData.nameBn.trim(),
      nameEn: formData.nameEn.trim(),
      phone: formData.phone.trim(),
      role: formData.role,
      roleTitleBn: formData.roleTitleBn.trim() || 'সহকারী শিক্ষক',
      roleTitleEn: formData.roleTitleEn.trim() || 'Assistant Teacher',
      subjects: formData.subjects
        ? formData.subjects.split(',').map((s) => s.trim())
        : ['সাধারণ পাঠদান'],
      classesAssigned: formData.classesAssigned
        ? formData.classesAssigned.split(',').map((c) => c.trim())
        : ['সকল শ্রেণি'],
      status: 'ACTIVE',
      joinDate: '২০২৬-১১-০১',
    };

    setTeachers((prev) => [newTeacher, ...prev]);
    setIsAddModalOpen(false);
    setAddSuccessMessage(
      isBn
        ? `${newTeacher.nameBn} সফলভাবে শিক্ষক/স্টাফ তালিকায় যুক্ত হয়েছেন।`
        : `${newTeacher.nameEn} added successfully to staff directory.`,
    );

    setFormData({
      nameBn: '',
      nameEn: '',
      phone: '',
      role: 'TEACHER',
      roleTitleBn: 'সহকারী শিক্ষক',
      roleTitleEn: 'Assistant Teacher',
      subjects: '',
      classesAssigned: '',
    });
    setFormErrors({});

    setTimeout(() => setAddSuccessMessage(null), 5000);
  };

  return (
    <div className="space-y-6">
      {/* Success notification */}
      {addSuccessMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{addSuccessMessage}</span>
        </div>
      )}

      {/* Controls */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isBn
                    ? 'নাম, মোবাইল নম্বর বা বিষয় দিয়ে খুঁজুন...'
                    : 'Search by teacher name, phone or subject...'
                }
                className="h-10 pl-9 text-sm"
                aria-label={isBn ? 'শিক্ষক খুঁজুন' : 'Search teachers'}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-48">
                <Select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  options={[
                    { value: 'ALL', label: isBn ? 'সকল পদবি' : 'All Designations' },
                    { value: 'HEAD_TEACHER', label: isBn ? 'প্রধান শিক্ষক' : 'Head Teacher' },
                    {
                      value: 'ASSISTANT_HEAD_TEACHER',
                      label: isBn ? 'সহকারী প্রধান শিক্ষক' : 'Asst Head Teacher',
                    },
                    { value: 'TEACHER', label: isBn ? 'সহকারী শিক্ষক' : 'Teacher' },
                    { value: 'AUTHORIZED_STAFF', label: isBn ? 'অনুমোদিত স্টাফ' : 'Staff' },
                  ]}
                  aria-label={isBn ? 'পদবি ফিল্টার' : 'Filter by Role'}
                />
              </div>

              {canManageTeachers && (
                <Button
                  variant="primary"
                  className="h-10 gap-1.5"
                  onClick={() => setIsAddModalOpen(true)}
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{isBn ? 'নতুন শিক্ষক/স্টাফ' : 'Add Teacher'}</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              {isBn
                ? `মোট শিক্ষক ও স্টাফ: ${teachers.length} জন (প্রদর্শিত: ${filteredTeachers.length} জন)`
                : `Total Teachers & Staff: ${teachers.length} (Showing: ${filteredTeachers.length})`}
            </span>
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              {isBn ? 'অনুমোদিত শিক্ষক কাঠামো ও পদবণ্টন' : 'Approved Academic Faculty Matrix'}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Teachers Directory Grid */}
      {filteredTeachers.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো শিক্ষক বা স্টাফ পাওয়া যায়নি' : 'No faculty found'}
          description={
            isBn
              ? 'আপনার অনুসন্ধান বা ফিল্টারের সাথে মেলে এমন কোনো রেকর্ড নেই।'
              : 'No records match your search or filter criteria.'
          }
          icon={<Users className="h-6 w-6" />}
          actionLabel={isBn ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
          onAction={() => {
            setSearchQuery('');
            setSelectedRole('ALL');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredTeachers.map((teacher) => (
            <Card
              key={teacher.id}
              className="border-slate-200 bg-white shadow-xs transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {teacher.nameBn.charAt(0)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {isBn ? teacher.nameBn : teacher.nameEn}
                      </h3>
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {isBn ? teacher.roleTitleBn : teacher.roleTitleEn}
                      </p>
                    </div>
                  </div>
                  <StatusIndicator
                    status={teacher.status === 'ACTIVE' ? 'active' : 'inactive'}
                    label={
                      teacher.status === 'ACTIVE'
                        ? isBn
                          ? 'কর্মরত'
                          : 'Active'
                        : isBn
                          ? 'ছুটিতে'
                          : 'On Leave'
                    }
                  />
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="font-mono">{teacher.phone}</span>
                  </div>

                  <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                    <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="line-clamp-1">
                      {teacher.subjects.length > 0
                        ? teacher.subjects.join(', ')
                        : isBn
                          ? 'সাধারণ প্রশাসনিক দায়িত্ব'
                          : 'Administrative Duties'}
                    </span>
                  </div>

                  <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                    <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="line-clamp-1">
                      {teacher.classesAssigned.length > 0
                        ? teacher.classesAssigned.join(', ')
                        : isBn
                          ? 'কোনো শ্রেণি বরাদ্দ নেই'
                          : 'No class assigned'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400">
                    {isBn ? 'যোগদান:' : 'Joined:'} {teacher.joinDate}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 text-xs"
                    onClick={() => setSelectedTeacher(teacher)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{isBn ? 'প্রোফাইল' : 'Profile'}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Teacher Profile Drawer */}
      <Drawer open={!!selectedTeacher} onOpenChange={(open) => !open && setSelectedTeacher(null)}>
        <DrawerContent onClose={() => setSelectedTeacher(null)}>
          <DrawerHeader>
            <DrawerTitle>
              {selectedTeacher
                ? isBn
                  ? `${selectedTeacher.nameBn}-এর শিক্ষক প্রোফাইল`
                  : `${selectedTeacher.nameEn} Faculty Profile`
                : ''}
            </DrawerTitle>
            <DrawerDescription>
              {isBn ? 'শিক্ষক ও স্টাফ বিস্তারিত তথ্যাবলি' : 'Teacher Assignments & Contact'}
            </DrawerDescription>
          </DrawerHeader>

          {selectedTeacher && (
            <div className="space-y-6 pt-2">
              <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-600 text-2xl font-bold text-white shadow-sm">
                  {selectedTeacher.nameBn.charAt(0)}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? selectedTeacher.nameBn : selectedTeacher.nameEn}
                  </h3>
                  <p className="font-mono text-xs text-slate-500">{selectedTeacher.phone}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge variant="primary" className="text-xs">
                      {isBn ? selectedTeacher.roleTitleBn : selectedTeacher.roleTitleEn}
                    </Badge>
                    <StatusIndicator
                      status={selectedTeacher.status === 'ACTIVE' ? 'active' : 'inactive'}
                      label={
                        selectedTeacher.status === 'ACTIVE'
                          ? isBn
                            ? 'কর্মরত'
                            : 'Active'
                          : isBn
                            ? 'ছুটিতে'
                            : 'On Leave'
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-bold tracking-wider text-slate-700 uppercase dark:text-slate-200">
                  {isBn ? 'পাঠদানের বিষয়সমূহ (Subjects Taught)' : 'Subjects Taught'}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedTeacher.subjects.map((sub, i) => (
                    <Badge key={i} variant="default" className="text-xs">
                      {sub}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-bold tracking-wider text-slate-700 uppercase dark:text-slate-200">
                  {isBn ? 'দায়িত্বপ্রাপ্ত শ্রেণিসমূহ (Assigned Classes)' : 'Assigned Classes'}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedTeacher.classesAssigned.map((cls, i) => (
                    <Badge key={i} variant="outline" className="text-xs">
                      {cls}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                <span className="font-semibold">
                  {isBn ? 'নিরাপত্তা ও ভূমিকা:' : 'Access & Scope:'}
                </span>
                <p className="mt-1">
                  {isBn
                    ? `D04 পারমিশন ম্যাট্রিক্স অনুসারে ${selectedTeacher.roleTitleBn} হিসেবে উপস্থিতি গ্রহণ, পরীক্ষার নম্বর প্রদান এবং ক্লাস নোট আপলোড করার অনুমোদন সংরক্ষিত।`
                    : `Authorized for attendance recording, marks entry, and study notes publishing per D04 permission matrix.`}
                </p>
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>

      {/* Add Teacher Dialog */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent onClose={() => setIsAddModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'নতুন শিক্ষক বা স্টাফ যুক্ত করুন' : 'Add New Teacher / Staff'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'প্রতিষ্ঠান অনবোর্ডিং ও বিষয় বণ্টনের জন্য সঠিক তথ্য প্রদান করুন।'
                : 'Enter faculty profile and teaching assignment information.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddTeacher} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'পূর্ণ নাম (বাংলায়) *' : 'Full Name (Bangla) *'}
                </label>
                <Input
                  value={formData.nameBn}
                  onChange={(e) => handleInputChange('nameBn', e.target.value)}
                  placeholder="যেমন: আহমদ উল্লাহ"
                  error={formErrors.nameBn}
                />
                {formErrors.nameBn && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.nameBn}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'পূর্ণ নাম (ইংরেজিতে) *' : 'Full Name (English) *'}
                </label>
                <Input
                  value={formData.nameEn}
                  onChange={(e) => handleInputChange('nameEn', e.target.value)}
                  placeholder="e.g. Ahmad Ullah"
                  error={formErrors.nameEn}
                />
                {formErrors.nameEn && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.nameEn}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'মোবাইল নম্বর *' : 'Mobile Phone *'}
                </label>
                <Input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => handleInputChange('phone', e.target.value)}
                  placeholder="017XXXXXXXX"
                  error={formErrors.phone}
                />
                {formErrors.phone && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.phone}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'পদবি ও ভূমিকা *' : 'Role & Designation *'}
                </label>
                <Select
                  value={formData.role}
                  onChange={(e) => {
                    const role = e.target.value as UserRole;
                    handleInputChange('role', role);
                    if (role === 'TEACHER') {
                      handleInputChange('roleTitleBn', 'সহকারী শিক্ষক');
                      handleInputChange('roleTitleEn', 'Assistant Teacher');
                    } else if (role === 'AUTHORIZED_STAFF') {
                      handleInputChange('roleTitleBn', 'অফিস সহকারী ও হিসাব রক্ষক');
                      handleInputChange('roleTitleEn', 'Office Staff & Clerk');
                    }
                  }}
                  options={[
                    { value: 'TEACHER', label: isBn ? 'সহকারী শিক্ষক' : 'Teacher' },
                    {
                      value: 'ASSISTANT_HEAD_TEACHER',
                      label: isBn ? 'সহকারী প্রধান শিক্ষক' : 'Asst Head Teacher',
                    },
                    { value: 'AUTHORIZED_STAFF', label: isBn ? 'অনুমোদিত স্টাফ' : 'Staff' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'পাঠদানের বিষয়সমূহ (কমা দিয়ে লিখুন)' : 'Subjects (Comma-separated)'}
              </label>
              <Input
                value={formData.subjects}
                onChange={(e) => handleInputChange('subjects', e.target.value)}
                placeholder="যেমন: পদার্থবিজ্ঞান, সাধারণ বিজ্ঞান"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'বরাদ্দকৃত শ্রেণিসমূহ (কমা দিয়ে লিখুন)' : 'Assigned Classes (Comma-separated)'}
              </label>
              <Input
                value={formData.classesAssigned}
                onChange={(e) => handleInputChange('classesAssigned', e.target.value)}
                placeholder="যেমন: ৯ম শ্রেণি, ১০ম শ্রেণি"
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'সংরক্ষণ করুন' : 'Save Faculty'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
