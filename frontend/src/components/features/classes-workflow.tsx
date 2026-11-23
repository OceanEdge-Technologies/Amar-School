'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
import { academicService } from '@/lib/api/academic-service';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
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
  School,
  Users,
  GraduationCap,
  Plus,
  CheckCircle2,
  DoorOpen,
  Archive,
  RefreshCw,
} from 'lucide-react';

interface ClassItem {
  id: string;
  nameBn: string;
  nameEn: string;
  gradeLevel: number;
  studentCount: number;
  capacity?: number;
  classTeacherBn: string;
  classTeacherEn: string;
  roomNumber: string;
  isActive: boolean;
}

const INITIAL_CLASSES: ClassItem[] = [
  {
    id: 'cls-10',
    nameBn: '১০ম শ্রেণি',
    nameEn: 'Class 10',
    gradeLevel: 10,
    studentCount: 78,
    capacity: 80,
    classTeacherBn: 'আহমেদ জিয়া',
    classTeacherEn: 'Ahmed Zia',
    roomNumber: '৩০১',
    isActive: true,
  },
  {
    id: 'cls-09',
    nameBn: '৯ম শ্রেণি',
    nameEn: 'Class 9',
    gradeLevel: 9,
    studentCount: 82,
    capacity: 85,
    classTeacherBn: 'নাসরিন সুলতানা',
    classTeacherEn: 'Nasrin Sultana',
    roomNumber: '৩০২',
    isActive: true,
  },
  {
    id: 'cls-08',
    nameBn: '৮ম শ্রেণি',
    nameEn: 'Class 8',
    gradeLevel: 8,
    studentCount: 75,
    capacity: 80,
    classTeacherBn: 'মোঃ জহিরুল হক',
    classTeacherEn: 'Md. Zahirul Huq',
    roomNumber: '২০১',
    isActive: true,
  },
  {
    id: 'cls-07',
    nameBn: '৭ম শ্রেণি',
    nameEn: 'Class 7',
    gradeLevel: 7,
    studentCount: 70,
    capacity: 75,
    classTeacherBn: 'নুসরাত জাহান',
    classTeacherEn: 'Nusrat Jahan',
    roomNumber: '২০২',
    isActive: true,
  },
  {
    id: 'cls-06',
    nameBn: '৬ষ্ঠ শ্রেণি',
    nameEn: 'Class 6',
    gradeLevel: 6,
    studentCount: 45,
    capacity: 50,
    classTeacherBn: 'বিল্লাল হোসেন',
    classTeacherEn: 'Billal Hossain',
    roomNumber: '১০১',
    isActive: true,
  },
];

