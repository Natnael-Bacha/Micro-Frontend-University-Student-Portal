import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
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
  logo: 'M12 3 2.5 8 12 13l9.5-5L12 3ZM6 10.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5M21.5 8v6',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
  chevron: 'M9 6l6 6-6 6',
  courses:
    'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5ZM4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z',
  grades:
    'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM8.5 13.5 7 22l5-3 5 3-1.5-8.5',
  payments:
    'M20 7H5a2 2 0 0 1 0-4h13v4M20 7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5M17 14h.01',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  logout:
    'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  close: 'M6 6l12 12M18 6 6 18',
};

const routeIcons: Record<string, string> = {
  courses: ICONS.courses,
  grades: ICONS.grades,
  payments: ICONS.payments,
  'admin/users': ICONS.users,
};

type NavItem = {
  to: string;
  key: string;
  label: string;
  icon: string;
};

type SidebarProps = {
  open: boolean;
  onClose: () => void;
};

export function Sidebar({ open, onClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [open, onClose]);

  const navItems = useMemo<NavItem[]>(() => {
    if (!user) {
      return [];
    }

    const items: NavItem[] = remoteRoutes
      .filter((route) => route.roles.includes(user.role))
      .map((route) => ({
        to: `/${route.path}`,
        key: route.path,
        label: route.label,
        icon: routeIcons[route.path] ?? ICONS.courses,
      }));

    if (user.role === 'admin') {
      items.push({
        to: '/admin/users',
        key: 'admin/users',
        label: 'Users',
        icon: routeIcons['admin/users'],
      });
    }

    return items;
  }, [user]);

  const filteredItems = useMemo(() => {
    const trimmed = query.trim().toLowerCase();

    if (!trimmed) {
      return navItems;
    }

    return navItems.filter((item) => item.label.toLowerCase().includes(trimmed));
  }, [navItems, query]);

  if (!user) {
    return null;
  }

  const handleLogout = () => {
    onClose();
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      <aside
        aria-label="Sidebar navigation"
        className={`fixed inset-y-0 left-0 z-40 w-72 p-3 transition-transform duration-200 ease-out lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-24px_rgba(15,23,42,0.25)]">
          <div className="flex items-center justify-between px-5 pt-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25">
                <Icon d={ICONS.logo} className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold tracking-tight text-ink">
                  University Portal
                </p>
                <p className="text-[11px] text-muted">Student services</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-ink lg:hidden"
            >
              <Icon d={ICONS.close} className="h-4 w-4" />
            </button>
          </div>

          <div className="px-4 pt-4">
            <div className="relative">
              <Icon
                d={ICONS.search}
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search"
                aria-label="Search navigation"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-14 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100/70"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:block">
                &#8984;K
              </kbd>
            </div>
          </div>

          <nav className="flex-1 space-y-6 overflow-y-auto px-4 py-5">
            <div>
              <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Main menu
              </p>
              <div className="space-y-1">
                {filteredItems.map((item) => (
                  <NavLink
                    key={item.key}
                    to={item.to}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                        isActive
                          ? 'bg-gradient-to-r from-brand-600 to-brand-700 text-white shadow-md shadow-brand-600/25'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-ink'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="flex items-center gap-3">
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                              isActive
                                ? 'bg-white/15 text-white'
                                : 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-brand-600'
                            }`}
                          >
                            <Icon d={item.icon} className="h-4 w-4" />
                          </span>
                          {item.label}
                        </span>
                        <Icon
                          d={ICONS.chevron}
                          className={`h-3.5 w-3.5 ${
                            isActive
                              ? 'text-white/80'
                              : 'text-slate-300 opacity-0 transition group-hover:opacity-100'
                          }`}
                        />
                      </>
                    )}
                  </NavLink>
                ))}
                {filteredItems.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-muted">
                    No matching pages.
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                General
              </p>
              <button
                type="button"
                onClick={handleLogout}
                className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition group-hover:bg-rose-100 group-hover:text-rose-600">
                  <Icon d={ICONS.logout} className="h-4 w-4" />
                </span>
                Log out
              </button>
            </div>
          </nav>

          <div className="px-4 pb-4">
            <div className="rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white shadow-sm shadow-brand-600/25">
                  {initialsOf(user.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                  {roleLabel(user.role)}
                </span>
                <span className="text-[11px] font-medium text-muted">
                  Signed in
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
