import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { remoteRoutes } from '../remotes';

const roleLabel = (role: string): string =>
  role.charAt(0).toUpperCase() + role.slice(1);

export function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return null;
  }

  const visibleRoutes = remoteRoutes.filter((route) =>
    route.roles.includes(user.role),
  );

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white">
            UP
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">University Portal</p>
            <p className="text-xs text-muted">Student services</p>
          </div>
        </div>

        <nav className="flex flex-wrap gap-2">
          {visibleRoutes.map((route) => (
            <NavLink
              key={route.path}
              to={`/${route.path}`}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-muted hover:bg-slate-100 hover:text-ink'
                }`
              }
            >
              {route.label}
            </NavLink>
          ))}
          {user.role === 'admin' ? (
            <NavLink
              to="/admin/users"
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-muted hover:bg-slate-100 hover:text-ink'
                }`
              }
            >
              Users
            </NavLink>
          ) : null}
        </nav>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-sm font-semibold text-ink">{user.name}</p>
            <p className="text-xs text-muted">{roleLabel(user.role)}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
