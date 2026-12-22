import { Suspense, useState, type ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, type Role } from './auth';
import { Header } from './components/Header';
import { RemoteBoundary } from './components/RemoteBoundary';
import { Sidebar } from './components/Sidebar';
import AdminUsersPage from './pages/AdminUsersPage';
import LoginPage from './pages/LoginPage';
import { remoteRoutes, type RemoteRoute } from './remotes';

function RequireAuth() {
  const { token, user } = useAuth();
  const location = useLocation();

  if (!token || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}

function RoleGate({
  roles,
  children,
}: {
  roles: readonly Role[];
  children: ReactNode;
}) {
  const { user } = useAuth();

  if (!user || !roles.includes(user.role)) {
    return <Navigate to="/courses" replace />;
  }

  return children;
}

function RemoteView({
  route,
}: {
  route: RemoteRoute;
}) {
  const { token } = useAuth();
  const Component = route.component;

  return (
    <RemoteBoundary label={route.label}>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-muted">
            Loading {route.label}...
          </div>
        }
      >
        <Component token={token ?? ''} />
      </Suspense>
    </RemoteBoundary>
  );
}

function PortalLayout() {
  const [sidebarExpanded, setSidebarExpanded] = useState(() =>
    typeof window === 'undefined'
      ? true
      : window.matchMedia('(min-width: 1024px)').matches,
  );

  return (
    <div className="min-h-screen">
      <Sidebar
        expanded={sidebarExpanded}
        onToggle={() => setSidebarExpanded((current) => !current)}
      />
      <div
        className={`min-h-screen pl-20 transition-[padding] duration-200 ease-out ${
          sidebarExpanded ? 'lg:pl-72' : ''
        }`}
      >
        <Header />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<PortalLayout />}>
          <Route index element={<Navigate to="/courses" replace />} />
          {remoteRoutes.map((route) => (
            <Route
              key={route.path}
              path={route.path}
              element={
                <RoleGate roles={route.roles}>
                  <RemoteView route={route} />
                </RoleGate>
              }
            />
          ))}
          <Route
            path="admin/users"
            element={
              <RoleGate roles={['admin']}>
                <AdminUsersPage />
              </RoleGate>
            }
          />
          <Route path="*" element={<Navigate to="/courses" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
