import { ChevronDown, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { lookupApi } from '../api';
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

const PAGE = 10;

export function Autocomplete({
  kind,
  value,
  onChange,
  placeholder,
  maxLength,
  icon: Icon,
  inputClass = 'input !pr-10',
  iconClass = 'right-3.5',
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const boxRef = useRef(null);
  const seqRef = useRef(0);

  useEffect(() => {
    if (!open) return undefined;
    const seq = ++seqRef.current;
    setLoading(true);
    setLoadingMore(false);
    setHasMore(false);
    const timer = setTimeout(() => {
      lookupApi
        .search(kind, value.trim(), { offset: 0, limit: PAGE })
        .then(list => {
          if (seq !== seqRef.current) return;
          const arr = Array.isArray(list) ? list : [];
          setOptions(arr);
          setHasMore(arr.length === PAGE);
          setHighlight(-1);
        })
        .catch(() => {
          if (seq === seqRef.current) setOptions([]);
        })
        .finally(() => {
          if (seq === seqRef.current) setLoading(false);
        });
    }, 200);
    return () => clearTimeout(timer);
  }, [open, value, kind]);

  const loadMore = () => {
    if (loading || loadingMore || !hasMore) return;
    const seq = seqRef.current;
    setLoadingMore(true);
    lookupApi
      .search(kind, value.trim(), { offset: options.length, limit: PAGE })
      .then(list => {
        if (seq !== seqRef.current) return;
        const arr = Array.isArray(list) ? list : [];
        setOptions(prev => [...prev, ...arr.filter(x => !prev.includes(x))]);
        setHasMore(arr.length === PAGE);
      })
      .catch(() => {
        if (seq === seqRef.current) setHasMore(false);
      })
      .finally(() => setLoadingMore(false));
  };

  const onListScroll = e => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) loadMore();
  };

  useEffect(() => {
    const onPointerDown = e => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, []);

  const pick = option => {
    onChange(option);
    setOpen(false);
    setHighlight(-1);
  };

  const onKeyDown = e => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHighlight(h => Math.min(options.length - 1, h + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight(h => Math.max(0, h - 1));
    } else if (e.key === 'Enter' && open && highlight >= 0) {
      e.preventDefault();
      pick(options[highlight]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={boxRef} className="relative">
      {Icon && (
        <Icon size={16} className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted ${iconClass}`} />
      )}
      <input
        className={`${inputClass} !pl-9`}
        value={value}
        onChange={e => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
      />
      <button
        type="button"
        tabIndex={-1}
        onMouseDown={e => e.preventDefault()}
        onClick={() => setOpen(o => !o)}
        aria-label="عرض الاختيارات"
        className="absolute left-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-panel-soft hover:text-ink"
      >
        <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          className="card absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-y-auto p-1 shadow-lg"
          onScroll={onListScroll}
        >
          {loading && options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-muted">جاري البحث...</div>
          ) : options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-muted">لا توجد نتائج</div>
          ) : (
            options.map((option, index) => (
              <button
                key={option}
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => pick(option)}
                onMouseEnter={() => setHighlight(index)}
                className={`block w-full truncate rounded-lg px-3 py-2 text-right text-sm transition ${
                  index === highlight ? 'bg-brand-soft text-brand-dark' : 'text-ink hover:bg-panel-soft'
                }`}
              >
                {option}
              </button>
            ))
          )}
          {loadingMore && (
            <div className="px-3 py-2 text-center text-xs text-muted">جاري تحميل المزيد...</div>
          )}
          {!hasMore && !loading && !loadingMore && options.length > 0 && (
            <div className="px-3 py-2 text-center text-[11px] text-muted">انتهت النتائج</div>
          )}
        </div>
      )}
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
