import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Users, Send, AlertCircle } from "lucide-react";
import Avatar from "../components/Avatar";
import ChatMessage from "../components/ChatMessage";
import { fetchPersonas, runPanel } from "../services/api";
import { LYNCH, readRoster } from "../utils/personaChat";
import {
  PANEL_MAX, PANEL_MIN, togglePersona, selectionError, parsePersonasParam,
  defaultSelection, readPanelResult, groupTurns, ROUND_TITLES,
} from "../utils/panelChat";

const SAMPLES = [
  "What makes a stock worth buying?",
  "Is a high P/E ratio by itself a reason to avoid a stock?",
  "How should an investor react when the market drops 20 percent?",
];

function PanelTurn({ turn }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <Avatar id={turn.persona} name={turn.name} size={24} />
        <span className="text-sm font-semibold text-neutral-100">{turn.name}</span>
        {turn.generator && (
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-neutral-400">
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
  const [params] = useSearchParams();
  // Experts-directory handoff (/panel?personas=buffett,graham), read once.
  const handoff = useRef(params.get("personas"));

  useEffect(() => {
    const ctl = new AbortController();
    fetchPersonas(ctl.signal).then(readRoster).then((rows) => {
      if (ctl.signal.aborted) return;
      setRoster(rows);
      setSelected(parsePersonasParam(handoff.current, rows) ?? defaultSelection(rows));
    }).catch(() => {
      if (!ctl.signal.aborted) setRosterError(true);
    });
    return () => ctl.abort();
  }, []);

  const problem = selectionError(selected, roster);
  const solo = !problem && selected.length === 1;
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
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-2 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white">
          <Users size={20} />
        </span>
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-white">Investor Panel</h1>
          <p className="mt-1 text-sm text-neutral-400">
            Pick {PANEL_MIN}–{PANEL_MAX} investors, ask one question. Each answers from their own
            writings first, then they respond to each other. A single panelist runs solo and
            takes a second look at their own answer.
          </p>
        </div>
      </div>

      <fieldset className="mt-6">
        <legend className="text-sm font-semibold text-neutral-200">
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
                    ? "border-white/60 bg-white/10 font-medium text-white"
                    : "border-white/10 bg-[#141416] text-neutral-300 hover:border-white/25"
                } ${!row.available ? "cursor-not-allowed opacity-50" : ""}`}
              >
                <Avatar id={row.id} name={row.name} size={28} />
                <span className="min-w-0">
                  <span className="block truncate">{row.name}</span>
                  {!row.available && <span className="block text-[11px] text-neutral-500">index not installed</span>}
                </span>
              </button>
            );
          })}
        </div>
        {rosterError && (
          <p role="status" className="mt-2 text-sm text-rose-300">
            Investor directory unavailable. Availability cannot be verified right now.
          </p>
        )}
        {problem && !rosterError && <p className="mt-2 text-xs text-neutral-500">{problem}</p>}
        {solo && !rosterError && (
          <p className="mt-2 text-xs text-neutral-500">
            One panelist selected — this runs as a solo panel: an independent answer, then a second look.
          </p>
        )}
      </fieldset>

      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <label htmlFor="panel-question" className="text-sm font-semibold text-neutral-200">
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
            className="max-h-40 flex-1 resize-none rounded-xl border border-white/10 bg-[#141416] px-4 py-3 text-sm text-neutral-100 outline-none placeholder:text-neutral-500 focus:border-white/40"
          />
          <button
            disabled={running || !question.trim() || !!problem}
            className="flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-200 disabled:opacity-40"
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
              className="rounded-full border border-white/10 bg-[#141416] px-3 py-1 text-xs text-neutral-400 transition-colors hover:border-white/30 hover:text-white"
            >
              {s}
            </button>
          ))}
        </div>
      </form>

      {running && (
        <div className="mt-8 flex items-center gap-3 text-sm text-neutral-400">
          <span className="flex gap-1">
            {[0, 150, 300].map((d) => (
              <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-white" style={{ animationDelay: `${d}ms` }} />
            ))}
          </span>
          Asking the panel — round 1, then the discussion round. With local models this can take a few minutes.
        </div>
      )}

      {error && (
        <div className="mt-8 flex items-start gap-2 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}

      {result && (
        <div className="mt-8 space-y-8">
          <ChatMessage message={{ role: "user", content: asked }} />
          {result.unavailable.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              Not on this panel: {result.unavailable.map(nameOf).join(", ")} — their private
              indexes are not installed on this machine, so they never answer in another voice.
            </p>
          )}
          {groupTurns(result.turns).map(({ round, turns }) => (
            <section key={round}>
              <h2 className="mb-4 border-b border-white/10 pb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">
                {ROUND_TITLES[round] || `Round ${round}`}
              </h2>
              <div className="space-y-6">
                {turns.map((t) => (
                  <PanelTurn key={`${round}:${t.persona}`} turn={t} />
                ))}
              </div>
            </section>
          ))}
          <p className="text-center text-[11px] text-neutral-500">
            Educational simulation. Answers are reconstructed from each investor's indexed
            writings, not the investors speaking, and are not investment advice.
          </p>
        </div>
      )}
    </div>
  );
}
