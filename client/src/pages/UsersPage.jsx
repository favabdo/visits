import { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Pencil,
  Plus,
  Power,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { usersApi } from '../api';
import { useAuth } from '../auth';
import { Alert, EmptyState, Modal, RoleBadge, Spinner, StatCard } from '../components/ui';
import { formatDate } from '../utils';

const emptyForm = { fullName: '', username: '', password: '', role: 'Rep', isActive: true };

export default function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setUsers(await usersApi.list());
    } catch (err) {
      setError(err.message || 'تعذّر تحميل المستخدمين');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = u => {
    setEditing(u);
    setForm({ fullName: u.fullName, username: u.username, password: '', role: u.role, isActive: u.isActive });
    setFormError('');
    setModalOpen(true);
  };

  const submit = async e => {
    e.preventDefault();
    setFormError('');
    if (!form.fullName.trim()) return setFormError('اكتب الاسم الكامل');
    if (form.username.trim().length < 3) return setFormError('اسم المستخدم لازم 3 حروف على الأقل');
    if (!editing && form.password.length < 6) return setFormError('كلمة المرور لازم 6 أحرف على الأقل');
    if (editing && form.password && form.password.length < 6) return setFormError('كلمة المرور الجديدة لازم 6 أحرف على الأقل');

    setSaving(true);
    try {
      if (editing) {
        await usersApi.update(editing.id, {
          fullName: form.fullName.trim(),
          username: form.username.trim(),
          password: form.password || null,
          role: form.role,
          isActive: form.isActive,
        });
        setSuccess('تم تحديث بيانات المستخدم');
      } else {
        await usersApi.create({
          fullName: form.fullName.trim(),
          username: form.username.trim(),
          password: form.password,
          role: form.role,
          isActive: form.isActive,
        });
        setSuccess('تمت إضافة المستخدم');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err.message || 'تعذّر حفظ المستخدم');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async u => {
    setError('');
    setSuccess('');
    try {
      await usersApi.update(u.id, { isActive: !u.isActive });
      setSuccess(u.isActive ? `تم إيقاف حساب ${u.fullName}` : `تم تفعيل حساب ${u.fullName}`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await usersApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      setSuccess('تم حذف المستخدم');
      await load();
    } catch (err) {
      setDeleteTarget(null);
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = users.filter(u => {
    const term = search.trim().toLowerCase();
    const matchTerm =
      !term ||
      u.fullName.toLowerCase().includes(term) ||
      u.username.toLowerCase().includes(term);
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    return matchTerm && matchRole;
  });

  const counts = {
    total: users.length,
    reps: users.filter(u => u.role === 'Rep').length,
    supervisors: users.filter(u => u.role === 'Supervisor').length,
    active: users.filter(u => u.isActive).length,
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} label="كل الحسابات" value={counts.total} tone="brand" />
        <StatCard icon={UserPlus} label="المناديب" value={counts.reps} tone="amber" />
        <StatCard icon={ShieldCheck} label="المشرفون" value={counts.supervisors} tone="success" />
        <StatCard icon={Power} label="حسابات نشطة" value={counts.active} tone="danger" />
      </div>

      {error && <Alert tone="error" onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert tone="success" onClose={() => setSuccess('')}>{success}</Alert>}

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Users size={18} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-ink">المستخدمون والصلاحيات</p>
              <p className="text-[11px] text-muted">المدير يرى الكل • المشرف يرى الداشبورد • المندوب يسجل حركاته فقط</p>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
            <Plus size={16} />
            إضافة مستخدم
          </button>
        </div>

        <div className="flex flex-wrap gap-3 border-b border-line bg-panel-soft/60 px-5 py-3">
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input !h-10 !pr-9"
              placeholder="ابحث بالاسم أو اسم المستخدم..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <select className="input !h-10 !w-auto !min-w-[150px]" value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
            <option value="all">كل الصلاحيات</option>
            <option value="Rep">مندوب</option>
            <option value="Supervisor">مشرف</option>
            <option value="Admin">مدير</option>
          </select>
        </div>

        {loading ? (
          <Spinner label="جاري تحميل المستخدمين..." />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Users} title="لا يوجد مستخدمون" text="اضغط «إضافة مستخدم» لإنشاء أول حساب." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-right text-sm">
              <thead>
                <tr className="border-b border-line bg-panel-soft text-[11.5px] text-muted">
                  <th className="px-5 py-3 font-semibold">المستخدم</th>
                  <th className="px-3 py-3 font-semibold">الصلاحية</th>
                  <th className="px-3 py-3 font-semibold">الحركات</th>
                  <th className="px-3 py-3 font-semibold">الحالة</th>
                  <th className="px-3 py-3 font-semibold">تاريخ الإنشاء</th>
                  <th className="px-5 py-3 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map(u => (
                  <tr key={u.id} className="transition hover:bg-panel-soft">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-soft font-display text-sm font-extrabold text-brand-dark">
                          {u.fullName.slice(0, 1)}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-ink">
                            {u.fullName}
                            {u.id === me.id && <span className="mr-1.5 text-[10px] font-medium text-muted">(أنت)</span>}
                          </p>
                          <p className="text-[11px] text-muted">@{u.username}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-3 py-3.5 text-xs font-semibold text-ink">{u.entriesCount}</td>
                    <td className="px-3 py-3.5">
                      {u.isActive ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-bold text-success">
                          <span className="h-1.5 w-1.5 rounded-full bg-success" />
                          نشط
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-1 text-[11px] font-bold text-danger">
                          <span className="h-1.5 w-1.5 rounded-full bg-danger" />
                          موقوف
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-xs text-muted">{formatDate(u.createdAt)}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand transition hover:bg-brand hover:text-white"
                          title="تعديل"
                          aria-label="تعديل"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(u)}
                          disabled={u.id === me.id}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-soft text-amber-dark transition hover:bg-amber hover:text-[#2b1b00] disabled:cursor-not-allowed disabled:opacity-40"
                          title={u.isActive ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                          aria-label={u.isActive ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                        >
                          <Power size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          disabled={u.id === me.id || u.entriesCount > 0}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-danger-soft text-danger transition hover:bg-danger hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                          title={u.entriesCount > 0 ? 'لديه حركات — أوقف الحساب بدل الحذف' : 'حذف'}
                          aria-label="حذف"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* إضافة / تعديل مستخدم */}
      <Modal
        open={modalOpen}
        title={editing ? 'تعديل المستخدم' : 'إضافة مستخدم جديد'}
        subtitle={editing ? `@${editing.username}` : 'سيتمكن المستخدم من الدخول فورًا بعد الحفظ'}
        onClose={() => !saving && setModalOpen(false)}
      >
        <form onSubmit={submit} className="space-y-4" noValidate>
          {formError && <Alert tone="error" onClose={() => setFormError('')}>{formError}</Alert>}

          <div>
            <label className="field-label">الاسم الكامل</label>
            <input
              className="input"
              value={form.fullName}
              onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))}
              placeholder="مثال: أحمد محمد"
              maxLength={150}
              autoFocus
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label">اسم المستخدم</label>
              <input
                className="input"
                value={form.username}
                onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                placeholder="ahmed"
                maxLength={100}
                dir="ltr"
                autoComplete="off"
              />
            </div>
            <div>
              <label className="field-label">{editing ? 'كلمة مرور جديدة' : 'كلمة المرور'}</label>
              <div className="relative">
                <KeyRound size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  className="input !pl-9"
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  placeholder={editing ? 'اتركها فارغة بدون تغيير' : '6 أحرف على الأقل'}
                  autoComplete="new-password"
                  dir="ltr"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label">الصلاحية</label>
              <select
                className="input"
                value={form.role}
                onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                disabled={editing?.id === me.id}
              >
                <option value="Rep">مندوب — يسجل حركاته فقط</option>
                <option value="Supervisor">مشرف — يتابع كل الحركات</option>
                <option value="Admin">مدير — كل الصلاحيات</option>
              </select>
            </div>
            <div>
              <label className="field-label">حالة الحساب</label>
              <button
                type="button"
                onClick={() => setForm(f => ({ ...f, isActive: !f.isActive }))}
                disabled={editing?.id === me.id}
                className={`flex h-[46px] w-full items-center justify-between rounded-[14px] border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  form.isActive
                    ? 'border-[#b8e6c6] bg-success-soft text-success'
                    : 'border-[#f6c9c9] bg-danger-soft text-danger'
                }`}
              >
                {form.isActive ? 'نشط' : 'موقوف'}
                <span
                  className={`relative h-6 w-11 rounded-full transition ${form.isActive ? 'bg-success' : 'bg-[#c7d6d3]'}`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      form.isActive ? 'right-0.5' : 'right-[22px]'
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-panel-soft p-3.5 text-[11.5px] leading-relaxed text-muted">
            <span className="font-bold text-ink">المندوب:</span> يسجل حركاته ويرى حركاته فقط.{' '}
            <span className="font-bold text-ink">المشرف:</span> يرى كل الحركات ويفلتر بالمندوب والتاريخ.{' '}
            <span className="font-bold text-ink">المدير:</span> كل ما سبق + إدارة المستخدمين.
          </div>

          <div className="flex gap-3 pt-1">
            <button type="submit" className="btn btn-primary flex-1" disabled={saving}>
              {saving ? 'جاري الحفظ...' : editing ? 'حفظ التعديلات' : 'إضافة المستخدم'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              إلغاء
            </button>
          </div>
        </form>
      </Modal>

      {/* تأكيد الحذف */}
      <Modal open={Boolean(deleteTarget)} title="حذف المستخدم" onClose={() => !deleting && setDeleteTarget(null)}>
        <p className="text-sm leading-relaxed text-muted">
          هل تريد حذف حساب <span className="font-bold text-ink">{deleteTarget?.fullName}</span>؟ لا يمكن التراجع.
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
