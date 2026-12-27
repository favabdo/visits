export const ROLE_LABELS = {
  Admin: 'مدير',
  Supervisor: 'مشرف',
  Rep: 'مندوب',
};

export function todayISO() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

export function formatDate(value) {
  if (!value) return '—';
  const str = String(value).slice(0, 10);
  const [y, m, d] = str.split('-');
  if (!y || !m || !d) return value;
  return `${d}/${m}/${y}`;
}

export function formatNumber(value) {
  const n = Number(value || 0);
  return n.toLocaleString('ar-EG', { maximumFractionDigits: 2 });
}

export function roleTone(role) {
  if (role === 'Admin') return 'bg-amber-soft text-amber-dark';
  if (role === 'Supervisor') return 'bg-brand-soft text-brand-dark';
  return 'bg-success-soft text-success';
}
