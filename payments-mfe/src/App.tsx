import './theme.css';

export default function App({ token }: { token: string }) {
  return (
    <section className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
          Payments micro-frontend
        </p>
        <h1 className="mt-1 text-3xl font-bold text-ink">Payments</h1>
        <p className="mt-1 text-sm text-muted">
          Sandbox fee payment and receipts will be delivered here.
        </p>
      </header>

      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-6 w-6"
            aria-hidden="true"
          >
            <rect x="3" y="6" width="18" height="12" rx="2" />
            <path d="M3 10h18M7 14h4" />
          </svg>
        </div>
        <h2 className="mt-4 text-lg font-semibold text-ink">
          Payments workspace placeholder
        </h2>
        <p className="mt-2 max-w-xl text-sm text-muted">
          This remote is wired into the shell through Module Federation. Add the
          sandbox payment adapter, fee summary, and confirmation flow here.
        </p>
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          {token
            ? 'Authenticated session connected.'
            : 'No token was passed. Open this remote from the portal shell.'}
        </p>
      </div>
    </section>
  );
}
