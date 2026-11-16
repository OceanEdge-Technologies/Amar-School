'use client';

import React, { useState, useMemo } from 'react';
import { SAMPLE_CLASS_NOTES } from '@/fixtures/sample-features';
import { ClassNoteRecord } from '@/types/features';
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
import { EmptyState } from '@/components/feedback/empty-state';
import {
  BookOpen,
  Download,
  Upload,
  Search,
  FileText,
  CheckCircle2,
  Calendar,
  User,
  Plus,
} from 'lucide-react';

export function NotesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole, user } = useSession();

  const [notes, setNotes] = useState<ClassNoteRecord[]>(SAMPLE_CLASS_NOTES);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('ALL');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    titleBn: '',
    subjectBn: 'পদার্থবিজ্ঞান',
    classGradeBn: '১০ম শ্রেণি',
    fileType: 'PDF',
  });

  // Teachers, Head Teacher, Assistant Head Teacher can upload notes
  const canUpload = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'TEACHER'].includes(currentRole);

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      const matchesSearch =
        searchQuery.trim() === '' ||
        n.titleBn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.titleEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.teacherNameBn.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesSub = selectedSubject === 'ALL' || n.subjectBn.includes(selectedSubject);

      return matchesSearch && matchesSub;
    });
  }, [notes, searchQuery, selectedSubject]);

  const handleDownload = (note: ClassNoteRecord) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, downloadCount: n.downloadCount + 1 } : n)),
    );
    setToastMessage(
      isBn
        ? `"${note.titleBn}" হ্যান্ডআউট ডাউনলোড সফল হয়েছে (${note.fileSize})।`
        : `Downloaded "${note.titleEn}" (${note.fileSize}).`,
    );
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.titleBn.trim()) return;

    const newNote: ClassNoteRecord = {
      id: `cn-${Date.now()}`,
      titleBn: formData.titleBn.trim(),
      titleEn: formData.titleBn.trim(),
      subjectBn: formData.subjectBn,
      subjectEn: 'Subject',
      classGradeBn: formData.classGradeBn,
      classGradeEn: 'Class Grade',
      teacherNameBn: user.name || 'শিক্ষক',
      teacherNameEn: 'Teacher',
      fileType: formData.fileType,
      fileSize: '২.১ MB',
      uploadedAt: '১৬ নভেম্বর ২০২৬',
      downloadCount: 0,
    };

    setNotes((prev) => [newNote, ...prev]);
    setIsUploadOpen(false);
    setToastMessage(
      isBn
        ? `পাঠ সহায়ক নোট "${newNote.titleBn}" সফলভাবে আপলোড হয়েছে।`
        : `Note "${newNote.titleEn}" uploaded successfully.`,
    );
    setFormData({
      titleBn: '',
      subjectBn: 'পদার্থবিজ্ঞান',
      classGradeBn: '১০ম শ্রেণি',
      fileType: 'PDF',
    });
    setTimeout(() => setToastMessage(null), 5000);
  };

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Search and Filters */}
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
                    ? 'অধ্যায়, বিষয়ের নাম বা শিক্ষক দিয়ে নোট খুঁজুন...'
                    : 'Search notes by topic, subject or teacher...'
                }
                className="h-10 pl-9 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-44">
                <Select
                  value={selectedSubject}
                  aria-label={isBn ? 'বিষয় ফিল্টার' : 'Filter by Subject'}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  options={[
                    { value: 'ALL', label: isBn ? 'সকল বিষয়' : 'All Subjects' },
                    { value: 'পদার্থবিজ্ঞান', label: 'পদার্থবিজ্ঞান' },
                    { value: 'গণিত', label: 'উচ্চতর / সাধারণ গণিত' },
                    { value: 'বাংলা', label: 'বাংলা ১ম ও ২য়' },
                    { value: 'ইংরেজি', label: 'ইংরেজি' },
                  ]}
                />
              </div>

              {canUpload && (
                <Button
                  variant="primary"
                  className="h-10 gap-1.5"
                  onClick={() => setIsUploadOpen(true)}
                >
                  <Upload className="h-4 w-4" />
                  <span>{isBn ? 'নোট আপলোড' : 'Upload Note'}</span>
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো স্টাডি নোট পাওয়া যায়নি' : 'No notes found'}
          description={
            isBn
              ? 'আপনার অনুসন্ধানের সাথে মেলে এমন কোনো পাঠ সহায়ক উপাদান পাওয়া যায়নি।'
              : 'No study materials match your search criteria.'
          }
          icon={<BookOpen className="h-6 w-6" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredNotes.map((note) => (
            <Card
              key={note.id}
              className="border-slate-200 bg-white shadow-xs transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-xs font-bold text-red-600 dark:bg-red-950/60 dark:text-red-400">
                      {note.fileType}
                    </div>
                    <div>
                      <h4 className="line-clamp-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                        {isBn ? note.titleBn : note.titleEn}
                      </h4>
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {note.subjectBn} • {note.classGradeBn}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[11px]">
                    {note.fileSize}
                  </Badge>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                  <span className="flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    <span>{note.teacherNameBn}</span>
                  </span>
                  <span>{note.uploadedAt}</span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="text-xs text-slate-400">
                    {isBn ? 'ডাউনলোড হয়েছে:' : 'Downloads:'} {note.downloadCount}{' '}
                    {isBn ? 'বার' : ''}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-xs text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                    onClick={() => handleDownload(note)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isBn ? 'ডাউনলোড' : 'Download'}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Upload Modal */}
      <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
        <DialogContent onClose={() => setIsUploadOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'ক্লাস নোট বা সহায়ক উপাদান আপলোড' : 'Upload Study Material'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'শিক্ষার্থীদের জন্য অধ্যায়ভিত্তিক লেকচার নোট বা হ্যান্ডআউট যোগ করুন।'
                : 'Upload PDF handouts or class summaries for students.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpload} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'নোটের শিরোনাম *' : 'Note Title *'}
              </label>
              <Input
                value={formData.titleBn}
                onChange={(e) => setFormData((prev) => ({ ...prev, titleBn: e.target.value }))}
                placeholder="যেমন: জীববিজ্ঞান ৩য় অধ্যায়: কোষ বিভাজন"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'বিষয় *' : 'Subject *'}
                </label>
                <Select
                  value={formData.subjectBn}
                  onChange={(e) => setFormData((prev) => ({ ...prev, subjectBn: e.target.value }))}
                  options={[
                    { value: 'পদার্থবিজ্ঞান', label: 'পদার্থবিজ্ঞান' },
                    { value: 'উচ্চতর গণিত', label: 'উচ্চতর গণিত' },
                    { value: 'রসায়ন', label: 'রসায়ন' },
                    { value: 'বাংলা ১ম পত্র', label: 'বাংলা ১ম পত্র' },
                    { value: 'ইংরেজি ১ম পত্র', label: 'ইংরেজি ১ম পত্র' },
                  ]}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শ্রেণি *' : 'Class Grade *'}
                </label>
                <Select
                  value={formData.classGradeBn}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, classGradeBn: e.target.value }))
                  }
                  options={[
                    { value: '১০ম শ্রেণি', label: '১০ম শ্রেণি' },
                    { value: '৯ম শ্রেণি', label: '৯ম শ্রেণি' },
                    { value: '৮ম শ্রেণি', label: '৮ম শ্রেণি' },
                  ]}
                />
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
              <Upload className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                {isBn ? 'পিডিএফ (PDF) বা ডক ফাইল নির্বাচন করুন' : 'Select PDF or Document file'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">সর্বোচ্চ ফাইল সাইজ: ২৫ MB</p>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsUploadOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'আপলোড নিশ্চিত করুন' : 'Confirm Upload'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
