import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  ClipboardList,
  Layers,
  Package,
  Printer,
  RefreshCw,
  TrendingUp,
  Truck,
  UserRound,
  Users,
} from 'lucide-react';
import { reportsApi } from '../api';
import { Alert, EmptyState, Spinner, StatCard } from '../components/ui';
import { formatDate, formatNumber, todayISO } from '../utils';

function isoOf(date) {
  const tz = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tz).toISOString().slice(0, 10);
}

function shiftDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return isoOf(new Date(y, m - 1, d + days));
}

function firstOfMonth(iso) {
  return `${iso.slice(0, 7)}-01`;
}

const PRESETS = [
  { key: 'today', label: 'اليوم', get: today => ({ from: today, to: today }) },
  { key: 'yesterday', label: 'أمس', get: today => ({ from: shiftDays(today, -1), to: shiftDays(today, -1) }) },
  { key: 'week', label: 'آخر 7 أيام', get: today => ({ from: shiftDays(today, -6), to: today }) },
  { key: 'month', label: 'هذا الشهر', get: today => ({ from: firstOfMonth(today), to: today }) },
];

function periodText(from, to) {
  if (!from && !to) return 'كل الفترات';
  if (from === to) return formatDate(from);
  return `من ${from ? formatDate(from) : 'البداية'} إلى ${to ? formatDate(to) : 'الآن'}`;
}

function SectionHead({ icon: Icon, title, sub }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
        <Icon size={18} />
      </div>
      <div>
        <h2 className="text-base font-extrabold text-ink">{title}</h2>
        {sub && <p className="text-[11.5px] text-muted">{sub}</p>}
      </div>
    </div>
  );
}

