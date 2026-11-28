'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import { useOptionalSession } from '@/lib/session/session-context';
import { studentDocumentService } from '@/lib/api/student-document-service';
import { studentService } from '@/lib/api/student-service';
import { subscriptionService } from '@/lib/api/subscription-service';
import { isApiError } from '@/lib/api/errors';
import {
  StorageUsageRecord,
  StudentDocumentRecord,
  StudentDocumentType,
  StudentProfileRecord,
} from '@/lib/api/types';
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
import { EmptyState } from '@/components/feedback/empty-state';
import { ConfirmationDialog } from '@/components/feedback/confirmation-dialog';
import {
  ShieldAlert,
  ShieldCheck,
  Upload,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Download,
  Lock,
  Search,
  FileCheck,
  Loader2,
  Files,
  Users,
} from 'lucide-react';

const DOCUMENT_TYPE_LABELS: Record<StudentDocumentType, { bn: string; en: string }> = {
  BIRTH_CERTIFICATE: {
    bn: 'জন্ম নিবন্ধন সনদপত্র (ডিজিটাল)',
    en: 'Birth Registration Certificate',
  },
  TRANSFER_CERTIFICATE: {
    bn: 'বিদ্যালয় ছাড়পত্র (টিসি)',
    en: 'School Transfer Certificate',
  },
  GUARDIAN_NID: {
    bn: 'অভিভাবক জাতীয় পরিচয়পত্র কপি',
    en: 'Guardian National ID Copy',
  },
  PREVIOUS_TRANSCRIPT: {
    bn: 'পূর্ববর্তী শ্রেণির মার্কশিট',
    en: 'Previous Class Transcript',
  },
  OTHER: {
    bn: 'অন্যান্য অফিসিয়াল নথি',
    en: 'Other Official Record',
  },
};

