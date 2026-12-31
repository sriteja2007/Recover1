import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes, ReactNode } from 'react';
import { forwardRef } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    const variants: Record<ButtonVariant, string> = {
      primary:
        'bg-[#059669] text-white hover:bg-[#047857] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 shadow-sm',
      secondary:
        'bg-[#0F1E36] text-white hover:bg-[#192F52] dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white shadow-sm',
      outline:
        'border border-[#D9D2C5] bg-white text-[#0F1E36] hover:bg-[#F3EFE6] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800',
      ghost:
        'text-[#0F1E36] hover:bg-[#F3EFE6] dark:text-slate-200 dark:hover:bg-slate-800',
      danger:
        'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400 shadow-sm',
    };
    const sizes: Record<ButtonSize, string> = {
      sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
      md: 'h-10 px-4 text-sm rounded-xl gap-2',
      lg: 'h-11 px-5 text-sm rounded-xl gap-2',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-2xl border border-[#E5E0D5] bg-white shadow-[0_1px_3px_rgba(15,30,54,0.04)] dark:border-[#223656] dark:bg-[#111F35]',
        className,
      )}
      {...props}
    />
  );
}

type BadgeTone = 'neutral' | 'emerald' | 'navy' | 'amber' | 'rose' | 'sky';

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral:
      'bg-[#F3EFE6] text-[#334155] border-[#E5E0D5] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    emerald:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    navy:
      'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-slate-200 dark:text-slate-950 dark:border-slate-200',
    amber:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    rose:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    sky:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full rounded-xl border border-[#D9D2C5] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36] placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none dark:border-[#2A4166] dark:bg-[#0D1A2E] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-400',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'w-full rounded-xl border border-[#D9D2C5] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36] placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none dark:border-[#2A4166] dark:bg-[#0D1A2E] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-400',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export const NativeSelect = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'w-full rounded-xl border border-[#D9D2C5] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36] transition-colors focus:border-emerald-600 focus:outline-none dark:border-[#2A4166] dark:bg-[#0D1A2E] dark:text-slate-100 dark:focus:border-emerald-400',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  ),
);
NativeSelect.displayName = 'NativeSelect';

export function AlertBanner({
  tone = 'info',
  title,
  message,
  action,
}: {
  tone?: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  action?: ReactNode;
}) {
  const styles = {
    info: 'border-sky-200 bg-sky-50/90 text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100',
    success:
      'border-emerald-200 bg-emerald-50/90 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100',
    warning:
      'border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100',
    error:
      'border-rose-200 bg-rose-50/90 text-rose-950 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-100',
  };
  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'error' || tone === 'warning' ? AlertCircle : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-4', styles[tone])}
    >
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs sm:text-sm opacity-90">{message}</p>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-[#E5E0D5] pb-5 dark:border-[#223656] md:flex-row md:items-end md:justify-between">
      <div className="space-y-1.5">
        {eyebrow ? (
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-2xl font-bold tracking-tight text-[#0F1E36] dark:text-white sm:text-3xl">
          {title}
        </h1>
        <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-300">{description}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center p-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3EFE6] text-[#0F1E36] dark:bg-slate-800 dark:text-emerald-400">
        {icon}
      </div>
      <h2 className="text-base font-semibold text-[#0F1E36] dark:text-white">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </Card>
  );
}

export function SkeletonCard() {
  return (
    <Card className="animate-pulse overflow-hidden p-4">
      <div className="h-36 w-full rounded-xl bg-[#EFEAE0] dark:bg-slate-800" />
      <div className="mt-4 h-4 w-3/4 rounded bg-[#EFEAE0] dark:bg-slate-800" />
      <div className="mt-2 h-3 w-1/2 rounded bg-[#EFEAE0] dark:bg-slate-800" />
      <div className="mt-4 flex gap-2">
        <div className="h-6 w-16 rounded-full bg-[#EFEAE0] dark:bg-slate-800" />
        <div className="h-6 w-20 rounded-full bg-[#EFEAE0] dark:bg-slate-800" />
      </div>
    </Card>
  );
}

export function ModalDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0F1E36]/55 backdrop-blur-xs" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[#E5E0D5] bg-white p-6 shadow-2xl dark:border-[#223656] dark:bg-[#111F35]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <DialogPrimitive.Title className="text-lg font-bold text-[#0F1E36] dark:text-white">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {description}
                </DialogPrimitive.Description>
              ) : null}
            </div>
            <DialogPrimitive.Close
              aria-label="Close dialog"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-[#F3EFE6] hover:text-[#0F1E36] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="mt-4">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
