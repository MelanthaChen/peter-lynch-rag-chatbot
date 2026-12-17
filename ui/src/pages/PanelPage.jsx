import { useEffect, useState } from "react";
import { Users, Send, AlertCircle } from "lucide-react";
import ChatMessage from "../components/ChatMessage";
import { fetchPersonas, runPanel } from "../services/api";
import { LYNCH, readRoster } from "../utils/personaChat";
import {
  PANEL_MAX, PANEL_MIN, togglePersona, selectionError,
  defaultSelection, readPanelResult, groupTurns, ROUND_TITLES,
} from "../utils/panelChat";

const AVATAR_STYLES = {
  lynch: "bg-emerald-600",
  buffett: "bg-amber-600",
  munger: "bg-sky-600",
  graham: "bg-violet-600",
  soros: "bg-rose-600",
  wyckoff: "bg-teal-600",
  livermore: "bg-orange-600",
};

const SAMPLES = [
  "What makes a stock worth buying?",
  "Is a high P/E ratio by itself a reason to avoid a stock?",
  "How should an investor react when the market drops 20 percent?",
];

function initials(name) {
  const parts = name.replace(/[^A-Za-z ]/g, "").split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function PanelTurn({ turn }) {
  const style = AVATAR_STYLES[turn.persona] || "bg-slate-500";
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white ${style}`}>
          {initials(turn.name)}
        </span>
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{turn.name}</span>
        {turn.generator && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            {turn.generator}
          </span>
        )}
      </div>
      <ChatMessage message={{ role: "assistant", content: turn.answer, sources: turn.sources }} />
    </div>
  );
}

export default function PanelPage() {
  const [roster, setRoster] = useState([LYNCH]);
  const [rosterError, setRosterError] = useState(false);
  const [selected, setSelected] = useState([]);
  const [question, setQuestion] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [asked, setAsked] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const ctl = new AbortController();
    fetchPersonas(ctl.signal).then(readRoster).then((rows) => {
      if (ctl.signal.aborted) return;
      setRoster(rows);
      setSelected(defaultSelection(rows));
    }).catch(() => {
      if (!ctl.signal.aborted) setRosterError(true);
    });
    return () => ctl.abort();
  }, []);

  const problem = selectionError(selected, roster);
  const nameOf = (id) => roster.find((r) => r.id === id)?.name || id;
  // Send in roster order so the transcript order is stable.
  const orderedSelection = roster.map((r) => r.id).filter((id) => selected.includes(id));

  async function start() {
    const q = question.trim();
    if (!q || problem || running) return;
    setRunning(true);
    setError("");
    setResult(null);
    setAsked(q);
    try {
      const payload = readPanelResult(await runPanel(orderedSelection, q));
      setResult(payload);
    } catch (e) {
      setError(e.status === 422 ? e.message : `The panel could not be run: ${e.message}`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-8">
      <div className="mb-2 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
          <Users size={20} />
        </span>
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Investor Panel</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Pick {PANEL_MIN}–{PANEL_MAX} investors, ask one question. Each answers from their own
            writings first, then they respond to each other.
          </p>
        </div>
      </div>

      <fieldset className="mt-6">
        <legend className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Panelists ({selected.length} selected)
        </legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {roster.map((row) => {
            const on = selected.includes(row.id);
            return (
              <button
                key={row.id}
                type="button"
                disabled={!row.available || running}
                onClick={() => setSelected((prev) => togglePersona(prev, row.id))}
                aria-pressed={on}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                  on
                    ? "border-emerald-500 bg-emerald-50 font-medium text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/10 dark:text-emerald-200"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300"
                } ${!row.available ? "cursor-not-allowed opacity-50" : ""}`}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${AVATAR_STYLES[row.id] || "bg-slate-500"}`}>
                  {initials(row.name)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{row.name}</span>
                  {!row.available && <span className="block text-[11px] text-slate-400">index not installed</span>}
                </span>
              </button>
            );
          })}
        </div>
        {rosterError && (
          <p role="status" className="mt-2 text-sm text-rose-600 dark:text-rose-400">
            Investor directory unavailable. Availability cannot be verified right now.
          </p>
        )}
        {problem && !rosterError && <p className="mt-2 text-xs text-slate-400">{problem}</p>}
      </fieldset>

      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <label htmlFor="panel-question" className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Question for the panel
        </label>
        <div className="mt-2 flex items-end gap-2">
          <textarea
            id="panel-question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                start();
              }
            }}
            rows={2}
            disabled={running}
            placeholder="What makes a stock worth buying?"
            className="max-h-40 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            disabled={running || !question.trim() || !!problem}
            className="flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
          >
            <Send size={16} /> Convene
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {SAMPLES.map((s) => (
            <button
              key={s}
              type="button"
              disabled={running}
              onClick={() => setQuestion(s)}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-500 hover:border-emerald-300 hover:text-emerald-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400"
            >
              {s}
            </button>
          ))}
        </div>
      </form>

      {running && (
        <div className="mt-8 flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
          <span className="flex gap-1">
            {[0, 150, 300].map((d) => (
              <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-emerald-500" style={{ animationDelay: `${d}ms` }} />
            ))}
          </span>
          Asking the panel — round 1, then the discussion round. With local models this can take a few minutes.
        </div>
      )}

      {error && (
        <div className="mt-8 flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}

      {result && (
        <div className="mt-8 space-y-8">
          <ChatMessage message={{ role: "user", content: asked }} />
          {result.unavailable.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              Not on this panel: {result.unavailable.map(nameOf).join(", ")} — their private
              indexes are not installed on this machine, so they never answer in another voice.
            </p>
          )}
          {groupTurns(result.turns).map(({ round, turns }) => (
            <section key={round}>
              <h2 className="mb-4 border-b border-slate-200 pb-2 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {ROUND_TITLES[round] || `Round ${round}`}
              </h2>
              <div className="space-y-6">
                {turns.map((t) => (
                  <PanelTurn key={`${round}:${t.persona}`} turn={t} />
                ))}
              </div>
            </section>
          ))}
          <p className="text-center text-[11px] text-slate-400">
            Educational simulation. Answers are reconstructed from each investor's indexed
            writings, not the investors speaking, and are not investment advice.
          </p>
        </div>
      )}
    </div>
  );
}
