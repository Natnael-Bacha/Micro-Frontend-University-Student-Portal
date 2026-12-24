import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../auth';

const NOTIFICATION_SERVICE_URL =
  import.meta.env.VITE_NOTIFICATION_SERVICE_URL || 'http://localhost:8005';

const UNREAD_REFRESH_MS = 20000;

type NotificationItem = {
  id: number;
  type: string;
  recipient_id: number | null;
  title: string;
  message: string;
  course_id: number | null;
  course_code: string | null;
  reference: string | null;
  amount: number | null;
  currency: string | null;
  channel: string;
  email_sent: boolean;
  read_at: string | null;
  created_at: string;
};

type NotificationListPayload = {
  data: NotificationItem[];
};

type UnreadCountPayload = {
  unread_count: number;
};

type TypeStyle = {
  label: string;
  dot: string;
  badge: string;
};

const TYPE_STYLES: Record<string, TypeStyle> = {
  course_enrolled: {
    label: 'Enrollment',
    dot: 'bg-sky-500',
    badge: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  grade_posted: {
    label: 'Grade posted',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  grade_updated: {
    label: 'Grade updated',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
  payment_completed: {
    label: 'Payment',
    dot: 'bg-brand-500',
    badge: 'bg-brand-50 text-brand-700 ring-brand-200',
  },
};

const typeStyle = (type: string): TypeStyle =>
  TYPE_STYLES[type] ?? {
    label:
      type
        .split('_')
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ') || 'Notification',
    dot: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-600 ring-slate-200',
  };

const formatTime = (value: string): string => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const elapsedMs = Date.now() - date.getTime();
  const minutes = Math.floor(elapsedMs / 60000);

  if (minutes < 1) {
    return 'Just now';
  }

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours}h ago`;
  }

  const days = Math.floor(hours / 24);

  if (days < 7) {
    return `${days}d ago`;
  }

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
};

const formatAmount = (amount: number, currency: string | null): string =>
  `${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency ?? 'ETB'}`;

function BellIcon({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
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
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

export function NotificationsMenu() {
  const { token, user } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  const loadUnreadCount = useCallback(async () => {
    if (!token) {
      setUnreadCount(0);
      return;
    }

    try {
      const result = await apiRequest<UnreadCountPayload>(
        NOTIFICATION_SERVICE_URL,
        '/api/notifications/unread-count',
        token,
      );
      setUnreadCount(result.data.unread_count);
    } catch {
      // Keep the last known badge count while the service is unreachable.
    }
  }, [token]);

  const loadNotifications = useCallback(async () => {
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await apiRequest<NotificationListPayload>(
        NOTIFICATION_SERVICE_URL,
        '/api/notifications',
        token,
      );
      const items = Array.isArray(result.data?.data) ? result.data.data : [];
      setNotifications(items);
      setUnreadCount(items.filter((item) => !item.read_at).length);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load notifications',
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) {
      setOpen(false);
      setNotifications([]);
      setUnreadCount(0);
      setError('');
      return;
    }

    void loadUnreadCount();

    const interval = window.setInterval(() => {
      void loadUnreadCount();
    }, UNREAD_REFRESH_MS);
    const refreshOnFocus = () => {
      void loadUnreadCount();
    };
    const refreshOnVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadUnreadCount();
      }
    };

    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnVisible);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnVisible);
    };
  }, [token, loadUnreadCount]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const toggleOpen = () => {
    if (open) {
      setOpen(false);
      return;
    }

    setOpen(true);
    void loadNotifications();
  };

  const markRead = async (notification: NotificationItem) => {
    if (!token || notification.read_at) {
      return;
    }

    setBusyId(notification.id);
    setError('');

    try {
      await apiRequest<unknown>(
        NOTIFICATION_SERVICE_URL,
        `/api/notifications/${notification.id}/read`,
        token,
        { method: 'PATCH' },
      );

      const readAt = new Date().toISOString();
      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, read_at: readAt } : item,
        ),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (markError) {
      setError(
        markError instanceof Error
          ? markError.message
          : 'Unable to mark notification as read',
      );
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    if (!token || unreadCount === 0) {
      return;
    }

    setMarkingAll(true);
    setError('');

    try {
      await apiRequest<{ marked_read: number }>(
        NOTIFICATION_SERVICE_URL,
        '/api/notifications/read-all',
        token,
        { method: 'POST' },
      );

      const readAt = new Date().toISOString();
      setNotifications((current) =>
        current.map((item) =>
          item.read_at ? item : { ...item, read_at: readAt },
        ),
      );
      setUnreadCount(0);
    } catch (markError) {
      setError(
        markError instanceof Error
          ? markError.message
          : 'Unable to mark notifications as read',
      );
    } finally {
      setMarkingAll(false);
    }
  };

  if (!user) {
    return null;
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : 'Notifications'
        }
        aria-haspopup="true"
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-brand-200 hover:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
      >
        <BellIcon />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-canvas">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Notifications</h2>
              <p className="text-xs text-muted">
                {unreadCount > 0
                  ? `${unreadCount} unread`
                  : 'You are all caught up'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  disabled={markingAll}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {markingAll ? 'Marking...' : 'Mark all read'}
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadNotifications()}
                disabled={loading}
                aria-label="Refresh notifications"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-ink disabled:opacity-50"
              >
                <RefreshIcon />
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-center justify-between gap-2 border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs text-rose-700">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadNotifications()}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          <div className="max-h-96 overflow-y-auto">
            {loading && notifications.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">
                Loading notifications...
              </p>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <BellIcon className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-600">
                  No notifications yet
                </p>
                <p className="mt-1 text-xs text-muted">
                  Enrollment, grade and payment updates will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {notifications.map((notification) => {
                  const style = typeStyle(notification.type);
                  const unread = !notification.read_at;

                  return (
                    <li key={notification.id}>
                      <button
                        type="button"
                        onClick={() => void markRead(notification)}
                        disabled={!unread || busyId === notification.id}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition ${
                          unread
                            ? 'bg-brand-50/60 hover:bg-brand-50'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            unread ? style.dot : 'bg-slate-200'
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span
                              className={`text-sm ${
                                unread
                                  ? 'font-semibold text-ink'
                                  : 'font-medium text-slate-600'
                              }`}
                            >
                              {notification.title}
                            </span>
                            <span className="shrink-0 text-[11px] text-muted">
                              {formatTime(notification.created_at)}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">
                            {notification.message}
                          </span>
                          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${style.badge}`}
                            >
                              {style.label}
                            </span>
                            {notification.course_code && (
                              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                                {notification.course_code}
                              </span>
                            )}
                            {notification.reference && (
                              <span className="font-mono text-[10px] text-slate-500">
                                {notification.reference}
                              </span>
                            )}
                            {notification.amount !== null && (
                              <span className="text-[10px] font-semibold text-slate-600">
                                {formatAmount(
                                  Number(notification.amount),
                                  notification.currency,
                                )}
                              </span>
                            )}
                            {user.role === 'admin' &&
                              notification.recipient_id !== null && (
                                <span className="text-[10px] text-muted">
                                  Recipient #{notification.recipient_id}
                                </span>
                              )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {notifications.length > 0 && unreadCount === 0 && !error && (
            <div className="border-t border-slate-100 px-4 py-2 text-center text-[11px] text-muted">
              All notifications read
            </div>
          )}
        </div>
      )}
    </div>
  );
}
