'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useSession } from '@/lib/session/session-context';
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
  BookOpen,
  Calendar,
  DoorOpen,
} from 'lucide-react';

interface ClassItem {
  id: string;
  nameBn: string;
  nameEn: string;
  gradeLevel: number;
  sections: string[];
  studentCount: number;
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
    sections: ['ক শাখা (বিজ্ঞান)', 'খ শাখা (ব্যবসায় শিক্ষা)'],
    studentCount: 78,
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
    sections: ['ক শাখা', 'খ শাখা'],
    studentCount: 82,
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
    sections: ['ক শাখা', 'খ শাখা'],
    studentCount: 75,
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
    sections: ['ক শাখা', 'খ শাখা'],
    studentCount: 70,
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
    sections: ['ক শাখা'],
    studentCount: 45,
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
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    nameBn: '',
    nameEn: '',
    gradeLevel: '10',
    sectionName: 'ক শাখা',
    classTeacherBn: 'আহমেদ জিয়া',
    roomNumber: '১০৫',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const canManage = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER'].includes(currentRole);

  const handleAddClass = (e: React.FormEvent) => {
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
      sections: [formData.sectionName.trim()],
      studentCount: 0,
      classTeacherBn: formData.classTeacherBn,
      classTeacherEn: 'Assigned Teacher',
      roomNumber: formData.roomNumber.trim(),
      isActive: true,
    };

    setClasses((prev) => [newClass, ...prev]);
    setIsAddModalOpen(false);
    setSuccessMessage(
      isBn ? `${newClass.nameBn} সফলভাবে যুক্ত করা হয়েছে।` : `${newClass.nameEn} added successfully.`,
    );

    setFormData({
      nameBn: '',
      nameEn: '',
      gradeLevel: '10',
      sectionName: 'ক শাখা',
      classTeacherBn: 'আহমেদ জিয়া',
      roomNumber: '১০৫',
    });
    setFormErrors({});

    setTimeout(() => setSuccessMessage(null), 5000);
  };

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

      {/* Summary Header */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              <School className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'বিদ্যালয়ের শ্রেণি ও শাখা ব্যবস্থাপনা' : 'Class & Section Roster'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? `মোট ${classes.length}টি শ্রেণি • সর্বমোট ${totalStudents} জন শিক্ষার্থী`
                  : `${classes.length} Classes • Total ${totalStudents} Students Enrolled`}
              </p>
            </div>
          </div>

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
        </CardContent>
      </Card>

      {/* Class Cards Grid */}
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
                <Badge variant="success" className="text-xs">
                  {isBn ? 'সক্রিয়' : 'Active'}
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

              <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
                <span className="mb-1.5 block text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  {isBn ? 'শাখা সমূহ' : 'Sections'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {cls.sections.map((sec, idx) => (
                    <Badge key={idx} variant="outline" className="text-xs">
                      {sec}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Add Class Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent onClose={() => setIsAddModalOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'নতুন শ্রেণি ও শাখা যুক্ত করুন' : 'Add New Class & Section'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? '২০২৬ শিক্ষাবর্ষের শ্রেণি কাঠামো নির্ধারণ করুন।'
                : 'Configure class grade and section details.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddClass} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'শ্রেণির নাম (বাংলায়) *' : 'Class Name (Bangla) *'}
              </label>
              <Input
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
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'গ্রেড লেভেল *' : 'Grade Level *'}
                </label>
                <Input
                  type="number"
                  min="1"
                  max="12"
                  value={formData.gradeLevel}
                  onChange={(e) => setFormData((prev) => ({ ...prev, gradeLevel: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'কক্ষ নম্বর *' : 'Room Number *'}
                </label>
                <Input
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
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'শাখার নাম *' : 'Section Name *'}
              </label>
              <Input
                value={formData.sectionName}
                onChange={(e) => setFormData((prev) => ({ ...prev, sectionName: e.target.value }))}
                placeholder="যেমন: ক শাখা"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'শ্রেণি শিক্ষক' : 'Class Teacher'}
              </label>
              <Select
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
