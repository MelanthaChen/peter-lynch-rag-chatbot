import { useState } from "react";
import { ScatterChart as ScatterIcon, Play, TrendingUp, TrendingDown, AlertTriangle } from "lucide-react";
import {
  ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LabelList, ReferenceLine,
} from "recharts";
import { Card, PageHeader, ErrorBox, Spinner } from "../components/Card";
import StockSelector from "../components/StockSelector";
import { usePortfolio } from "../context/PortfolioContext";
import { useTheme } from "../context/ThemeContext";
import { runClustering } from "../services/api";
import { ROLE_COLOR } from "../utils/format";

const pct = (v) => (v == null ? "" : `${Math.round(v * 100)}%`);

function PickList({ title, icon: Icon, tickers, points, role, freqKey, tone }) {
  const byTicker = Object.fromEntries(points.map((p) => [p.ticker, p]));
  return (
    <Card className={`p-5 ${tone}`}>
      <div className="mb-3 flex items-center gap-2">
        <Icon size={18} />
        <h3 className="font-semibold">{title}</h3>
        <span className="ml-auto rounded-full bg-white/70 px-2 py-0.5 text-xs font-semibold dark:bg-slate-900/50">
          {tickers.length}
        </span>
      </div>
      {tickers.length ? (
        <div className="flex flex-wrap gap-2">
          {tickers.map((t) => (
            <div key={t} className="rounded-lg bg-white px-2.5 py-1.5 shadow-sm dark:bg-slate-900/70">
              <div className="text-sm font-semibold" style={{ color: ROLE_COLOR[role] }}>{t}</div>
              <div className="text-[10px] text-slate-500">
                V {byTicker[t]?.value_score.toFixed(2)} · Q {byTicker[t]?.quality_score.toFixed(2)}
                {byTicker[t]?.[freqKey] != null && ` · ${pct(byTicker[t][freqKey])} of runs`}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm opacity-70">No stocks in this group.</p>
      )}
    </Card>
  );
}

function PointTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900">
      <div className="font-semibold" style={{ color: ROLE_COLOR[p.role] }}>{p.ticker} · {p.role}</div>
      <div className="text-slate-500">Cluster {p.cluster}</div>
      <div>Value score: {p.value_score.toFixed(3)}</div>
      <div>Quality score: {p.quality_score.toFixed(3)}</div>
      {p.long_freq != null && <div>Long in {pct(p.long_freq)} / short in {pct(p.short_freq)} of runs</div>}
    </div>
  );
}

export default function LongShortPage() {
  const { tickers } = usePortfolio();
  const { dark } = useTheme();
  const [mode, setMode] = useState("professor");
  const [k, setK] = useState(4);
  const [floor, setFloor] = useState(0.35);
  const [res, setRes] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [view, setView] = useState("interactive");

  async function run() {
    setLoading(true);
    setError(null);
    try {
      setRes(await runClustering({ tickers, n_clusters: k, mode, long_min_quality: floor, include_figure: true }));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const axis = dark ? "#64748b" : "#94a3b8";
  const grid = dark ? "#1e293b" : "#e2e8f0";

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <PageHeader
        icon={ScatterIcon}
        title="Long / Short Stock Screener"
        subtitle="Explore how stocks group together based on financial data. Compare each company’s valuation and business quality with the rest of your selection."
      />

      <StockSelector />

      <Card className="mt-5 p-5">
        <div className="grid items-end gap-5 md:grid-cols-4">
          <label className="text-sm">
            <span className="mb-1.5 block text-xs font-medium text-slate-500">Method</span>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="professor">Financial data · single run</option>
              <option value="ratios">Value and quality · 50 runs</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1.5 flex justify-between text-xs font-medium text-slate-500">
              Clusters <span className="font-mono text-slate-700 dark:text-slate-300">{k}</span>
            </span>
            <input type="range" min={2} max={6} value={k} onChange={(e) => setK(+e.target.value)} className="w-full accent-emerald-600" />
          </label>
          <label className={`text-sm ${mode === "professor" ? "opacity-40" : ""}`}>
            <span className="mb-1.5 flex justify-between text-xs font-medium text-slate-500">
              LONG quality floor <span className="font-mono text-slate-700 dark:text-slate-300">{floor.toFixed(2)}</span>
            </span>
            <input
              type="range" min={0} max={1} step={0.05} value={floor} disabled={mode === "professor"}
              onChange={(e) => setFloor(+e.target.value)} className="w-full accent-emerald-600"
            />
          </label>
          <button
            onClick={run}
            disabled={loading || tickers.length < 4}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
          >
            <Play size={16} /> {loading ? "Clustering…" : "Run clustering"}
          </button>
        </div>
        {tickers.length < 4 && <p className="mt-3 text-xs text-amber-600">Select at least 4 stocks.</p>}
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          {mode === "ratios"
            ? "A stock must qualify in at least 30 of 50 runs to appear on a list. The quality floor applies to long candidates."
            : k < 4
              ? "With fewer than four clusters, all stocks are neutral in single-run mode."
              : "Single-run mode labels cluster 3 long and cluster 2 short by convention. Cluster numbers can change when you change the stock list."}
        </p>
      </Card>

      {error && <div className="mt-5"><ErrorBox>Clustering failed: {error}</ErrorBox></div>}
      {loading && <Spinner label="Fetching data and running K-means…" />}

      {res && !loading && (
        <div className="mt-6 space-y-6 animate-fade-in">
          <div className="grid gap-5 md:grid-cols-2">
            <PickList
              title="Long candidates" icon={TrendingUp} role="LONG" freqKey="long_freq"
              tickers={res.long} points={res.points}
              tone="border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
            />
            <PickList
              title="Short candidates" icon={TrendingDown} role="SHORT" freqKey="short_freq"
              tickers={res.short} points={res.points}
              tone="border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
            />
          </div>

          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">Value-quality clustering figure</h3>
              <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs dark:bg-slate-800">
                {[["interactive", "Interactive"], ["static", "Static figure"]].map(([v, l]) => (
                  <button
                    key={v}
                    onClick={() => setView(v)}
                    className={`rounded-md px-3 py-1.5 font-medium ${view === v ? "bg-white text-emerald-700 shadow-sm dark:bg-slate-900 dark:text-emerald-400" : "text-slate-500"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            {view === "interactive" ? (
              <div className="h-[480px]">
                <ResponsiveContainer>
                  <ScatterChart margin={{ top: 10, right: 20, bottom: 30, left: 10 }}>
                    <CartesianGrid stroke={grid} />
                    <XAxis type="number" dataKey="value_score" domain={[0, 1]} stroke={axis} tick={{ fontSize: 11 }}
                      label={{ value: "Value score (higher = cheaper)", position: "bottom", offset: 10, fill: axis, fontSize: 12 }} />
                    <YAxis type="number" dataKey="quality_score" domain={[0, 1]} stroke={axis} tick={{ fontSize: 11 }}
                      label={{ value: "Quality score (higher = stronger)", angle: -90, position: "insideLeft", fill: axis, fontSize: 12, dy: 90 }} />
                    <ReferenceLine x={0.5} stroke={axis} strokeDasharray="4 4" />
                    <ReferenceLine y={0.5} stroke={axis} strokeDasharray="4 4" />
                    <Tooltip content={<PointTooltip />} cursor={{ strokeDasharray: "3 3" }} />
                    <Legend verticalAlign="top" height={30} />
                    {["LONG", "SHORT", "NEUTRAL"].map((role) => {
                      const pts = res.points.filter((p) => p.role === role);
                      return (
                        <Scatter key={role} name={`${role[0] + role.slice(1).toLowerCase()} (${pts.length})`} data={pts} fill={ROLE_COLOR[role]}>
                          <LabelList dataKey="ticker" position="top" style={{ fontSize: 10, fill: dark ? "#cbd5e1" : "#475569" }} />
                        </Scatter>
                      );
                    })}
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            ) : (
              res.figure_png_base64 && (
                <img src={`data:image/png;base64,${res.figure_png_base64}`} alt="Value-quality clustering" className="mx-auto max-h-[520px] rounded-lg bg-white" />
              )
            )}
          </Card>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="overflow-x-auto lg:col-span-2">
              <h3 className="border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
                Cluster summary {res.mode === "ratios" && <span className="font-normal text-slate-400">(first run)</span>}
              </h3>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-900">
                  <tr>
                    {["Cluster", "Role", "Size", "Avg value", "Avg quality", "Members"].map((h) => (
                      <th key={h} className="px-4 py-2 text-left font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {res.clusters.map((c) => (
                    <tr key={c.cluster}>
                      <td className="px-4 py-2 font-mono">{c.cluster}</td>
                      <td className="px-4 py-2 text-xs font-semibold" style={{ color: ROLE_COLOR[c.reference_role] }}>{c.reference_role}</td>
                      <td className="px-4 py-2">{c.size}</td>
                      <td className="px-4 py-2 font-mono text-xs">{c.mean_value.toFixed(2)}</td>
                      <td className="px-4 py-2 font-mono text-xs">{c.mean_quality.toFixed(2)}</td>
                      <td className="px-4 py-2 text-xs text-slate-500 dark:text-slate-400">{c.members.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card className="p-5">
              <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100">How it was computed</h3>
              <p className="mb-2 text-xs text-slate-500">Features: {res.features_used.join(", ")}</p>
              {res.baseline && (
                <p className="mb-2 text-xs text-slate-500">
                  Simple rank check (top/bottom 20%) agrees on long: {res.agreement.long.join(", ") || "none"}; short:{" "}
                  {res.agreement.short.join(", ") || "none"}.
                </p>
              )}
              <ul className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                {res.notes.map((n, i) => <li key={i}>• {n}</li>)}
              </ul>
            </Card>
          </div>

          {(res.missing?.length > 0 || res.excluded?.length > 0) && (
            <Card className="flex gap-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertTriangle size={18} className="shrink-0" />
              <div className="space-y-1">
                {res.missing?.length > 0 && <p>No Yahoo data for: {res.missing.join(", ")}</p>}
                {res.excluded?.map((e) => (
                  <p key={e.ticker}>{e.ticker} excluded, missing: {e.missing.join(", ")}</p>
                ))}
              </div>
            </Card>
          )}
          <p className="text-center text-xs text-slate-500 dark:text-slate-400">These lists are for research only. Results depend on the selected stocks and method.</p>
        </div>
      )}
    </div>
  );
}
