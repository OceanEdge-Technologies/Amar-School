'use client';

import React, { useId, useState } from 'react';
import { getApiErrorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/feedback/inline-error';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { CheckCircle2, Download, FileSpreadsheet, Upload, X, AlertTriangle } from 'lucide-react';

export interface CsvImportPreviewErrorRow {
  row: number;
  label?: string;
  errors: string[];
}

export interface CsvImportPreviewResult {
  total: number;
  valid: number;
  invalid: number;
  errors: CsvImportPreviewErrorRow[];
}

export interface CsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle: string;
  isBn: boolean;
  columns: Array<{ name: string; required?: boolean }>;
  sampleFileName: string;
  sampleCsvContent: string;
  onValidate: (file: File) => Promise<CsvImportPreviewResult>;
  onCommit: (file: File) => Promise<{ created: number }>;
  onSuccess: (createdCount: number) => void | Promise<void>;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CsvImportDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  isBn,
  columns,
  sampleFileName,
  sampleCsvContent,
  onValidate,
  onCommit,
  onSuccess,
}: CsvImportDialogProps) {
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CsvImportPreviewResult | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleClose = () => {
    if (isBusy) return;
    onOpenChange(false);
  };

  const resetFile = () => {
    setFile(null);
    setPreview(null);
    setErrorMsg(null);
  };

  const handleFilePick = (nextFile: File | null) => {
    setFile(nextFile);
    setPreview(null);
    setErrorMsg(null);
  };

  const handleDownloadSample = () => {
    const blob = new Blob([`\uFEFF${sampleCsvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = sampleFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleValidate = async () => {
    if (!file) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const result = await onValidate(file);
      setPreview(result);
    } catch (err) {
      setErrorMsg(
        getApiErrorMessage(
          err,
          isBn ? 'bn' : 'en',
          isBn ? 'CSV ফাইল যাচাই করা যায়নি।' : 'Could not validate the CSV file.',
        ),
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!file) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await onCommit(file);
      resetFile();
      onOpenChange(false);
      await onSuccess(res.created);
    } catch (err) {
      setErrorMsg(
        getApiErrorMessage(
          err,
          isBn ? 'bn' : 'en',
          isBn ? 'CSV আমদানি সম্পন্ন করা যায়নি।' : 'Could not commit the CSV import.',
        ),
      );
    } finally {
      setIsBusy(false);
    }
  };

  const canCommit = Boolean(
    file && preview && preview.valid > 0 && preview.invalid === 0 && !isBusy,
  );

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent onClose={handleClose} className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{subtitle}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          {/* Expected Columns + Sample CSV Download */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'CSV ফাইলের কলামসমূহ (* আবশ্যিক)' : 'CSV Columns (* required)'}
              </span>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-2xs transition-colors hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isBn ? 'নমুনা CSV ডাউনলোড' : 'Sample CSV'}</span>
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {columns.map((col) => (
                <code
                  key={col.name}
                  className={cn(
                    'rounded-md border px-2 py-0.5 font-mono text-[11px]',
                    col.required
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                  )}
                >
                  {col.name}
                  {col.required ? ' *' : ''}
                </code>
              ))}
            </div>
          </div>

          {errorMsg && <InlineError message={errorMsg} onDismiss={() => setErrorMsg(null)} />}

          {/* File Dropzone */}
          {!file ? (
            <label
              htmlFor={inputId}
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white px-4 py-7 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/40 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-emerald-600 dark:hover:bg-emerald-950/20"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                <Upload className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {isBn ? 'CSV ফাইল নির্বাচন করতে এখানে ক্লিক করুন' : 'Click to select a CSV file'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'শুধুমাত্র UTF-8 এনকোডেড .csv ফাইল গ্রহণযোগ্য'
                    : 'UTF-8 encoded .csv files supported'}
                </p>
              </div>
              <input
                id={inputId}
                type="file"
                accept=".csv,text/csv"
                aria-label={isBn ? 'CSV ফাইল' : 'CSV file'}
                className="sr-only"
                onChange={(event) => handleFilePick(event.target.files?.[0] ?? null)}
              />
            </label>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-3 dark:border-emerald-800/70 dark:bg-emerald-950/30">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileSpreadsheet
                  className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {file.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatFileSize(file.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetFile}
                disabled={isBusy}
                aria-label={isBn ? 'ফাইল সরান' : 'Remove file'}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-rose-600 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Validation Summary */}
          {preview && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {isBn ? 'মোট সারি' : 'Total Rows'}
                  </p>
                  <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {preview.total}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 dark:border-emerald-800/70 dark:bg-emerald-950/30">
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    {isBn ? 'বৈধ সারি' : 'Valid'}
                  </p>
                  <p className="text-base font-bold text-emerald-800 dark:text-emerald-300">
                    {preview.valid}
                  </p>
                </div>
                <div
                  className={cn(
                    'rounded-lg border px-3 py-2',
                    preview.invalid > 0
                      ? 'border-rose-200 bg-rose-50/70 dark:border-rose-800/70 dark:bg-rose-950/30'
                      : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900',
                  )}
                >
                  <p
                    className={cn(
                      'text-[11px] font-medium',
                      preview.invalid > 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400',
                    )}
                  >
                    {isBn ? 'ত্রুটিপূর্ণ' : 'Invalid'}
                  </p>
                  <p
                    className={cn(
                      'text-base font-bold',
                      preview.invalid > 0
                        ? 'text-rose-800 dark:text-rose-300'
                        : 'text-slate-900 dark:text-slate-100',
                    )}
                  >
                    {preview.invalid}
                  </p>
                </div>
              </div>

              {preview.invalid === 0 && preview.valid > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {isBn
                      ? 'সব তথ্য সঠিক। এখন আমদানি সম্পন্ন করতে পারেন।'
                      : 'All rows passed validation. Ready to commit import.'}
                  </span>
                </div>
              )}

              {preview.errors.length > 0 && (
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs dark:border-rose-900/60 dark:bg-rose-950/30">
                  <div className="flex items-center gap-1.5 font-semibold text-rose-800 dark:text-rose-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{isBn ? 'সংশোধনযোগ্য ত্রুটিসমূহ' : 'Validation Errors'}</span>
                  </div>
                  <ul className="space-y-1 text-rose-700 dark:text-rose-200">
                    {preview.errors.slice(0, 15).map((item) => (
                      <li key={`${item.row}-${item.label || ''}`}>
                        <span className="font-semibold">
                          {isBn ? `সারি ${item.row}` : `Row ${item.row}`}
                          {item.label ? ` (${item.label})` : ''}:
                        </span>{' '}
                        {item.errors.join('; ')}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={handleClose} disabled={isBusy}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!file || isBusy}
              isLoading={isBusy && !preview}
              onClick={() => void handleValidate()}
            >
              {isBn ? 'ফাইল যাচাই করুন' : 'Validate File'}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!canCommit}
              isLoading={isBusy && Boolean(preview)}
              onClick={() => void handleCommit()}
            >
              {isBn ? 'আমদানি সম্পন্ন করুন' : 'Commit Import'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