export function ClassesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [classes, setClasses] = useState<ClassItem[]>(INITIAL_CLASSES);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [academicYearId, setAcademicYearId] = useState<string>('');

  const [formData, setFormData] = useState({
    nameBn: '',
    nameEn: '',
    gradeLevel: '10',
    capacity: '80',
    classTeacherBn: 'আহমেদ জিয়া',
    roomNumber: '১০৫',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const canManage = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER'].includes(currentRole);

  const fetchLiveClasses = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [data, years] = await Promise.all([
        academicService.getClasses({ class_type: 'CLASS_GRADE' }),
        academicService.getAcademicYears(),
      ]);
      const activeYear = years.find((year) => year.is_active) || years[0];
      if (activeYear) setAcademicYearId(activeYear.id);
      if (data && data.length > 0) {
        setClasses(
          data.map((c, idx) => ({
            id: c.id,
            nameBn: c.name,
            nameEn: c.name,
            gradeLevel: c.sort_order || 10 - idx,
            studentCount: c.capacity || 50,
            capacity: c.capacity || 80,
            classTeacherBn: 'নির্ধারিত শিক্ষক',
            classTeacherEn: 'Assigned Teacher',
            roomNumber: c.code || `${101 + idx}`,
            isActive: c.is_active,
          })),
        );
      }
    } catch {
      // Graceful fallback to initial fixture classes
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function initialize() {
      try {
        const [data, years] = await Promise.all([
          academicService.getClasses({ class_type: 'CLASS_GRADE' }),
          academicService.getAcademicYears(),
        ]);
        if (!isMounted) return;
        const activeYear = years.find((year) => year.is_active) || years[0];
        if (activeYear) setAcademicYearId(activeYear.id);
        if (data && data.length > 0) {
          setClasses(
            data.map((c, idx) => ({
              id: c.id,
              nameBn: c.name,
              nameEn: c.name,
              gradeLevel: c.sort_order || 10 - idx,
              studentCount: c.capacity || 50,
              capacity: c.capacity || 80,
              classTeacherBn: 'নির্ধারিত শিক্ষক',
              classTeacherEn: 'Assigned Teacher',
              roomNumber: c.code || `${101 + idx}`,
              isActive: c.is_active,
            })),
          );
        }
      } catch {
        // Fallback to initial classes
      }
    }

    void initialize();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!formData.nameBn.trim()) {
      errors.nameBn = isBn ? 'শ্রেণির নাম আবশ্যক' : 'Class name is required';
    }
    if (!formData.roomNumber.trim()) {
      errors.roomNumber = isBn ? 'কক্ষ নম্বর আবশ্যক' : 'Room number is required';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const newClass: ClassItem = {
      id: `cls-${Date.now()}`,
      nameBn: formData.nameBn.trim(),
      nameEn: formData.nameEn.trim() || formData.nameBn.trim(),
      gradeLevel: Number(formData.gradeLevel),
      studentCount: 0,
      capacity: Number(formData.capacity) || 80,
      classTeacherBn: formData.classTeacherBn,
      classTeacherEn: 'Assigned Teacher',
      roomNumber: formData.roomNumber.trim(),
      isActive: true,
    };

    if (!academicYearId) {
      setFormErrors({
        nameBn: isBn
          ? 'সক্রিয় শিক্ষাবর্ষ পাওয়া যায়নি। আগে একাডেমিক পেজ থেকে শিক্ষাবর্ষ তৈরি করুন।'
          : 'No active academic year found. Create one from the Academic page first.',
      });
      return;
    }

    try {
      const created = await academicService.createClass({
        name: newClass.nameBn,
        code: `C${newClass.gradeLevel}-${String(Date.now()).slice(-4)}`,
        class_type: 'CLASS_GRADE',
        academic_year: academicYearId,
        sort_order: newClass.gradeLevel,
        capacity: newClass.capacity,
        is_active: true,
      });
      setClasses((prev) => [
        {
          ...newClass,
          id: created.id,
          nameEn: created.name,
          gradeLevel: created.sort_order || newClass.gradeLevel,
          capacity: created.capacity || newClass.capacity,
          roomNumber: newClass.roomNumber,
        },
        ...prev,
      ]);
      setIsAddModalOpen(false);
      setSuccessMessage(
        isBn
          ? `${newClass.nameBn} সফলভাবে যুক্ত করা হয়েছে।`
          : `${newClass.nameEn} added successfully.`,
      );
      setFormData({
        nameBn: '',
        nameEn: '',
        gradeLevel: '10',
        capacity: '80',
        classTeacherBn: 'আহমেদ জিয়া',
        roomNumber: '১০৫',
      });
      setFormErrors({});
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      setFormErrors({
        nameBn: isBn
          ? `শ্রেণি তৈরি ব্যর্থ: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Class creation failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      });
    }
  };

  const handleArchiveClass = async (id: string) => {
    try {
      await academicService.archiveClass(id);
      setClasses((prev) => prev.map((c) => (c.id === id ? { ...c, isActive: false } : c)));
      setSuccessMessage(isBn ? 'শ্রেণি সফলভাবে আর্কাইভ করা হয়েছে।' : 'Class successfully archived.');
    } catch (err) {
      setSuccessMessage(
        isBn
          ? `আর্কাইভ ব্যর্থ: ${err instanceof Error ? err.message : 'অজানা ত্রুটি'}`
          : `Archive failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setTimeout(() => setSuccessMessage(null), 6000);
    }
  };

  const activeClasses = classes.filter((c) => c.isActive);
  const totalStudents = classes.reduce((acc, c) => acc + c.studentCount, 0);

  return (
    <div className="space-y-6">
      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <span>{loadError}</span>
          <Button variant="outline" size="sm" onClick={fetchLiveClasses} className="gap-1">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isBn ? 'পুনরায় চেষ্টা' : 'Retry'}</span>
          </Button>
        </div>
      )}

      {/* Summary Header */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              <School className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'বিদ্যালয়ের শ্রেণি কাঠামো ব্যবস্থাপনা' : 'School Class Structure'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? `মোট ${classes.length}টি শ্রেণি • সর্বমোট ${totalStudents} জন শিক্ষার্থী`
                  : `${classes.length} Classes • Total ${totalStudents} Students Enrolled`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canManage && (
              <Button
                variant="primary"
                className="gap-1.5 self-start sm:self-auto"
                onClick={() => setIsAddModalOpen(true)}
              >
                <Plus className="h-4 w-4" />
                <span>{isBn ? 'নতুন শ্রেণি তৈরি' : 'Add Class'}</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Class Cards Grid */}
      {isLoading && classes.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800/50"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => (
            <Card
              key={cls.id}
              className="border-slate-200 bg-white shadow-xs transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {isBn ? cls.nameBn : cls.nameEn}
                    </CardTitle>
                    <span className="text-xs text-slate-500">
                      {isBn ? `গ্রেড লেভেল: ${cls.gradeLevel}` : `Grade Level: ${cls.gradeLevel}`}
                    </span>
                  </div>
                  <Badge variant={cls.isActive ? 'success' : 'default'} className="text-xs">
                    {cls.isActive ? (isBn ? 'সক্রিয়' : 'Active') : isBn ? 'আর্কাইভড' : 'Archived'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Users className="h-4 w-4 text-emerald-600" />
                    <span>{isBn ? 'শিক্ষার্থী সংখ্যা:' : 'Students:'}</span>
                  </span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {cls.studentCount} {isBn ? 'জন' : ''}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <GraduationCap className="h-4 w-4 text-slate-400" />
                    <span>{isBn ? 'শ্রেণি শিক্ষক:' : 'Class Teacher:'}</span>
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {isBn ? cls.classTeacherBn : cls.classTeacherEn}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <DoorOpen className="h-4 w-4 text-slate-400" />
                    <span>{isBn ? 'কক্ষ নম্বর:' : 'Room:'}</span>
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    #{cls.roomNumber}
                  </span>
                </div>

                {/* DEC-05: Capacity details shown instead of sections */}
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-slate-800">
                  <span>{isBn ? 'আসন সক্ষমতা:' : 'Capacity:'}</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {cls.capacity || 80} {isBn ? 'জন' : 'students'}
                  </span>
                </div>

                {canManage && cls.isActive && (
                  <div className="flex justify-end pt-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      onClick={() => handleArchiveClass(cls.id)}
                      aria-label={isBn ? `${cls.nameBn} আর্কাইভ করুন` : `Archive ${cls.nameEn}`}
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>{isBn ? 'আর্কাইভ' : 'Archive'}</span>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add Class Modal (DEC-05: No section inputs) */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent onClose={() => setIsAddModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন শ্রেণি যুক্ত করুন' : 'Add New Class'}</DialogTitle>
            <DialogDescription>
              {isBn ? 'শিক্ষাবর্ষের জন্য শ্রেণি কাঠামো নির্ধারণ করুন।' : 'Configure class grade details.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddClass} className="space-y-4 pt-2">
            <div>
              <label
                htmlFor="class-name-bn"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'শ্রেণির নাম (বাংলায়) *' : 'Class Name (Bangla) *'}
              </label>
              <Input
                id="class-name-bn"
                value={formData.nameBn}
                onChange={(e) => setFormData((prev) => ({ ...prev, nameBn: e.target.value }))}
                placeholder="যেমন: ৫ম শ্রেণি"
                error={formErrors.nameBn}
              />
              {formErrors.nameBn && (
                <p className="mt-1 text-xs text-rose-600">{formErrors.nameBn}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="class-grade-level"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'গ্রেড লেভেল *' : 'Grade Level *'}
                </label>
                <Input
                  id="class-grade-level"
                  type="number"
                  min="1"
                  max="12"
                  value={formData.gradeLevel}
                  onChange={(e) => setFormData((prev) => ({ ...prev, gradeLevel: e.target.value }))}
                />
              </div>
              <div>
                <label
                  htmlFor="class-room-number"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {isBn ? 'কক্ষ নম্বর *' : 'Room Number *'}
                </label>
                <Input
                  id="class-room-number"
                  value={formData.roomNumber}
                  onChange={(e) => setFormData((prev) => ({ ...prev, roomNumber: e.target.value }))}
                  placeholder="যেমন: ১০৪"
                  error={formErrors.roomNumber}
                />
                {formErrors.roomNumber && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.roomNumber}</p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="class-capacity"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'আসন সক্ষমতা (ক্যাপাসিটি) *' : 'Seat Capacity *'}
              </label>
              <Input
                id="class-capacity"
                type="number"
                min="10"
                max="200"
                value={formData.capacity}
                onChange={(e) => setFormData((prev) => ({ ...prev, capacity: e.target.value }))}
                placeholder="যেমন: ৮০"
              />
            </div>

            <div>
              <label
                htmlFor="class-teacher-select"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isBn ? 'শ্রেণি শিক্ষক' : 'Class Teacher'}
              </label>
              <Select
                id="class-teacher-select"
                value={formData.classTeacherBn}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, classTeacherBn: e.target.value }))
                }
                options={[
                  { value: 'আহমেদ জিয়া', label: 'আহমেদ জিয়া (পদার্থবিজ্ঞান)' },
                  { value: 'নাসরিন সুলতানা', label: 'নাসরিন সুলতানা (বাংলা)' },
                  { value: 'মোঃ জহিরুল হক', label: 'মোঃ জহিরুল হক (গণিত)' },
                  { value: 'নুসরাত জাহান', label: 'নুসরাত জাহান (ইংরেজি)' },
                ]}
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'শ্রেণি তৈরি করুন' : 'Create Class'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
