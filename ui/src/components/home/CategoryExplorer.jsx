import { useState } from "react";
import { Link } from "react-router-dom";
import { Sprout, Building2, Rocket, RefreshCw, LifeBuoy, Gem } from "lucide-react";
import { Card } from "../Card";
import Reveal from "./Reveal";
import { useRotate } from "../../hooks/useMotion";

// `match` maps the backend's estimate_category() strings onto Lynch's six groups.
// Cyclicals and turnarounds share the "earnings falling" bucket: one year of data can't tell them apart.
const CATEGORIES = [
  { icon: Sprout, name: "Slow growers", growth: "2–4% / yr", line: "Mature giants. Owned for the dividend.", match: (c) => c.startsWith("slow grower") },
  { icon: Building2, name: "Stalwarts", growth: "10–12% / yr", line: "Established businesses with moderate earnings growth.", match: (c) => c.startsWith("stalwart") },
  { icon: Rocket, name: "Fast growers", growth: "20–25%+ / yr", line: "Where ten-baggers come from.", match: (c) => c.startsWith("fast grower") },
  { icon: RefreshCw, name: "Cyclicals", growth: "Rise & fall", line: "Timing the cycle is everything.", match: (c) => c.includes("earnings falling") },
  { icon: LifeBuoy, name: "Turnarounds", growth: "Recovery", line: "Battered firms that can bounce back fast.", match: (c) => c.includes("earnings falling") },
  { icon: Gem, name: "Asset plays", growth: "Hidden value", line: "Sitting on cash, land or patents the market missed.", match: (c) => c.startsWith("asset play") },
];

export default function CategoryExplorer({ status, records }) {
  const [touched, setTouched] = useState(false);
  const [active, setActive] = useRotate(CATEGORIES.length, 3500, touched);
  const cat = CATEGORIES[active];
  const Icon = cat.icon;
  const members = records.filter((r) => r.category && cat.match(r.category)).map((r) => r.ticker);

  return (
    <section>
      <Reveal>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Peter Lynch’s six stock categories
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          These estimates use a single year of data. Falling earnings alone can point to either a cyclical business or a potential turnaround.
        </p>
      </Reveal>

      <Reveal delay={100} className="mt-4">
        <Card className="overflow-hidden">
          {/* Selector */}
          <div className="grid grid-cols-3 border-b border-slate-200 sm:grid-cols-6 dark:border-slate-800">
            {CATEGORIES.map(({ icon: I, name }, i) => (
              <button
                key={name}
                onClick={() => {
                  setTouched(true);
                  setActive(i);
                }}
                className={`relative flex flex-col items-center gap-1.5 px-2 py-4 text-xs font-medium transition-colors ${
                  i === active
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                }`}
              >
                <I size={22} className={`transition-transform duration-300 ${i === active ? "scale-110" : ""}`} />
                {name}
                <span
                  className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-emerald-500 transition-opacity ${
                    i === active ? "opacity-100" : "opacity-0"
                  }`}
                />
                {/* auto-advance progress */}
                {i === active && !touched && (
                  <span key={active} className="absolute inset-x-3 bottom-0 h-0.5 origin-left animate-[grow_3.5s_linear] rounded-full bg-emerald-300" />
                )}
              </button>
            ))}
          </div>

          {/* Detail */}
          <div key={active} className="animate-fade-in grid items-center gap-6 p-6 md:grid-cols-[auto_1fr_auto]">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
              <Icon size={30} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{cat.name}</h3>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {cat.growth}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{cat.line}</p>
            </div>
            <div className="md:text-right">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">In your list</div>
              {status === "loading" ? (
                <div className="mt-2 h-6 w-32 animate-pulse rounded bg-slate-100 md:ml-auto dark:bg-slate-800" />
              ) : members.length ? (
                <div className="mt-1.5 flex max-w-xs flex-wrap gap-1.5 md:justify-end">
                  {members.slice(0, 8).map((t) => (
                    <Link
                      key={t}
                      to="/dashboard"
                      className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300"
                    >
                      {t}
                    </Link>
                  ))}
                  {members.length > 8 && <span className="px-1 text-xs text-slate-400">+{members.length - 8}</span>}
                </div>
              ) : (
                <div className="mt-1.5 text-sm text-slate-400">None</div>
              )}
            </div>
          </div>
        </Card>
      </Reveal>
    </section>
  );
}
