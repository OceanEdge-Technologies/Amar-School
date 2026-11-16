'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface DropdownContextType {
  isOpen: boolean;
  setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  menuId: string;
  triggerId: string;
}

const DropdownContext = React.createContext<DropdownContextType | null>(null);

function useDropdown() {
  const context = React.useContext(DropdownContext);
  if (!context) {
    throw new Error('Dropdown components must be used within a DropdownMenu');
  }
  return context;
}

export interface DropdownMenuProps {
  children: React.ReactNode;
}

export function DropdownMenu({ children }: DropdownMenuProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const generatedId = React.useId();
  const menuId = `menu-${generatedId}`;
  const triggerId = `trigger-${generatedId}`;

  return (
    <DropdownContext.Provider value={{ isOpen, setIsOpen, menuId, triggerId }}>
      <div className="relative inline-block text-left">{children}</div>
    </DropdownContext.Provider>
  );
}

export interface DropdownMenuTriggerProps {
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  asChild?: boolean;
}

export function DropdownMenuTrigger({ children }: DropdownMenuTriggerProps) {
  const { isOpen, setIsOpen, menuId, triggerId } = useDropdown();

  return React.cloneElement(children, {
    id: triggerId,
    'aria-haspopup': 'menu',
    'aria-expanded': isOpen,
    'aria-controls': isOpen ? menuId : undefined,
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      setIsOpen((prev) => !prev);
      children.props.onClick?.(e);
    },
  } as React.HTMLAttributes<HTMLElement>);
}

export interface DropdownMenuContentProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: 'left' | 'right';
}

export function DropdownMenuContent({
  className,
  align = 'left',
  children,
  ...props
}: DropdownMenuContentProps) {
  const { isOpen, setIsOpen, menuId, triggerId } = useDropdown();
  const contentRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        contentRef.current &&
        !contentRef.current.contains(e.target as Node) &&
        !document.getElementById(triggerId)?.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        document.getElementById(triggerId)?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    // Focus first focusable item
    const firstItem = contentRef.current?.querySelector<HTMLElement>(
      '[role="menuitem"]:not([disabled])',
    );
    firstItem?.focus();

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, setIsOpen, triggerId]);

  if (!isOpen) return null;

  return (
    <div
      id={menuId}
      ref={contentRef}
      role="menu"
      aria-labelledby={triggerId}
      tabIndex={-1}
      className={cn(
        'absolute z-50 mt-1 min-w-[12rem] rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg focus:outline-none dark:border-slate-800 dark:bg-slate-900',
        align === 'right' ? 'right-0' : 'left-0',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface DropdownMenuItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  destructive?: boolean;
}

export function DropdownMenuItem({
  className,
  children,
  destructive = false,
  onClick,
  disabled,
  ...props
}: DropdownMenuItemProps) {
  const { setIsOpen } = useDropdown();

  return (
    <button
      role="menuitem"
      tabIndex={disabled ? -1 : 0}
      disabled={disabled}
      onClick={(e) => {
        if (disabled) return;
        onClick?.(e);
        setIsOpen(false);
      }}
      className={cn(
        'relative flex min-h-[44px] w-full cursor-pointer items-center rounded-md px-3 py-2 text-sm text-slate-700 transition-colors select-none hover:bg-slate-100 hover:text-slate-900 focus:bg-slate-100 focus:text-slate-900 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:focus:bg-slate-800 dark:focus:text-slate-100',
        destructive &&
          'text-rose-600 hover:bg-rose-50 hover:text-rose-700 focus:bg-rose-50 focus:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function DropdownMenuSeparator({ className }: { className?: string }) {
  return (
    <div
      role="separator"
      className={cn('-mx-1.5 my-1 h-px bg-slate-200 dark:bg-slate-800', className)}
    />
  );
}

export function DropdownMenuLabel({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'px-3 py-1.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400',
        className,
      )}
    >
      {children}
    </div>
  );
}
