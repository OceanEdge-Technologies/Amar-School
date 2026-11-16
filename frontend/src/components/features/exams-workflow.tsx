'use client';

import React, { useState } from 'react';
import { SAMPLE_EXAMS, SAMPLE_EXAM_STUDENT_MARKS } from '@/fixtures/sample-features';
import { ExamRecord, ExamStudentMark } from '@/types/features';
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
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer';
import { ConfirmationDialog } from '@/components/feedback/confirmation-dialog';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  FileCheck,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';

export function ExamsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole } = useSession();

  const [exams, setExams] = useState<ExamRecord[]>(SAMPLE_EXAMS);
  const [selectedExam, setSelectedExam] = useState<ExamRecord | null>(null);
  const [marksRoster, setMarksRoster] = useState<ExamStudentMark[]>(SAMPLE_EXAM_STUDENT_MARKS);

  const [isAddExamOpen, setIsAddExamOpen] = useState(false);
  const [isMarksDrawerOpen, setIsMarksDrawerOpen] = useState(false);
  const [isPublishConfirmOpen, setIsPublishConfirmOpen] = useState(false);
  const [examToPublish, setExamToPublish] = useState<ExamRecord | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // New exam form state
  const [formData, setFormData] = useState({
    titleBn: '',
    classGrade: '১০ম শ্রেণি',
    subjectBn: 'সাধারণ গণিত',
    totalMarks: '100',
    examDate: '2026-11-25',
  });

  // Approver role for PERM-T009: Head Teacher only!
  const isHeadTeacher = currentRole === 'HEAD_TEACHER';
  const canEnterMarks = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'TEACHER'].includes(currentRole);

  const calculateGrade = (marks: number, total: number = 100): string => {
    const percentage = (marks / total) * 100;
    if (percentage >= 80) return 'A+';
    if (percentage >= 70) return 'A';
    if (percentage >= 60) return 'A-';
    if (percentage >= 50) return 'B';
    if (percentage >= 40) return 'C';
    if (percentage >= 33) return 'D';
    return 'F';
  };

  const handleMarkChange = (studentId: string, value: string) => {
    const num = Math.min(Math.max(Number(value) || 0, 0), selectedExam?.totalMarks || 100);
    setMarksRoster((prev) =>
      prev.map((item) =>
        item.studentId === studentId
          ? {
              ...item,
              marksObtained: num,
              grade: calculateGrade(num, selectedExam?.totalMarks || 100),
            }
          : item,
      ),
    );
  };

  const handleSaveMarks = () => {
    if (!selectedExam) return;
    setExams((prev) =>
      prev.map((e) =>
        e.id === selectedExam.id ? { ...e, status: 'PENDING_APPROVAL', approvalRequired: true } : e,
      ),
    );
    setIsMarksDrawerOpen(false);
    setFeedbackMessage(
      isBn
        ? `নম্বর খসড়া সংরক্ষিত হয়েছে। প্রধান শিক্ষকের চূড়ান্ত অনুমোদনের অপেক্ষায় পাঠানো হয়েছে (PERM-T009)।`
        : 'Marks saved as draft. Submitted for Head Teacher approval (PERM-T009).',
    );
    setTimeout(() => setFeedbackMessage(null), 6000);
  };

  const handleConfirmPublish = () => {
    if (!examToPublish) return;
    setExams((prev) =>
      prev.map((e) =>
        e.id === examToPublish.id ? { ...e, status: 'PUBLISHED', isApproved: true } : e,
      ),
    );
    setIsPublishConfirmOpen(false);
    setFeedbackMessage(
      isBn
        ? `ফলাফল সফলভাবে প্রকাশিত হয়েছে! "${examToPublish.titleBn}"-এর গ্রেডশিট উন্মুক্ত করা হয়েছে।`
        : `Results for "${examToPublish.titleEn}" published successfully.`,
    );
    setExamToPublish(null);
    setTimeout(() => setFeedbackMessage(null), 6000);
  };

  const handleAddExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.titleBn.trim()) return;

    const newExam: ExamRecord = {
      id: `ex-${Date.now()}`,
      titleBn: formData.titleBn.trim(),
      titleEn: formData.titleBn.trim(),
      academicYear: '২০২৬',
      classGrade: formData.classGrade,
      subjectBn: formData.subjectBn,
      subjectEn: 'Subject',
      totalMarks: Number(formData.totalMarks) || 100,
      examDate: formData.examDate,
      status: 'SCHEDULED',
      approvalRequired: true,
      isApproved: false,
    };

    setExams((prev) => [newExam, ...prev]);
    setIsAddExamOpen(false);
    setFeedbackMessage(
      isBn
        ? `পরীক্ষা "${newExam.titleBn}" সফলভাবে শিডিউল করা হয়েছে।`
        : `Exam "${newExam.titleEn}" scheduled successfully.`,
    );
    setFormData({
      titleBn: '',
      classGrade: '১০ম শ্রেণি',
      subjectBn: 'সাধারণ গণিত',
      totalMarks: '100',
      examDate: '2026-11-25',
    });
    setTimeout(() => setFeedbackMessage(null), 5000);
  };

  return (
    <div className="space-y-6">
      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* Overview & Create Action */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'পরীক্ষা ও ফলাফল মূল্যায়ন ব্যবস্থাপনা' : 'Exams & Result Publications'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'PERM-T009 নীতিমালা অনুসারে ফলাফল প্রকাশের জন্য প্রধান শিক্ষকের অনুমোদন আবশ্যক।'
                  : 'Head Teacher approval required for result publication per PERM-T009.'}
              </p>
            </div>
          </div>

          {canEnterMarks && (
            <Button
              variant="primary"
              className="gap-1.5 self-start sm:self-auto"
              onClick={() => setIsAddExamOpen(true)}
            >
              <Plus className="h-4 w-4" />
              <span>{isBn ? 'নতুন পরীক্ষা তৈরি' : 'Create Exam'}</span>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Exams Roster Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3.5">{isBn ? 'পরীক্ষার বিবরণ' : 'Exam Title'}</th>
                <th className="px-4 py-3.5">{isBn ? 'শ্রেণি ও বিষয়' : 'Class & Subject'}</th>
                <th className="px-4 py-3.5">{isBn ? 'তারিখ ও পূর্ণমান' : 'Date & Total Marks'}</th>
                <th className="px-4 py-3.5 text-center">{isBn ? 'অবস্থা' : 'Status'}</th>
                <th className="px-4 py-3.5 text-right">{isBn ? 'পদক্ষেপ' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {exams.map((exam) => (
                <tr
                  key={exam.id}
                  className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {isBn ? exam.titleBn : exam.titleEn}
                    </div>
                    <div className="text-xs text-slate-500">
                      {exam.academicYear} {isBn ? 'শিক্ষাবর্ষ' : 'Academic Year'}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-700 dark:text-slate-300">
                    <div className="font-medium">{exam.classGrade}</div>
                    <div className="text-slate-500">{isBn ? exam.subjectBn : exam.subjectEn}</div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                    <div>{exam.examDate}</div>
                    <div className="text-slate-500">
                      {isBn ? 'পূর্ণমান:' : 'Total:'} {exam.totalMarks}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <Badge
                      variant={
                        exam.status === 'PUBLISHED'
                          ? 'success'
                          : exam.status === 'PENDING_APPROVAL'
                            ? 'warning'
                            : exam.status === 'MARKS_PENDING'
                              ? 'primary'
                              : 'default'
                      }
                      className="text-xs"
                    >
                      {exam.status === 'PUBLISHED'
                        ? isBn
                          ? 'ফলাফল প্রকাশিত'
                          : 'Published'
                        : exam.status === 'PENDING_APPROVAL'
                          ? isBn
                            ? 'অনুমোদনের অপেক্ষায়'
                            : 'Pending Approval'
                          : exam.status === 'MARKS_PENDING'
                            ? isBn
                              ? 'নম্বর এন্ট্রি চলছে'
                              : 'Marks Entry'
                            : isBn
                              ? 'আসন্ন পরীক্ষা'
                              : 'Scheduled'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {canEnterMarks && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1 text-xs"
                          onClick={() => {
                            setSelectedExam(exam);
                            setIsMarksDrawerOpen(true);
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>{isBn ? 'নম্বর প্রদান' : 'Marks Entry'}</span>
                        </Button>
                      )}

                      {/* Head Teacher publication approval gate (PERM-T009) */}
                      {isHeadTeacher && exam.status === 'PENDING_APPROVAL' && (
                        <Button
                          variant="primary"
                          size="sm"
                          className="h-8 gap-1 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                          onClick={() => {
                            setExamToPublish(exam);
                            setIsPublishConfirmOpen(true);
                          }}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{isBn ? 'অনুমোদন ও প্রকাশ' : 'Approve & Publish'}</span>
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Marks Entry Drawer */}
      <Drawer
        open={isMarksDrawerOpen}
        onOpenChange={(open) => !open && setIsMarksDrawerOpen(false)}
      >
        <DrawerContent onClose={() => setIsMarksDrawerOpen(false)}>
          <DrawerHeader>
            <DrawerTitle>
              {selectedExam
                ? isBn
                  ? `নম্বর প্রদান: ${selectedExam.titleBn}`
                  : `Marks Entry: ${selectedExam.titleEn}`
                : ''}
            </DrawerTitle>
            <DrawerDescription>
              {selectedExam
                ? isBn
                  ? `শ্রেণি: ${selectedExam.classGrade} • পূর্ণমান: ${selectedExam.totalMarks}`
                  : `Class: ${selectedExam.classGrade} • Total Marks: ${selectedExam.totalMarks}`
                : ''}
            </DrawerDescription>
          </DrawerHeader>

          {selectedExam && (
            <div className="space-y-4 pt-2">
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  {isBn
                    ? 'প্রাপ্ত নম্বর ইনপুট দিন। স্বয়ংক্রিয়ভাবে গ্রেড পয়েন্ট হিসাব হবে। খসড়া সংরক্ষণের পর প্রধান শিক্ষকের অনুমোদনের জন্য অপেক্ষমাণ থাকবে।'
                    : 'Enter marks obtained. Letter grades calculate automatically. Draft submission requires Head Teacher sign-off.'}
                </span>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="w-12 px-3 py-2">{isBn ? 'রোল' : 'Roll'}</th>
                      <th className="px-3 py-2">{isBn ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                      <th className="w-28 px-3 py-2 text-center">
                        {isBn ? 'প্রাপ্ত নম্বর' : 'Marks'}
                      </th>
                      <th className="w-16 px-3 py-2 text-center">{isBn ? 'গ্রেড' : 'Grade'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {marksRoster.map((m) => (
                      <tr key={m.studentId} className="hover:bg-slate-50/50">
                        <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-200">
                          #{m.rollNumber}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {m.studentNameBn}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">{m.studentId}</div>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <Input
                            type="number"
                            min="0"
                            max={selectedExam.totalMarks}
                            value={m.marksObtained}
                            onChange={(e) => handleMarkChange(m.studentId, e.target.value)}
                            className="mx-auto h-7 w-20 text-center text-xs font-semibold"
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <Badge
                            variant={
                              m.grade === 'A+' || m.grade === 'A'
                                ? 'success'
                                : m.grade === 'F'
                                  ? 'destructive'
                                  : 'default'
                            }
                            className="text-[11px] font-bold"
                          >
                            {m.grade}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <Button variant="outline" size="sm" onClick={() => setIsMarksDrawerOpen(false)}>
                  {isBn ? 'বন্ধ করুন' : 'Close'}
                </Button>
                <Button variant="primary" size="sm" className="gap-1.5" onClick={handleSaveMarks}>
                  <FileCheck className="h-4 w-4" />
                  <span>{isBn ? 'খসড়া সংরক্ষণ ও অনুমোদন পাঠান' : 'Save & Submit'}</span>
                </Button>
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>

      {/* Confirmation Dialog for Head Teacher Publication Gate */}
      <ConfirmationDialog
        open={isPublishConfirmOpen}
        onOpenChange={setIsPublishConfirmOpen}
        onConfirm={handleConfirmPublish}
        title={isBn ? 'চূড়ান্ত ফলাফল প্রকাশের অনুমোদন' : 'Approve & Publish Results'}
        description={
          isBn
            ? `আপনি কি "${examToPublish?.titleBn}"-এর ফলাফল আনুষ্ঠানিকভাবে প্রকাশ করতে চান? প্রকাশের পর শিক্ষার্থী ও অভিভাবকগণ পোর্টাল ও ট্রান্সক্রিপ্টে এই গ্রেড দেখতে পাবেন (PERM-T009)।`
            : `Are you sure you want to officially publish results for "${examToPublish?.titleEn}"? Once published, final grades become visible.`
        }
        confirmLabel={isBn ? 'প্রকাশ নিশ্চিত করুন' : 'Confirm Publish'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
        variant="primary"
      />

      {/* Add Exam Dialog */}
      <Dialog open={isAddExamOpen} onOpenChange={setIsAddExamOpen}>
        <DialogContent onClose={() => setIsAddExamOpen(false)}>
          <DialogHeader>
            <DialogTitle>{isBn ? 'নতুন পরীক্ষা শিডিউল করুন' : 'Schedule New Exam'}</DialogTitle>
            <DialogDescription>
              {isBn ? 'পরীক্ষার বিষয়, শ্রেণি ও তারিখ নির্ধারণ করুন।' : 'Configure exam details.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddExam} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'পরীক্ষার নাম (বাংলায়) *' : 'Exam Title (Bangla) *'}
              </label>
              <Input
                value={formData.titleBn}
                onChange={(e) => setFormData((prev) => ({ ...prev, titleBn: e.target.value }))}
                placeholder="যেমন: ২য় সাময়িক পরীক্ষা ২০২৬ (পদার্থবিজ্ঞান)"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শ্রেণি *' : 'Class Grade *'}
                </label>
                <Select
                  value={formData.classGrade}
                  onChange={(e) => setFormData((prev) => ({ ...prev, classGrade: e.target.value }))}
                  options={[
                    { value: '১০ম শ্রেণি', label: '১০ম শ্রেণি' },
                    { value: '৯ম শ্রেণি', label: '৯ম শ্রেণি' },
                    { value: '৮ম শ্রেণি', label: '৮ম শ্রেণি' },
                  ]}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'বিষয় *' : 'Subject *'}
                </label>
                <Input
                  value={formData.subjectBn}
                  onChange={(e) => setFormData((prev) => ({ ...prev, subjectBn: e.target.value }))}
                  placeholder="যেমন: সাধারণ গণিত"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'পূর্ণমান *' : 'Total Marks *'}
                </label>
                <Input
                  type="number"
                  min="20"
                  max="100"
                  value={formData.totalMarks}
                  onChange={(e) => setFormData((prev) => ({ ...prev, totalMarks: e.target.value }))}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'পরীক্ষার তারিখ *' : 'Exam Date *'}
                </label>
                <Input
                  type="date"
                  value={formData.examDate}
                  onChange={(e) => setFormData((prev) => ({ ...prev, examDate: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsAddExamOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'পরীক্ষা সংরক্ষণ করুন' : 'Save Exam'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
