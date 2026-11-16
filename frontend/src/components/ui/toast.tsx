'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export type ToastVariant = 'default' | 'success' | 'warning' | 'destructive' | 'info';

export interface ToastItem {
  id: string;
  title?: string;
  description: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastContextType {
  toasts: ToastItem[];
  addToast: (toast: Omit<ToastItem, 'id'>) => string;
  removeToast: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextType | null>(null);

export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const removeToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = React.useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = Math.random().toString(36).substring(2, 9);
      const newToast: ToastItem = { ...toast, id };
      setToasts((prev) => [...prev, newToast]);

      const duration = toast.duration ?? 4000;
      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
      return id;
    },
    [removeToast],
  );

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast }}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={removeToast} />
    </ToastContext.Provider>
  );
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="বিজ্ঞপ্তি (Notifications)"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2 p-2"
    >
      {toasts.map((toast) => (
        <ToastSingle key={toast.id} toast={toast} onDismiss={() => onDismiss(toast.id)} />
      ))}
    </div>
  );
}

export function ToastSingle({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const variant = toast.variant ?? 'default';
  const isAlert = variant === 'destructive' || variant === 'warning';

  const icons = {
    default: (
      <Info className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
    ),
    info: <Info className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />,
    success: (
      <CheckCircle2
        className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
        aria-hidden="true"
      />
    ),
    warning: (
      <AlertTriangle
        className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
        aria-hidden="true"
      />
    ),
    destructive: (
      <AlertCircle
        className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400"
        aria-hidden="true"
      />
    ),
  };

  const variants = {
    default:
      'bg-white border-slate-200 text-slate-900 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-100',
    info: 'bg-sky-50 border-sky-200 text-sky-950 dark:bg-sky-950/60 dark:border-sky-800 dark:text-sky-100',
    success:
      'bg-emerald-50 border-emerald-200 text-emerald-950 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-100',
    warning:
      'bg-amber-50 border-amber-200 text-amber-950 dark:bg-amber-950/60 dark:border-amber-800 dark:text-amber-100',
    destructive:
      'bg-rose-50 border-rose-200 text-rose-950 dark:bg-rose-950/60 dark:border-rose-800 dark:text-rose-100',
  };

  return (
    <div
      role={isAlert ? 'alert' : 'status'}
      aria-live={isAlert ? 'assertive' : 'polite'}
      className={cn(
        'animate-in slide-in-from-bottom-2 pointer-events-auto relative flex w-full items-start gap-3 rounded-lg border p-4 shadow-lg transition-all duration-150',
        variants[variant],
      )}
    >
      <div className="pt-0.5">{icons[variant]}</div>
      <div className="flex-1 space-y-0.5 text-left">
        {toast.title && <h5 className="text-sm font-semibold">{toast.title}</h5>}
        <p className="text-xs leading-relaxed opacity-90">{toast.description}</p>
      </div>
      <button
        type="button"
        aria-label="বন্ধ করুন (Dismiss)"
        onClick={onDismiss}
        className="ml-auto inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded p-1 opacity-70 hover:opacity-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
