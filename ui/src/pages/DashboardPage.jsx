import PegRatioChart from "../components/PegRatioChart";
import CategoryExplorer from "../components/home/CategoryExplorer";
import PegPlayground from "../components/home/PegPlayground";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Table2, RefreshCw, ArrowUpDown, X, MessageSquare, Info, Quote } from "lucide-react";
import { Card, PageHeader, ErrorBox, Spinner } from "../components/Card";
import StockSelector from "../components/StockSelector";
import { usePortfolio } from "../context/PortfolioContext";
import { fetchDashboard, fetchGlossary } from "../services/api";
import { formatValue, SIGNAL_STYLE } from "../utils/format";

// Glossary card: name + 2-line preview. Hover, tap or keyboard focus shows the full text
// in a layer on top of the card, so the grid doesn't reflow.
function GlossaryCard({ g }) {
  const body = (expanded) => (
    <>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{g.label}</h3>
        {g.lynch && (
          <Quote
            size={14}
            className={`mt-0.5 shrink-0 transition-colors ${expanded ? "text-emerald-500" : "text-slate-300 dark:text-slate-600"}`}
          />
        )}
      </div>
      <p className={`mt-1 text-xs text-slate-500 dark:text-slate-400 ${expanded ? "" : "line-clamp-2"}`}>{g.meaning}</p>
      {expanded && g.lynch && (
        <p className="mt-2 border-l-2 border-emerald-400 pl-2 text-xs italic text-emerald-700 dark:text-emerald-400/90">
          {g.lynch}
        </p>
      )}
    </>
  );

  return (
    <div tabIndex={0} className="group relative h-full rounded-2xl outline-none" aria-label={`${g.label}: ${g.meaning} ${g.lynch ?? ""}`}>
      <Card className="h-full p-4 transition-colors group-hover:border-emerald-300 dark:group-hover:border-emerald-500/40">{body(false)}</Card>
      {/* Solid background (Card's dark bg is translucent) so cards underneath don't show through */}
      <div className="pointer-events-none invisible absolute inset-x-0 top-0 z-20 origin-top scale-[0.98] rounded-2xl border border-emerald-300 bg-white p-4 opacity-0 shadow-xl transition-all duration-200 group-hover:pointer-events-auto group-hover:visible group-hover:scale-100 group-hover:opacity-100 group-focus:visible group-focus:scale-100 group-focus:opacity-100 dark:border-emerald-500/40 dark:bg-[#111d18]">
        {body(true)}
      </div>
    </div>
  );
}

const median = (xs) => {
  const v = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

function Stat({ label, value, hint }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-slate-400">{hint}</div>}
    </Card>
  );
}

function stockQuestion(row) {
  const metrics = [
    ["trailingPE", "trailing P/E"],
    ["earningsGrowth", "earnings growth"],
    ["debtToEquity", "debt to equity"],
    ["returnOnEquity", "ROE"],
    ["revenueGrowth", "revenue growth"],
    ["currentPrice", "price"],
  ].filter(([key]) => Number.isFinite(row[key]))
    .slice(0, 3)
    .map(([key, label]) => `${label} ${formatValue(key, row[key])}`);
  return metrics.length
    ? `How would you interpret these figures for ${row.ticker} (${metrics.join(", ")})? What risks should I investigate?`
    : `Which financial ratios should I check to assess ${row.ticker}, and why?`;
}

