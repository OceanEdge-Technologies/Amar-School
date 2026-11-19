'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useOptionalSession } from '@/lib/session/session-context';
import { noteService } from '@/lib/api/note-service';
import { academicService } from '@/lib/api/academic-service';
import { teacherService } from '@/lib/api/teacher-service';
import { AcademicClassRecord, NoteContentType, NoteRecord, SubjectRecord } from '@/lib/api/types';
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
  FileText,
  Layers,
} from 'lucide-react';

const UPLOAD_ROLES = ['HEAD_TEACHER', 'COACHING_DIRECTOR', 'TEACHER'];
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function formatBytes(bytes: number, isBn: boolean): string {
  if (!bytes) return isBn ? '০ B' : '0 B';
  if (bytes < 1024) return isBn ? `${formatNumber(bytes, 'bn')} B` : `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kb = (bytes / 1024).toFixed(1);
    return isBn ? `${formatNumber(kb, 'bn')} KB` : `${kb} KB`;
  }
  const mb = (bytes / (1024 * 1024)).toFixed(1);
  return isBn ? `${formatNumber(mb, 'bn')} MB` : `${mb} MB`;
}

function formatNoteDate(value: string, isBn: boolean): string {
  if (!value) return '';
  const date = new Date(value);
  if (isNaN(date.getTime())) return value;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return isBn ? formatNumber(`${yyyy}-${mm}-${dd}`, 'bn') : `${yyyy}-${mm}-${dd}`;
}

function fileBadge(note: NoteRecord): string {
  if (note.content_type === 'TEXT') return 'TXT';
  if (note.content_type === 'IMAGE') return 'IMG';
  return note.file?.original_filename.split('.').pop()?.toUpperCase() || 'PDF';
}

export function NotesWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const session = useOptionalSession();
  const currentRole = session?.currentRole || 'TEACHER';
  const user = session?.user;

  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [classes, setClasses] = useState<AcademicClassRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('ALL');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<NoteRecord | null>(null);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    textContent: '',
    contentType: 'TEXT' as NoteContentType,
    classId: '',
    subjectId: '',
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canUpload = UPLOAD_ROLES.includes(currentRole);

  const showFeedback = useCallback((success: string | null, error: string | null) => {
    setToastMessage(success);
    setErrorMessage(error);
    if (success || error) {
      setTimeout(() => {
        setToastMessage(null);
        setErrorMessage(null);
      }, 5000);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    async function loadWorkspace() {
      const [notesResult, classesResult, subjectsResult] = await Promise.allSettled([
        noteService.getNotes({ limit: 100 }),
        academicService.getClasses({ is_active: true }),
        teacherService.getSubjects({ is_active: true }),
      ]);

      if (ignore) return;

      if (notesResult.status === 'fulfilled') {
        setNotes(notesResult.value.results);
      } else {
        const message =
          notesResult.reason instanceof Error ? notesResult.reason.message : 'Unable to load notes';
        showFeedback(
          null,
          isBn ? `নোট লোড করা যায়নি: ${message}` : `Failed to load notes: ${message}`,
        );
      }
      if (classesResult.status === 'fulfilled') {
        setClasses(classesResult.value);
        const firstClass = classesResult.value[0];
        if (firstClass)
          setFormData((prev) => (prev.classId ? prev : { ...prev, classId: firstClass.id }));
      }
      if (subjectsResult.status === 'fulfilled') {
        setSubjects(subjectsResult.value.results);
        const firstSubject = subjectsResult.value.results[0];
        if (firstSubject) {
          setFormData((prev) => (prev.subjectId ? prev : { ...prev, subjectId: firstSubject.id }));
        }
      }
      setIsLoading(false);
    }

    loadWorkspace();
    return () => {
      ignore = true;
    };
  }, [isBn, showFeedback]);

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return notes.filter((note) => {
      const matchesSearch =
        !query ||
        note.title.toLowerCase().includes(query) ||
        note.description.toLowerCase().includes(query) ||
        note.subject_name.toLowerCase().includes(query) ||
        note.class_name.toLowerCase().includes(query) ||
        note.created_by_name.toLowerCase().includes(query);
      const matchesSubject = selectedSubject === 'ALL' || note.subject_id === selectedSubject;
      return matchesSearch && matchesSubject;
    });
  }, [notes, searchQuery, selectedSubject]);

  const resetForm = () => {
    setFormData((prev) => ({
      ...prev,
      title: '',
      description: '',
      textContent: '',
      contentType: 'TEXT',
    }));
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownload = async (note: NoteRecord) => {
    if (!note.file) {
      showFeedback(
        null,
        isBn ? 'এই নোটে কোনো ডাউনলোডযোগ্য ফাইল নেই।' : 'This note has no downloadable file.',
      );
      return;
    }
    try {
      await noteService.triggerBrowserDownload(note.id);
      showFeedback(
        isBn
          ? `"${note.title}" হ্যান্ডআউট ডাউনলোড সফল হয়েছে (${formatBytes(note.file.size_bytes, isBn)})।`
          : `Downloaded "${note.title}" (${formatBytes(note.file.size_bytes, isBn)}).`,
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Download failed';
      showFeedback(
        null,
        isBn
          ? `ডাউনলোড লিংক তৈরিতে ত্রুটি: ${message}`
          : `Failed to generate download URL: ${message}`,
      );
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      showFeedback(
        null,
        isBn
          ? 'ফাইল সাইজ সর্বোচ্চ ১০ MB পর্যন্ত হতে পারে (PRD NFR-003)।'
          : 'File size cannot exceed 10 MB (PRD NFR-003).',
      );
      setSelectedFile(null);
      event.target.value = '';
      return;
    }
    setSelectedFile(file);
    const isImage = file.type.startsWith('image/');
    setFormData((prev) => ({
      ...prev,
      contentType: isImage ? 'IMAGE' : 'PDF',
    }));
  };

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!formData.title.trim()) {
      showFeedback(null, isBn ? 'নোটের শিরোনাম আবশ্যক।' : 'Note title is required.');
      return;
    }
    if (formData.contentType !== 'TEXT' && !selectedFile) {
      showFeedback(null, isBn ? 'ফাইল নির্বাচন করুন।' : 'Please select a file.');
      return;
    }
    if (formData.contentType === 'TEXT' && !formData.textContent.trim()) {
      showFeedback(null, isBn ? 'নোটের বিষয়বস্তু লিখুন।' : 'Please enter note content.');
      return;
    }

    setIsUploading(true);
    try {
      const created = await noteService.createNote({
        title: formData.title.trim(),
        class_id: formData.classId,
        subject_id: formData.subjectId,
        content_type: formData.contentType,
        description: formData.description.trim(),
        text_content: formData.contentType === 'TEXT' ? formData.textContent.trim() : '',
        file: formData.contentType === 'TEXT' ? null : selectedFile,
      });
      setNotes((prev) => [created, ...prev]);
      setIsUploadOpen(false);
      resetForm();
      showFeedback(
        isBn
          ? `পাঠ সহায়ক নোট "${created.title}" সফলভাবে আপলোড হয়েছে।`
          : `Note "${created.title}" uploaded successfully.`,
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      showFeedback(
        null,
        isBn ? `নোট আপলোড ব্যর্থ হয়েছে: ${message}` : `Note upload failed: ${message}`,
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!noteToDelete) return;
    try {
      await noteService.deleteNote(noteToDelete.id);
      setNotes((prev) => prev.filter((note) => note.id !== noteToDelete.id));
      showFeedback(
        isBn
          ? `"${noteToDelete.title}" নোটটি সফলভাবে মুছে ফেলা হয়েছে।`
          : `Note "${noteToDelete.title}" removed.`,
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Delete failed';
      showFeedback(
        null,
        isBn ? `নোট অপসারণ ব্যর্থ হয়েছে: ${message}` : `Failed to delete note: ${message}`,
      );
    } finally {
      setNoteToDelete(null);
    }
  };

  const totalFiles = notes.filter((note) => note.file).length;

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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="flex items-center gap-3 p-4">
            <BookOpen className="h-5 w-5 text-emerald-600" />
            <div>
              <p className="text-xs text-slate-500">{isBn ? 'মোট নোট' : 'Total notes'}</p>
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatNumber(notes.length, isBn ? 'bn' : 'en')}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="flex items-center gap-3 p-4">
            <FileText className="h-5 w-5 text-sky-600" />
            <div>
              <p className="text-xs text-slate-500">{isBn ? 'ফাইল হ্যান্ডআউট' : 'File handouts'}</p>
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatNumber(totalFiles, isBn ? 'bn' : 'en')}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="flex items-center gap-3 p-4">
            <Layers className="h-5 w-5 text-violet-600" />
            <div>
              <p className="text-xs text-slate-500">{isBn ? 'সক্রিয় বিষয়' : 'Active subjects'}</p>
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatNumber(subjects.length, isBn ? 'bn' : 'en')}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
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
                  onChange={(event) => setSelectedSubject(event.target.value)}
                  options={[
                    { value: 'ALL', label: isBn ? 'সকল বিষয়' : 'All Subjects' },
                    ...subjects.map((subject) => ({ value: subject.id, label: subject.name })),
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

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>{isBn ? 'নোট লোড হচ্ছে...' : 'Loading notes...'}</span>
        </div>
      ) : filteredNotes.length === 0 ? (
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
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                      {fileBadge(note)}
                    </div>
                    <div>
                      <h4 className="line-clamp-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                        {note.title}
                      </h4>
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {note.subject_name} • {note.class_name}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[11px]">
                    {note.file ? formatBytes(note.file.size_bytes, isBn) : isBn ? 'লেখা' : 'Text'}
                  </Badge>
                </div>

                {note.description && (
                  <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {note.description}
                  </p>
                )}

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                  <span className="flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    <span>{note.created_by_name || user?.name || '—'}</span>
                  </span>
                  <span>{formatNoteDate(note.created_at, isBn)}</span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="text-xs text-slate-400">
                    {note.content_type === 'TEXT'
                      ? isBn
                        ? 'লিখিত নোট'
                        : 'Written note'
                      : isBn
                        ? 'সংযুক্ত ফাইল'
                        : 'Attached file'}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                      onClick={() => handleDownload(note)}
                      disabled={!note.file}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{isBn ? 'ডাউনলোড' : 'Download'}</span>
                    </Button>

                    {note.can_delete && (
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

      <ConfirmationDialog
        open={!!noteToDelete}
        onOpenChange={(open) => !open && setNoteToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title={isBn ? 'ক্লাস নোট অপসারণ নিশ্চিতকরণ' : 'Confirm Note Deletion'}
        description={
          isBn
            ? `আপনি কি নিশ্চিত যে "${noteToDelete?.title ?? ''}" নোটটি মুছে ফেলতে চান?`
            : `Are you sure you want to delete note "${noteToDelete?.title ?? ''}"?`
        }
        confirmLabel={isBn ? 'মুছে ফেলুন' : 'Delete Note'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
        variant="danger"
      />

      <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
        <DialogContent onClose={() => setIsUploadOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'ক্লাস নোট বা সহায়ক উপাদান আপলোড' : 'Upload Study Material'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'শিক্ষার্থীদের জন্য অধ্যায়ভিত্তিক লেকচার নোট বা হ্যান্ডআউট যোগ করুন (সর্বোচ্চ ১০ MB)।'
                : 'Upload PDF handouts, images or written summaries for students (max 10 MB).'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpload} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'নোটের শিরোনাম *' : 'Note Title *'}
              </label>
              <Input
                value={formData.title}
                onChange={(event) =>
                  setFormData((prev) => ({ ...prev, title: event.target.value }))
                }
                placeholder="যেমন: জীববিজ্ঞান ৩য় অধ্যায়: কোষ বিভাজন"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'শ্রেণি *' : 'Class *'}
                </label>
                <Select
                  value={formData.classId}
                  onChange={(event) =>
                    setFormData((prev) => ({ ...prev, classId: event.target.value }))
                  }
                  options={classes.map((item) => ({ value: item.id, label: item.name }))}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'বিষয় *' : 'Subject *'}
                </label>
                <Select
                  value={formData.subjectId}
                  onChange={(event) =>
                    setFormData((prev) => ({ ...prev, subjectId: event.target.value }))
                  }
                  options={subjects.map((item) => ({ value: item.id, label: item.name }))}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'কনটেন্ট ধরন *' : 'Content Type *'}
              </label>
              <Select
                value={formData.contentType}
                onChange={(event) => {
                  const value = event.target.value as NoteContentType;
                  setFormData((prev) => ({ ...prev, contentType: value }));
                  if (value === 'TEXT') {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }
                }}
                options={[
                  { value: 'TEXT', label: isBn ? 'লিখিত নোট' : 'Written note' },
                  { value: 'PDF', label: 'PDF' },
                  { value: 'IMAGE', label: isBn ? 'ছবি' : 'Image' },
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'বিবরণ' : 'Description'}
              </label>
              <textarea
                value={formData.description}
                onChange={(event) =>
                  setFormData((prev) => ({ ...prev, description: event.target.value }))
                }
                rows={2}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            {formData.contentType === 'TEXT' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'নোটের বিষয়বস্তু *' : 'Note Content *'}
                </label>
                <textarea
                  aria-label={isBn ? 'নোটের বিষয়বস্তু *' : 'Note Content *'}
                  value={formData.textContent}
                  onChange={(event) =>
                    setFormData((prev) => ({ ...prev, textContent: event.target.value }))
                  }
                  rows={5}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'ফাইল নির্বাচন (PDF / ছবি) *' : 'Select File (PDF / Image) *'}
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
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
            )}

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
