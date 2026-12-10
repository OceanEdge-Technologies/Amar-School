'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StudentRecord } from '@/types/data-grid';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import { getApiErrorMessage } from '@/lib/api/errors';
import { studentImportService, studentService } from '@/lib/api/student-service';
import {
  AcademicClassRecord,
  AcademicYearRecord,
  EnrollmentRecord,
  StudentProfileRecord,
} from '@/lib/api/types';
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
  CheckCircle2,
  Users,
  FileText,
  TrendingUp,
  UserMinus,
  RefreshCw,
  Upload,
} from 'lucide-react';

function mapProfileToStudentRecord(profile: StudentProfileRecord): StudentRecord {
  return {
    id: profile.id,
    userId: profile.user_id,
    academicYearId: profile.academic_year_id || null,
    studentId: profile.student_id,
    nameBn: profile.name_bn || profile.name_en,
    nameEn: profile.name_en || profile.name_bn,
    rollNumber: Number(profile.roll_number) || 0,
    classId: profile.class_id || 'cls-001',
    classNameBn: profile.class_name || 'সাধারণ শ্রেণি',
    classNameEn: profile.class_name || 'General Class',
    institutionType: 'SCHOOL',
    status: profile.is_archived
      ? 'WITHDRAWN'
      : (profile.status as 'ACTIVE' | 'INACTIVE' | 'PROMOTED' | 'WITHDRAWN') || 'ACTIVE',
    guardianName: profile.primary_guardian_name || '',
    guardianPhone: profile.primary_guardian_phone || profile.emergency_contact || '',
    contactPhone: profile.contact_phone || '',
    enrollmentDate: profile.created_at ? profile.created_at.slice(0, 10) : '2026-01-10',
  };
}

function attachEnrollment(record: StudentRecord, enrollments: EnrollmentRecord[]): StudentRecord {
  const active = enrollments.find(
    (enrollment) =>
      Number(enrollment.student) === Number(record.userId) && enrollment.status === 'ACTIVE',
  );
  if (!active) return record;
  return {
    ...record,
    enrollmentId: active.id,
    classId: active.class_grade || active.academic_class || record.classId,
    academicYearId: active.academic_year || record.academicYearId,
  };
}

