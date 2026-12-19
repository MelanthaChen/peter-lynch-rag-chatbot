import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, User, BookOpen, Database } from "lucide-react";
import Logo from "./Logo";
import Avatar from "./Avatar";
import { sourceLink } from "../utils/personaChat";
import { formatValue } from "../utils/format";

// Renders **bold**, line breaks and [n] citation markers in an answer.
function RichText({ text, onCite }) {
  return text.split("\n").map((line, li) => (
    <p key={li} className={line.trim() ? "" : "h-2"}>
      {line.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((part, i) => {
        if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
        const m = part.match(/^\[(\d+)\]$/);
        if (m && onCite)
          return (
            <button
              key={i}
              onClick={() => onCite(Number(m[1]))}
              className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-emerald-100 px-1 align-super text-[10px] font-semibold text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300"
            >
              {m[1]}
            </button>
          );
        return part;
      })}
    </p>
  ));
}

const STOCK_FIELDS = [
  ["trailingPE", "P/E"],
  ["pegCalc", "PEG"],
  ["earningsGrowth", "EPS growth"],
  ["debtToEquity", "Debt/Equity"],
  ["returnOnEquity", "ROE"],
  ["profitMargins", "Net margin"],
];

function StockCard({ s }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="font-semibold text-slate-900 dark:text-slate-100">{s.ticker}</span>
        <span className="text-xs text-slate-500">{formatValue("currentPrice", s.currentPrice)}</span>
      </div>
      {s.category && (
        <p className="mb-2 text-xs capitalize text-emerald-700 dark:text-emerald-400">{s.category}</p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {STOCK_FIELDS.map(([k, label]) => (
          <div key={k}>
            <div className="text-[10px] uppercase tracking-wide text-slate-400">{label}</div>
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">{formatValue(k, s[k])}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ChatMessage({ message, speaker }) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(null);

  if (message.role === "user") {
    return (
      <div className="flex justify-end gap-3 animate-fade-in">
        <div className="max-w-[85%] whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl rounded-tr-sm bg-emerald-700 px-4 py-2.5 text-sm text-white">
          {message.content}
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
          <User size={16} />
        </div>
      </div>
    );
  }

  // Sources: when stock data was used, the first source is the Yahoo summary and citations start after it.
  const offset = message.citation_offset || 0;
  const qaSources = (message.sources || []).slice(offset);

  function cite(n) {
    setOpen(true);
    setHighlight(n);
  }

  return (
    <div className="flex gap-3 animate-fade-in">
      {speaker ? <Avatar id={speaker.persona} name={speaker.name} size={34} /> : <Logo size={32} />}
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {speaker && <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
          {speaker.name}
          {message.generator === "extractive" && <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Source excerpt</span>}
        </div>}
        <div
          className={`space-y-1 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed ${
            message.error
              ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
              : speaker?.muted ? "bg-slate-100 italic text-slate-600 dark:bg-slate-800/50 dark:text-slate-400"
              : "bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800/70 dark:text-slate-200 dark:ring-slate-700"
          }`}
        >
          <RichText text={message.content} onCite={qaSources.length ? cite : undefined} />
        </div>

        {message.stock_data?.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 flex items-center gap-1 text-xs text-slate-500">
              <Database size={12} /> Live data used for this answer
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {message.stock_data.map((s) => (
                <StockCard key={s.ticker} s={s} />
              ))}
            </div>
            <Link to="/dashboard" className="mt-1.5 inline-block text-xs text-emerald-600 hover:underline dark:text-emerald-400">
              See all ratios in the dashboard →
            </Link>
          </div>
        )}

        {qaSources.length > 0 && (
          <div className="mt-2">
            <button
              onClick={() => setOpen((o) => !o)}
              className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            >
              <BookOpen size={12} /> {qaSources.length} {qaSources.length === 1 ? "source" : "sources"} used
              <ChevronDown size={12} className={`transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
              <div className="mt-2 space-y-2">
                {qaSources.map((s, i) => (
                  <div
                    key={i}
                    className={`rounded-lg border px-3 py-2 text-xs transition-colors ${
                      highlight === i + 1
                        ? "border-emerald-400 bg-emerald-50 dark:border-emerald-500/50 dark:bg-emerald-500/10"
                        : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/40"
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                        {i + 1}
                      </span>
                      <span className="text-slate-400">{String(s.source || s.label || "Source").replace(/^qa_/, "").replace(/_/g, " ")}</span>
                    </div>
                    <p className="whitespace-pre-line text-slate-600 dark:text-slate-300">{s.content}</p>
                    {sourceLink(s.source_url || s.url) && (
                      <a className="mt-1 inline-block underline" target="_blank" rel="noopener noreferrer"
                         href={sourceLink(s.source_url || s.url)}>Open original source ↗</a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
