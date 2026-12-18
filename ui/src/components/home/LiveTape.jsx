import { Link } from "react-router-dom";
import { fmtPrice, fmtNum } from "../../utils/format";

const DOT = { attractive: "bg-emerald-500", fair: "bg-amber-500", unattractive: "bg-rose-500" };
const TEXT = {
  attractive: "text-emerald-600 dark:text-emerald-400",
  fair: "text-amber-600 dark:text-amber-400",
  unattractive: "text-rose-600 dark:text-rose-400",
};

function Item({ r }) {
  return (
    <Link
      to="/dashboard"
      className="flex shrink-0 items-center gap-2.5 rounded-full px-3 py-1.5 text-sm transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
    >
      <span className="font-semibold text-slate-900 dark:text-slate-100">{r.ticker}</span>
      <span className="tabular-nums text-slate-500 dark:text-slate-400">{fmtPrice(r.currentPrice)}</span>
      <span className={`flex items-center gap-1 tabular-nums text-xs font-medium ${TEXT[r.pegSignal] ?? "text-slate-400"}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${DOT[r.pegSignal] ?? "bg-slate-300 dark:bg-slate-600"}`} />
        PEG {fmtNum(r.pegCalc)}
      </span>
    </Link>
  );
}

/** Infinite scrolling strip of the selected stocks with live price + colour-coded PEG. Pauses on hover. */
export default function LiveTape({ status, records }) {
  if (status === "error" || (status === "ready" && records.length === 0)) return null;

  return (
    <div className="marquee relative overflow-hidden rounded-2xl border border-slate-200 bg-white py-2 shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex">
        <span className="flex items-center gap-1.5 bg-white pl-4 pr-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:bg-[#0f1a15] dark:text-emerald-400">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          Live
        </span>
        <span className="w-10 bg-gradient-to-r from-white to-transparent dark:from-[#0f1a15]" />
      </div>
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent dark:from-[#0f1a15]" />

      {status === "loading" ? (
        <div className="flex gap-6 pl-24">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} className="h-7 w-40 shrink-0 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      ) : (
        // Rendered twice so the -50% translate loops seamlessly
        <div className="animate-marquee flex w-max gap-2 pl-24">
          {[...records, ...records].map((r, i) => (
            <Item key={`${r.ticker}-${i}`} r={r} />
          ))}
        </div>
      )}
    </div>
  );
}
