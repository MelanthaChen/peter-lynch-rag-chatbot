import { Link } from "react-router-dom";
import { ArrowRight, Trophy } from "lucide-react";
import { Card } from "../Card";
import Reveal from "./Reveal";
import { fmtPrice, fmtNum, fmtPct } from "../../utils/format";

// Full class names so Tailwind can see them.
const RING = {
  attractive: "group-hover:ring-emerald-400/60",
  fair: "group-hover:ring-amber-400/60",
  unattractive: "group-hover:ring-rose-400/60",
};
const BADGE = {
  attractive: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  fair: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  unattractive: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

/** The three lowest positive PEGs in the user's list: "growth at the best price" right now. */
export default function CheapestGrowth({ status, records }) {
  const top = records
    .filter((r) => typeof r.pegCalc === "number" && r.pegCalc > 0)
    .sort((a, b) => a.pegCalc - b.pegCalc)
    .slice(0, 3);

  if (status === "error" || (status === "ready" && top.length === 0)) return null;

  return (
    <section>
      <Reveal className="mb-4 flex items-end justify-between gap-4">
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          <Trophy size={20} className="text-amber-500" /> Cheapest growth right now
        </h2>
        <Link
          to="/dashboard"
          className="flex items-center gap-1 text-sm font-medium text-emerald-600 hover:gap-1.5 dark:text-emerald-400"
        >
          All ratios <ArrowRight size={14} />
        </Link>
      </Reveal>

      <div className="grid gap-4 md:grid-cols-3">
        {status === "loading"
          ? Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="h-36 animate-pulse p-5">
                <span className="block h-5 w-16 rounded bg-slate-100 dark:bg-slate-800" />
                <span className="mt-6 block h-9 w-24 rounded bg-slate-100 dark:bg-slate-800" />
              </Card>
            ))
          : top.map((r, i) => (
              <Reveal key={r.ticker} delay={i * 120}>
                <Link to="/dashboard" className="group block">
                  <Card
                    className={`relative overflow-hidden p-5 ring-1 ring-transparent transition-all group-hover:-translate-y-1 group-hover:shadow-lg ${
                      RING[r.pegSignal] ?? ""
                    }`}
                  >
                    <span className="absolute right-4 top-3 text-5xl font-black text-slate-100 dark:text-white/5">
                      {i + 1}
                    </span>
                    <div className="relative flex items-baseline gap-2">
                      <span className="text-lg font-bold text-slate-900 dark:text-slate-100">{r.ticker}</span>
                      <span className="text-sm tabular-nums text-slate-500">{fmtPrice(r.currentPrice)}</span>
                    </div>
                    <div className="relative mt-4 flex items-end justify-between">
                      <div>
                        <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">PEG</div>
                        <div className="text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {fmtNum(r.pegCalc)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Growth</div>
                        <div className="text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {fmtPct(r.earningsGrowth, 0)}
                        </div>
                      </div>
                    </div>
                    {r.pegSignal && (
                      <span className={`relative mt-3 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${BADGE[r.pegSignal]}`}>
                        {r.pegSignal}
                      </span>
                    )}
                  </Card>
                </Link>
              </Reveal>
            ))}
      </div>
    </section>
  );
}
