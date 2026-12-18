import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Users, Send, AlertCircle, Check } from "lucide-react";
import Avatar from "../components/Avatar";
import ChatMessage from "../components/ChatMessage";
import { fetchPersonas, runPanel } from "../services/api";
import { LYNCH, readRoster } from "../utils/personaChat";
import {
  GROUP_MAX, GROUP_MIN, togglePersona, selectionError, parsePersonasParam,
  defaultSelection, orderedSelection, readGroupResult, threadItems,
} from "../utils/groupChat";

const SAMPLES = [
  "What makes a stock worth buying?",
  "Is a high P/E ratio by itself a reason to avoid a stock?",
  "How should an investor react when the market drops 20 percent?",
];

let exchangeSeq = 0;
const nextExchangeId = () => ++exchangeSeq;

// One persona turn in the thread: avatar + name header, then either the
// answer bubble (with its sources) or — when the persona abstained — a
// muted note carrying the backend's abstention sentence.
function GroupTurn({ item }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <Avatar id={item.persona} name={item.name} size={24} />
        <span className={`text-sm font-semibold ${item.muted ? "text-neutral-400" : "text-neutral-100"}`}>
          {item.name}
        </span>
        {item.generator && !item.abstained && (
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-neutral-400">
            {item.generator}
          </span>
        )}
      </div>
      {item.abstained ? (
        <p className="ml-8 text-sm italic leading-relaxed text-neutral-500">
          {item.answer} <span className="not-italic">(no grounded answer)</span>
        </p>
      ) : (
        <ChatMessage message={{ role: "assistant", content: item.answer, sources: item.sources }} />
      )}
    </div>
  );
}

export default function GroupChatPage() {
  const [roster, setRoster] = useState([LYNCH]);
  const [rosterError, setRosterError] = useState(false);
  const [selected, setSelected] = useState([]);
  const [question, setQuestion] = useState("");
  const [running, setRunning] = useState(false);
  const [exchanges, setExchanges] = useState([]);
  const [params] = useSearchParams();
  // Experts-directory handoff (/group-chat?personas=buffett,graham), read once.
  const handoff = useRef(params.get("personas"));
  const bottomRef = useRef(null);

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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [exchanges.length, running]);

  const problem = selectionError(selected, roster);
  const solo = !problem && selected.length === 1;
  const nameOf = (id) => roster.find((r) => r.id === id)?.name || id;
  // Send in roster order so the transcript order is stable.
  const participants = orderedSelection(selected, roster);

  async function start() {
    const q = question.trim();
    if (!q || problem || running) return;
    const id = nextExchangeId();
    setRunning(true);
    setQuestion("");
    try {
      const payload = readGroupResult(await runPanel(participants, q));
      setExchanges((prev) => [...prev, { id, question: q, result: payload, error: "" }]);
    } catch (e) {
      // Surface the backend's own message inline in the thread (e.g. a 422
      // while the participant minimum is being relaxed) instead of failing.
      const message = e.status === 422 ? e.message : `The group chat could not be run: ${e.message}`;
      setExchanges((prev) => [...prev, { id, question: q, result: null, error: message }]);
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
          <h1 className="font-display text-3xl font-semibold tracking-tight text-white">Group Chat</h1>
          <p className="mt-1 text-sm text-neutral-400">
            Pick {GROUP_MIN}–{GROUP_MAX} investors, ask one question. Each answers from their own
            writings first, then they respond to each other — a real discussion in one thread.
            A single pick runs solo and takes a second look at its own answer.
          </p>
        </div>
      </div>

      <fieldset className="mt-6">
        <legend className="text-sm font-semibold text-neutral-200">
          Who's in the group ({selected.length} selected)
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
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{row.name}</span>
                  {!row.available && <span className="block text-[11px] text-neutral-500">index not installed</span>}
                </span>
                <span
                  aria-hidden
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    on ? "border-white bg-white text-neutral-900" : "border-white/25 text-transparent"
                  }`}
                >
                  <Check size={13} strokeWidth={3} />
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
            One investor selected — this runs solo: an independent answer, then a second look.
          </p>
        )}
      </fieldset>

      {participants.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
            In this group
          </span>
          {participants.map((id) => (
            <span
              key={id}
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-[#141416] py-1 pl-1 pr-3"
            >
              <Avatar id={id} name={nameOf(id)} size={22} />
              <span className="text-xs font-medium text-neutral-200">{nameOf(id)}</span>
            </span>
          ))}
        </div>
      )}

      {/* The threaded discussion: every exchange stays in one conversation. */}
      {exchanges.length > 0 && (
        <div className="mt-10 space-y-10">
          {exchanges.map((ex) => (
            <div key={ex.id} className="space-y-6">
              <ChatMessage message={{ role: "user", content: ex.question }} />
              {ex.error && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" /> {ex.error}
                </div>
              )}
              {ex.result && ex.result.unavailable.length > 0 && (
                <p className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  Not in this group chat: {ex.result.unavailable.map(nameOf).join(", ")} — their
                  private indexes are not installed on this machine, so they never answer in
                  another voice.
                </p>
              )}
              {ex.result && threadItems(ex.result).map((item) =>
                item.kind === "round" ? (
                  <h2
                    key={item.key}
                    className="border-b border-white/10 pb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400"
                  >
                    {item.title}
                  </h2>
                ) : (
                  <GroupTurn key={item.key} item={item} />
                )
              )}
            </div>
          ))}
        </div>
      )}

      {running && (
        <div className="mt-8 flex items-center gap-3 text-sm text-neutral-400">
          <span className="flex gap-1">
            {[0, 150, 300].map((d) => (
              <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-white" style={{ animationDelay: `${d}ms` }} />
            ))}
          </span>
          Asking the group — first answers, then the discussion round. With local models this can take a few minutes.
        </div>
      )}

      <form
        className="mt-8"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <label htmlFor="group-question" className="text-sm font-semibold text-neutral-200">
          Ask the group
        </label>
        <div className="mt-2 flex items-end gap-2">
          <textarea
            id="group-question"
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
            <Send size={16} /> Ask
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

      <div ref={bottomRef} />
      <p className="mt-8 text-center text-[11px] text-neutral-500">
        Educational simulation. Answers are reconstructed from each investor's indexed
        writings, not the investors speaking, and are not investment advice.
      </p>
    </div>
  );
}