const VIEW_ROLES = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER', 'AUTHORIZED_STAFF'];
const DELETE_ROLES = ['HEAD_TEACHER', 'ASSISTANT_HEAD_TEACHER'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function documentTypeLabel(type: StudentDocumentType, isBn: boolean): string {
  return DOCUMENT_TYPE_LABELS[type]?.[isBn ? 'bn' : 'en'] ?? type;
}

function formatBytes(bytes: number, isBn: boolean): string {
  if (!bytes) return isBn ? '০ B' : '0 B';
  if (bytes < 1024) return isBn ? `${formatNumber(bytes, 'bn')} B` : `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kb = (bytes / 1024).toFixed(1);
    return isBn ? `${formatNumber(kb, 'bn')} KB` : `${kb} KB`;
  }
  if (bytes >= 1024 * 1024 * 1024) {
    const gb = (bytes / (1024 * 1024 * 1024)).toFixed(1);
    return isBn ? `${formatNumber(gb, 'bn')} GB` : `${gb} GB`;
  }
  const mb = (bytes / (1024 * 1024)).toFixed(1);
  return isBn ? `${formatNumber(mb, 'bn')} MB` : `${mb} MB`;
}

function formatDocDate(value: string, isBn: boolean): string {
  if (!value) return '';
  const date = new Date(value);
  if (isNaN(date.getTime())) return value;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return isBn ? formatNumber(`${yyyy}-${mm}-${dd}`, 'bn') : `${yyyy}-${mm}-${dd}`;
}

export function DocumentsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const session = useOptionalSession();

  const currentRole = session?.currentRole || 'HEAD_TEACHER';
  const user = session?.user;
  const institutionId = session?.institutionId || '';
  const institutionType = session?.institutionType || 'SCHOOL';

  const isSchool = institutionType === 'SCHOOL';
  const canView = isSchool && VIEW_ROLES.includes(currentRole);
  const canUpload = canView;
  const canDelete = isSchool && DELETE_ROLES.includes(currentRole);

  const [documents, setDocuments] = useState<StudentDocumentRecord[]>([]);
  const [students, setStudents] = useState<StudentProfileRecord[]>([]);
  const [storageUsage, setStorageUsage] = useState<StorageUsageRecord | null>(null);
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [docToDelete, setDocToDelete] = useState<StudentDocumentRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    studentId: '',
    documentType: 'BIRTH_CERTIFICATE' as StudentDocumentType,
    description: '',
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const refreshStorageUsage = useCallback(async () => {
    try {
      const snapshot = await subscriptionService.getSnapshot();
      setStorageUsage(snapshot.storage);
      setStorageLoaded(true);
    } catch {
      // Keep the last known usage; upload/delete feedback already covers failures.
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    async function loadWorkspace() {
      if (!isSchool || !institutionId || !canView) {
        setIsLoading(false);
        return;
      }

      const [documentsResult, studentsResult, storageResult] = await Promise.allSettled([
        studentDocumentService.getDocuments({ limit: 100 }),
        studentService.getStudents({ limit: 100, include_archived: false }),
        subscriptionService.getSnapshot(),
      ]);

      if (ignore) return;

      if (documentsResult.status === 'fulfilled') {
        setDocuments(documentsResult.value.results);
      } else {
        const message =
          documentsResult.reason instanceof Error
            ? documentsResult.reason.message
            : 'Unable to load documents';
        showFeedback(
          null,
          isBn ? `নথি লোড করা যায়নি: ${message}` : `Failed to load documents: ${message}`,
        );
      }

      if (storageResult.status === 'fulfilled') {
        setStorageUsage(storageResult.value.storage);
      }
      setStorageLoaded(true);

      if (studentsResult.status === 'fulfilled') {
        const activeStudents = studentsResult.value.results.filter((item) => !item.is_archived);
        setStudents(activeStudents);
        const first = activeStudents[0];
        if (first) {
          setFormData((prev) => (prev.studentId ? prev : { ...prev, studentId: first.id }));
        }
      }

      setIsLoading(false);
    }

    loadWorkspace();
    return () => {
      ignore = true;
    };
  }, [canView, institutionId, isBn, isSchool, showFeedback]);

  const filteredDocuments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return documents;
    return documents.filter((document) => {
      const studentName = `${document.student.name_bn} ${document.student.name_en}`.toLowerCase();
      return (
        studentName.includes(query) ||
        document.student.student_id.toLowerCase().includes(query) ||
        documentTypeLabel(document.document_type, isBn).toLowerCase().includes(query) ||
        document.file.original_filename.toLowerCase().includes(query)
      );
    });
  }, [documents, isBn, searchQuery]);

  const resetForm = () => {
    setFormData((prev) => ({
      ...prev,
      description: '',
      documentType: 'BIRTH_CERTIFICATE',
    }));
    setSelectedFile(null);
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      showFeedback(
        null,
        isBn
          ? 'ফাইল সাইজ সর্বোচ্চ ৫ MB পর্যন্ত হতে পারে (D08 স্টোরেজ সীমা)।'
          : 'File size cannot exceed 5 MB (D08 storage limit).',
      );
      setSelectedFile(null);
      event.target.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!formData.studentId) {
      showFeedback(null, isBn ? 'শিক্ষার্থী নির্বাচন করুন।' : 'Please select a student.');
      return;
    }
    if (!selectedFile) {
      showFeedback(null, isBn ? 'ফাইল নির্বাচন করুন।' : 'Please select a file.');
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    try {
      const created = await studentDocumentService.createDocument(
        institutionId,
        {
          student_id: formData.studentId,
          document_type: formData.documentType,
          description: formData.description.trim(),
          file: selectedFile,
        },
        (percent) => setUploadProgress(percent),
      );

      setDocuments((prev) => [created, ...prev]);
      setIsUploadOpen(false);
      resetForm();
      void refreshStorageUsage();
      showFeedback(
        isBn ? 'নথি সফলভাবে আর্কাইভে সংরক্ষিত হয়েছে।' : 'Document uploaded to the private archive.',
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      const quota = isApiError(err)
        ? (err.details as unknown as { used_bytes?: number; limit_bytes?: number })
        : null;
      const withQuota =
        quota?.used_bytes != null && quota?.limit_bytes != null
          ? `${message} (${formatBytes(quota.used_bytes, isBn)} / ${formatBytes(
              quota.limit_bytes,
              isBn,
            )})`
          : message;
      showFeedback(
        null,
        isBn
          ? `নথি আপলোড ব্যর্থ হয়েছে: ${withQuota}`
          : `Document upload failed: ${withQuota}`,
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownload = async (document: StudentDocumentRecord) => {
    try {
      await studentDocumentService.triggerBrowserDownload(document.id);
      showFeedback(
        isBn
          ? `নথি "${document.file.original_filename}" ডাউনলোড সফল হয়েছে (${formatBytes(document.file.size_bytes, isBn)})।`
          : `Downloaded "${document.file.original_filename}" (${formatBytes(document.file.size_bytes, isBn)}).`,
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Download failed';
      showFeedback(
        null,
        isBn ? `নথি ডাউনলোড ব্যর্থ হয়েছে: ${message}` : `Failed to download document: ${message}`,
      );
    }
  };

  const handleDeleteConfirm = async () => {
    if (!docToDelete) return;
    try {
      await studentDocumentService.deleteDocument(docToDelete.id);
      setDocuments((prev) => prev.filter((item) => item.id !== docToDelete.id));
      void refreshStorageUsage();
      showFeedback(
        isBn
          ? `নথি "${docToDelete.file.original_filename}" সফলভাবে মুছে ফেলা হয়েছে (প্রধান শিক্ষক কর্তৃক অনুমোদিত)।`
          : `Document "${docToDelete.file.original_filename}" deleted.`,
        null,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Delete failed';
      showFeedback(
        null,
        isBn ? `নথি অপসারণ ব্যর্থ হয়েছে: ${message}` : `Failed to delete document: ${message}`,
      );
    } finally {
      setDocToDelete(null);
    }
  };

  if (!isSchool) {
    return (
      <div className="space-y-6">
        <Card className="border-amber-200 bg-amber-50/70 p-6 dark:border-amber-900/60 dark:bg-amber-950/30">
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-amber-100 p-3 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h3 className="text-base font-bold text-amber-900 dark:text-amber-200">
                {isBn
                  ? 'কোচিং সেন্টার প্রোফাইলে এই ফিচারটি প্রযোজ্য নয়'
                  : 'Restricted Student Documents Not Applicable for Coaching Centers'}
              </h3>
              <p className="text-sm leading-relaxed text-amber-800 dark:text-amber-300">
                {isBn
                  ? 'শিক্ষার্থীদের সংবেদনশীল প্রাতিষ্ঠানিক নথি (ডিজিটাল জন্ম নিবন্ধন, প্রশংসাপত্র, টিসি ও একাডেমিক মার্কশিট) সংরক্ষণাগার শুধুমাত্র সাধারণ বিদ্যালয় (School) কাঠামোর জন্য সংরক্ষিত (D04 Section 6.4)। কোচিং সেন্টারে ক্লাস নোট ও পরীক্ষা ফলাফল মডিউল ব্যবহার করুন।'
                  : 'Archived identity records and official school transfer certificates are strictly restricted to School institutions per D04 Section 6.4. Coaching centers utilize Notes and Batches workflows.'}
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="space-y-6">
        <Card className="border-rose-200 bg-rose-50/70 p-6 dark:border-rose-900/60 dark:bg-rose-950/30">
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-rose-100 p-3 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h3 className="text-base font-bold text-rose-900 dark:text-rose-200">
                {isBn
                  ? 'নথি সংরক্ষণাগারে প্রবেশাধিকার সংরক্ষিত'
                  : 'Restricted Access to Student Archive'}
              </h3>
              <p className="text-sm leading-relaxed text-rose-800 dark:text-rose-300">
                {isBn
                  ? 'শিক্ষার্থীদের ব্যক্তিগত ও সংবেদনশীল নথি দেখার অনুমতি শুধুমাত্র প্রধান শিক্ষক ও অনুমোদিত অফিস স্টাফদের রয়েছে (D04 Section 6.4 / PERM-T011)।'
                  : 'Viewing sensitive student archival records is strictly reserved for Head Teachers and Authorized Clerical Staff per D04 Section 6.4.'}
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const uniqueStudents = new Set(documents.map((document) => document.student.id)).size;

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
            <Files className="h-5 w-5 text-rose-600" />
            <div>
              <p className="text-xs text-slate-500">
                {isBn ? 'সংরক্ষিত নথি' : 'Archived documents'}
              </p>
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatNumber(documents.length, isBn ? 'bn' : 'en')}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="flex items-center gap-3 p-4">
            <Users className="h-5 w-5 text-sky-600" />
            <div>
              <p className="text-xs text-slate-500">{isBn ? 'শিক্ষার্থী' : 'Students covered'}</p>
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatNumber(uniqueStudents, isBn ? 'bn' : 'en')}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <p className="text-xs text-slate-500">
                {isBn ? 'স্টোরেজ ব্যবহার' : 'Storage used'}
              </p>
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {storageUsage
                ? `${formatBytes(storageUsage.used_bytes, isBn)} / ${
                    storageUsage.unlimited
                      ? isBn
                        ? 'আনলিমিটেড'
                        : 'Unlimited'
                      : formatBytes(storageUsage.limit_bytes ?? 0, isBn)
                  }`
                : storageLoaded
                  ? '—'
                  : isBn
                    ? 'লোড হচ্ছে…'
                    : 'Loading…'}
            </p>
            {storageUsage && !storageUsage.unlimited && storageUsage.limit_bytes ? (
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(
                  100,
                  Math.round((storageUsage.used_bytes / storageUsage.limit_bytes) * 100),
                )}
                className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
              >
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((storageUsage.used_bytes / storageUsage.limit_bytes) * 100),
                    )}%`,
                  }}
                />
              </div>
            ) : null}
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
                    ? 'শিক্ষার্থী, আইডি বা নথির ধরন দিয়ে খুঁজুন...'
                    : 'Search by student, ID or document type...'
                }
                className="h-10 pl-9 text-sm"
              />
            </div>
            {canUpload && (
              <Button
                variant="primary"
                className="h-10 gap-1.5"
                onClick={() => setIsUploadOpen(true)}
              >
                <Upload className="h-4 w-4" />
                <span>{isBn ? 'নথি আপলোড' : 'Upload Document'}</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>{isBn ? 'নথি লোড হচ্ছে...' : 'Loading documents...'}</span>
        </div>
      ) : filteredDocuments.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো নথি পাওয়া যায়নি' : 'No documents found'}
          description={
            isBn
              ? 'নিরাপদ সংরক্ষণাগারে কোনো নথি নেই অথবা অনুসন্ধানের সাথে মেলেনি।'
              : 'The private archive is empty or no record matches your search.'
          }
          icon={<Files className="h-6 w-6" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredDocuments.map((document) => (
            <Card
              key={document.id}
              className="border-slate-200 bg-white shadow-xs transition-colors hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-xs font-bold text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                      <FileTextIcon />
                    </div>
                    <div>
                      <h4 className="line-clamp-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                        {documentTypeLabel(document.document_type, isBn)}
                      </h4>
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {isBn ? document.student.name_bn : document.student.name_en} •{' '}
                        {document.student.student_id}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[11px]">
                    {formatBytes(document.file.size_bytes, isBn)}
                  </Badge>
                </div>

                {document.description && (
                  <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {document.description}
                  </p>
                )}

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                  <span className="truncate">{document.file.original_filename}</span>
                  <span>{formatDocDate(document.created_at, isBn)}</span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="flex items-center gap-1 text-xs text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {document.uploaded_by_name || user?.name || '—'}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                      onClick={() => handleDownload(document)}
                      aria-label={isBn ? 'নথি ডাউনলোড' : 'Download document'}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{isBn ? 'ডাউনলোড' : 'Download'}</span>
                    </Button>
                    {canDelete && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 border-rose-200 text-xs text-rose-600 hover:bg-rose-50 dark:border-rose-900"
                        onClick={() => setDocToDelete(document)}
                        aria-label={isBn ? 'নথি মুছুন' : 'Delete document'}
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
        open={!!docToDelete}
        onOpenChange={(open) => !open && setDocToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title={isBn ? 'শিক্ষার্থী নথি অপসারণ নিশ্চিতকরণ' : 'Confirm Document Deletion'}
        description={
          isBn
            ? `আপনি কি নিশ্চিত যে "${docToDelete?.file.original_filename ?? ''}" নথিটি সংরক্ষণাগার থেকে মুছে ফেলতে চান?`
            : `Are you sure you want to remove "${docToDelete?.file.original_filename ?? ''}" from the archive?`
        }
        confirmLabel={isBn ? 'মুছে ফেলুন' : 'Delete Document'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
        variant="danger"
      />

      <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
        <DialogContent onClose={() => setIsUploadOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'শিক্ষার্থীর সংরক্ষিত নথি আপলোড' : 'Upload Restricted Student Document'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'ডিজিটাল জন্ম নিবন্ধন সনদ, টিসি বা প্রশংসাপত্র আপলোড করুন (সর্বোচ্চ ৫ MB)।'
                : 'Upload a birth certificate, transfer certificate or official transcript (max 5 MB).'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpload} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'শিক্ষার্থী *' : 'Student *'}
              </label>
              <Select
                value={formData.studentId}
                onChange={(event) =>
                  setFormData((prev) => ({ ...prev, studentId: event.target.value }))
                }
                options={students.map((student) => ({
                  value: student.id,
                  label: `${isBn ? student.name_bn || student.display_name : student.name_en || student.display_name} (${student.student_id})`,
                }))}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'নথির ধরন *' : 'Document Type *'}
              </label>
              <Select
                value={formData.documentType}
                onChange={(event) =>
                  setFormData((prev) => ({
                    ...prev,
                    documentType: event.target.value as StudentDocumentType,
                  }))
                }
                options={(Object.keys(DOCUMENT_TYPE_LABELS) as StudentDocumentType[]).map(
                  (type) => ({
                    value: type,
                    label: documentTypeLabel(type, isBn),
                  }),
                )}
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

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'ফাইল নির্বাচন (PDF, স্ক্যান কপি) *' : 'Select File (PDF, Scanned Copy) *'}
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={handleFileChange}
                className="hidden"
                id="doc-file-upload"
              />
              <label
                htmlFor="doc-file-upload"
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-5 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/20 dark:border-slate-700"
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
                      {isBn ? 'সর্বোচ্চ সাইজ: ৫ MB' : 'Max size: 5 MB'}
                    </p>
                  </>
                )}
              </label>
            </div>

            {isUploading && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>{isBn ? 'আপলোড হচ্ছে...' : 'Uploading...'}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    role="progressbar"
                    aria-valuenow={uploadProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-full rounded-full bg-emerald-600 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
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
                    <span>{isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'}</span>
                  </>
                ) : (
                  <span>{isBn ? 'সংরক্ষণ সম্পন্ন করুন' : 'Save Document'}</span>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FileTextIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}
