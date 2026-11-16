'use client';

import React, { useState } from 'react';
import { SAMPLE_STUDENT_DOCUMENTS } from '@/fixtures/sample-features';
import { StudentDocumentRecord } from '@/types/features';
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
import { ConfirmationDialog } from '@/components/feedback/confirmation-dialog';
import {
  FileText,
  ShieldCheck,
  ShieldAlert,
  Upload,
  CheckCircle2,
  Trash2,
  Download,
  Lock,
  Search,
} from 'lucide-react';

export function DocumentsWorkflow() {
  const { locale } = useI18n();
  const isBn = locale === 'bn';
  const { currentRole, user } = useSession();

  const [documents, setDocuments] = useState<StudentDocumentRecord[]>(SAMPLE_STUDENT_DOCUMENTS);
  const [searchQuery, setSearchQuery] = useState('');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [docToDelete, setDocToDelete] = useState<StudentDocumentRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    studentId: 'ST-2026-1001',
    studentNameBn: 'আব্দুর রহমান',
    documentTypeBn: 'জন্ম নিবন্ধন সনদপত্র (ডিজিটাল)',
    fileName: 'birth_cert_digital.pdf',
  });

  // Roles:
  // Authorized Staff & Head Teacher can upload & verify
  const canUpload = ['HEAD_TEACHER', 'AUTHORIZED_STAFF', 'ASSISTANT_HEAD_TEACHER'].includes(
    currentRole,
  );
  // Only Head Teacher can delete official documents per D04 clerical scope!
  const canDelete = currentRole === 'HEAD_TEACHER';

  const filteredDocs = documents.filter((d) => {
    return (
      searchQuery.trim() === '' ||
      d.studentNameBn.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.studentId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.documentTypeBn.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const handleVerify = (id: string) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, verificationStatus: 'VERIFIED' } : d)),
    );
    setToastMessage(
      isBn ? 'নথিটি সফলভাবে যাচাইকৃত হিসেবে চিহ্নিত হয়েছে।' : 'Document verified successfully.',
    );
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleDeleteConfirm = () => {
    if (!docToDelete) return;
    setDocuments((prev) => prev.filter((d) => d.id !== docToDelete.id));
    setToastMessage(
      isBn
        ? `নথি "${docToDelete.fileName}" সফলভাবে মুছে ফেলা হয়েছে (প্রধান শিক্ষক কর্তৃক অনুমোদিত)।`
        : `Document "${docToDelete.fileName}" deleted.`,
    );
    setDocToDelete(null);
    setTimeout(() => setToastMessage(null), 5000);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newDoc: StudentDocumentRecord = {
      id: `doc-${Date.now()}`,
      studentId: formData.studentId,
      studentNameBn: formData.studentNameBn,
      studentNameEn: 'Student Record',
      documentTypeBn: formData.documentTypeBn,
      documentTypeEn: 'Official Record',
      fileName: formData.fileName,
      fileSize: '১.৪ MB',
      uploadedBy: `${user.name || 'স্টাফ'} (${currentRole === 'HEAD_TEACHER' ? 'প্রধান শিক্ষক' : 'স্টাফ'})`,
      uploadedAt: '২০২৬-১১-১৬',
      verificationStatus: 'VERIFIED',
    };

    setDocuments((prev) => [newDoc, ...prev]);
    setIsUploadOpen(false);
    setToastMessage(
      isBn
        ? `শিক্ষার্থী ${newDoc.studentNameBn}-এর নথি সফলভাবে আর্কাইভে সংরক্ষিত হয়েছে।`
        : `Document for ${newDoc.studentNameBn} archived.`,
    );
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

      {/* D04 Security & Institutional Governance Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/90 p-4 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        <div className="space-y-1">
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {isBn
              ? 'নিরাপদ প্রাতিষ্ঠানিক নথি ও জন্ম সনদ সংরক্ষণাগার (D04 Clerical Scope):'
              : 'Secure Document Archive & Clerical Scope (D04):'}
          </span>
          <p>
            {isBn
              ? 'শিক্ষার্থীদের সংবেদনশীল নথি (ডিজিটাল জন্ম নিবন্ধন, জাতীয় পরিচয়পত্র কপি, টিসি ও একাডেমিক মার্কশিট) এনক্রিপ্টেড অবস্থায় সংরক্ষিত থাকে। অনুমোদিত স্টাফ নথি আপলোড ও যাচাই করতে পারেন; স্থায়ীভাবে নথি মুছে ফেলার একক ক্ষমতা শুধুমাত্র প্রধান শিক্ষকের।'
              : 'Restricted student archives. Authorized staff can upload and verify records; permanent deletion is strictly restricted to Head Teacher.'}
          </p>
        </div>
      </div>

      {/* Top Bar */}
      <Card className="border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBn
                  ? 'শিক্ষার্থীর নাম, আইডি বা নথির ধরন দিয়ে খুঁজুন...'
                  : 'Search documents by student name, ID or type...'
              }
              className="h-10 pl-9 text-sm"
            />
          </div>

          {canUpload && (
            <Button
              variant="primary"
              className="h-10 gap-1.5 self-start sm:self-auto"
              onClick={() => setIsUploadOpen(true)}
            >
              <Upload className="h-4 w-4" />
              <span>{isBn ? 'নথি আপলোড' : 'Upload Document'}</span>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Documents Table */}
      {filteredDocs.length === 0 ? (
        <EmptyState
          title={isBn ? 'কোনো সংরক্ষিত নথি নেই' : 'No documents found'}
          description={
            isBn
              ? 'নতুন নথিপত্র যুক্ত করতে উপরের "নথি আপলোড" বোতামটি ব্যবহার করুন।'
              : 'Use the button above to upload student records.'
          }
          icon={<FileText className="h-6 w-6" />}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3.5">{isBn ? 'শিক্ষার্থী' : 'Student'}</th>
                  <th className="px-4 py-3.5">
                    {isBn ? 'নথির ধরন ও ফাইল' : 'Document Type & File'}
                  </th>
                  <th className="px-4 py-3.5">
                    {isBn ? 'আপলোডকারী ও তারিখ' : 'Uploaded By & Date'}
                  </th>
                  <th className="px-4 py-3.5 text-center">{isBn ? 'যাচাইকরণ' : 'Status'}</th>
                  <th className="px-4 py-3.5 text-right">{isBn ? 'পদক্ষেপ' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredDocs.map((doc) => (
                  <tr
                    key={doc.id}
                    className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {doc.studentNameBn}
                      </div>
                      <div className="font-mono text-xs text-slate-500">{doc.studentId}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {doc.documentTypeBn}
                      </div>
                      <div className="font-mono text-slate-400">
                        {doc.fileName} ({doc.fileSize})
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      <div>{doc.uploadedBy}</div>
                      <div className="text-slate-400">{doc.uploadedAt}</div>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <Badge
                        variant={doc.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}
                        className="text-xs"
                      >
                        {doc.verificationStatus === 'VERIFIED'
                          ? isBn
                            ? 'যাচাইকৃত'
                            : 'Verified'
                          : isBn
                            ? 'অপেক্ষমাণ'
                            : 'Pending'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {doc.verificationStatus === 'PENDING' && canUpload && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 text-xs text-emerald-700 dark:text-emerald-400"
                            onClick={() => handleVerify(doc.id)}
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{isBn ? 'যাচাই' : 'Verify'}</span>
                          </Button>
                        )}

                        {/* Head Teacher only deletion per D04 */}
                        {canDelete ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 border-rose-200 text-xs text-rose-600 hover:bg-rose-50 dark:border-rose-900"
                            onClick={() => setDocToDelete(doc)}
                            aria-label={isBn ? 'নথি মুছুন' : 'Delete document'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{isBn ? 'মুছুন' : 'Delete'}</span>
                          </Button>
                        ) : (
                          <span
                            title={
                              isBn
                                ? 'শুধুমাত্র প্রধান শিক্ষক সংবেদনশীল নথি মুছতে পারেন (D04)'
                                : 'Only Head Teacher can delete records (D04)'
                            }
                            className="cursor-not-allowed p-1.5 text-slate-300 dark:text-slate-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationDialog
        open={!!docToDelete}
        onOpenChange={(open) => !open && setDocToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title={isBn ? 'শিক্ষার্থী নথি অপসারণ নিশ্চিতকরণ' : 'Confirm Document Deletion'}
        description={
          isBn
            ? `আপনি কি নিশ্চিত যে "${docToDelete?.fileName}" নথিটি স্থায়ীভাবে অপসারণ করতে চান? এই পদক্ষেপটি অমোচনীয়।`
            : `Are you sure you want to permanently delete "${docToDelete?.fileName}"? This action cannot be undone.`
        }
        confirmLabel={isBn ? 'স্থায়ীভাবে মুছুন' : 'Delete Record'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
        variant="danger"
      />

      {/* Upload Dialog */}
      <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
        <DialogContent onClose={() => setIsUploadOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {isBn ? 'নতুন প্রাতিষ্ঠানিক নথি সংরক্ষণ' : 'Archive Student Document'}
            </DialogTitle>
            <DialogDescription>
              {isBn
                ? 'ডিজিটাল জন্ম নিবন্ধন সনদ, টিসি বা প্রশংসাপত্র আপলোড করুন।'
                : 'Upload verified student identity records.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUploadSubmit} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'শিক্ষার্থী নির্বাচন *' : 'Select Student *'}
              </label>
              <Select
                value={formData.studentId}
                onChange={(e) => {
                  const id = e.target.value;
                  const name =
                    id === 'ST-2026-1001'
                      ? 'আব্দুর রহমান'
                      : id === 'ST-2026-1002'
                        ? 'ফাতেমা আক্তার'
                        : 'মোহাম্মদ তানভীর হাসান';
                  setFormData((prev) => ({ ...prev, studentId: id, studentNameBn: name }));
                }}
                options={[
                  { value: 'ST-2026-1001', label: 'আব্দুর রহমান (রোল: ০১)' },
                  { value: 'ST-2026-1002', label: 'ফাতেমা আক্তার (রোল: ০২)' },
                  { value: 'ST-2026-1003', label: 'মোহাম্মদ তানভীর হাসান (রোল: ০৩)' },
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'নথির ধরন *' : 'Document Type *'}
              </label>
              <Select
                value={formData.documentTypeBn}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, documentTypeBn: e.target.value }))
                }
                options={[
                  { value: 'জন্ম নিবন্ধন সনদপত্র (ডিজিটাল)', label: 'জন্ম নিবন্ধন সনদপত্র (ডিজিটাল)' },
                  { value: 'বিদ্যালয় ছাড়পত্র (টিসি)', label: 'বিদ্যালয় ছাড়পত্র (টিসি)' },
                  { value: 'অভিভাবক জাতীয় পরিচয়পত্র কপি', label: 'অভিভাবক জাতীয় পরিচয়পত্র কপি' },
                  { value: 'পূর্ববর্তী শ্রেণির মার্কশিট', label: 'পূর্ববর্তী শ্রেণির মার্কশিট' },
                ]}
              />
            </div>

            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
              <Upload className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                {isBn ? 'পিডিএফ (PDF) বা স্ক্যান কপি নির্বাচন করুন' : 'Select PDF or scanned image'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setIsUploadOpen(false)}>
                {isBn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary">
                {isBn ? 'সংরক্ষণ সম্পন্ন করুন' : 'Confirm Archive'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
