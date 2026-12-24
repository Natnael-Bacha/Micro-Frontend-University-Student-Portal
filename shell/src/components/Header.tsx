import { useAuth } from '../auth';
import { NotificationsMenu } from './NotificationsMenu';

const roleLabel = (role: string): string =>
  role.charAt(0).toUpperCase() + role.slice(1);

const initialsOf = (name: string): string =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'UP';

export function Header() {
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-canvas/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-end gap-4 px-4 sm:px-6 lg:px-8">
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
        <NotificationsMenu />
      </div>
    </header>
  );
}
