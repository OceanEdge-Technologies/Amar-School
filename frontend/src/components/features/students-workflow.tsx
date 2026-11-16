'use client';

import React, { useState, useMemo } from 'react';
import { SAMPLE_STUDENTS } from '@/fixtures/sample-students';
import { StudentRecord } from '@/types/data-grid';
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
import { Search, UserPlus, Eye, CheckCircle2, Users, FileText } from 'lucide-react';

export function StudentsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [students, setStudents] = useState<StudentRecord[]>(SAMPLE_STUDENTS);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  // Drawer & Dialog states
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addSuccessMessage, setAddSuccessMessage] = useState<string | null>(null);

  // Add Form state
  const [formData, setFormData] = useState({
    nameBn: '',
    nameEn: '',
    rollNumber: '',
    classNameBn: '১০ম শ্রেণি',
    guardianName: '',
    guardianPhone: '',
    enrollmentDate: '2026-01-10',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Allowed to enroll: Head Teacher, Assistant Head Teacher, Authorized Staff
  const canEnroll = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'AUTHORIZED_STAFF'].includes(
    currentRole,
  );

  // Filtering
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchesSearch =
        searchQuery.trim() === '' ||
        s.nameBn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.nameEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.studentId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.rollNumber.toString().includes(searchQuery);

      const matchesClass = selectedClass === 'ALL' || s.classNameBn.includes(selectedClass);
      const matchesStatus = selectedStatus === 'ALL' || s.status === selectedStatus;

      return matchesSearch && matchesClass && matchesStatus;
    });
  }, [students, searchQuery, selectedClass, selectedStatus]);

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

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!formData.nameBn.trim()) {
      errors.nameBn = isBn ? 'শিক্ষার্থীর বাংলা নাম আবশ্যক' : 'Bangla name is required';
    }
    if (!formData.nameEn.trim()) {
      errors.nameEn = isBn ? 'শিক্ষার্থীর ইংরেজি নাম আবশ্যক' : 'English name is required';
    }
    if (!formData.rollNumber || isNaN(Number(formData.rollNumber))) {
      errors.rollNumber = isBn ? 'সঠিক রোল নম্বর দিন' : 'Valid roll number is required';
    }
    if (!formData.guardianName.trim()) {
      errors.guardianName = isBn ? 'অভিভাবকের নাম আবশ্যক' : 'Guardian name is required';
    }
    if (!formData.guardianPhone.trim() || !/^01[3-9]\d{8}$/.test(formData.guardianPhone.trim())) {
      errors.guardianPhone = isBn
        ? 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)'
        : 'Valid 11-digit mobile number required (e.g. 017XXXXXXXX)';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const newStudent: StudentRecord = {
      id: `std-${Date.now()}`,
      studentId: `ST-2026-${1000 + students.length + 1}`,
      nameBn: formData.nameBn.trim(),
      nameEn: formData.nameEn.trim(),
      rollNumber: Number(formData.rollNumber),
      classId: 'cls-001',
      classNameBn: formData.classNameBn,
      classNameEn: formData.classNameBn === '১০ম শ্রেণি' ? 'Class 10' : 'Class 9',
      institutionType: 'SCHOOL',
      status: 'ACTIVE',
      guardianName: formData.guardianName.trim(),
      guardianPhone: formData.guardianPhone.trim(),
      enrollmentDate: formData.enrollmentDate,
    };

    setStudents((prev) => [newStudent, ...prev]);
    setIsAddModalOpen(false);
    setAddSuccessMessage(
      isBn
        ? `শিক্ষার্থী ${newStudent.nameBn} সফলভাবে তালিকাভুক্ত হয়েছে (আইডি: ${newStudent.studentId})।`
        : `Student ${newStudent.nameEn} enrolled successfully (ID: ${newStudent.studentId}).`,
    );

    // Reset form
    setFormData({
      nameBn: '',
      nameEn: '',
      rollNumber: '',
      classNameBn: '১০ম শ্রেণি',
      guardianName: '',
      guardianPhone: '',
      enrollmentDate: '2026-01-10',
    });
    setFormErrors({});

    setTimeout(() => setAddSuccessMessage(null), 5000);
  };

  const handleToggleStatus = (id: string) => {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === id) {
          const nextStatus = s.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
          const updated = { ...s, status: nextStatus as 'ACTIVE' | 'INACTIVE' };
          if (selectedStudent?.id === id) {
            setSelectedStudent(updated);
          }
          return updated;
        }
        return s;
      }),
    );
  };

  return (
    <div className="space-y-6">
      {/* Success notification banner */}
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

      {/* Top Controls: Search, Filters, and Add Student Action */}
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
                  isBn ? 'নাম, আইডি বা রোল দিয়ে খুঁজুন...' : 'Search by student name, ID or roll...'
                }
                className="h-10 pl-9 text-sm"
                aria-label={isBn ? 'শিক্ষার্থী খুঁজুন' : 'Search students'}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-36">
                <Select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  options={[
                    { value: 'ALL', label: isBn ? 'সকল শ্রেণি' : 'All Classes' },
                    { value: '১০ম', label: isBn ? '১০ম শ্রেণি' : 'Class 10' },
                    { value: '৯ম', label: isBn ? '৯ম শ্রেণি' : 'Class 9' },
                    { value: '৮ম', label: isBn ? '৮ম শ্রেণি' : 'Class 8' },
                  ]}
                  aria-label={isBn ? 'শ্রেণি ফিল্টার' : 'Filter by Class'}
                />
              </div>

              <div className="w-36">
                <Select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  options={[
                    { value: 'ALL', label: isBn ? 'সকল স্ট্যাটাস' : 'All Statuses' },
                    { value: 'ACTIVE', label: isBn ? 'সক্রিয়' : 'Active' },
                    { value: 'INACTIVE', label: isBn ? 'নিষ্ক্রিয়' : 'Inactive' },
                  ]}
                  aria-label={isBn ? 'স্ট্যাটাস ফিল্টার' : 'Filter by Status'}
                />
              </div>

              {canEnroll && (
                <Button
                  variant="primary"
                  className="h-10 gap-1.5"
                  onClick={() => setIsAddModalOpen(true)}
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{isBn ? 'শিক্ষার্থী ভর্তি' : 'Enroll Student'}</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              {isBn
                ? `মোট তালিকাভুক্ত শিক্ষার্থী: ${students.length} জন (প্রদর্শিত: ${filteredStudents.length} জন)`
                : `Total Enrolled: ${students.length} (Showing: ${filteredStudents.length})`}
            </span>
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              {isBn ? '২০২৬ শিক্ষাবর্ষ — নিয়মিত রেকর্ড' : 'Academic Year 2026 — Verified Roster'}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Students Data Grid / List */}
      {filteredStudents.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো শিক্ষার্থী পাওয়া যায়নি' : 'No students found'}
          description={
            isBn
              ? 'আপনার ফিল্টার বা অনুসন্ধানের সাথে মেলে এমন কোনো রেকর্ড নেই।'
              : 'No records match your search or filter criteria.'
          }
          icon={<Users className="h-6 w-6" />}
          actionLabel={isBn ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
          onAction={() => {
            setSearchQuery('');
            setSelectedClass('ALL');
            setSelectedStatus('ALL');
          }}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th scope="col" className="px-4 py-3.5">
                    {isBn ? 'রোল' : 'Roll'}
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    {isBn ? 'শিক্ষার্থীর নাম ও আইডি' : 'Student Name & ID'}
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    {isBn ? 'শ্রেণি' : 'Class'}
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    {isBn ? 'অভিভাবকের তথ্য' : 'Guardian Details'}
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-center">
                    {isBn ? 'অবস্থা' : 'Status'}
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    {isBn ? 'পদক্ষেপ' : 'Action'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.map((student) => (
                  <tr
                    key={student.id}
                    className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      #{student.rollNumber}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {isBn ? student.nameBn : student.nameEn}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {student.studentId} • {isBn ? student.nameEn : student.nameBn}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {isBn ? student.classNameBn : student.classNameEn}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      <div>{student.guardianName}</div>
                      <div className="font-mono text-slate-500">{student.guardianPhone}</div>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <StatusIndicator
                        status={student.status === 'ACTIVE' ? 'active' : 'inactive'}
                        label={
                          student.status === 'ACTIVE'
                            ? isBn
                              ? 'সক্রিয়'
                              : 'Active'
                            : isBn
                              ? 'নিষ্ক্রিয়'
                              : 'Inactive'
                        }
                      />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 text-xs"
                        onClick={() => setSelectedStudent(student)}
                        aria-label={
                          isBn
                            ? `${student.nameBn}-এর বিস্তারিত দেখুন`
                            : `View details for ${student.nameEn}`
                        }
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{isBn ? 'বিস্তারিত' : 'Details'}</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Student Details Drawer */}
      <Drawer open={!!selectedStudent} onOpenChange={(open) => !open && setSelectedStudent(null)}>
        <DrawerContent onClose={() => setSelectedStudent(null)}>
          <DrawerHeader>
            <DrawerTitle>
              {selectedStudent
                ? isBn
                  ? `${selectedStudent.nameBn}-এর প্রোফাইল`
                  : `${selectedStudent.nameEn}'s Profile`
                : ''}
            </DrawerTitle>
            <DrawerDescription>
              {isBn ? 'শিক্ষার্থীর ব্যক্তিগত ও প্রাতিষ্ঠানিক তথ্য' : 'Student Record Details'}
            </DrawerDescription>
          </DrawerHeader>

          {selectedStudent && (
            <div className="space-y-6 pt-2">
              <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-xl font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {selectedStudent.nameBn.charAt(0)}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isBn ? selectedStudent.nameBn : selectedStudent.nameEn}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedStudent.studentId} •{' '}
                    {isBn ? selectedStudent.nameEn : selectedStudent.nameBn}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge
                      variant={selectedStudent.status === 'ACTIVE' ? 'success' : 'default'}
                      className="text-xs"
                    >
                      {selectedStudent.status === 'ACTIVE'
                        ? isBn
                          ? 'সক্রিয় শিক্ষার্থী'
                          : 'Active Student'
                        : isBn
                          ? 'নিষ্ক্রিয়'
                          : 'Inactive'}
                    </Badge>
                    <span className="text-xs text-slate-500">
                      {isBn ? 'রোল:' : 'Roll:'} #{selectedStudent.rollNumber}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                <div className="space-y-1 rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                  <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    {isBn ? 'শ্রেণি ও বিভাগ' : 'Class & Section'}
                  </span>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {isBn ? selectedStudent.classNameBn : selectedStudent.classNameEn}
                  </p>
                </div>

                <div className="space-y-1 rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                  <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    {isBn ? 'ভর্তির তারিখ' : 'Enrollment Date'}
                  </span>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {selectedStudent.enrollmentDate}
                  </p>
                </div>

                <div className="space-y-1 rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                  <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    {isBn ? 'অভিভাবকের নাম' : 'Guardian Name'}
                  </span>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {selectedStudent.guardianName}
                  </p>
                </div>

                <div className="space-y-1 rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                  <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    {isBn ? 'অভিভাবকের মোবাইল নম্বর' : 'Guardian Mobile'}
                  </span>
                  <p className="font-mono text-sm font-medium text-slate-800 dark:text-slate-200">
                    {selectedStudent.guardianPhone}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200/60 bg-amber-50/50 p-4 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <FileText className="h-4 w-4" />
                  <span>{isBn ? 'প্রাতিষ্ঠানিক নথি ও রেকর্ডস' : 'Institutional Records'}</span>
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {isBn
                    ? 'জন্ম নিবন্ধন সনদ ও পূর্ববর্তী পরীক্ষার ট্রান্সক্রিপ্ট সংরক্ষিত আছে। D04 পারমিশন অনুযায়ী শুধুমাত্র অনুমোদিত স্টাফ ও প্রধান শিক্ষক নথি ব্যবস্থাপনা করতে পারবেন।'
                    : 'Birth certificate and academic transcripts archived. Document management restricted to Authorized Staff & Head Teacher per D04.'}
                </p>
              </div>

              {canEnroll && (
                <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                  <span className="text-xs text-slate-500">
                    {isBn ? 'শিক্ষার্থীর অবস্থা পরিবর্তন:' : 'Change student status:'}
                  </span>
                  <Button
                    variant={selectedStudent.status === 'ACTIVE' ? 'destructive' : 'primary'}
                    size="sm"
                    onClick={() => handleToggleStatus(selectedStudent.id)}
                  >
                    {selectedStudent.status === 'ACTIVE'
                      ? isBn
                        ? 'নিষ্ক্রিয় করুন'
                        : 'Deactivate'
                      : isBn
                        ? 'সক্রিয় করুন'
                        : 'Activate'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DrawerContent>
      </Drawer>

      {/* Add / Enroll Student Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent onClose={() => setIsAddModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন শিক্ষার্থী ভর্তি ও তথ্যভুক্তি' : 'Enroll New Student'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? '২০২৬ শিক্ষাবর্ষের জন্য শিক্ষার্থীর তথ্য সতর্কতার সাথে পূরণ করুন।'
                : 'Fill in the student details for Academic Year 2026.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddStudent} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শিক্ষার্থীর নাম (বাংলায়) *' : 'Student Name (Bangla) *'}
                </label>
                <Input
                  value={formData.nameBn}
                  onChange={(e) => handleInputChange('nameBn', e.target.value)}
                  placeholder="যেমন: তানভীর হাসান"
                  error={formErrors.nameBn}
                />
                {formErrors.nameBn && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.nameBn}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শিক্ষার্থীর নাম (ইংরেজিতে) *' : 'Student Name (English) *'}
                </label>
                <Input
                  value={formData.nameEn}
                  onChange={(e) => handleInputChange('nameEn', e.target.value)}
                  placeholder="e.g. Tanvir Hasan"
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
                  {isBn ? 'শ্রেণি *' : 'Class *'}
                </label>
                <Select
                  value={formData.classNameBn}
                  onChange={(e) => handleInputChange('classNameBn', e.target.value)}
                  options={[
                    { value: '১০ম শ্রেণি', label: isBn ? '১০ম শ্রেণি' : 'Class 10' },
                    { value: '৯ম শ্রেণি', label: isBn ? '৯ম শ্রেণি' : 'Class 9' },
                    { value: '৮ম শ্রেণি', label: isBn ? '৮ম শ্রেণি' : 'Class 8' },
                  ]}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'রোল নম্বর *' : 'Roll Number *'}
                </label>
                <Input
                  type="number"
                  min="1"
                  value={formData.rollNumber}
                  onChange={(e) => handleInputChange('rollNumber', e.target.value)}
                  placeholder="যেমন: 12"
                  error={formErrors.rollNumber}
                />
                {formErrors.rollNumber && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.rollNumber}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'অভিভাবকের নাম *' : 'Guardian Name *'}
                </label>
                <Input
                  value={formData.guardianName}
                  onChange={(e) => handleInputChange('guardianName', e.target.value)}
                  placeholder="যেমন: মোঃ রফিকুল ইসলাম"
                  error={formErrors.guardianName}
                />
                {formErrors.guardianName && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.guardianName}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'অভিভাবকের মোবাইল নম্বর *' : 'Guardian Mobile Phone *'}
                </label>
                <Input
                  type="tel"
                  value={formData.guardianPhone}
                  onChange={(e) => handleInputChange('guardianPhone', e.target.value)}
                  placeholder="017XXXXXXXX"
                  error={formErrors.guardianPhone}
                />
                {formErrors.guardianPhone && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.guardianPhone}</p>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'ভর্তির তারিখ' : 'Enrollment Date'}
              </label>
              <Input
                type="date"
                value={formData.enrollmentDate}
                onChange={(e) => handleInputChange('enrollmentDate', e.target.value)}
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'ভর্তি সম্পন্ন করুন' : 'Confirm Enrollment'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