function BarPanel({ title, sub, rows }) {
  const max = Math.max(1, ...rows.map(r => Number(r.value || 0)));
  return (
    <div className="card avoid-break p-4 sm:p-5">
      <div className="mb-3">
        <p className="text-sm font-extrabold text-ink">{title}</p>
        {sub && <p className="text-[11px] text-muted">{sub}</p>}
      </div>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted">لا توجد بيانات في هذه الفترة</p>
      ) : (
        <div className="space-y-2.5">
          {rows.map((row, i) => {
            const pct = Math.max(2, (Number(row.value || 0) / max) * 100);
            return (
              <div key={`${row.label}-${i}`}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate font-semibold text-ink">{row.label}</span>
                  <span className="shrink-0 font-bold text-brand-dark">
                    {formatNumber(row.value)}
                    {row.extra ? <span className="mr-1 font-medium text-muted">({row.extra})</span> : null}
                  </span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-panel-soft">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-brand to-brand-bright"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function BreakdownTable({ title, nameLabel, rows }) {
  return (
    <div className="card overflow-hidden p-4 sm:p-5">
      <p className="mb-3 text-sm font-extrabold text-ink">{title}</p>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted">لا توجد بيانات في هذه الفترة</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="report-table w-full text-right text-xs">
            <thead>
              <tr className="border-b border-line text-[11px] text-muted">
                <th className="py-2 pe-2 font-semibold">{nameLabel}</th>
                <th className="w-20 px-2 py-2 font-semibold">حركات</th>
                <th className="w-24 ps-2 py-2 font-semibold">الكمية</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row, i) => (
                <tr key={`${row.name}-${i}`}>
                  <td className="py-2 pe-2 font-semibold text-ink">{row.name}</td>
                  <td className="px-2 py-2 text-muted">{formatNumber(row.count)}</td>
                  <td className="ps-2 py-2 font-bold text-amber-dark">{formatNumber(row.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const EMPTY = {
  from: '',
  to: '',
  totals: { count: 0, totalQuantity: 0, customers: 0, reps: 0, items: 0, cars: 0, drivers: 0 },
  byDay: [],
  byRep: [],
  byItem: [],
  byCustomer: [],
  byCar: [],
  byDriver: [],
};

export default function ReportsPage() {
  const today = todayISO();
  const [filters, setFilters] = useState({ from: today, to: today });
  const [applied, setApplied] = useState({ from: today, to: today });
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generatedAt, setGeneratedAt] = useState(() => new Date());
  const printRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await reportsApi.get(applied.from, applied.to);
      setData(res);
      setGeneratedAt(new Date());
    } catch (err) {
      setError(err.message || 'تعذّر تحميل التقرير');
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => {
    load();
  }, [load]);

  const applyFilters = e => {
    e?.preventDefault();
    const from = filters.from;
    const to = filters.to;
    if (!from && !to) {
      setError('اختر تاريخ البداية أو النهاية');
      return;
    }
    const a = from || to;
    const b = to || from;
    setApplied(a <= b ? { from: a, to: b } : { from: b, to: a });
  };

  const applyPreset = preset => {
    const range = preset.get(todayISO());
    setFilters(range);
    setApplied(range);
  };

  const activePreset = useMemo(
    () =>
      PRESETS.find(p => {
        const r = p.get(today);
        return r.from === applied.from && r.to === applied.to;
      })?.key,
    [applied, today],
  );

  const handlePrint = () => {
    const prevTitle = document.title;
    const from = data.from || applied.from;
    const to = data.to || applied.to;
    const range = from && to && from !== to ? `${from}_${to}` : from || to || todayISO();
    document.title = `تقرير-نيل-تراك-${range}`;
    const restore = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
  };

  const totals = data.totals || EMPTY.totals;
  const avgQty = totals.count > 0 ? totals.totalQuantity / totals.count : 0;
  const totalQty = Number(totals.totalQuantity || 0);

  const dayRows = useMemo(
    () =>
      (data.byDay || []).map(d => ({
        label: formatDate(d.date),
        value: d.quantity,
        extra: `${formatNumber(d.count)} حركة`,
      })),
    [data.byDay],
  );

  const repRows = useMemo(
    () =>
      (data.byRep || []).map(r => ({
        label: r.repName,
        value: r.quantity,
        extra: `${formatNumber(r.count)} حركة`,
      })),
    [data.byRep],
  );

  const itemRows = useMemo(
    () =>
      (data.byItem || []).slice(0, 8).map(it => ({
        label: it.name,
        value: it.quantity,
        extra: `${formatNumber(it.count)} حركة`,
      })),
    [data.byItem],
  );

  const periodLabel = periodText(data.from || applied.from, data.to || applied.to);

  return (
    <div ref={printRef} className="space-y-6">
      {/* شريط التحكم - لا يظهر في الطباعة */}
      <form onSubmit={applyFilters} className="card no-print p-3.5 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <CalendarRange size={18} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-ink">فترة التقرير</p>
              <p className="text-[11px] text-muted">الافتراضي اليوم — اختر فترة مخصصة لرؤية إحصائيات أوسع</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={load} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              تحديث
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={handlePrint} disabled={loading}>
              <Printer size={16} />
              طباعة / حفظ PDF
            </button>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {PRESETS.map(p => (
            <button
              key={p.key}
              type="button"
              onClick={() => applyPreset(p)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activePreset === p.key
                  ? 'bg-brand text-white shadow-[0_6px_14px_rgba(15,118,110,0.28)]'
                  : 'bg-panel-soft text-muted hover:bg-brand-soft hover:text-brand-dark'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-[180px_180px_auto]">
          <div className="min-w-0">
            <label className="field-label">من تاريخ</label>
            <input
              type="date"
              className="input"
              value={filters.from}
              onChange={e =>
                setFilters(f => ({ ...f, from: e.target.value, to: f.to && e.target.value > f.to ? e.target.value : f.to }))
              }
            />
          </div>
          <div className="min-w-0">
            <label className="field-label">إلى تاريخ</label>
            <input
              type="date"
              className="input"
              value={filters.to}
              min={filters.from || undefined}
              onChange={e => setFilters(f => ({ ...f, to: e.target.value }))}
            />
          </div>
          <div className="col-span-2 flex items-end lg:col-span-1">
            <button type="submit" className="btn btn-primary w-full lg:w-auto">
              عرض التقرير
            </button>
          </div>
        </div>
      </form>

      {error && <Alert tone="error" onClose={() => setError('')}>{error}</Alert>}

      {loading ? (
        <Spinner label="جاري تحميل التقرير..." />
      ) : (
        <div className="space-y-6">
          {/* ترويسة الطباعة */}
          <div className="print-only border-b-2 border-brand pb-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src={`${import.meta.env.BASE_URL}logo-mark.png`}
                  alt="Nile Track"
                  className="h-14 w-auto object-contain"
                />
                <div>
                  <p className="font-display text-2xl font-extrabold text-ink" dir="ltr">Nile Track</p>
                  <p className="text-xs text-muted">متابعة الحركة اليومية</p>
                </div>
              </div>
              <div className="text-left">
                <p className="text-lg font-extrabold text-ink">تقرير الحركة</p>
                <p className="text-xs font-bold text-brand-dark">الفترة: {periodLabel}</p>
                <p className="text-[10px] text-muted">
                  تم إنشاء التقرير: {generatedAt.toLocaleString('ar-EG')}
                </p>
              </div>
            </div>
          </div>

          {/* ملخص الفترة */}
          <section>
            <SectionHead
              icon={BarChart3}
              title="ملخص الفترة"
              sub={`${periodLabel} • تم الإنشاء: ${generatedAt.toLocaleString('ar-EG')}`}
            />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <StatCard icon={ClipboardList} label="عدد الحركات" value={formatNumber(totals.count)} tone="brand" />
              <StatCard icon={Package} label="إجمالي الكمية" value={formatNumber(totals.totalQuantity)} tone="amber" />
              <StatCard icon={TrendingUp} label="متوسط الكمية للحركة" value={formatNumber(avgQty)} tone="success" />
              <StatCard icon={Users} label="عدد المناديب" value={formatNumber(totals.reps)} tone="danger" />
              <StatCard icon={UserRound} label="عدد العملاء" value={formatNumber(totals.customers)} tone="brand" />
              <StatCard icon={Layers} label="عدد الأصناف" value={formatNumber(totals.items)} tone="amber" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl bg-panel-soft px-4 py-2.5 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <Truck size={14} className="text-brand" />
                السيارات المستخدمة: <b className="text-ink">{formatNumber(totals.cars)}</b>
              </span>
              <span className="flex items-center gap-1.5">
                <Users size={14} className="text-brand" />
                السائقون: <b className="text-ink">{formatNumber(totals.drivers)}</b>
              </span>
              <span className="flex items-center gap-1.5">
                <CalendarRange size={14} className="text-brand" />
                أيام بها حركة: <b className="text-ink">{formatNumber((data.byDay || []).length)}</b>
              </span>
            </div>
          </section>

          {/* الرسوم البيانية */}
          <section>
            <SectionHead icon={BarChart3} title="المخططات" sub="الكميات موزعة على الأيام والمناديب والأصناف" />
            <div className="grid gap-4 lg:grid-cols-2">
              {dayRows.length > 1 && (
                <BarPanel title="الكمية حسب اليوم" sub="مجموع الكميات لكل يوم" rows={dayRows} />
              )}
              <BarPanel title="الكمية حسب المندوب" sub="مجموع الكميات لكل مندوب" rows={repRows} />
              <BarPanel title="أعلى 8 أصناف بالكمية" sub="أكثر الأصناف تحريكًا في الفترة" rows={itemRows} />
            </div>
          </section>

          {/* تفاصيل كل مندوب */}
          <section className="print-break">
            <SectionHead
              icon={Users}
              title="تفاصيل كل مندوب"
              sub="سجل الحركات كاملًا، منفصلًا لكل مندوب"
            />
            {data.byRep.length === 0 ? (
              <div className="card">
                <EmptyState
                  icon={ClipboardList}
                  title="لا توجد حركات في هذه الفترة"
                  text="جرّب اختيار فترة أخرى أو تأكد من تسجيل المناديب لحركاتهم."
                />
              </div>
            ) : (
              <div className="space-y-4">
                {data.byRep.map(rep => {
                  const share = totalQty > 0 ? (Number(rep.quantity) / totalQty) * 100 : 0;
                  return (
                    <article
                      key={rep.repId}
                      className={`card overflow-hidden ${rep.entries.length <= 10 ? 'avoid-break' : ''}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft font-display text-sm font-extrabold text-brand-dark">
                            {(rep.repName || '؟').slice(0, 1)}
                          </div>
                          <div>
                            <p className="text-sm font-extrabold text-ink">{rep.repName}</p>
                            <p className="text-[11px] text-muted">
                              {formatNumber(rep.count)} حركة • {formatNumber(rep.customers)} عميل
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-amber-soft px-3 py-1 text-xs font-bold text-amber-dark">
                            الكمية: {formatNumber(rep.quantity)}
                          </span>
                          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand-dark">
                            {formatNumber(share)}%
                          </span>
                        </div>
                      </div>

                      {rep.entries.length === 0 ? (
                        <p className="px-5 py-5 text-center text-xs text-muted">
                          لا توجد حركات مسجلة لهذا المندوب في هذه الفترة.
                        </p>
                      ) : (
                        <>
                          <div className="hidden overflow-x-auto md:block print:block">
                            <table className="report-table w-full text-right text-xs">
                              <thead>
                                <tr className="border-b border-line bg-panel-soft text-[11px] text-muted">
                                  <th className="px-4 py-2.5 font-semibold">التاريخ</th>
                                  <th className="px-3 py-2.5 font-semibold">العميل</th>
                                  <th className="px-3 py-2.5 font-semibold">الصنف</th>
                                  <th className="px-3 py-2.5 font-semibold">الكمية</th>
                                  <th className="px-3 py-2.5 font-semibold">السيارة</th>
                                  <th className="px-3 py-2.5 font-semibold">السائق</th>
                                  <th className="px-3 py-2.5 font-semibold">التحميل</th>
                                  <th className="px-3 py-2.5 font-semibold">التعتيق</th>
                                  <th className="px-4 py-2.5 font-semibold">ملاحظات</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line">
                                {rep.entries.map(row => (
                                  <tr key={row.id}>
                                    <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-ink">
                                      {formatDate(row.movementDate)}
                                    </td>
                                    <td className="px-3 py-2.5 font-semibold text-ink">{row.customerName}</td>
                                    <td className="px-3 py-2.5 text-muted">{row.itemName}</td>
                                    <td className="whitespace-nowrap px-3 py-2.5 font-bold text-amber-dark">
                                      {formatNumber(row.quantity)}
                                    </td>
                                    <td className="whitespace-nowrap px-3 py-2.5 text-muted">{row.carNumber || '—'}</td>
                                    <td className="whitespace-nowrap px-3 py-2.5 text-muted">{row.driverName || '—'}</td>
                                    <td className="px-3 py-2.5 text-muted">{row.loadingSite || '—'}</td>
                                    <td className="px-3 py-2.5 text-muted">{row.agingSite || '—'}</td>
                                    <td className="px-4 py-2.5 text-muted">{row.notes || '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="border-t border-line bg-panel-soft text-xs font-bold text-ink">
                                  <td className="px-4 py-2.5" colSpan={3}>
                                    إجمالي المندوب
                                  </td>
                                  <td className="whitespace-nowrap px-3 py-2.5 text-amber-dark">
                                    {formatNumber(rep.quantity)}
                                  </td>
                                  <td className="px-3 py-2.5 text-muted" colSpan={5}>
                                    {formatNumber(rep.count)} حركة
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>

                          <div className="divide-y divide-line md:hidden print:hidden">
                            {rep.entries.map(row => (
                              <div key={row.id} className="space-y-1 px-4 py-3">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="text-sm font-bold text-ink">{row.customerName}</p>
                                    <p className="text-[11px] text-muted">
                                      {formatDate(row.movementDate)} • {row.itemName}
                                    </p>
                                  </div>
                                  <span className="rounded-full bg-amber-soft px-2.5 py-1 text-xs font-bold text-amber-dark">
                                    {formatNumber(row.quantity)}
                                  </span>
                                </div>
                                <p className="text-[11px] text-muted">
                                  {[row.carNumber, row.driverName, row.loadingSite, row.agingSite]
                                    .filter(Boolean)
                                    .join(' • ') || '—'}
                                </p>
                                {row.notes && <p className="text-[11px] text-muted">ملاحظات: {row.notes}</p>}
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* تفاصيل الأصناف والعملاء والسيارات والسائقين */}
          <section className="print-break">
            <SectionHead
              icon={Layers}
              title="تفاصيل إضافية"
              sub="الأصناف والعملاء والسيارات والسائقون خلال الفترة"
            />
            <div className="grid gap-4 lg:grid-cols-2">
              <BreakdownTable title="الأصناف" nameLabel="اسم الصنف" rows={data.byItem || []} />
              <BreakdownTable title="العملاء" nameLabel="اسم العميل" rows={data.byCustomer || []} />
              <BreakdownTable title="السيارات" nameLabel="رقم السيارة" rows={data.byCar || []} />
              <BreakdownTable title="السائقون" nameLabel="اسم السائق" rows={data.byDriver || []} />
            </div>
          </section>

          <p className="print-only text-center text-[10px] text-muted">
            نهاية التقرير — Nile Track — {periodLabel}
          </p>
        </div>
      )}
    </div>
  );
}
