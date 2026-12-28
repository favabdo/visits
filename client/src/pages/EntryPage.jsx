import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  ClipboardList,
  Eraser,
  Factory,
  MapPin,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  StickyNote,
  Trash2,
  User,
  UserRound,
} from 'lucide-react';
import { entriesApi, usersApi } from '../api';
import { useAuth } from '../auth';
import { Alert, EmptyState, Modal, Spinner } from '../components/ui';
import { formatDate, formatNumber, todayISO } from '../utils';

const emptyForm = {
  movementDate: todayISO(),
  customerName: '',
  itemName: '',
  quantity: '',
  carNumber: '',
  driverName: '',
  loadingSite: '',
  agingSite: '',
  notes: '',
  repUserId: '',
};

export default function EntryPage() {
  const { user, isManager } = useAuth();
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [rows, setRows] = useState([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [reps, setReps] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const setField = (key, value) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setSuccess('');
  };

  const loadRows = useCallback(async () => {
    setLoadingRows(true);
    try {
      const params = { page: 1, pageSize: 15 };
      if (isManager) params.repId = user.id;
      const data = await entriesApi.list(params);
      setRows(data.items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingRows(false);
    }
  }, [isManager, user.id]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  useEffect(() => {
    if (!isManager) return;
    usersApi
      .reps()
      .then(list => setReps(list.filter(u => u.isActive)))
      .catch(() => setReps([]));
  }, [isManager]);

  const resetForm = () => {
    setForm({ ...emptyForm, movementDate: todayISO(), repUserId: isManager ? String(user.id) : '' });
    setEditingId(null);
    setError('');
  };

  const startEdit = row => {
    setEditingId(row.id);
    setError('');
    setSuccess('');
    setForm({
      movementDate: String(row.movementDate).slice(0, 10),
      customerName: row.customerName || '',
      itemName: row.itemName || '',
      quantity: String(row.quantity ?? ''),
      carNumber: row.carNumber || '',
      driverName: row.driverName || '',
      loadingSite: row.loadingSite || '',
      agingSite: row.agingSite || '',
      notes: row.notes || '',
      repUserId: String(row.repUserId),
    });
    setSuccess('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const validate = () => {
    if (!form.movementDate) return 'تاريخ الحركة مطلوب';
    if (!form.customerName.trim()) return 'اسم العميل مطلوب';
    if (!form.itemName.trim()) return 'اسم الصنف مطلوب';
    const qty = Number(form.quantity);
    if (!form.quantity || Number.isNaN(qty) || qty <= 0) return 'الكمية مطلوبة ولازم تكون أكبر من صفر';
    return '';
  };

  const submit = async e => {
    e.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setSuccess('');
    setSaving(true);
    const payload = {
      movementDate: form.movementDate,
      customerName: form.customerName.trim(),
      itemName: form.itemName.trim(),
      quantity: Number(form.quantity),
      carNumber: form.carNumber.trim() || null,
      driverName: form.driverName.trim() || null,
      loadingSite: form.loadingSite.trim() || null,
      agingSite: form.agingSite.trim() || null,
      notes: form.notes.trim() || null,
      repUserId: isManager && form.repUserId ? Number(form.repUserId) : null,
    };
    try {
      if (editingId) {
        await entriesApi.update(editingId, payload);
        setSuccess('تم تحديث الحركة بنجاح');
      } else {
        await entriesApi.create(payload);
        setSuccess('تم حفظ الحركة بنجاح');
      }
      resetForm();
      await loadRows();
    } catch (err) {
      setError(err.message || 'تعذّر حفظ الحركة');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await entriesApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      if (editingId === deleteTarget.id) resetForm();
      setSuccess('تم حذف الحركة');
      await loadRows();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const totalMyQuantity = useMemo(
    () => rows.reduce((sum, r) => sum + Number(r.quantity || 0), 0),
    [rows],
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[1.05fr_1fr]">
      {/* نموذج التسجيل */}
      <section className="space-y-4">
        <div className="card overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line bg-gradient-to-l from-brand-soft/60 to-transparent px-4 py-4 sm:px-6 sm:py-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-brand-bright text-white sm:h-11 sm:w-11">
              {editingId ? <Pencil size={20} /> : <Plus size={22} />}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-ink">
                {editingId ? 'تعديل الحركة' : 'بيانات الحركة'}
              </h2>
              <p className="text-[11.5px] text-muted">
                الحقول المعلّمة بـ <span className="font-bold text-danger">*</span> إلزامية
              </p>
            </div>
          </div>

          <form onSubmit={submit} className="space-y-3.5 p-4 sm:space-y-5 sm:p-6" noValidate>
            {error && <Alert tone="error" onClose={() => setError('')}>{error}</Alert>}
            {success && <Alert tone="success" onClose={() => setSuccess('')}>{success}</Alert>}

            {isManager && (
              <div>
                <label className="field-label">المندوب</label>
                <select
                  className="input"
                  value={form.repUserId}
                  onChange={e => setField('repUserId', e.target.value)}
                >
                  <option value={String(user.id)}>{user.fullName} (أنت)</option>
                  {reps
                    .filter(r => r.id !== user.id)
                    .map(r => (
                      <option key={r.id} value={r.id}>
                        {r.fullName}
                      </option>
                    ))}
                </select>
                <p className="field-hint hidden sm:block">اختر المندوب صاحب الحركة، أو اتركها لك.</p>
              </div>
            )}

            {/* التاريخ + الكمية + العميل: على الموبايل التاريخ والكمية جنب بعض */}
            <div className="grid grid-cols-[minmax(0,1fr)_100px] gap-3 sm:grid-cols-[190px_120px_minmax(0,1fr)] sm:gap-4">
              <div className="min-w-0">
                <label className="field-label">
                  تاريخ الحركة <span className="text-danger">*</span>
                </label>
                <input
                  type="date"
                  className="input"
                  value={form.movementDate}
                  max={todayISO()}
                  onChange={e => setField('movementDate', e.target.value)}
                />
              </div>
              <div className="min-w-0">
                <label className="field-label">
                  الكمية <span className="text-danger">*</span>
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  className="input"
                  value={form.quantity}
                  onChange={e => setField('quantity', e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <label className="field-label">
                  اسم العميل <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <UserRound size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    className="input !pr-10"
                    value={form.customerName}
                    onChange={e => setField('customerName', e.target.value)}
                    placeholder="اكتب اسم العميل"
                    maxLength={200}
                  />
                </div>
              </div>
            </div>

            {/* الصنف */}
            <div className="min-w-0">
              <label className="field-label">
                اسم الصنف <span className="text-danger">*</span>
              </label>
              <div className="relative">
                <Package size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="input !pr-10"
                  value={form.itemName}
                  onChange={e => setField('itemName', e.target.value)}
                  placeholder="اكتب اسم الصنف"
                  maxLength={200}
                />
              </div>
            </div>

            {/* السيارة + السائق */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="min-w-0">
                <label className="field-label">رقم السيارة</label>
                <div className="relative">
                  <Car size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted sm:right-3.5" />
                  <input
                    className="input !pr-9 sm:!pr-10"
                    value={form.carNumber}
                    onChange={e => setField('carNumber', e.target.value)}
                    placeholder="1234 أ ب"
                    maxLength={50}
                  />
                </div>
              </div>
              <div className="min-w-0">
                <label className="field-label">اسم السائق</label>
                <div className="relative">
                  <User size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted sm:right-3.5" />
                  <input
                    className="input !pr-9 sm:!pr-10"
                    value={form.driverName}
                    onChange={e => setField('driverName', e.target.value)}
                    placeholder="اسم السائق"
                    maxLength={150}
                  />
                </div>
              </div>
            </div>

            {/* جهة التحميل + جهة التعتيق */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="min-w-0">
                <label className="field-label">جهة التحميل</label>
                <div className="relative">
                  <MapPin size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted sm:right-3.5" />
                  <input
                    className="input !pr-9 sm:!pr-10"
                    value={form.loadingSite}
                    onChange={e => setField('loadingSite', e.target.value)}
                    placeholder="مكان التحميل"
                    maxLength={200}
                  />
                </div>
              </div>
              <div className="min-w-0">
                <label className="field-label">جهة التعتيق</label>
                <div className="relative">
                  <Factory size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted sm:right-3.5" />
                  <input
                    className="input !pr-9 sm:!pr-10"
                    value={form.agingSite}
                    onChange={e => setField('agingSite', e.target.value)}
                    placeholder="مكان التعتيق"
                    maxLength={200}
                  />
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <label className="field-label">ملاحظات</label>
              <div className="relative">
                <StickyNote size={16} className="pointer-events-none absolute right-3.5 top-3.5 text-muted" />
                <textarea
                  className="input !pr-10"
                  rows={2}
                  value={form.notes}
                  onChange={e => setField('notes', e.target.value)}
                  placeholder="أي تفاصيل إضافية (اختياري)"
                  maxLength={1000}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-0.5 sm:gap-3 sm:pt-1">
              <button type="submit" className="btn btn-primary flex-1 sm:flex-none sm:min-w-[170px]" disabled={saving}>
                {saving ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : editingId ? (
                  <Save size={17} />
                ) : (
                  <CheckCircle2 size={18} />
                )}
                {editingId ? 'تحديث الحركة' : 'حفظ الحركة'}
              </button>
              {editingId && (
                <button type="button" className="btn btn-ghost" onClick={resetForm}>
                  <RotateCcw size={16} />
                  إلغاء التعديل
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={resetForm} disabled={saving}>
                <Eraser size={16} />
                تفريغ الحقول
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* آخر الحركات */}
      <section className="space-y-4">
        <div className="card flex items-center justify-between gap-3 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-soft text-amber-dark">
              <ClipboardList size={20} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-ink">آخر حركاتك</p>
              <p className="text-[11.5px] text-muted">أحدث 15 حركة سجلتها</p>
            </div>
          </div>
          <div className="text-left">
            <p className="text-[11px] text-muted">إجمالي الكمية</p>
            <p className="font-display text-xl font-extrabold text-brand">{formatNumber(totalMyQuantity)}</p>
          </div>
        </div>

        <div className="card overflow-hidden">
          {loadingRows ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="لا توجد حركات بعد"
              text="سجّل أول حركة من النموذج، وستظهر هنا مباشرة."
            />
          ) : (
            <div className="divide-y divide-line">
              {rows.map(row => (
                <article key={row.id} className="flex items-start gap-3 p-4 transition hover:bg-panel-soft">
                  <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-soft text-brand-dark">
                    <span className="font-display text-sm font-extrabold leading-none">
                      {String(row.movementDate).slice(8, 10)}
                    </span>
                    <span className="text-[9px] leading-tight">
                      {String(row.movementDate).slice(5, 7)}/{String(row.movementDate).slice(0, 4)}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-sm font-bold text-ink">{row.customerName}</p>
                      <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-bold text-amber-dark">
                        {formatNumber(row.quantity)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {row.itemName}
                      {row.carNumber ? ` • سيارة: ${row.carNumber}` : ''}
                    </p>
                    {(row.repName || row.loadingSite || row.agingSite) && (
                      <p className="mt-0.5 truncate text-[11px] text-muted">
                        {isManager ? `${row.repName} • ` : ''}
                        {row.loadingSite ? `تحميل: ${row.loadingSite}` : ''}
                        {row.loadingSite && row.agingSite ? ' • ' : ''}
                        {row.agingSite ? `تعتيق: ${row.agingSite}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(row)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand transition hover:bg-brand hover:text-white"
                      aria-label="تعديل"
                      title="تعديل"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(row)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-danger-soft text-danger transition hover:bg-danger hover:text-white"
                      aria-label="حذف"
                      title="حذف"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <Modal
        open={Boolean(deleteTarget)}
        title="حذف الحركة"
        onClose={() => !deleting && setDeleteTarget(null)}
      >
        <p className="text-sm leading-relaxed text-muted">
          هل تريد حذف حركة <span className="font-bold text-ink">{deleteTarget?.customerName}</span> بتاريخ{' '}
          {formatDate(deleteTarget?.movementDate)}؟ لا يمكن التراجع عن الحذف.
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
