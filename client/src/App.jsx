import { Navigate, Route, Routes } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from './auth';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import EntryPage from './pages/EntryPage';
import DashboardPage from './pages/DashboardPage';
import ReportsPage from './pages/ReportsPage';
import UsersPage from './pages/UsersPage';

function FullLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper text-brand">
      <LoaderCircle className="animate-spin" size={34} />
    </div>
  );
}

function Protected({ children, managerOnly = false, adminOnly = false }) {
  const { user, booting, isManager, isAdmin } = useAuth();
  if (booting) return <FullLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && !isAdmin) return <Navigate to={isManager ? '/dashboard' : '/'} replace />;
  if (managerOnly && !isManager) return <Navigate to="/" replace />;
  return children;
}

function HomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'Rep' ? '/' : '/dashboard'} replace />;
}

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <HomeRedirect /> : <LoginPage />} />
      <Route
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route
          path="/"
          element={
            user?.role === 'Rep' ? <EntryPage /> : <Navigate to="/dashboard" replace />
          }
        />
        <Route
          path="/entry"
          element={
            <Protected>
              <EntryPage />
            </Protected>
          }
        />
        <Route
          path="/dashboard"
          element={
            <Protected managerOnly>
              <DashboardPage />
            </Protected>
          }
        />
        <Route
          path="/reports"
          element={
            <Protected managerOnly>
              <ReportsPage />
            </Protected>
          }
        />
        <Route
          path="/users"
          element={
            <Protected adminOnly>
              <UsersPage />
            </Protected>
          }
        />
      </Route>
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
