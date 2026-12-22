import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiRequest } from './api';
import {
  courseFee,
  DEFAULT_CURRENCY,
  formatDate,
  formatMoney,
} from './payments';
import type {
  Currency,
  Enrollment,
  Payment,
  PaymentForm,
  PaymentStatus,
  PaymentSummary,
} from './types';
import './theme.css';

const PAYMENTS_API_URL =
  import.meta.env.VITE_PAYMENTS_API_URL || 'http://localhost:8003';
const COURSES_API_URL =
  import.meta.env.VITE_COURSES_API_URL || 'http://localhost:8001';
const AUTH_SERVICE_URL =
  import.meta.env.VITE_AUTH_SERVICE_URL || 'http://localhost:8004';

const emptyForm = (): PaymentForm => ({
  course_id: '',
  course_code: '',
  course_title: '',
  semester: '2026-1',
  description: '',
  amount: '',
  currency: DEFAULT_CURRENCY,
});

const displayRole = (role: string): string =>
  role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Loading';

const statusBadgeClasses = (status: PaymentStatus): string => {
  if (status === 'completed') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (status === 'pending') {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-rose-50 text-rose-700 border-rose-200';
};

const statusDotClasses = (status: PaymentStatus): string => {
  if (status === 'completed') {
    return 'bg-emerald-500';
  }
  if (status === 'pending') {
    return 'bg-amber-500';
  }
  return 'bg-rose-500';
};

const panelClass =
  'rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_36px_-20px_rgba(15,23,42,0.18)]';
const inputClass =
  'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100/70';
const labelClass = 'grid gap-1.5 text-xs font-semibold text-slate-600';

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
  wallet:
    'M20 7H5a2 2 0 0 1 0-4h13v4M20 7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5M17 14h.01',
  check: 'M5 13l4 4L19 7',
  card: 'M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6ZM2 10h20M6 15h4',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  refresh: 'M20.5 12a8.5 8.5 0 1 1-2.5-6M20.5 3.5V9h-5.5',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z',
  shield:
    'M12 3 4 6v6c0 4.4 3.4 7.6 8 9 4.6-1.4 8-4.6 8-9V6l-8-3ZM9 12l2 2 4-4',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
  filter: 'M4 5h16l-6 7v6l-4 2v-8L4 5Z',
  receipt:
    'M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6M9 16h3',
  cardPlus:
    'M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6ZM2 10h20M12 14v4M10 16h4',
};

