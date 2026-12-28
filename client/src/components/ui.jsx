import { X } from 'lucide-react';
import { useEffect } from 'react';
import { roleTone, ROLE_LABELS } from '../utils';

export function RoleBadge({ role }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${roleTone(role)}`}>
      {ROLE_LABELS[role] || role}
    </span>
  );
}

export function Alert({ tone = 'error', children, onClose }) {
  if (!children) return null;
  const styles =
    tone === 'success'
      ? 'bg-success-soft text-success border-[#b8e6c6]'
      : tone === 'info'
        ? 'bg-brand-soft text-brand-dark border-[#b5e3db]'
        : 'bg-danger-soft text-danger border-[#f6c9c9]';
  return (
    <div className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${styles}`}>
      <span>{children}</span>
      {onClose && (
        <button type="button" onClick={onClose} className="shrink-0 opacity-70 hover:opacity-100" aria-label="إغلاق">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export function Modal({ open, title, subtitle, onClose, children, width = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#06211e]/55 backdrop-blur-sm" onClick={onClose} />
      <div className={`card relative z-10 w-full ${width} max-h-[90vh] overflow-y-auto p-6`}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-extrabold text-ink">{title}</h3>
            {subtitle && <p className="mt-1 text-xs text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-panel-soft text-muted transition hover:bg-danger-soft hover:text-danger"
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, hint, tone = 'brand' }) {
  const tones = {
    brand: 'bg-brand-soft text-brand',
    amber: 'bg-amber-soft text-amber-dark',
    success: 'bg-success-soft text-success',
    danger: 'bg-danger-soft text-danger',
  };
  return (
    <div className="card flex items-center gap-2.5 p-3 sm:gap-4 sm:p-5">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 sm:rounded-2xl ${tones[tone]}`}>
        <Icon className="h-[18px] w-[18px] sm:h-[22px] sm:w-[22px]" />
      </div>
      <div className="min-w-0">
        <p className="text-[11.5px] font-medium text-muted sm:text-xs">{label}</p>
        <p className="font-display text-xl font-extrabold leading-tight text-ink sm:text-2xl">{value}</p>
        {hint && <p className="mt-0.5 truncate text-[10.5px] text-muted sm:text-[11px]">{hint}</p>}
      </div>
    </div>
  );
}

export function Spinner({ label = 'جاري التحميل...' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-sm text-muted">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
      {label}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      {Icon && (
        <div className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
          <Icon size={26} />
        </div>
      )}
      <p className="font-bold text-ink">{title}</p>
      {text && <p className="max-w-sm text-xs leading-relaxed text-muted">{text}</p>}
    </div>
  );
}
