export function Card({ className = "", children }) {
  return (
    <div
      className={`rounded-2xl border border-white/10 bg-[#141416] shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({ icon: Icon, title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-start gap-3">
        {Icon && (
          <div className="mt-1 flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white">
            <Icon size={20} />
          </div>
        )}
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-white">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm text-neutral-400">{subtitle}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

export function ErrorBox({ children }) {
  return (
    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
      {children}
    </div>
  );
}

export function Spinner({ label }) {
  return (
    <div className="flex items-center gap-3 py-10 text-sm text-neutral-400">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
      {label}
    </div>
  );
}