export function StudentsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRecord[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearRecord[]>([]);
  const [classes, setClasses] = useState<AcademicClassRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  // Drawer & Dialog states
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [isBulkPromoteModalOpen, setIsBulkPromoteModalOpen] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<
    import('@/lib/api/types').StudentImportPreview | null
  >(null);
  const [isImporting, setIsImporting] = useState(false);

  // Add Form state (Fixture-driven demographic CRUD per OCE-38 boundary)
  const [formData, setFormData] = useState({
    nameBn: '',
    nameEn: '',
    rollNumber: '',
    classNameBn: '',
    guardianName: '',
    guardianPhone: '',
    phoneNumber: '',
    contactPhone: '',
    enrollmentDate: '2026-01-10',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmingPhone, setIsConfirmingPhone] = useState(false);

  // Promotion Form state (Live backend endpoint integration)
  const [promotionData, setPromotionData] = useState({
    targetAcademicYear: '',
    targetAcademicYearId: '',
    targetClassId: '',
    targetClassName: '',
    newRollNumber: '',
    remarks: '',
  });

  // Bulk Promotion Form state
  const [bulkPromotionData, setBulkPromotionData] = useState({
    sourceClassId: '',
    sourceClassName: '',
    targetClassId: '',
    targetClassName: '',
    sourceAcademicYearId: '',
    targetAcademicYearId: '',
  });

  // Allowed to enroll/promote: Head Teacher, Assistant Head Teacher, Authorized Staff
  const canManageEnrollments = [
    'HEAD_TEACHER',
    'ASSISTANT_HEAD_TEACHER',
    'AUTHORIZED_STAFF',
    'COACHING_DIRECTOR',
  ].includes(currentRole);

  const activeAcademicYear =
    academicYears.find((year) => year.is_active) || academicYears[0] || null;
  const plannedAcademicYear =
    academicYears.find(
      (year) => activeAcademicYear && year.start_date > activeAcademicYear.start_date,
    ) || activeAcademicYear;
  const yearOptions = academicYears.map((year) => ({ value: year.id, label: year.name }));
  const classOptions = classes.map((academicClass) => ({
    value: academicClass.id,
    label: academicClass.name,
  }));

  const fetchLiveEnrollments = useCallback(async () => {
    setIsLoading(true);
    try {
      const [studentsRes, enrollmentsRes, yearsRes, classesRes] = await Promise.allSettled([
        studentService.getStudents(),
        academicService.getEnrollments(),
        academicService.getAcademicYears(),
        academicService.getClasses({ is_active: true }),
      ]);
      if (enrollmentsRes.status === 'fulfilled' && enrollmentsRes.value?.length > 0) {
        setEnrollments(enrollmentsRes.value);
      }
      const liveEnrollments =
        enrollmentsRes.status === 'fulfilled' ? enrollmentsRes.value || [] : [];
      if (studentsRes.status === 'fulfilled' && studentsRes.value?.results?.length > 0) {
        setStudents(
          studentsRes.value.results.map((profile) =>
            attachEnrollment(mapProfileToStudentRecord(profile), liveEnrollments),
          ),
        );
      }
      if (yearsRes.status === 'fulfilled' && yearsRes.value?.length > 0) {
        setAcademicYears(yearsRes.value);
      }
      if (classesRes.status === 'fulfilled' && classesRes.value?.length > 0) {
        setClasses(classesRes.value);
      }
    } catch {
      // Graceful fallback to initial fixture students
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function initialize() {
      try {
        const [studentsRes, enrollmentsRes, yearsRes, classesRes] = await Promise.allSettled([
          studentService.getStudents(),
          academicService.getEnrollments(),
          academicService.getAcademicYears(),
          academicService.getClasses({ is_active: true }),
        ]);
        if (!isMounted) return;
        const liveEnrollments =
          enrollmentsRes.status === 'fulfilled' ? enrollmentsRes.value || [] : [];
        if (studentsRes.status === 'fulfilled' && studentsRes.value?.results?.length > 0) {
          setStudents(
            studentsRes.value.results.map((profile) =>
              attachEnrollment(mapProfileToStudentRecord(profile), liveEnrollments),
            ),
          );
        }
        if (liveEnrollments.length > 0) {
          setEnrollments(liveEnrollments);
        }
        if (yearsRes.status === 'fulfilled' && yearsRes.value?.length > 0) {
          setAcademicYears(yearsRes.value);
        }
        if (classesRes.status === 'fulfilled' && classesRes.value?.length > 0) {
          setClasses(classesRes.value);
        }
      } catch {
        // Fallback
      }
    }

    void initialize();
    return () => {
      isMounted = false;
    };
  }, []);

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
    if (field === 'phoneNumber' || field === 'guardianPhone') {
      setIsConfirmingPhone(false);
    }
    if (submitError) {
      setSubmitError(null);
    }
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const openAddStudentModal = () => {
    setFormData({
      nameBn: '',
      nameEn: '',
      rollNumber: '',
      classNameBn: classes[0]?.name || '',
      guardianName: '',
      guardianPhone: '',
      phoneNumber: '',
      contactPhone: '',
      enrollmentDate: '2026-01-10',
    });
    setFormErrors({});
    setSubmitError(null);
    setIsConfirmingPhone(false);
    setIsAddModalOpen(true);
  };

  const handleAddStudent = async (e: React.FormEvent) => {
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
    if (
      !formData.guardianPhone.trim() ||
      !/^(?:\+?880|0)1[3-9]\d{8}$/.test(formData.guardianPhone.trim())
    ) {
      errors.guardianPhone = isBn
        ? 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)'
        : 'Valid 11-digit mobile number required (e.g. 017XXXXXXXX)';
    }
    if (
      formData.phoneNumber.trim() &&
      !/^(?:\+?880|0)1[3-9]\d{8}$/.test(formData.phoneNumber.trim())
    ) {
      errors.phoneNumber = isBn
        ? 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন অথবা খালি রাখুন'
        : 'Valid 11-digit mobile number required, or leave blank';
    }
    if (
      formData.contactPhone.trim() &&
      !/^(?:\+?880|0)1[3-9]\d{8}$/.test(formData.contactPhone.trim())
    ) {
      errors.contactPhone = isBn
        ? 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন অথবা খালি রাখুন'
        : 'Valid 11-digit mobile number required, or leave blank';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      setIsConfirmingPhone(false);
      return;
    }

    if (!isConfirmingPhone) {
      setSubmitError(null);
      setIsConfirmingPhone(true);
      return;
    }

    const fallbackStudent: StudentRecord = {
      id: `std-${Date.now()}`,
      studentId: `ST-2026-${1000 + students.length + 1}`,
      nameBn: formData.nameBn.trim(),
      nameEn: formData.nameEn.trim(),
      rollNumber: Number(formData.rollNumber),
      classId: 'cls-001',
      classNameBn: formData.classNameBn || classes[0]?.name || '১০ম শ্রেণি',
      classNameEn: formData.classNameBn || classes[0]?.name || 'Class 10',
      institutionType: 'SCHOOL',
      status: 'ACTIVE',
      guardianName: formData.guardianName.trim(),
      guardianPhone: formData.guardianPhone.trim(),
      contactPhone: formData.contactPhone.trim(),
      enrollmentDate: formData.enrollmentDate,
    };

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const matchedClass = classes.find((item) => item.name === formData.classNameBn) || classes[0];
      const activeYear = academicYears.find((item) => item.is_active) || academicYears[0];
      const created = await studentService.createStudent({
        student_id: fallbackStudent.studentId,
        name_bn: fallbackStudent.nameBn,
        name_en: fallbackStudent.nameEn,
        class_grade_id: matchedClass?.id,
        academic_year_id: activeYear?.id,
        roll_number: String(fallbackStudent.rollNumber),
        guardian_name: fallbackStudent.guardianName,
        guardian_phone: fallbackStudent.guardianPhone,
        phone_number: formData.phoneNumber.trim() || undefined,
        contact_phone: fallbackStudent.contactPhone || formData.phoneNumber.trim() || '',
      });
      const record = mapProfileToStudentRecord(created);
      setStudents((prev) => [record, ...prev]);
      setIsAddModalOpen(false);
      setIsConfirmingPhone(false);
      setFormData({
        nameBn: '',
        nameEn: '',
        rollNumber: '',
        classNameBn: classes[0]?.name || '',
        guardianName: '',
        guardianPhone: '',
        phoneNumber: '',
        contactPhone: '',
        enrollmentDate: '2026-01-10',
      });
      setFormErrors({});
      setActionSuccessMessage(
        isBn
          ? `শিক্ষার্থী ${record.nameBn} সফলভাবে তালিকাভুক্ত হয়েছে (আইডি: ${record.studentId})।`
          : `Student ${record.nameEn} enrolled successfully (ID: ${record.studentId}).`,
      );
      void fetchLiveEnrollments();
      setTimeout(() => setActionSuccessMessage(null), 5000);
    } catch (err) {
      setIsConfirmingPhone(false);
      setSubmitError(
        getApiErrorMessage(
          err,
          isBn ? 'bn' : 'en',
          isBn
            ? 'শিক্ষার্থী সংরক্ষণ করা যায়নি। ইনপুট যাচাই করে আবার চেষ্টা করুন।'
            : 'Could not save the student. Check the input and try again.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (id: string) => {
    const student = students.find((item) => item.id === id);
    if (!student) return;
    const nextStatus = student.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await studentService.updateStudent(id, { status: nextStatus });
      setStudents((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: nextStatus } : item)),
      );
      if (selectedStudent?.id === id) {
        setSelectedStudent({ ...selectedStudent, status: nextStatus });
      }
    } catch (err) {
      setActionSuccessMessage(
        isBn
          ? `অবস্থা পরিবর্তন ব্যর্থ: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Status change failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
      setTimeout(() => setActionSuccessMessage(null), 6000);
    }
  };

  const openStudentPromotion = (student: StudentRecord) => {
    const enrollment = enrollments.find(
      (item) => Number(item.student) === Number(student.userId) && item.status === 'ACTIVE',
    );
    const currentClass = classes.find((item) => item.id === student.classId);
    const targetClass =
      classes.find(
        (item) =>
          item.id !== currentClass?.id && (item.sort_order ?? 0) > (currentClass?.sort_order ?? 0),
      ) || classes[classes.length - 1];
    const sourceYear =
      academicYears.find(
        (year) => year.id === (enrollment?.academic_year || student.academicYearId),
      ) || activeAcademicYear;
    const targetYear =
      academicYears.find((year) => sourceYear && year.start_date > sourceYear.start_date) ||
      plannedAcademicYear;

    setSelectedStudent({
      ...student,
      enrollmentId: enrollment?.id || student.enrollmentId,
    });
    setPromotionData((prev) => ({
      ...prev,
      targetAcademicYear: targetYear?.name || '',
      targetAcademicYearId: targetYear?.id || '',
      targetClassId: targetClass?.id || '',
      targetClassName: targetClass?.name || '',
    }));
    setIsPromoteModalOpen(true);
  };

  // Promotion Handler (M5.1 / OCE-37 & OCE-80 verified endpoint)
  const handlePromoteStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    if (!selectedStudent.enrollmentId) {
      setActionSuccessMessage(
        isBn
          ? 'এই শিক্ষার্থীর কোনো সক্রিয় ভর্তি রেকর্ড পাওয়া যায়নি। আগে শিক্ষার্থীকে একটি শ্রেণিতে ভর্তি করুন।'
          : 'No active enrollment was found for this student. Enroll the student in a class first.',
      );
      setIsPromoteModalOpen(false);
      return;
    }

    try {
      await academicService.promoteStudent(selectedStudent.enrollmentId, {
        target_academic_year_id: promotionData.targetAcademicYearId,
        target_class_id: promotionData.targetClassId,
        new_roll_number: promotionData.newRollNumber,
        remarks: promotionData.remarks,
      });

      setStudents((prev) =>
        prev.map((s) => {
          if (s.id === selectedStudent.id) {
            return {
              ...s,
              classNameBn: promotionData.targetClassName,
              classNameEn: promotionData.targetClassName,
              academicYearId: promotionData.targetAcademicYearId,
              rollNumber: Number(promotionData.newRollNumber) || s.rollNumber,
            };
          }
          return s;
        }),
      );
      setActionSuccessMessage(
        isBn
          ? `${selectedStudent.nameBn}-কে সফলভাবে ${promotionData.targetClassName}-এ উত্তীর্ণ ও প্রমোশন করা হয়েছে।`
          : `${selectedStudent.nameEn} successfully promoted to ${promotionData.targetClassName}.`,
      );
      void fetchLiveEnrollments();
    } catch (err) {
      setActionSuccessMessage(
        isBn
          ? `প্রমোশন সম্পন্ন করা যায়নি: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Promotion failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setIsPromoteModalOpen(false);
      setSelectedStudent(null);
      setTimeout(() => setActionSuccessMessage(null), 6000);
    }
  };

  // Withdrawal Handler (M5.1 / OCE-37 verified endpoint)
  const handleWithdrawStudent = async (student: StudentRecord) => {
    const enrollment = enrollments.find(
      (item) => Number(item.student) === Number(student.userId) && item.status === 'ACTIVE',
    );
    const enrollmentId = student.enrollmentId || enrollment?.id;
    if (!enrollmentId) {
      setActionSuccessMessage(
        isBn
          ? 'এই শিক্ষার্থীর কোনো সক্রিয় ভর্তি রেকর্ড পাওয়া যায়নি।'
          : 'No active enrollment was found for this student.',
      );
      return;
    }

    try {
      await academicService.withdrawStudent(enrollmentId);
      setStudents((prev) =>
        prev.map((s) => (s.id === student.id ? { ...s, status: 'INACTIVE' as const } : s)),
      );
      if (selectedStudent?.id === student.id) {
        setSelectedStudent({ ...selectedStudent, status: 'INACTIVE' });
      }
      setActionSuccessMessage(
        isBn
          ? `শিক্ষার্থী ${student.nameBn}-এর ভর্তি রেকর্ড প্রত্যাহার (Withdrawn) হিসেবে চিহ্নিত হয়েছে।`
          : `Student ${student.nameEn} marked as withdrawn.`,
      );
      void fetchLiveEnrollments();
    } catch (err) {
      setActionSuccessMessage(
        isBn
          ? `ভর্তি প্রত্যাহার ব্যর্থ: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Withdrawal failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setTimeout(() => setActionSuccessMessage(null), 6000);
    }
  };

  const openBulkPromotion = () => {
    const sourceClass = classes.find((item) => item.sort_order === 9) || classes[0];
    const targetClass =
      classes.find(
        (item) =>
          item.id !== sourceClass?.id && (item.sort_order ?? 0) > (sourceClass?.sort_order ?? 0),
      ) || classes[classes.length - 1];
    setBulkPromotionData({
      sourceClassId: sourceClass?.id || '',
      sourceClassName: sourceClass?.name || '',
      targetClassId: targetClass?.id || '',
      targetClassName: targetClass?.name || '',
      sourceAcademicYearId: activeAcademicYear?.id || '',
      targetAcademicYearId: plannedAcademicYear?.id || '',
    });
    setIsBulkPromoteModalOpen(true);
  };

  // Bulk Promotion Handler (M5.1 / OCE-37 verified endpoint)
  const handleBulkPromote = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      await academicService.bulkPromote({
        source_class_id: bulkPromotionData.sourceClassId,
        source_academic_year_id: bulkPromotionData.sourceAcademicYearId,
        target_class_id: bulkPromotionData.targetClassId,
        target_academic_year_id: bulkPromotionData.targetAcademicYearId,
      });

      setStudents((prev) =>
        prev.map((s) => {
          if (s.classNameBn === bulkPromotionData.sourceClassName) {
            return {
              ...s,
              classNameBn: bulkPromotionData.targetClassName,
              classNameEn: bulkPromotionData.targetClassName,
            };
          }
          return s;
        }),
      );

      setIsBulkPromoteModalOpen(false);
      setActionSuccessMessage(
        isBn
          ? `${bulkPromotionData.sourceClassName} হতে সকল সক্রিয় শিক্ষার্থীকে ${bulkPromotionData.targetClassName}-এ ব্যাচ প্রমোশন সম্পন্ন হয়েছে।`
          : `Cohort successfully bulk-promoted from ${bulkPromotionData.sourceClassName} to ${bulkPromotionData.targetClassName}.`,
      );
      void fetchLiveEnrollments();
    } catch (err) {
      setIsBulkPromoteModalOpen(false);
      setActionSuccessMessage(
        isBn
          ? `ব্যাচ প্রমোশন ব্যর্থ: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Bulk promotion failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setTimeout(() => setActionSuccessMessage(null), 6000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Action notification banner */}
      {actionSuccessMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{actionSuccessMessage}</span>
        </div>
      )}

      {/* Top Controls: Search, Filters, and Actions */}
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

              {canManageEnrollments && (
                <>
                  <Button
                    variant="outline"
                    className="h-10 gap-1.5"
                    onClick={() => openBulkPromotion()}
                  >
                    <TrendingUp className="h-4 w-4 text-emerald-600" />
                    <span>{isBn ? 'ব্যাচ প্রমোশন' : 'Bulk Promote'}</span>
                  </Button>

                  <Button
                    variant="outline"
                    className="h-10 gap-1.5"
                    onClick={() => {
                      setImportPreview(null);
                      setImportFile(null);
                      setIsImportOpen(true);
                    }}
                  >
                    <Upload className="h-4 w-4 text-sky-600" />
                    <span>{isBn ? 'CSV আমদানি' : 'Import CSV'}</span>
                  </Button>

                  <Button variant="primary" className="h-10 gap-1.5" onClick={openAddStudentModal}>
                    <UserPlus className="h-4 w-4" />
                    <span>{isBn ? 'শিক্ষার্থী ভর্তি' : 'Enroll Student'}</span>
                  </Button>
                </>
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

      {/* Student Details Drawer with Promotion & Withdrawal Actions */}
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
                    {isBn ? 'শ্রেণি কাঠামো' : 'Class Grade'}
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

                <div className="space-y-1 rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                  <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    {isBn ? 'শিক্ষার্থীর মোবাইল (ঐচ্ছিক)' : 'Student Mobile (Optional)'}
                  </span>
                  <p className="font-mono text-sm font-medium text-slate-800 dark:text-slate-200">
                    {selectedStudent.contactPhone || '—'}
                  </p>
                </div>
              </div>

              {/* Verified Promotion & History Actions */}
              {canManageEnrollments && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1 border-emerald-600 text-xs text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500 dark:text-emerald-300"
                    onClick={() => openStudentPromotion(selectedStudent)}
                  >
                    <TrendingUp className="h-3.5 w-3.5" />
                    <span>{isBn ? 'পরবর্তী শ্রেণিতে উত্তীর্ণ (Promote)' : 'Promote Student'}</span>
                  </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    onClick={() => handleWithdrawStudent(selectedStudent)}
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    <span>{isBn ? 'ভর্তি প্রত্যাহার (Withdraw)' : 'Withdraw Enrollment'}</span>
                  </Button>
                </div>
              )}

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

              {canManageEnrollments && (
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

      {/* Add / Enroll Student Modal (Fixture-driven demographic CRUD) */}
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
            {submitError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200"
              >
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="add-student-name-bn"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'শিক্ষার্থীর নাম (বাংলায়) *' : 'Student Name (Bangla) *'}
                </label>
                <Input
                  id="add-student-name-bn"
                  value={formData.nameBn}
                  onChange={(e) => handleInputChange('nameBn', e.target.value)}
                  placeholder="যেমন: তানভীর হাসান"
                  error={formErrors.nameBn}
                />
              </div>

              <div>
                <label
                  htmlFor="add-student-name-en"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'শিক্ষার্থীর নাম (ইংরেজিতে) *' : 'Student Name (English) *'}
                </label>
                <Input
                  id="add-student-name-en"
                  value={formData.nameEn}
                  onChange={(e) => handleInputChange('nameEn', e.target.value)}
                  placeholder="e.g. Tanvir Hasan"
                  error={formErrors.nameEn}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="add-student-class"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'শ্রেণি *' : 'Class *'}
                </label>
                <Select
                  id="add-student-class"
                  value={formData.classNameBn || classes[0]?.name || '১০ম শ্রেণি'}
                  onChange={(e) => handleInputChange('classNameBn', e.target.value)}
                  options={
                    classes.length > 0
                      ? classes.map((c) => ({ value: c.name, label: c.name }))
                      : [
                          { value: '১০ম শ্রেণি', label: isBn ? '১০ম শ্রেণি' : 'Class 10' },
                          { value: '৯ম শ্রেণি', label: isBn ? '৯ম শ্রেণি' : 'Class 9' },
                          { value: '৮ম শ্রেণি', label: isBn ? '৮ম শ্রেণি' : 'Class 8' },
                        ]
                  }
                />
              </div>

              <div>
                <label
                  htmlFor="add-student-roll"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'রোল নম্বর *' : 'Roll Number *'}
                </label>
                <Input
                  id="add-student-roll"
                  type="number"
                  min="1"
                  value={formData.rollNumber}
                  onChange={(e) => handleInputChange('rollNumber', e.target.value)}
                  placeholder="যেমন: 12"
                  error={formErrors.rollNumber}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="add-student-guardian-name"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'অভিভাবকের নাম *' : 'Guardian Name *'}
                </label>
                <Input
                  id="add-student-guardian-name"
                  value={formData.guardianName}
                  onChange={(e) => handleInputChange('guardianName', e.target.value)}
                  placeholder="যেমন: মোঃ রফিকুল ইসলাম"
                  error={formErrors.guardianName}
                />
              </div>

              <div>
                <label
                  htmlFor="add-student-guardian-phone"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'অভিভাবকের মোবাইল নম্বর *' : 'Guardian Mobile Phone *'}
                </label>
                <Input
                  id="add-student-guardian-phone"
                  type="tel"
                  value={formData.guardianPhone}
                  onChange={(e) => handleInputChange('guardianPhone', e.target.value)}
                  placeholder="017XXXXXXXX"
                  error={formErrors.guardianPhone}
                />
              </div>

              <div>
                <label
                  htmlFor="add-student-account-phone"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn
                    ? 'শিক্ষার্থীর অ্যাকাউন্ট মোবাইল (ঐচ্ছিক, অনন্য)'
                    : 'Student Account Mobile (Optional, Unique)'}
                </label>
                <Input
                  id="add-student-account-phone"
                  type="tel"
                  value={formData.phoneNumber}
                  onChange={(e) => handleInputChange('phoneNumber', e.target.value)}
                  placeholder="018XXXXXXXX"
                  error={formErrors.phoneNumber}
                />
              </div>

              <div>
                <label
                  htmlFor="add-student-contact-phone"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'অতিরিক্ত যোগাযোগ নম্বর (ঐচ্ছিক)' : 'Secondary Contact Phone (Optional)'}
                </label>
                <Input
                  id="add-student-contact-phone"
                  type="tel"
                  value={formData.contactPhone}
                  onChange={(e) => handleInputChange('contactPhone', e.target.value)}
                  placeholder={isBn ? 'খালি রাখা যাবে' : 'May be left blank'}
                  error={formErrors.contactPhone}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="add-student-enroll-date"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'ভর্তির তারিখ' : 'Enrollment Date'}
              </label>
              <Input
                id="add-student-enroll-date"
                type="date"
                value={formData.enrollmentDate}
                onChange={(e) => handleInputChange('enrollmentDate', e.target.value)}
              />
            </div>

            {isConfirmingPhone && (
              <div
                role="alert"
                className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <p className="font-semibold">
                  {isBn
                    ? `আপনি কি নিশ্চিত মোবাইল নম্বর (${formData.phoneNumber.trim() || formData.guardianPhone.trim()}) সঠিক?`
                    : `Are you sure the mobile number (${formData.phoneNumber.trim() || formData.guardianPhone.trim()}) is correct?`}
                </p>
                <p className="mt-1">
                  {isBn
                    ? 'শিক্ষার্থীর অ্যাকাউন্ট নম্বর দিলে তা অবশ্যই সিস্টেমে অনন্য হতে হবে। নিশ্চিত হলে নিচের বাটনে ক্লিক করুন।'
                    : 'If a student login number is provided, it must be unique across accounts. Click confirm below to finish.'}
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              {isConfirmingPhone ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsConfirmingPhone(false)}
                  disabled={isSubmitting}
                >
                  {isBn ? 'নম্বর পরিবর্তন করুন' : 'Edit Number'}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddModalOpen(false)}
                  disabled={isSubmitting}
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </Button>
              )}
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                {isSubmitting
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : isConfirmingPhone
                    ? isBn
                      ? 'হ্যাঁ, ভর্তি সম্পন্ন করুন'
                      : 'Yes, Confirm Enrollment'
                    : isBn
                      ? 'ভর্তি সম্পন্ন করুন'
                      : 'Confirm Enrollment'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Individual Student Promotion Modal (M5.1 / OCE-37 verified endpoint) */}
      <Dialog open={isPromoteModalOpen} onOpenChange={setIsPromoteModalOpen}>
        <DialogContent onClose={() => setIsPromoteModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'শিক্ষার্থী প্রমোশন ও শ্রেণি পরিবর্তন' : 'Promote Student'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'পরবর্তী শিক্ষাবর্ষের লক্ষ্য শ্রেণি এবং রোল নম্বর নির্ধারণ করুন।'
                : 'Select the target academic year and class for student promotion.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handlePromoteStudent} className="space-y-4 pt-2">
            <div>
              <label
                htmlFor="promote-target-year"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'লক্ষ্য শিক্ষাবর্ষ *' : 'Target Academic Year *'}
              </label>
              <Select
                id="promote-target-year"
                value={promotionData.targetAcademicYearId}
                onChange={(e) =>
                  setPromotionData((prev) => ({
                    ...prev,
                    targetAcademicYearId: e.target.value,
                    targetAcademicYear:
                      academicYears.find((year) => year.id === e.target.value)?.name ||
                      prev.targetAcademicYear,
                  }))
                }
                options={
                  yearOptions.length > 0
                    ? yearOptions
                    : [{ value: '', label: isBn ? 'শিক্ষাবর্ষ লোড হচ্ছে…' : 'Loading…' }]
                }
              />
            </div>

            <div>
              <label
                htmlFor="promote-target-class"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'লক্ষ্য শ্রেণি *' : 'Target Class *'}
              </label>
              <Select
                id="promote-target-class"
                value={promotionData.targetClassId}
                onChange={(e) =>
                  setPromotionData((prev) => ({
                    ...prev,
                    targetClassId: e.target.value,
                    targetClassName:
                      classes.find((item) => item.id === e.target.value)?.name ||
                      prev.targetClassName,
                  }))
                }
                options={
                  classOptions.length > 0
                    ? classOptions
                    : [{ value: '', label: isBn ? 'শ্রেণি লোড হচ্ছে…' : 'Loading…' }]
                }
              />
            </div>

            <div>
              <label
                htmlFor="promote-new-roll"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'নতুন রোল নম্বর (ঐচ্ছিক)' : 'New Roll Number (Optional)'}
              </label>
              <Input
                id="promote-new-roll"
                type="number"
                min="1"
                value={promotionData.newRollNumber}
                onChange={(e) =>
                  setPromotionData((prev) => ({ ...prev, newRollNumber: e.target.value }))
                }
                placeholder="পূর্ববর্তী রোল অক্ষুণ্ণ থাকবে যদি ফাঁকা রাখা হয়"
              />
            </div>

            <div>
              <label
                htmlFor="promote-remarks"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'মন্তব্য' : 'Remarks'}
              </label>
              <Input
                id="promote-remarks"
                value={promotionData.remarks}
                onChange={(e) => setPromotionData((prev) => ({ ...prev, remarks: e.target.value }))}
                placeholder="বার্ষিক পরীক্ষার ফলাফলের ভিত্তিতে উত্তীর্ণ"
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsPromoteModalOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'প্রমোশন সম্পন্ন করুন' : 'Confirm Promotion'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Promotion Modal (M5.1 / OCE-37 verified endpoint) */}
      <Dialog open={isBulkPromoteModalOpen} onOpenChange={setIsBulkPromoteModalOpen}>
        <DialogContent onClose={() => setIsBulkPromoteModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'ব্যাচ ও সামগ্রিক শ্রেণি প্রমোশন' : 'Bulk Class Promotion'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'একটি নির্দিষ্ট শ্রেণির সকল সক্রিয় শিক্ষার্থীকে পরবর্তী শ্রেণিতে ব্যাচ প্রমোশন করুন।'
                : 'Bulk promote an entire cohort to the next academic level.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleBulkPromote} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="bulk-source-class"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'বর্তমান শ্রেণি *' : 'Current Class *'}
                </label>
                <Select
                  id="bulk-source-class"
                  value={bulkPromotionData.sourceClassId}
                  onChange={(e) =>
                    setBulkPromotionData((prev) => ({
                      ...prev,
                      sourceClassId: e.target.value,
                      sourceClassName:
                        classes.find((item) => item.id === e.target.value)?.name ||
                        prev.sourceClassName,
                    }))
                  }
                  options={
                    classOptions.length > 0
                      ? classOptions
                      : [{ value: '', label: isBn ? 'শ্রেণি লোড হচ্ছে…' : 'Loading…' }]
                  }
                />
              </div>

              <div>
                <label
                  htmlFor="bulk-target-class"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'উত্তীর্ণ লক্ষ্য শ্রেণি *' : 'Target Class *'}
                </label>
                <Select
                  id="bulk-target-class"
                  value={bulkPromotionData.targetClassId}
                  onChange={(e) =>
                    setBulkPromotionData((prev) => ({
                      ...prev,
                      targetClassId: e.target.value,
                      targetClassName:
                        classes.find((item) => item.id === e.target.value)?.name ||
                        prev.targetClassName,
                    }))
                  }
                  options={
                    classOptions.length > 0
                      ? classOptions
                      : [{ value: '', label: isBn ? 'শ্রেণি লোড হচ্ছে…' : 'Loading…' }]
                  }
                />
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300">
              <span className="font-semibold">
                {isBn ? 'স্থায়ী ইতিহাস রেকর্ডস:' : 'Historical Audit Trails:'}
              </span>{' '}
              {isBn
                ? 'D05 ও D29 নীতি অনুসারে শিক্ষার্থীদের পূর্ববর্তী শ্রেণির তথ্য আর্কাইভ ও সংরক্ষণ করা হবে।'
                : 'Prior enrollment records will be immutably preserved in the historical ledger.'}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsBulkPromoteModalOpen(false)}
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'ব্যাচ প্রমোশন নিশ্চিত করুন' : 'Confirm Bulk Promotion'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isBn ? 'শিক্ষার্থী CSV আমদানি' : 'Student CSV Import'}</DialogTitle>
            <DialogDescription>
              {isBn
                ? 'কলাম: student_id, name_bn, name_en, class_code, admission_number, phone_number, contact_phone, roll_number, guardian_name, guardian_phone, address'
                : 'Columns: student_id, name_bn, name_en, class_code, admission_number, phone_number, contact_phone, roll_number, guardian_name, guardian_phone, address'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              type="file"
              accept=".csv,text/csv"
              aria-label={isBn ? 'CSV ফাইল' : 'CSV file'}
              onChange={(event) => {
                setImportFile(event.target.files?.[0] ?? null);
                setImportPreview(null);
              }}
            />
            {importPreview && (
              <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
                <p className="font-semibold">
                  {isBn
                    ? `মোট ${importPreview.total} • বৈধ ${importPreview.valid} • ত্রুটি ${importPreview.invalid}`
                    : `Total ${importPreview.total} • Valid ${importPreview.valid} • Invalid ${importPreview.invalid}`}
                </p>
                {importPreview.errors.length > 0 && (
                  <ul className="mt-2 space-y-1 text-rose-700">
                    {importPreview.errors.slice(0, 10).map((error) => (
                      <li key={`${error.row}-${error.student_id}`}>
                        Row {error.row} ({error.student_id || '—'}): {error.errors.join('; ')}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsImportOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                variant="outline"
                disabled={!importFile || isImporting}
                onClick={async () => {
                  if (!importFile) return;
                  setIsImporting(true);
                  try {
                    setImportPreview(await studentImportService.preview(importFile));
                  } catch {
                    setActionSuccessMessage(null);
                  } finally {
                    setIsImporting(false);
                  }
                }}
              >
                {isBn ? 'যাচাই করুন' : 'Validate'}
              </Button>
              <Button
                variant="primary"
                disabled={!importFile || isImporting || (importPreview?.invalid ?? 1) > 0}
                onClick={async () => {
                  if (!importFile) return;
                  setIsImporting(true);
                  try {
                    const result = await studentImportService.commit(importFile);
                    setIsImportOpen(false);
                    setImportPreview(null);
                    setImportFile(null);
                    setActionSuccessMessage(
                      isBn
                        ? `${result.created} জন শিক্ষার্থী সফলভাবে আমদানি হয়েছে।`
                        : `${result.created} students imported successfully.`,
                    );
                    await fetchLiveEnrollments();
                  } finally {
                    setIsImporting(false);
                  }
                }}
              >
                {isBn ? 'আমদানি সম্পন্ন করুন' : 'Commit import'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
