'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { SAMPLE_CLASS_NOTES } from '@/fixtures/sample-features';
import { ClassNoteRecord } from '@/types/features';
import { useI18n } from '@/lib/i18n/context';
import { useOptionalSession } from '@/lib/session/session-context';
import { documentService } from '@/lib/api/document-service';
import { formatNumber } from '@/lib/i18n/formatters';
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
import { ConfirmationDialog } from '@/components/feedback/confirmation-dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import {
  BookOpen,
  Download,
  Upload,
  Search,
  CheckCircle2,
  AlertCircle,
  User,
  Trash2,
  FileCheck,
  Loader2,
} from 'lucide-react';

function formatBytes(bytes: number, isBn: boolean): string {
  if (bytes < 1024) return isBn ? `${formatNumber(bytes, 'bn')} B` : `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kb = (bytes / 1024).toFixed(1);
    return isBn ? `${formatNumber(kb, 'bn')} KB` : `${kb} KB`;
  }
  const mb = (bytes / (1024 * 1024)).toFixed(1);
  return isBn ? `${formatNumber(mb, 'bn')} MB` : `${mb} MB`;
}

function formatNoteDate(dateStr: string, isBn: boolean): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return isBn ? formatNumber(`${yyyy}-${mm}-${dd}`, 'bn') : `${yyyy}-${mm}-${dd}`;
  } catch {
    return dateStr;
  }
}

export function NotesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const session = useOptionalSession();

  const currentRole = session?.currentRole || 'TEACHER';
  const user = session?.user || { id: 'usr-tch-01', name: 'শিক্ষক' };
  const institutionId = session?.institutionId || 'inst-sch-01';

  const [notes, setNotes] = useState<ClassNoteRecord[]>(SAMPLE_CLASS_NOTES);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('ALL');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<ClassNoteRecord | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    titleBn: '',
    subjectBn: 'পদার্থবিজ্ঞান',
    classGradeBn: '১০ম শ্রেণি',
    fileType: 'PDF',
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load live notes from backend
  useEffect(() => {
    let ignore = false;
    async function loadBackendNotes() {
      if (!institutionId) return;
      try {
        const records = await documentService.getFiles(institutionId, 'class_note');
        if (!ignore && records && records.length > 0) {
          const liveNotes: ClassNoteRecord[] = records.map((file) => {
            const parts = (file.description || '').split(' • ');
            const subject = parts[0] || 'সাধারণ';
            const grade = parts[1] || 'সকল শ্রেণি';
            const title = parts[2] || file.original_filename.replace(/\.[^/.]+$/, '');
            const ext = file.original_filename.split('.').pop()?.toUpperCase() || 'PDF';

            return {
              id: file.id,
              titleBn: title,
              titleEn: file.original_filename,
              subjectBn: subject,
              subjectEn: subject,
              classGradeBn: grade,
              classGradeEn: grade,
              teacherNameBn: file.uploaded_by_phone
                ? `শিক্ষক (${file.uploaded_by_phone})`
                : user.name || 'শিক্ষক',
              teacherNameEn: 'Teacher',
              fileType: ext,
              fileSize: formatBytes(file.size_bytes, isBn),
              uploadedAt: formatNoteDate(file.created_at, isBn),
              downloadCount: 0,
              uploadedById: file.uploaded_by_id,
              isStoredFile: true,
            };
          });
          setNotes(liveNotes);
        }
      } catch {
        // Fall back gracefully to sample fixtures
      }
    }
    loadBackendNotes();
    return () => {
      ignore = true;
    };
  }, [institutionId, isBn, user.name]);

  // Role permissions
  const canUpload = [
    'HEAD_TEACHER',
    'COACHING_DIRECTOR',
    'ASSISTANT_HEAD_TEACHER',
    'TEACHER',
  ].includes(currentRole);

  const canDeleteNote = (note: ClassNoteRecord): boolean => {
    if (['HEAD_TEACHER', 'COACHING_DIRECTOR'].includes(currentRole)) return true;
    if (note.uploadedById !== undefined && note.uploadedById !== null && user.id) {
      if (String(note.uploadedById) === String(user.id)) return true;
    }
    if (note.teacherNameBn && user.name && note.teacherNameBn.includes(user.name)) {
      return true;
    }
    return false;
  };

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

  const handleDownload = async (note: ClassNoteRecord) => {
    try {
      if (note.isStoredFile) {
        await documentService.triggerBrowserDownload(institutionId, note.id);
      }
      setNotes((prev) =>
        prev.map((n) => (n.id === note.id ? { ...n, downloadCount: n.downloadCount + 1 } : n)),
      );
      setToastMessage(
        isBn
          ? `"${note.titleBn}" হ্যান্ডআউট ডাউনলোড সফল হয়েছে (${note.fileSize})।`
          : `Downloaded "${note.titleEn}" (${note.fileSize}).`,
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Download failed';
      setErrorMessage(
        isBn
          ? `ডাউনলোড লিংক তৈরিতে ত্রুটি: ${message}`
          : `Failed to generate download URL: ${message}`,
      );
    }
    setTimeout(() => {
      setToastMessage(null);
      setErrorMessage(null);
    }, 4000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        setErrorMessage(
          isBn
            ? 'ফাইল সাইজ সর্বোচ্চ ১০ MB পর্যন্ত হতে পারে (PRD NFR-003)।'
            : 'File size cannot exceed 10 MB (PRD NFR-003).',
        );
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      setErrorMessage(null);
      setSelectedFile(file);
      const ext = file.name.split('.').pop()?.toUpperCase() || 'PDF';
      setFormData((prev) => ({ ...prev, fileType: ext }));
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.titleBn.trim()) return;

    setIsUploading(true);
    setErrorMessage(null);

    try {
      let createdNote: ClassNoteRecord;

      if (selectedFile) {
        const stored = await documentService.uploadFile(institutionId, {
          file: selectedFile,
          fileCategory: 'class_note',
          description: `${formData.subjectBn} • ${formData.classGradeBn} • ${formData.titleBn.trim()}`,
          originalFilename: selectedFile.name,
        });

        createdNote = {
          id: stored.id,
          titleBn: formData.titleBn.trim(),
          titleEn: stored.original_filename,
          subjectBn: formData.subjectBn,
          subjectEn: formData.subjectBn,
          classGradeBn: formData.classGradeBn,
          classGradeEn: formData.classGradeBn,
          teacherNameBn: user.name || 'শিক্ষক',
          teacherNameEn: 'Teacher',
          fileType: stored.original_filename.split('.').pop()?.toUpperCase() || formData.fileType,
          fileSize: formatBytes(stored.size_bytes, isBn),
          uploadedAt: formatNoteDate(stored.created_at, isBn),
          downloadCount: 0,
          uploadedById: stored.uploaded_by_id,
          isStoredFile: true,
        };
      } else {
        // Fallback for form-only input without binary selection
        createdNote = {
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
          uploadedAt: isBn ? '১৬ নভেম্বর ২০২৬' : '2026-11-16',
          downloadCount: 0,
          isStoredFile: false,
        };
      }

      setNotes((prev) => [createdNote, ...prev]);
      setIsUploadOpen(false);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setToastMessage(
        isBn
          ? `পাঠ সহায়ক নোট "${createdNote.titleBn}" সফলভাবে আপলোড হয়েছে।`
          : `Note "${createdNote.titleEn}" uploaded successfully.`,
      );
      setFormData({
        titleBn: '',
        subjectBn: 'পদার্থবিজ্ঞান',
        classGradeBn: '১০ম শ্রেণি',
        fileType: 'PDF',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      setErrorMessage(isBn ? `নোট আপলোড ব্যর্থ হয়েছে: ${message}` : `Note upload failed: ${message}`);
    } finally {
      setIsUploading(false);
      setTimeout(() => {
        setToastMessage(null);
        setErrorMessage(null);
      }, 5000);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!noteToDelete) return;
    try {
      if (noteToDelete.isStoredFile) {
        await documentService.deleteFile(institutionId, noteToDelete.id);
      }
      setNotes((prev) => prev.filter((n) => n.id !== noteToDelete.id));
      setToastMessage(
        isBn
          ? `"${noteToDelete.titleBn}" নোটটি সফলভাবে মুছে ফেলা হয়েছে।`
          : `Note "${noteToDelete.titleEn}" removed.`,
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Delete failed';
      setErrorMessage(
        isBn ? `নোট অপসারণ ব্যর্থ হয়েছে: ${message}` : `Failed to delete note: ${message}`,
      );
    } finally {
      setNoteToDelete(null);
      setTimeout(() => {
        setToastMessage(null);
        setErrorMessage(null);
      }, 5000);
    }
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

      {errorMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{errorMessage}</span>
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
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                      onClick={() => handleDownload(note)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{isBn ? 'ডাউনলোড' : 'Download'}</span>
                    </Button>

                    {canDeleteNote(note) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 border-rose-200 text-xs text-rose-600 hover:bg-rose-50 dark:border-rose-900"
                        onClick={() => setNoteToDelete(note)}
                        aria-label={isBn ? 'নোট মুছুন' : 'Delete note'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationDialog
        open={!!noteToDelete}
        onOpenChange={(open) => !open && setNoteToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title={isBn ? 'ক্লাস নোট অপসারণ নিশ্চিতকরণ' : 'Confirm Note Deletion'}
        description={
          isBn
            ? `আপনি কি নিশ্চিত যে "${noteToDelete?.titleBn}" নোটটি মুছে ফেলতে চান?`
            : `Are you sure you want to delete note "${noteToDelete?.titleEn}"?`
        }
        confirmLabel={isBn ? 'মুছে ফেলুন' : 'Delete Note'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
        variant="danger"
      />

      {/* Upload Modal */}
      <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
        <DialogContent onClose={() => setIsUploadOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'ক্লাস নোট বা সহায়ক উপাদান আপলোড' : 'Upload Study Material'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'শিক্ষার্থীদের জন্য অধ্যায়ভিত্তিক লেকচার নোট বা হ্যান্ডআউট যোগ করুন (সর্বোচ্চ ১০ MB)।'
                : 'Upload PDF handouts or class summaries for students (max 10 MB).'}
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

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'ফাইল নির্বাচন (PDF, Docx, ছবি) *' : 'Select File (PDF, Docx, Image) *'}
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.xlsx,.csv,.txt"
                onChange={handleFileChange}
                className="hidden"
                id="notes-file-upload"
              />
              <label
                htmlFor="notes-file-upload"
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-5 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/20 dark:border-slate-700 dark:hover:border-emerald-500"
              >
                {selectedFile ? (
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                    <FileCheck className="h-6 w-6" />
                    <span className="text-xs font-semibold">{selectedFile.name}</span>
                    <span className="text-[11px] text-slate-400">
                      ({formatBytes(selectedFile.size, isBn)})
                    </span>
                  </div>
                ) : (
                  <>
                    <Upload className="mx-auto h-7 w-7 text-slate-400" />
                    <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {isBn
                        ? 'কম্পিউটার বা ডিভাইস থেকে ফাইল সিলেক্ট করুন'
                        : 'Select file from your device'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {isBn ? 'সর্বোচ্চ সাইজ: ১০ MB' : 'Max size: 10 MB'}
                    </p>
                  </>
                )}
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                disabled={isUploading}
                onClick={() => setIsUploadOpen(false)}
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" disabled={isUploading}>
                {isUploading ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    <span>{isBn ? 'আপলোড হচ্ছে...' : 'Uploading...'}</span>
                  </>
                ) : (
                  <span>{isBn ? 'আপলোড নিশ্চিত করুন' : 'Confirm Upload'}</span>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
