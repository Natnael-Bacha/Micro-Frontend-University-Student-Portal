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
          <h1 className="mt-1 text-3xl font-bold text-ink">Payments</h1>
          <p className="mt-1 text-sm text-muted">
            {isAdmin
              ? 'Review student fee payments and sandbox receipts.'
              : 'Pay tuition and university fees through the sandbox provider and track receipts.'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
            {displayRole(role)}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || submitting}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Refresh
          </button>
        </div>
      </header>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-900">
        <strong>Sandbox mode:</strong> Payments are processed using{' '}
        <span className="font-semibold">
          {summary?.provider_label ?? 'Sandbox payment'}
        </span>
        . No real money is charged.
      </div>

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

      <section className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Total paid (ETB)
          </p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {loading
              ? '—'
              : formatMoney(summary?.total_paid ?? 0, summary?.currency ?? 'ETB')}
          </p>
          {extraCurrencyTotals.length > 0 ? (
            <p className="mt-1 text-xs text-muted">
              {extraCurrencyTotals
                .map(([currency, total]) => formatMoney(total, currency))
                .join(' · ')}
            </p>
          ) : null}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Completed payments
          </p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {loading ? '—' : (summary?.payment_count ?? 0)}
          </p>
          {(summary?.pending_count ?? 0) > 0 ? (
            <p className="mt-1 text-xs text-amber-700">
              {summary?.pending_count} pending
            </p>
          ) : null}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Payment adapter
          </p>
          <p className="mt-2 text-2xl font-bold text-ink">
            {loading ? '—' : (summary?.provider_label ?? 'Sandbox')}
          </p>
          <p className="mt-1 text-xs text-muted">
            Driver: {summary?.provider ?? 'sandbox'}
          </p>
        </article>
      </section>

      {isStudent ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-ink">Make a payment</h2>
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
              <label className="grid gap-1 text-sm font-medium text-slate-700 md:col-span-2">
                Quick-fill from enrolled course (optional)
                <select
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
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

            <label className="grid gap-1 text-sm font-medium text-slate-700 md:col-span-2">
              Description
              <input
                className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                placeholder="e.g. SWEG5107 tuition fee or Semester registration"
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
                maxLength={255}
                required
              />
            </label>

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Amount
              <input
                className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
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

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Currency
              <select
                className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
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

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Course code (optional)
              <input
                className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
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

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Semester (optional)
              <input
                className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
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
                className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
              >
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

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-ink">Payment history</h2>
            <p className="text-xs font-medium text-muted">
              Showing {filteredPayments.length} of {payments.length} records
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              placeholder="Search reference or course..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as 'all' | PaymentStatus)
              }
              aria-label="Filter payments by status"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            >
              <option value="all">All statuses</option>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <p className="p-6 text-sm text-muted">Loading payment history...</p>
          ) : filteredPayments.length === 0 ? (
            <p className="p-6 text-sm text-muted">
              {payments.length === 0
                ? 'No payments recorded yet.'
                : 'No payments match your current filter.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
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
                    <tr key={payment.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-ink">
                        {payment.reference}
                      </td>
                      <td className="px-5 py-3.5">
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
                        <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">
                          Student #{payment.student_id}
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">
                        {payment.semester ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-ink">
                        {formatMoney(payment.amount, payment.currency)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadgeClasses(payment.status)}`}
                        >
                          {payment.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-muted">
                        {formatDate(payment.paid_at ?? payment.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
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
        </div>
      </section>

      {confirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-payment-title"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
              Confirm sandbox payment
            </p>
            <h2
              id="confirm-payment-title"
              className="mt-1 text-2xl font-bold text-ink"
            >
              {formatMoney(Number(form.amount || 0), form.currency)}
            </h2>
            <p className="mt-1 text-sm text-muted">{form.description}</p>

            <div className="mt-5 space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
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

            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              This is a simulated sandbox transaction. No real funds will be
              deducted.
            </p>

            <div className="mt-6 flex gap-2">
              <button
                type="button"
                onClick={() => void confirmPayment()}
                disabled={submitting}
                className="flex-1 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
              >
                {submitting
                  ? 'Processing...'
                  : `Pay ${formatMoney(Number(form.amount || 0), form.currency)}`}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={submitting}
                className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {receipt ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                  Payment receipt
                </p>
                <h2
                  id="receipt-title"
                  className="mt-1 font-mono text-lg font-bold text-ink"
                >
                  {receipt.reference}
                </h2>
              </div>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadgeClasses(receipt.status)}`}
              >
                {receipt.status}
              </span>
            </div>

            <dl className="mt-5 space-y-2.5 rounded-xl bg-slate-50 p-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Description</dt>
                <dd className="text-right font-medium text-ink">
                  {receipt.description}
                </dd>
              </div>
              {receipt.course_code ? (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">Course</dt>
                  <dd className="font-medium text-ink">{receipt.course_code}</dd>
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

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
              >
                Print receipt
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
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
