import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  FilterX,
  Package,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react';
import { entriesApi, usersApi } from '../api';
import { useAuth } from '../auth';
import { Alert, EmptyState, Modal, Spinner, StatCard } from '../components/ui';
import { formatDate, formatNumber } from '../utils';

const PAGE_SIZE = 10;

const emptyFilters = { repId: 'all', from: '', to: '', search: '' };

export default function DashboardPage() {
  const { isAdmin } = useAuth();
  const [filters, setFilters] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, summary: { count: 0, totalQuantity: 0, customers: 0, reps: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reps, setReps] = useState([]);
  const [details, setDetails] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    usersApi.reps().then(setReps).catch(() => setReps([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await entriesApi.list({
        repId: applied.repId === 'all' ? '' : applied.repId,
        from: applied.from,
        to: applied.to,
        search: applied.search.trim(),
        page,
        pageSize: PAGE_SIZE,
      });
      setData(res);
    } catch (err) {
      setError(err.message || 'تعذّر تحميل البيانات');
    } finally {
      setLoading(false);
    }
  }, [applied, page]);

  useEffect(() => {
    load();
  }, [load]);

  const applyFilters = e => {
    e?.preventDefault();
    setPage(1);
    setApplied({ ...filters });
  };

  const resetFilters = () => {
    setFilters(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
  };

  const hasFilters = applied.repId !== 'all' || applied.from || applied.to || applied.search.trim();

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await entriesApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      if (data.items.length === 1 && page > 1) setPage(p => p - 1);
      else load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil((data.total || 0) / PAGE_SIZE));
  const summary = data.summary || { count: 0, totalQuantity: 0, customers: 0, reps: 0 };

  const selectedRepName = useMemo(() => {
    if (applied.repId === 'all') return '';
    return reps.find(r => String(r.id) === String(applied.repId))?.fullName || '';
  }, [applied.repId, reps]);

  return (
    <div className="space-y-6">
      {/* بطاقات الملخص */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon={ClipboardList} label="عدد الحركات" value={formatNumber(summary.count)} tone="brand" hint="حسب الفلتر الحالي" />
        <StatCard icon={Package} label="إجمالي الكمية" value={formatNumber(summary.totalQuantity)} tone="amber" hint="مجموع الكميات" />
        <StatCard icon={UserRound} label="عدد العملاء" value={formatNumber(summary.customers)} tone="success" hint="عملاء مختلفون" />
        <StatCard icon={Users} label="عدد المناديب" value={formatNumber(summary.reps)} tone="danger" hint="مناديب لديهم حركات" />
      </div>

      {/* الفلاتر */}
      <form onSubmit={applyFilters} className="card p-3.5 sm:p-5">
        <div className="mb-3 flex items-center gap-2 sm:mb-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand sm:h-9 sm:w-9">
            <CalendarRange size={17} />
          </div>
          <div>
            <p className="text-[13.5px] font-extrabold text-ink sm:text-sm">فلترة الحركات</p>
            <p className="text-[11px] text-muted">اختر مندوبًا أو فترة تاريخ أو ابحث بالعميل والصنف</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-[200px_160px_160px_1fr_auto]">
          <div className="col-span-2 lg:col-span-1">
            <label className="field-label">المندوب</label>
            <select
              className="input"
              value={filters.repId}
              onChange={e => setFilters(f => ({ ...f, repId: e.target.value }))}
            >
              <option value="all">كل المناديب</option>
              {reps.map(r => (
                <option key={r.id} value={r.id}>
                  {r.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label className="field-label">من تاريخ</label>
            <input
              type="date"
              className="input"
              value={filters.from}
              onChange={e => setFilters(f => ({ ...f, from: e.target.value, to: f.to && e.target.value > f.to ? e.target.value : f.to }))}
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
          <div className="col-span-2 lg:col-span-1">
            <label className="field-label">بحث</label>
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input !pr-10"
                value={filters.search}
                onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
                placeholder="عميل، صنف، سيارة، سائق، ملاحظات..."
              />
            </div>
          </div>
          <div className="col-span-2 flex items-end gap-2 lg:col-span-1">
            <button type="submit" className="btn btn-primary flex-1 lg:flex-none">
              <Search size={17} />
              تطبيق
            </button>
            <button
              type="button"
              className="btn btn-ghost !px-4"
              onClick={resetFilters}
              disabled={!hasFilters && !filters.repId.length}
              title="إعادة ضبط الفلاتر"
            >
              <FilterX size={17} />
            </button>
          </div>
        </div>
      </form>

      {/* الجدول */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-soft text-amber-dark">
              <TrendingUp size={18} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-ink">
                الحركات {selectedRepName ? `— ${selectedRepName}` : ''}
              </p>
              <p className="text-[11px] text-muted">
                إجمالي {formatNumber(data.total)} حركة
                {applied.from || applied.to
                  ? ` • ${applied.from ? formatDate(applied.from) : 'البداية'} إلى ${applied.to ? formatDate(applied.to) : 'الآن'}`
                  : ''}
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            تحديث
          </button>
        </div>

        {error && (
          <div className="px-5 pt-4">
            <Alert tone="error" onClose={() => setError('')}>{error}</Alert>
          </div>
        )}

        {loading ? (
          <Spinner label="جاري تحميل الحركات..." />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={hasFilters ? 'لا توجد نتائج مطابقة' : 'لا توجد حركات مسجلة'}
            text={hasFilters ? 'جرّب تغيير المندوب أو الفترة الزمنية أو كلمة البحث.' : 'عندما يسجل المناديب حركاتهم ستظهر هنا.'}
          />
        ) : (
          <>
            {/* جدول - شاشات كبيرة */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-right text-sm">
                <thead>
                  <tr className="border-b border-line bg-panel-soft text-[11.5px] text-muted">
                    <th className="px-5 py-3 font-semibold">التاريخ</th>
                    <th className="px-3 py-3 font-semibold">المندوب</th>
                    <th className="px-3 py-3 font-semibold">العميل</th>
                    <th className="px-3 py-3 font-semibold">الصنف</th>
                    <th className="px-3 py-3 font-semibold">الكمية</th>
                    <th className="px-3 py-3 font-semibold">السيارة</th>
                    <th className="px-3 py-3 font-semibold">السائق</th>
                    <th className="px-3 py-3 font-semibold">تحميل / تعتيق</th>
                    <th className="px-5 py-3 font-semibold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.items.map(row => (
                    <tr key={row.id} className="transition hover:bg-panel-soft">
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-ink">
                        {formatDate(row.movementDate)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-xs">
                        <span className="rounded-full bg-brand-soft px-2.5 py-1 font-semibold text-brand-dark">
                          {row.repName}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 font-semibold text-ink">{row.customerName}</td>
                      <td className="px-3 py-3.5 text-xs text-muted">{row.itemName}</td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        <span className="rounded-full bg-amber-soft px-2.5 py-1 text-xs font-bold text-amber-dark">
                          {formatNumber(row.quantity)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted">{row.carNumber || '—'}</td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted">{row.driverName || '—'}</td>
                      <td className="px-3 py-3.5 text-xs text-muted">
                        <span className="block">{row.loadingSite || '—'}</span>
                        {row.agingSite && <span className="block text-[11px]">تعتيق: {row.agingSite}</span>}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetails(row)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand transition hover:bg-brand hover:text-white"
                            title="عرض التفاصيل"
                            aria-label="عرض التفاصيل"
                          >
                            <Eye size={15} />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-danger-soft text-danger transition hover:bg-danger hover:text-white"
                              title="حذف"
                              aria-label="حذف"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* كروت - موبايل */}
            <div className="divide-y divide-line md:hidden">
              {data.items.map(row => (
                <article key={row.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-ink">{row.customerName}</p>
                      <p className="text-[11px] text-muted">
                        {formatDate(row.movementDate)} • {row.repName}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-soft px-2.5 py-1 text-xs font-bold text-amber-dark">
                      {formatNumber(row.quantity)}
                    </span>
                  </div>
                  <p className="text-xs text-muted">{row.itemName}</p>
                  <div className="flex gap-2 pt-1">
                    <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => setDetails(row)}>
                      <Eye size={15} />
                      التفاصيل
                    </button>
                    {isAdmin && (
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => setDeleteTarget(row)}>
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {/* الترقيم */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-4">
                <p className="text-xs text-muted">
                  صفحة {page} من {totalPages}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page <= 1}
                  >
                    <ChevronRight size={16} />
                    السابق
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                  >
                    التالي
                    <ChevronLeft size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* تفاصيل الحركة */}
      <Modal
        open={Boolean(details)}
        title="تفاصيل الحركة"
        subtitle={details ? `رقم الحركة #${details.id}` : ''}
        onClose={() => setDetails(null)}
        width="max-w-xl"
      >
        {details && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['تاريخ الحركة', formatDate(details.movementDate)],
                ['المندوب', details.repName],
                ['اسم العميل', details.customerName],
                ['اسم الصنف', details.itemName],
                ['الكمية', formatNumber(details.quantity)],
                ['رقم السيارة', details.carNumber || '—'],
                ['اسم السائق', details.driverName || '—'],
                ['جهة التحميل', details.loadingSite || '—'],
                ['جهة التعتيق', details.agingSite || '—'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-panel-soft px-4 py-3">
                  <p className="text-[11px] text-muted">{label}</p>
                  <p className="mt-0.5 text-sm font-bold text-ink">{value}</p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl bg-panel-soft px-4 py-3">
              <p className="text-[11px] text-muted">ملاحظات</p>
              <p className="mt-0.5 whitespace-pre-wrap text-sm text-ink">{details.notes || '—'}</p>
            </div>
            <p className="text-[11px] text-muted">
              سُجلت في: {new Date(details.createdAt).toLocaleString('ar-EG')}
              {details.updatedAt ? ` • آخر تعديل: ${new Date(details.updatedAt).toLocaleString('ar-EG')}` : ''}
            </p>
          </div>
        )}
      </Modal>

      {/* تأكيد الحذف */}
      <Modal open={Boolean(deleteTarget)} title="حذف الحركة" onClose={() => !deleting && setDeleteTarget(null)}>
        <p className="text-sm leading-relaxed text-muted">
          هل تريد حذف حركة <span className="font-bold text-ink">{deleteTarget?.customerName}</span> بتاريخ{' '}
          {formatDate(deleteTarget?.movementDate)}؟ لا يمكن التراجع.
        </p>
        <div className="mt-6 flex gap-3">
          <button type="button" className="btn btn-danger flex-1" onClick={confirmDelete} disabled={deleting}>
            {deleting ? 'جاري الحذف...' : 'نعم، احذف'}
          </button>
          <button type="button" className="btn btn-ghost flex-1" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            إلغاء
          </button>
        </div>
      </Modal>
    </div>
  );
}