export default function App({ token }: { token: string }) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<PaymentForm>(emptyForm);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [search, setSearch] = useState('');

  const isStudent = role === 'student';
  const isAdmin = role === 'admin';

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      setError('Missing token. Open Payments from the portal shell.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [paymentsResult, summaryResult] = await Promise.all([
        apiRequest<Payment[]>(PAYMENTS_API_URL, '/api/payments', token),
        apiRequest<PaymentSummary>(
          PAYMENTS_API_URL,
          '/api/payments/summary',
          token,
        ),
      ]);

      setPayments(paymentsResult.data);
      setSummary(summaryResult.data);

      let resolvedRole = paymentsResult.role ?? summaryResult.role ?? '';

      if (!resolvedRole) {
        const session = await apiRequest<{
          user: { id: number; role: string };
        }>(AUTH_SERVICE_URL, '/api/me', token);
        resolvedRole = session.data.user.role;
      }

      setRole(resolvedRole);

      if (resolvedRole === 'student') {
        try {
          const courseResult = await apiRequest<Enrollment[]>(
            COURSES_API_URL,
            '/api/my-courses',
            token,
          );
          setEnrollments(courseResult.data);
        } catch {
          setEnrollments([]);
        }
      } else {
        setEnrollments([]);
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to load payments',
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredPayments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return payments.filter((payment) => {
      if (statusFilter !== 'all' && payment.status !== statusFilter) {
        return false;
      }

      if (!query) {
        return true;
      }

      return [
        payment.reference,
        payment.description,
        payment.course_code ?? '',
        payment.course_title ?? '',
        payment.semester ?? '',
        payment.provider,
      ].some((field) => field.toLowerCase().includes(query));
    });
  }, [payments, search, statusFilter]);

  const handleSelectEnrollment = (courseIdValue: string) => {
    if (!courseIdValue) {
      setForm(emptyForm());
      return;
    }

    const match = enrollments.find(
      (enrollment) => String(enrollment.course_id) === courseIdValue,
    );

    if (!match) {
      return;
    }

    setForm({
      course_id: String(match.course.id),
      course_code: match.course.code,
      course_title: match.course.title,
      semester: match.course.semester,
      description: `${match.course.code} - ${match.course.title} tuition`,
      amount: String(courseFee(match.course.credit_hours)),
      currency: DEFAULT_CURRENCY,
    });
  };

  const handleReviewPayment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');

    const numericAmount = Number(form.amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 1) {
      setError('Enter a valid payment amount greater than zero.');
      return;
    }

    if (!form.description.trim()) {
      setError('Enter a payment description.');
      return;
    }

    setConfirmOpen(true);
  };

  const confirmPayment = async () => {
    setSubmitting(true);
    setError('');
    setNotice('');

    try {
      const payload = {
        ...(form.course_id ? { course_id: Number(form.course_id) } : {}),
        ...(form.course_code.trim()
          ? { course_code: form.course_code.trim() }
          : {}),
        ...(form.course_title.trim()
          ? { course_title: form.course_title.trim() }
          : {}),
        ...(form.semester.trim() ? { semester: form.semester.trim() } : {}),
        description: form.description.trim(),
        amount: Number(form.amount),
        currency: form.currency,
      };

      const result = await apiRequest<Payment>(
        PAYMENTS_API_URL,
        '/api/payments',
        token,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );

      setConfirmOpen(false);
      setForm(emptyForm());
      setReceipt(result.data);
      setNotice(
        result.data.status === 'pending'
          ? `Payment initiated via ${result.data.provider}. Reference: ${result.data.reference}.`
          : `Payment completed. Reference: ${result.data.reference}.`,
      );
      await load();
    } catch (payError) {
      setConfirmOpen(false);
      setError(
        payError instanceof Error
          ? payError.message
          : 'Unable to process payment',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const extraCurrencyTotals = Object.entries(
    summary?.totals_by_currency ?? {},
  ).filter(([currency]) => currency !== 'ETB');

  return (
    <section className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
            Payments micro-frontend
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-ink">
            Payments
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {isAdmin
              ? 'Review student fee payments and sandbox receipts.'
              : 'Pay tuition and university fees through the sandbox provider and track receipts.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            {displayRole(role)}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || submitting}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
          >
            <Icon
              d={ICONS.refresh}
              className={`h-4 w-4 text-slate-500 ${loading ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
        </div>
      </header>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 text-sm text-amber-900">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <Icon d={ICONS.shield} className="h-4 w-4" />
        </span>
        <p className="pt-1">
          <strong>Sandbox mode:</strong> Payments are processed using{' '}
          <span className="font-semibold">
            {summary?.provider_label ?? 'Sandbox payment'}
          </span>
          . No real money is charged.
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <Icon d={ICONS.alert} className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          <Icon d={ICONS.check} className="mt-0.5 h-4 w-4 shrink-0" />
          {notice}
        </p>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-3">
        <article className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-5 text-white shadow-lg shadow-brand-600/20">
          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-8 h-36 w-36 rounded-full bg-white/5 blur-xl" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <Icon d={ICONS.wallet} className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">Total paid (ETB)</p>
                <p className="text-xs text-white/75">Tuition &amp; fees overview</p>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
              {displayRole(role)}
            </span>
          </div>
          <p className="relative mt-6 text-3xl font-bold tracking-tight">
            {loading
              ? '—'
              : formatMoney(summary?.total_paid ?? 0, summary?.currency ?? 'ETB')}
          </p>
          {extraCurrencyTotals.length > 0 ? (
            <p className="relative mt-1 text-xs text-white/75">
              {extraCurrencyTotals
                .map(([currency, total]) => formatMoney(total, currency))
                .join(' · ')}
            </p>
          ) : null}
          <div className="relative mt-5 flex items-center justify-between border-t border-white/15 pt-3.5 text-xs font-medium text-white/85">
            <span>
              {(summary?.total_records ?? payments.length) > 0
                ? `${summary?.total_records ?? payments.length} payment ${(summary?.total_records ?? payments.length) === 1 ? 'record' : 'records'}`
                : 'No payments yet'}
            </span>
            <Icon d={ICONS.arrow} className="h-4 w-4" />
          </div>
        </article>

        <article className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Icon d={ICONS.check} className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">
                Completed payments
              </p>
              <p className="text-xs text-muted">Paid receipts on record</p>
            </div>
          </div>
          <div className="mt-6 flex items-center gap-3">
            <p className="text-3xl font-bold tracking-tight text-ink">
              {loading ? '—' : (summary?.payment_count ?? 0)}
            </p>
            {(summary?.pending_count ?? 0) > 0 ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                {summary?.pending_count} pending
              </span>
            ) : null}
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs font-medium text-muted">
            <span>View receipts in payment history</span>
            <Icon d={ICONS.arrow} className="h-4 w-4 text-brand-600" />
          </div>
        </article>

        <article className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Icon d={ICONS.card} className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">Payment adapter</p>
              <p className="text-xs text-muted">
                Driver: {summary?.provider ?? 'sandbox'}
              </p>
            </div>
          </div>
          <p className="mt-6 text-3xl font-bold tracking-tight text-ink">
            {loading ? '—' : (summary?.provider_label ?? 'Sandbox')}
          </p>
          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs font-medium text-muted">
            <span>Ready for a real gateway later</span>
            <Icon d={ICONS.arrow} className="h-4 w-4 text-brand-600" />
          </div>
        </article>
      </section>

      {isStudent ? (
        <section className={`${panelClass} p-6`}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Icon d={ICONS.cardPlus} className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-ink">
                Make a payment
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                Choose an enrolled course to pre-fill tuition, or enter a fee
                manually.
              </p>
            </div>
          </div>

          <form
            className="mt-5 grid gap-4 md:grid-cols-2"
            onSubmit={handleReviewPayment}
          >
            {enrollments.length > 0 ? (
              <label className={`${labelClass} md:col-span-2`}>
                Quick-fill from enrolled course (optional)
                <select
                  className={inputClass}
                  value={form.course_id}
                  onChange={(event) =>
                    handleSelectEnrollment(event.target.value)
                  }
                >
                  <option value="">Manual fee entry</option>
                  {enrollments.map((enrollment) => (
                    <option
                      key={enrollment.id}
                      value={String(enrollment.course_id)}
                    >
                      {enrollment.course.code} — {enrollment.course.title} (
                      {courseFee(enrollment.course.credit_hours).toLocaleString()}{' '}
                      ETB)
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className={`${labelClass} md:col-span-2`}>
              Description
              <input
                className={inputClass}
                placeholder="e.g. SWEG5107 tuition fee or Semester registration"
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
                maxLength={255}
                required
              />
            </label>

            <label className={labelClass}>
              Amount
              <input
                className={inputClass}
                type="number"
                min="1"
                max="1000000"
                step="0.01"
                placeholder="1500"
                value={form.amount}
                onChange={(event) =>
                  setForm({ ...form, amount: event.target.value })
                }
                required
              />
            </label>

            <label className={labelClass}>
              Currency
              <select
                className={inputClass}
                value={form.currency}
                onChange={(event) =>
                  setForm({
                    ...form,
                    currency: event.target.value as Currency,
                  })
                }
              >
                <option value="ETB">ETB</option>
                <option value="USD">USD</option>
              </select>
            </label>

            <label className={labelClass}>
              Course code (optional)
              <input
                className={inputClass}
                placeholder="SWEG5107"
                maxLength={20}
                value={form.course_code}
                onChange={(event) =>
                  setForm({
                    ...form,
                    course_id: '',
                    course_title: '',
                    course_code: event.target.value,
                  })
                }
              />
            </label>

            <label className={labelClass}>
              Semester (optional)
              <input
                className={inputClass}
                placeholder="2026-1"
                maxLength={50}
                value={form.semester}
                onChange={(event) =>
                  setForm({ ...form, semester: event.target.value })
                }
              />
            </label>

            <div className="flex items-center gap-3 md:col-span-2">
              <button
                type="submit"
                disabled={submitting || loading}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
              >
                <Icon d={ICONS.card} className="h-4 w-4" />
                Continue to sandbox payment
              </button>
              <button
                type="button"
                onClick={() => setForm(emptyForm())}
                disabled={submitting}
                className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-60"
              >
                Clear
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className={`${panelClass} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-ink">
              Payment history
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              Showing {filteredPayments.length} of {payments.length} records
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Icon
                d={ICONS.search}
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                placeholder="Search reference or course..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-56 rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100/70"
              />
            </div>
            <div className="relative">
              <Icon
                d={ICONS.filter}
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as 'all' | PaymentStatus)
                }
                aria-label="Filter payments by status"
                className="rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100/70"
              >
                <option value="all">All statuses</option>
                <option value="completed">Completed</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-muted">Loading payment history...</p>
        ) : filteredPayments.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Icon d={ICONS.receipt} className="h-5 w-5" />
            </span>
            <p className="text-sm font-medium text-slate-600">
              {payments.length === 0
                ? 'No payments recorded yet.'
                : 'No payments match your current filter.'}
            </p>
            <p className="text-xs text-muted">
              {payments.length === 0
                ? 'Completed sandbox payments will show up here.'
                : 'Try a different search term or status.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Description</th>
                  {isAdmin ? <th className="px-5 py-3">Student</th> : null}
                  <th className="px-5 py-3">Semester</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayments.map((payment) => (
                  <tr
                    key={payment.id}
                    className="transition hover:bg-slate-50/60"
                  >
                    <td className="whitespace-nowrap px-5 py-4">
                      <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700">
                        {payment.reference}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-ink">
                        {payment.description}
                      </p>
                      {payment.course_code ? (
                        <p className="text-xs text-muted">
                          {payment.course_code}
                          {payment.course_title
                            ? ` · ${payment.course_title}`
                            : ''}
                        </p>
                      ) : null}
                    </td>
                    {isAdmin ? (
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                        Student #{payment.student_id}
                      </td>
                    ) : null}
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {payment.semester ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-ink">
                      {formatMoney(payment.amount, payment.currency)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadgeClasses(payment.status)}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${statusDotClasses(payment.status)}`}
                        />
                        {payment.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-muted">
                      {formatDate(payment.paid_at ?? payment.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setReceipt(payment)}
                        className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
                      >
                        View receipt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {confirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div
            className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-payment-title"
          >
            <div className="p-6">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <Icon d={ICONS.card} className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                    Confirm sandbox payment
                  </p>
                  <h2
                    id="confirm-payment-title"
                    className="mt-1 text-2xl font-bold tracking-tight text-ink"
                  >
                    {formatMoney(Number(form.amount || 0), form.currency)}
                  </h2>
                  <p className="mt-1 text-sm text-muted">{form.description}</p>
                </div>
              </div>

              <div className="mt-5 space-y-2.5 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-slate-100">
                {form.course_code ? (
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Course</span>
                    <span className="font-semibold text-ink">
                      {form.course_code}
                    </span>
                  </div>
                ) : null}
                {form.semester ? (
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Semester</span>
                    <span className="font-semibold text-ink">
                      {form.semester}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between">
                  <span className="text-muted">Provider</span>
                  <span className="font-semibold text-ink">
                    {summary?.provider_label ?? 'Sandbox payment'}
                  </span>
                </div>
              </div>

              <p className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                <Icon d={ICONS.alert} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                This is a simulated sandbox transaction. No real funds will be
                deducted.
              </p>
            </div>

            <div className="flex gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
              <button
                type="button"
                onClick={() => void confirmPayment()}
                disabled={submitting}
                className="flex-1 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
              >
                {submitting
                  ? 'Processing...'
                  : `Pay ${formatMoney(Number(form.amount || 0), form.currency)}`}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={submitting}
                className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {receipt ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div
            className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-title"
          >
            <div className="p-6">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <Icon d={ICONS.receipt} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                    Payment receipt
                  </p>
                  <h2
                    id="receipt-title"
                    className="mt-1 break-all font-mono text-base font-bold text-ink"
                  >
                    {receipt.reference}
                  </h2>
                </div>
                <span
                  className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadgeClasses(receipt.status)}`}
                >
                  {receipt.status}
                </span>
              </div>

              <dl className="mt-5 space-y-2.5 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-slate-100">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">Description</dt>
                  <dd className="text-right font-medium text-ink">
                    {receipt.description}
                  </dd>
                </div>
                {receipt.course_code ? (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Course</dt>
                    <dd className="font-medium text-ink">
                      {receipt.course_code}
                    </dd>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">Semester</dt>
                  <dd className="font-medium text-ink">
                    {receipt.semester ?? '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">Amount</dt>
                  <dd className="font-bold text-ink">
                    {formatMoney(receipt.amount, receipt.currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">Provider</dt>
                  <dd className="font-medium text-ink">{receipt.provider}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">Student ID</dt>
                  <dd className="font-medium text-ink">#{receipt.student_id}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">Date</dt>
                  <dd className="text-right font-medium text-ink">
                    {formatDate(receipt.paid_at ?? receipt.created_at)}
                  </dd>
                </div>
              </dl>

              {receipt.checkout_url &&
              receipt.checkout_url.startsWith('https://') ? (
                <a
                  href={receipt.checkout_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 block w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-emerald-700"
                >
                  Continue on Chapa test checkout
                </a>
              ) : null}
            </div>

            <div className="flex gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700"
              >
                Print receipt
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
