import { useState } from "react";
import { Gauge } from "lucide-react";
import { Card } from "../Card";
import Reveal from "./Reveal";

// Same thresholds the backend's peg_signal() uses (AAII/CSULB Lynch screen).
const MAX = 3;
function signal(peg) {
  if (peg <= 0.5) return { label: "Attractive", text: "text-emerald-600 dark:text-emerald-400" };
  if (peg <= 2) return { label: "Fair", text: "text-amber-600 dark:text-amber-400" };
  return { label: "Unattractive", text: "text-rose-600 dark:text-rose-400" };
}

function Slider({ label, value, min, max, onChange, suffix = "" }) {
  return (
    <label className="block">
      <div className="mb-1.5 flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
        <span>{label}</span>
        <span className="tabular-nums text-slate-900 dark:text-slate-100">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-emerald-600"
      />
    </label>
  );
}

/** Drag P/E and growth; the PEG gauge and verdict update live. */
export default function PegPlayground() {
  const [pe, setPe] = useState(20);
  const [growth, setGrowth] = useState(20);
  const peg = pe / growth;
  const s = signal(peg);
  const pos = Math.min(peg, MAX) / MAX;

  return (
    <section>
      <Reveal>
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          <Gauge size={20} className="text-emerald-600 dark:text-emerald-400" /> Try the PEG ratio
        </h2>
      </Reveal>
      <Reveal delay={100} className="mt-4">
        <Card className="grid gap-8 p-6 md:grid-cols-2 md:p-8">
          <div className="space-y-6">
            <Slider label="P/E ratio" value={pe} min={5} max={60} onChange={setPe} />
            <Slider label="Earnings growth" value={growth} min={1} max={50} onChange={setGrowth} suffix="%" />
            <p className="text-xs text-slate-500 dark:text-slate-400">Divide P/E by earnings growth in percentage points. The color bands follow a Peter Lynch growth screen.</p>
          </div>

          <div className="flex flex-col justify-center">
            <div className="flex items-end justify-between">
              <div className="text-5xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
                {peg.toFixed(2)}
              </div>
              <div key={s.label} className={`animate-fade-in text-lg font-semibold ${s.text}`}>
                {s.label}
              </div>
            </div>

            {/* Gauge: green ≤0.5, amber ≤2, red beyond */}
            <div className="relative mt-5 h-3 overflow-visible rounded-full">
              <div className="flex h-full overflow-hidden rounded-full">
                <div className="bg-emerald-500" style={{ width: `${(0.5 / MAX) * 100}%` }} />
                <div className="bg-amber-400" style={{ width: `${(1.5 / MAX) * 100}%` }} />
                <div className="flex-1 bg-rose-500" />
              </div>
              <div
                className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-slate-900 shadow-lg transition-[left] duration-300 ease-out dark:border-slate-900 dark:bg-white"
                style={{ left: `${pos * 100}%` }}
              />
            </div>
            <div className="relative mt-2 h-4 text-[11px] tabular-nums text-slate-400">
              {[
                [0, "0"],
                [0.5, "0.5"],
                [2, "2.0"],
                [MAX, "3+"],
              ].map(([v, t]) => (
                <span
                  key={t}
                  className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
                  style={{ left: `${(v / MAX) * 100}%` }}
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </Card>
      </Reveal>
    </section>
  );
}
