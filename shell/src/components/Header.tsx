import { useLocation } from 'react-router-dom';
import { useAuth } from '../auth';
import { remoteRoutes } from '../remotes';

const roleLabel = (role: string): string =>
  role.charAt(0).toUpperCase() + role.slice(1);

const initialsOf = (name: string): string =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'UP';

const labelForPath = (pathname: string): string => {
  const normalized = pathname.replace(/^\/+/, '');

  if (normalized === 'admin/users') {
    return 'Users';
  }

  const matched = remoteRoutes.find((route) => route.path === normalized);
  return matched?.label ?? 'Dashboard';
};

function Icon({ d, className = 'h-4 w-4' }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  chevron: 'M9 6l6 6-6 6',
};

type HeaderProps = {
  onMenuClick: () => void;
};

export function Header({ onMenuClick }: HeaderProps) {
  const { user } = useAuth();
  const { pathname } = useLocation();

  if (!user) {
    return null;
  }

  const label = labelForPath(pathname);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-canvas/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-ink lg:hidden"
          >
            <Icon d={ICONS.menu} className="h-4 w-4" />
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-sm"
          >
            <span className="font-medium text-muted">Portal</span>
            <Icon d={ICONS.chevron} className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-semibold text-ink">{label}</span>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            {roleLabel(user.role)}
          </span>
          <div className="flex items-center gap-2.5">
            <span className="hidden text-right md:block">
              <span className="block text-sm font-semibold leading-tight text-ink">
                {user.name}
              </span>
              <span className="block text-xs text-muted">
                {user.email}
              </span>
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-xs font-bold text-white shadow-sm shadow-brand-600/25">
              {initialsOf(user.name)}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