function DetailPanel({ row, columns, glossary, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-sm" onClick={onClose}>
      <div
        className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-xl animate-fade-in dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{row.ticker}</h2>
            <p className="text-sm text-emerald-700 dark:text-emerald-400">{row.category}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <Link
          to={`/chat?q=${encodeURIComponent(stockQuestion(row))}`}
          className="mb-5 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
        >
          <MessageSquare size={16} /> Ask Expert about {row.ticker}
        </Link>
        <p className="mb-4 text-xs text-slate-500">
          The estimated category uses Peter Lynch’s framework. A single year of financial data can miss
          longer business cycles and changes in strategy.
        </p>
        <div className="space-y-3">
          {columns.map((c) => {
            const g = glossary[c];
            const signal = c === "pegCalc" ? row.pegSignal : c === "pegDivAdj" ? row.pegDivAdjSignal : null;
            return (
              <div key={c} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{g?.label || c}</span>
                  <span className={`font-mono text-sm font-semibold ${signal ? SIGNAL_STYLE[signal] : "text-slate-900 dark:text-slate-100"}`}>
                    {formatValue(c, row[c])}
                    {signal && <span className="ml-1 text-[10px] font-normal uppercase">{signal}</span>}
                  </span>
                </div>
                {g?.meaning && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{g.meaning}</p>}
                {g?.lynch && <p className="mt-1 text-xs italic text-emerald-700 dark:text-emerald-400/90">{g.lynch}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { tickers } = usePortfolio();
  const [data, setData] = useState(null);
  const [glossary, setGlossary] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [sort, setSort] = useState({ col: "marketCap", dir: -1 });
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    fetchGlossary()
      .then((g) => setGlossary(Object.fromEntries(g.map((x) => [x.key, x]))))
      .catch(() => {});
  }, []);

  async function load(refresh = false) {
    if (!tickers.length) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setData(await fetchDashboard(tickers, refresh));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  // Reload when the selection changes (debounced so typing several tickers is one request).
  useEffect(() => {
    const t = setTimeout(() => load(), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickers.join(",")]);

  const rows = useMemo(() => {
    const r = [...(data?.records || [])];
    const { col, dir } = sort;
    r.sort((a, b) => {
      const x = a[col], y = b[col];
      if (col === "ticker" || col === "category") return dir * String(x).localeCompare(String(y));
      if (x == null) return 1;
      if (y == null) return -1;
      return dir * (x - y);
    });
    return r;
  }, [data, sort]);

  const columns = data?.columns || [];
  const recs = data?.records || [];
  const pegAttractive = recs.filter((r) => r.pegSignal === "attractive").length;
  const lowDebt = recs.filter((r) => typeof r.debtToEquity === "number" && r.debtToEquity <= 100 / 3).length;

  const header = (col, label, title) => (
    <th
      key={col}
      title={title}
      onClick={() => setSort((s) => ({ col, dir: s.col === col ? -s.dir : col === "ticker" ? 1 : -1 }))}
      className="cursor-pointer whitespace-nowrap px-3 py-2.5 text-right text-xs font-semibold text-slate-500 first:text-left hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
    >
      <span className="inline-flex items-center gap-1">
        {label}
        <ArrowUpDown size={11} className={sort.col === col ? "text-emerald-500" : "opacity-30"} />
      </span>
    </th>
  );

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <PageHeader
        icon={Table2}
        title="Financial Ratio Dashboard"
        subtitle="Compare valuation, growth and debt using Yahoo Finance data. Select a stock to explore its ratios or draft a question for chat."
      >
        <button
          onClick={() => load(true)}
          disabled={loading || !tickers.length}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh data
        </button>
      </PageHeader>

      <StockSelector />

      {error && <div className="mt-5"><ErrorBox>Could not load ratios: {error}</ErrorBox></div>}
      {data?.missing?.length > 0 && (
        <p className="mt-3 text-sm text-amber-600 dark:text-amber-400">No Yahoo data for: {data.missing.join(", ")}</p>
      )}

      {recs.length > 0 && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Stocks with data" value={recs.length} />
          <Stat label="Median P/E" value={formatValue("trailingPE", median(recs.map((r) => r.trailingPE)))} />
          <Stat label="Calculated PEG ≤ 0.5" value={pegAttractive} hint="P/E at or below half the growth rate" />
          <Stat label="Debt to equity ≤ 33⅓%" value={lowDebt} hint="Debt at or below one-third of equity" />
        </div>
      )}

      <Card className="mt-5 overflow-hidden">
        {loading && !recs.length ? (
          <div className="px-6"><Spinner label={`Fetching ratios for ${tickers.length} stocks from Yahoo Finance…`} /></div>
        ) : !recs.length ? (
          <p className="px-6 py-10 text-sm text-slate-500">Select stocks above to see their ratios.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? "opacity-60" : ""}`}>
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                <tr>
                  {header("ticker", "Ticker")}
                  {columns.map((c) => header(c, glossary[c]?.label || c, glossary[c]?.meaning))}
                  {header("category", "Lynch category (est.)")}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr
                    key={r.ticker}
                    onClick={() => setSelected(r)}
                    className="cursor-pointer hover:bg-emerald-50/50 dark:hover:bg-emerald-500/5"
                  >
                    <td className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-400">
                      <button aria-label={`Explore ${r.ticker} ratios`} className="hover:underline">{r.ticker}</button>
                    </td>
                    {columns.map((c) => {
                      const signal = c === "pegCalc" ? r.pegSignal : c === "pegDivAdj" ? r.pegDivAdjSignal : null;
                      return (
                        <td
                          key={c}
                          className={`whitespace-nowrap px-3 py-2 text-right font-mono text-xs ${
                            signal ? `font-semibold ${SIGNAL_STYLE[signal]}` : "text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {formatValue(c, r[c])}
                        </td>
                      );
                    })}
                    <td className="whitespace-nowrap px-3 py-2 text-right text-xs capitalize text-slate-500 dark:text-slate-400">
                      {r.category?.split(" (")[0]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {recs.length > 0 && <PegRatioChart records={recs} />}

      <div className="mt-10 space-y-10">
        <PegPlayground />
        <CategoryExplorer records={recs} status={loading ? "loading" : "ready"} />
      </div>

      {/* Glossary */}
      {Object.keys(glossary).length > 0 && (
        <section className="mt-10">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
            <Info size={18} className="text-emerald-600" /> How to read these ratios
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Hover or tap a card for the full note</span>
          </h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {Object.values(glossary)
              .filter((g) => g.meaning && g.key !== "currentPrice")
              .map((g) => (
                <GlossaryCard key={g.key} g={g} />
              ))}
          </div>
        </section>
      )}

      {selected && (
        <DetailPanel row={selected} columns={columns} glossary={glossary} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
