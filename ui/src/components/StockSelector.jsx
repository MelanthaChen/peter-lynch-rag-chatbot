import { useState } from "react";
import { Plus, RotateCcw, X, Trash2 } from "lucide-react";
import { usePortfolio } from "../context/PortfolioContext";
import { Card } from "./Card";

// Chips for the current selection (default: Dow Jones 30) with add / remove / reset.
export default function StockSelector() {
  const { tickers, defaults, source, error, add, remove, reset, clear } = usePortfolio();
  const [input, setInput] = useState("");
  const isDefault =
    tickers.length === defaults.length && tickers.every((t) => defaults.includes(t));

  function submit(e) {
    e.preventDefault();
    if (input.trim()) add(input);
    setInput("");
  }

  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Selected stocks <span className="font-normal text-slate-400">({tickers.length})</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isDefault ? "Dow Jones 30" : "Custom selection"}
            {isDefault && source && ` · ${source}`}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <form onSubmit={submit} className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
            <input
              value={input}
              aria-label="Stock tickers"
              onChange={(e) => setInput(e.target.value)}
              placeholder="Add tickers, e.g. TSLA, COST"
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm outline-none focus:border-emerald-500 sm:w-56 sm:flex-none dark:border-slate-700 dark:bg-slate-800"
            />
            <button className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700">
              <Plus size={14} /> Add
            </button>
          </form>
          <button
            onClick={reset}
            disabled={isDefault}
            title="Reset to Dow Jones 30"
            className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw size={14} /> Dow 30
          </button>
          <button
            onClick={clear}
            title="Remove all"
            className="flex items-center rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      {error && <p className="mb-2 text-xs text-rose-600">Could not load the Dow list: {error}</p>}
      <div className="flex flex-wrap gap-1.5">
        {tickers.map((t) => (
          <span
            key={t}
            className={`group flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
              defaults.includes(t)
                ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30"
            }`}
          >
            {t}
            <button
              onClick={() => remove(t)}
              aria-label={`Remove ${t}`}
              className="text-slate-400 hover:text-rose-500"
            >
              <X size={12} />
            </button>
          </span>
        ))}
        {tickers.length === 0 && (
          <span className="text-xs text-slate-400">No stocks selected. Add tickers or reset to the Dow 30.</span>
        )}
      </div>
    </Card>
  );
}
