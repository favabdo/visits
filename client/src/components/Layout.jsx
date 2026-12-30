import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ClipboardPlus,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth';
import { ROLE_LABELS } from '../utils';
import { RoleBadge } from './ui';

const PAGE_TITLES = {
  '/entry': { title: 'تسجيل حركة جديدة', sub: 'أدخل بيانات الحركة ثم احفظها' },
  '/dashboard': { title: 'لوحة المشرف', sub: 'كل الحركات المسجلة مع الفلترة' },
  '/reports': { title: 'التقارير', sub: 'ملخص الفترة وتفاصيل كل مندوب مع الطباعة PDF' },
  '/users': { title: 'إدارة المستخدمين', sub: 'إضافة الحسابات وتحديد الصلاحيات' },
  '/': { title: 'تسجيل حركة جديدة', sub: 'أدخل بيانات الحركة ثم احفظها' },
};

export default function Layout() {
  const { user, logout, isAdmin, isManager } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);

  const links = [
    ...(isManager ? [{ to: '/dashboard', label: 'لوحة المشرف', icon: LayoutDashboard }] : []),
    ...(isManager ? [{ to: '/reports', label: 'التقارير', icon: BarChart3 }] : []),
    { to: '/entry', label: 'تسجيل حركة', icon: ClipboardPlus },
    ...(isAdmin ? [{ to: '/users', label: 'المستخدمون', icon: Users }] : []),
  ];

  const meta = PAGE_TITLES[location.pathname] || PAGE_TITLES['/entry'];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const nav = (
    <nav className="flex flex-1 flex-col gap-1.5 px-3">
      {links.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={() => setNavOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition ${
              isActive
                ? 'bg-gradient-to-l from-brand to-brand-bright text-white shadow-[0_10px_24px_rgba(15,118,110,0.35)]'
                : 'text-[#a7c6c0] hover:bg-white/5 hover:text-white'
            }`
          }
        >
          <Icon size={19} />
          {label}
        </NavLink>
      ))}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-2 px-5 pb-7 pt-6">
      <img src={`${import.meta.env.BASE_URL}logo-mark.png`} alt="Nile Track" className="h-12 w-auto shrink-0 object-contain" />
      <div>
        <p className="font-display text-lg font-extrabold leading-tight text-white" dir="ltr">Nile Track</p>
        <p className="text-[10.5px] font-medium tracking-wide text-[#7faea7]">متابعة الحركة اليومية</p>
      </div>
    </div>
  );

  const userBox = (
    <div className="mx-3 mb-4 rounded-2xl bg-white/5 p-3">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-soft font-display text-sm font-extrabold text-amber-dark">
          {(user?.fullName || '؟').slice(0, 1)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{user?.fullName}</p>
          <p className="truncate text-[11px] text-[#8fb5ae]">@{user?.username}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleLogout}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white/8 py-2 text-xs font-semibold text-[#ffd9a0] transition hover:bg-amber hover:text-[#2b1b00]"
      >
        <LogOut size={15} />
        تسجيل الخروج
      </button>
    </div>
  );

  return (
    <div className="app-shell flex min-h-screen bg-paper">
      {/* شريط جانبي ثابت - ديسكتوب */}
      <aside className="app-sidebar no-print fixed inset-y-0 right-0 z-40 hidden w-64 flex-col bg-sidebar lg:flex">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-[#14b8a6]/15 to-transparent" />
        <div className="relative flex flex-1 flex-col">
          {brand}
          {nav}
          {userBox}
        </div>
      </aside>

      {/* شريط جانبي للموبايل */}
      {navOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#06211e]/55 backdrop-blur-sm" onClick={() => setNavOpen(false)} />
          <aside className="absolute inset-y-0 right-0 flex w-72 flex-col bg-sidebar">
            <button
              type="button"
              onClick={() => setNavOpen(false)}
              className="absolute left-3 top-5 flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white"
              aria-label="إغلاق القائمة"
            >
              <X size={18} />
            </button>
            <div className="relative flex flex-1 flex-col">
              {brand}
              {nav}
              {userBox}
            </div>
          </aside>
        </div>
      )}

      <div className="app-main-wrap flex min-w-0 flex-1 flex-col lg:mr-64">
        <header className="app-header no-print sticky top-0 z-30 border-b border-line bg-panel/85 backdrop-blur-md">
          <div className="flex h-[72px] items-center gap-3 px-4 lg:px-8">
            <img src={`${import.meta.env.BASE_URL}logo-mark.png`} alt="Nile Track" className="h-9 w-auto shrink-0 object-contain lg:hidden" />
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-panel-soft text-ink lg:hidden"
              aria-label="فتح القائمة"
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[17px] font-extrabold text-ink">{meta.title}</h1>
              <p className="truncate text-[11.5px] text-muted">{meta.sub}</p>
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <ShieldCheck size={17} className="text-brand" />
              <span className="text-xs font-medium text-muted">مرحبًا، {user?.fullName}</span>
              <RoleBadge role={user?.role} />
            </div>
          </div>
        </header>

        <main className="app-main mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
