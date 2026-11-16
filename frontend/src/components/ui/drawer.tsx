'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';

interface DrawerContextType {
  isOpen: boolean;
  setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  titleId: string;
  descriptionId: string;
  triggerRef: React.MutableRefObject<HTMLElement | null>;
}

const DrawerContext = React.createContext<DrawerContextType | null>(null);

function useDrawer() {
  const context = React.useContext(DrawerContext);
  if (!context) {
    throw new Error('Drawer components must be used within a Drawer');
  }
  return context;
}

export interface DrawerProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

export function Drawer({ open, defaultOpen = false, onOpenChange, children }: DrawerProps) {
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
  const isOpen = open !== undefined ? open : internalOpen;
  const triggerRef = React.useRef<HTMLElement | null>(null);

  const generatedId = React.useId();
  const titleId = `drawer-title-${generatedId}`;
  const descriptionId = `drawer-desc-${generatedId}`;

  const setIsOpen: React.Dispatch<React.SetStateAction<boolean>> = React.useCallback(
    (action) => {
      const nextOpen = typeof action === 'function' ? action(isOpen) : action;
      if (open === undefined) {
        setInternalOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    },
    [isOpen, open, onOpenChange],
  );

  return (
    <DrawerContext.Provider value={{ isOpen, setIsOpen, titleId, descriptionId, triggerRef }}>
      {children}
    </DrawerContext.Provider>
  );
}

export interface DrawerTriggerProps {
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
}

export function DrawerTrigger({ children }: DrawerTriggerProps) {
  const { setIsOpen, triggerRef } = useDrawer();

  return React.cloneElement(children, {
    ref: (node: HTMLElement | null) => {
      triggerRef.current = node;
    },
    'aria-haspopup': 'dialog',
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      setIsOpen(true);
      children.props.onClick?.(e);
    },
  } as React.HTMLAttributes<HTMLElement>);
}

export interface DrawerContentProps extends React.HTMLAttributes<HTMLDivElement> {
  side?: 'bottom' | 'right' | 'left';
  onClose?: () => void;
}

export function DrawerContent({
  className,
  side = 'right',
  children,
  onClose,
  ...props
}: DrawerContentProps) {
  const { isOpen, setIsOpen, titleId, descriptionId, triggerRef } = useDrawer();
  const contentRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusable = contentRef.current?.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    focusable?.[0]?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        onClose?.();
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, setIsOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  const sideStyles = {
    right:
      'inset-y-0 right-0 h-full w-full max-w-md border-l animate-in slide-in-from-right duration-200',
    left: 'inset-y-0 left-0 h-full w-full max-w-md border-r animate-in slide-in-from-left duration-200',
    bottom:
      'inset-x-0 bottom-0 max-h-[85vh] w-full border-t rounded-t-2xl animate-in slide-in-from-bottom duration-200',
  };

  return (
    <div role="presentation" className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-200"
        aria-hidden="true"
        onClick={() => {
          setIsOpen(false);
          onClose?.();
          triggerRef.current?.focus();
        }}
      />

      {/* Surface */}
      <div
        ref={contentRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={cn(
          'fixed z-50 flex flex-col overflow-y-auto border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900',
          sideStyles[side],
          className,
        )}
        {...props}
      >
        <button
          type="button"
          aria-label="বন্ধ করুন (Close)"
          onClick={() => {
            setIsOpen(false);
            onClose?.();
            triggerRef.current?.focus();
          }}
          className="absolute top-4 right-4 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        {children}
      </div>
    </div>
  );
}

export function DrawerHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mb-4 flex flex-col space-y-1.5 text-left', className)} {...props} />;
}

export function DrawerTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  const { titleId } = useDrawer();
  return (
    <h3
      id={titleId}
      className={cn(
        'text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100',
        className,
      )}
      {...props}
    />
  );
}

export function DrawerDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  const { descriptionId } = useDrawer();
  return (
    <p
      id={descriptionId}
      className={cn('text-sm text-slate-500 dark:text-slate-400', className)}
      {...props}
    />
  );
}

export function DrawerFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('mt-auto flex flex-col gap-2 pt-6 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

export function DrawerClose({
  children,
  onClick,
}: {
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  onClick?: () => void;
}) {
  const { setIsOpen, triggerRef } = useDrawer();

  return React.cloneElement(children, {
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      onClick?.();
      setIsOpen(false);
      triggerRef.current?.focus();
      children.props.onClick?.(e);
    },
  } as React.HTMLAttributes<HTMLElement>);
}
