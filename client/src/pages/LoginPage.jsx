import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ClipboardList,
  Lock,
  LogIn,
  Truck,
  User,
  UserCog,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../auth';
import { Alert } from '../components/ui';

const FEATURES = [
  {
    icon: ClipboardList,
    title: 'تسجيل سريع للحركة',
    text: 'تاريخ، عميل، صنف، كمية، سيارة، سائق، وجهة تحميل وتعتيق، وملاحظات.',
  },
  {
    icon: BarChart3,
    title: 'لوحة مشرف واضحة',
    text: 'كل الحركات في مكان واحد، مع فلترة بالمندوب والتاريخ والبحث.',
  },
  {
    icon: UserCog,
    title: 'صلاحيات منفصلة',
    text: 'المندوب يسجل حركاته، المشرف يتابع، والمدير يدير الحسابات.',
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('اكتب اسم المستخدم وكلمة المرور');
      return;
    }
    setLoading(true);
    try {
      const user = await login(username.trim(), password);
      navigate(user.role === 'Rep' ? '/' : '/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'تعذّر تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-[1.05fr_1fr]">
      {/* الجانب التعريفي */}
      <section className="relative hidden overflow-hidden bg-sidebar p-10 lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-brand-bright/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-16 h-96 w-96 rounded-full bg-amber/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:radial-gradient(#ffffff_1px,transparent_1px)] [background-size:26px_26px]" />

        <div className="relative flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-bright to-brand text-white shadow-[0_10px_24px_rgba(20,184,166,0.4)]">
            <Truck size={24} />
          </div>
          <div>
            <p className="font-display text-xl font-extrabold text-white">حركات المناديب</p>
            <p className="text-[11px] tracking-wide text-[#8fb5ae]">متابعة حركة المناديب اليومية</p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[11.5px] font-semibold text-[#c7f5ec]">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-bright" />
            منصة واحدة للفريق كله
          </span>
          <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.25] text-white">
            سجّل حركتك في ثوانٍ،
            <br />
            وتابع كل شيء من لوحة واحدة.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#a7c6c0]">
            المندوب يسجل الحركات، المشرف يفلتر بالمندوب أو التاريخ، والمدير يضيف الحسابات.
            دخول واحد، وكل شخص يرى ما يخصه فقط.
          </p>

          <div className="mt-9 space-y-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex items-start gap-4 rounded-2xl bg-white/[0.06] p-4 backdrop-blur-sm">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-soft text-amber-dark">
                  <Icon size={19} />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#9fbfb9]">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-[11px] text-[#6f9992]">© {new Date().getFullYear()} حركات المناديب</p>
      </section>

      {/* نموذج الدخول */}
      <section className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-bright to-brand text-white">
              <Truck size={22} />
            </div>
            <div>
              <p className="font-display text-lg font-extrabold text-ink">حركات المناديب</p>
              <p className="text-[11px] text-muted">متابعة الحركة اليومية</p>
            </div>
          </div>

          <div className="card p-7 sm:p-9">
            <span className="inline-flex items-center rounded-full bg-brand-soft px-3 py-1 text-[11.5px] font-semibold text-brand-dark">
              تسجيل الدخول
            </span>
            <h2 className="mt-4 font-display text-2xl font-extrabold text-ink">أهلًا بعودتك</h2>
            <p className="mt-1.5 text-sm text-muted">ادخل بياناتك للوصول إلى حسابك.</p>

            <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
              {error && <Alert tone="error" onClose={() => setError('')}>{error}</Alert>}

              <div>
                <label className="field-label" htmlFor="username">اسم المستخدم</label>
                <div className="relative">
                  <User size={17} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="username"
                    className="input !pr-11"
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="مثال: admin"
                    autoComplete="username"
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="password">كلمة المرور</label>
                <div className="relative">
                  <Lock size={17} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    className="input !px-11"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition hover:text-brand"
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn btn-primary w-full" disabled={loading}>
                {loading ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <LogIn size={18} />
                )}
                {loading ? 'جاري الدخول...' : 'دخول'}
              </button>
            </form>

            <div className="mt-7 rounded-2xl bg-panel-soft p-4 text-xs leading-relaxed text-muted">
              الحسابات تُضاف من صفحة <span className="font-bold text-ink">المستخدمون</span> بواسطة المدير.
              لو نسيت كلمة المرور تواصل مع المدير.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
