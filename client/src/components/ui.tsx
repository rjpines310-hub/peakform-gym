import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw, X } from 'lucide-react';
import { assetUrl } from '../lib/api';
import { initials, label as humanize } from '../lib/format';

type Variant = 'primary' | 'outline' | 'ghost' | 'dark' | 'danger';

export function Button({
  variant = 'primary',
  size,
  loading,
  children,
  className = '',
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'lg'; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`btn btn-${variant} ${size ? `btn-${size}` : ''} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Spinner({ className = 'h-6 w-6' }: { className?: string }) {
  return <Loader2 className={`animate-spin text-brand-deep ${className}`} aria-label="Loading" />;
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-muted" role="status">
      <Spinner className="h-8 w-8" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-14" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-8 text-center" role="alert">
      <AlertTriangle className="h-8 w-8 text-red-700" />
      <p className="text-fg/80">{message}</p>
      {onRetry && (
        <Button variant="dark" size="sm" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" /> Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, children, action }: { icon?: typeof Inbox; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 border-dashed px-6 py-12 text-center">
      <div className="mb-2 rounded-full bg-brand-soft p-3">
        <Icon className="h-6 w-6 text-brand-deep" />
      </div>
      <h3 className="text-xl font-bold uppercase italic">{title}</h3>
      {children && <p className="max-w-md text-sm text-muted">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Field({ label, error, hint, children, htmlFor, className = '' }: { label?: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={className}>
      {label && (
        <label className="label" htmlFor={htmlFor}>
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1 text-xs text-red-700" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ label, error, hint, className = '', id, ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string; hint?: string }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={fid} className={className}>
      <input id={fid} {...props} aria-invalid={!!error || undefined} className={`input ${error ? 'input-error' : ''}`} />
    </Field>
  );
}

export function Textarea({ label, error, hint, className = '', id, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string; hint?: string }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={fid} className={className}>
      <textarea id={fid} rows={3} {...props} aria-invalid={!!error || undefined} className={`input resize-y ${error ? 'input-error' : ''}`} />
    </Field>
  );
}

export function Select({ label, error, hint, className = '', id, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string; hint?: string }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={fid} className={className}>
      <select id={fid} {...props} aria-invalid={!!error || undefined} className={`input ${error ? 'input-error' : ''}`}>
        {children}
      </select>
    </Field>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-3 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 rounded-full transition-colors ${checked ? 'bg-brand' : 'bg-paper-4'}`}
      >
        <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
      {label}
    </label>
  );
}

const tones: Record<string, string> = {
  green: 'bg-emerald-500/15 text-emerald-700 ring-emerald-500/30',
  amber: 'bg-brand-soft text-brand-deep ring-brand/30',
  red: 'bg-red-500/15 text-red-700 ring-red-500/30',
  blue: 'bg-sky-500/15 text-sky-700 ring-sky-500/30',
  gray: 'bg-fg/5 text-fg/60 ring-fg/15',
};

const statusTone: Record<string, keyof typeof tones> = {
  ACTIVE: 'green', PAID: 'green', BOOKED: 'green', ATTENDED: 'blue', COMPLETED: 'blue', ACHIEVED: 'green', READ: 'gray',
  PENDING: 'amber', WAITLISTED: 'amber', SCHEDULED: 'amber', NEW: 'amber',
  EXPIRED: 'gray', CANCELLED: 'gray', INACTIVE: 'gray', ABANDONED: 'gray', ARCHIVED: 'gray',
  FAILED: 'red', SUSPENDED: 'red', NO_SHOW: 'red', REFUNDED: 'red',
};

export function Badge({ tone, status, children }: { tone?: keyof typeof tones; status?: string; children?: ReactNode }) {
  const t = tone ?? (status ? statusTone[status] : undefined) ?? 'gray';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset ${tones[t]}`}>
      {children ?? humanize(status)}
    </span>
  );
}

export function Avatar({ user, size = 'h-10 w-10', className = '' }: { user?: { firstName: string; lastName: string; avatar?: string | null } | null; size?: string; className?: string }) {
  const src = assetUrl(user?.avatar);
  return src ? (
    <img src={src} alt="" className={`${size} shrink-0 rounded-full object-cover ring-2 ring-line ${className}`} />
  ) : (
    <span className={`${size} inline-flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-display font-bold text-brand-deep ring-2 ring-line ${className}`}>
      {initials(user)}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('input, select, textarea, button:not([data-close])')?.focus());
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-fade-in absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div ref={panel} className={`anim-scale-in relative flex max-h-[92vh] w-full ${size} flex-col rounded-t-2xl border border-line bg-paper-2 shadow-2xl sm:rounded-2xl`}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-2xl font-extrabold uppercase italic">{title}</h2>
          <button data-close type="button" onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-fg/5 hover:text-fg" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="display text-4xl sm:text-5xl">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, hint, accent }: { icon: typeof Inbox; label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <div className={`card relative overflow-hidden p-5 ${accent ? 'border-brand/40' : ''}`}>
      {accent && <div className="stripe-bg absolute inset-0" aria-hidden />}
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wider text-muted uppercase">{label}</p>
          <p className="mt-2 font-display text-3xl font-extrabold">{value}</p>
          {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
        </div>
        <div className="rounded-lg bg-brand-soft p-2.5">
          <Icon className="h-5 w-5 text-brand-deep" />
        </div>
      </div>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted">
      <span>
        {(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total}
      </span>
      <div className="flex gap-2">
        <Button variant="dark" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button variant="dark" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode }[] }) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto rounded-lg border border-line bg-paper-2 p-1" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={`rounded-md px-4 py-2 font-display text-sm font-bold whitespace-nowrap uppercase tracking-wide transition-colors ${
            value === t.value ? 'bg-brand text-ink' : 'text-muted hover:text-fg'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
