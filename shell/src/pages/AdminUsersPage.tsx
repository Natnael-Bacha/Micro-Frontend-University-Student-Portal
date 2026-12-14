import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../auth';

const AUTH_SERVICE_URL =
  import.meta.env.VITE_AUTH_SERVICE_URL || 'http://localhost:8004';

type AdminUser = {
  id: number;
  name: string;
  email: string;
  role: 'student' | 'instructor' | 'admin';
  created_at: string;
};

type CreateUserForm = {
  name: string;
  email: string;
  password: string;
  role: 'student' | 'instructor';
};

const emptyForm = (): CreateUserForm => ({
  name: '',
  email: '',
  password: '',
  role: 'student',
});

const roleLabel = (role: string): string =>
  role.charAt(0).toUpperCase() + role.slice(1);

const formatDate = (value: string): string => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export default function AdminUsersPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [form, setForm] = useState<CreateUserForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadUsers = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await apiRequest<{ users: AdminUser[] }>(
        AUTH_SERVICE_URL,
        '/api/admin/users',
        token,
      );
      setUsers(result.data.users);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Unable to load users',
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const createUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const result = await apiRequest<{ message: string }>(
        AUTH_SERVICE_URL,
        '/api/admin/register',
        token,
        {
          method: 'POST',
          body: JSON.stringify(form),
        },
      );
      setNotice(result.data.message);
      setForm(emptyForm());
      await loadUsers();
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : 'Unable to register user',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
          Administration
        </p>
        <h1 className="mt-1 text-3xl font-bold text-ink">Users</h1>
        <p className="mt-1 text-sm text-muted">
          Register students and instructors for the portal.
        </p>
      </header>

      {error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </p>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-ink">Register user</h2>
        <p className="mt-1 text-sm text-muted">
          New accounts are created immediately with the selected role.
        </p>

        <form className="mt-5 grid gap-4 md:grid-cols-2" onSubmit={createUser}>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Full name
            <input
              className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              required
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Email
            <input
              className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
              required
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Password
            <input
              className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              type="password"
              minLength={8}
              value={form.password}
              onChange={(event) =>
                setForm({ ...form, password: event.target.value })
              }
              required
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Role
            <select
              className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              value={form.role}
              onChange={(event) =>
                setForm({
                  ...form,
                  role: event.target.value as CreateUserForm['role'],
                })
              }
            >
              <option value="student">Student</option>
              <option value="instructor">Instructor</option>
            </select>
          </label>
          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
            >
              {busy ? 'Registering...' : 'Register user'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">Portal users</h2>
            <p className="text-xs text-muted">{users.length} accounts</p>
          </div>
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading || busy}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="px-6 py-5 text-sm text-muted">Loading users...</p>
        ) : null}

        {!loading && users.length === 0 ? (
          <p className="px-6 py-5 text-sm text-muted">No users found.</p>
        ) : null}

        {users.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-6 py-3 font-semibold">Name</th>
                  <th className="px-6 py-3 font-semibold">Email</th>
                  <th className="px-6 py-3 font-semibold">Role</th>
                  <th className="px-6 py-3 font-semibold">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((user) => (
                  <tr key={user.id}>
                    <td className="px-6 py-4 font-medium text-ink">{user.name}</td>
                    <td className="px-6 py-4 text-muted">{user.email}</td>
                    <td className="px-6 py-4">
                      <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                        {roleLabel(user.role)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-muted">
                      {formatDate(user.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </section>
  );
}
