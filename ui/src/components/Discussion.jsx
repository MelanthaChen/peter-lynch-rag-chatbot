import {
  ArrowRight, ArrowRightLeft, BookOpen, Check, ChevronDown, CircleHelp, MessagesSquare,
  MessageSquarePlus, RefreshCcw, Scale,
} from "lucide-react";
import { discussionView, groupTurns, ROUND_TITLES } from "../utils/groupChat";
import { PERSONA_NAMES } from "../utils/experts";
import ChatMessage from "./ChatMessage";

const SECTIONS = [
  ["consensus", "Common ground", Check],
  ["disagreements", "Key disagreements", ArrowRightLeft],
  ["revisions", "Revised perspectives", RefreshCcw],
  ["unresolved", "Open questions", CircleHelp],
  ["research", "What to research next", BookOpen],
];
const REASONS = {
  consensus: "The speakers reached common ground.",
  explained: "The remaining differences have been explained.",
  repetition: "No new points emerged.",
  insufficient: "The available evidence didn’t support a further exchange.",
  complete: "The discussion has concluded.",
  limit: "The five-round limit was reached.",
  interrupted: "This discussion was interrupted.",
};

function SpeakerMessages({ turns }) {
  return turns.map((turn) => (
    <ChatMessage key={turn.key} speaker={turn}
      message={{ role: "assistant", content: turn.answer, sources: turn.sources, generator: turn.generator }} />
  ));
}

function RoundtableSummary({ result, onContinue, onFollowUp }) {
  const summary = result.summary || {};
  const highlights = summary.highlights || [];
  return (
    <section aria-label="Roundtable summary" className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-4 sm:p-5 dark:border-emerald-900 dark:bg-emerald-950/25">
      <h3 className="flex items-center gap-2 text-base font-semibold text-emerald-900 dark:text-emerald-200">
        <Scale size={18} /> {highlights.length ? "Discussion highlights" : "Roundtable summary"}
      </h3>
      <dl className="mt-4 space-y-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
        {SECTIONS.map(([field, title, Icon]) => summary[field] && (
          <div key={field}>
            <dt className="flex items-center gap-2 font-semibold"><Icon size={15} className="text-emerald-700 dark:text-emerald-400" />{title}</dt>
            <dd className="mt-1 text-slate-600 dark:text-slate-300">{summary[field]}</dd>
          </div>
        ))}
        {highlights.map(({ name, text }) => <div key={name}>
          <dt className="font-semibold">{name}</dt><dd className="text-slate-600 dark:text-slate-300">{text}</dd>
        </div>)}
      </dl>
      {result.stop_reason && <p className="mt-4 border-t border-emerald-900/10 pt-3 text-xs text-slate-500 dark:border-emerald-200/10 dark:text-slate-400">
        {REASONS[result.stop_reason]}
      </p>}
      {onContinue && <div className="mt-4 flex flex-wrap gap-2 text-sm font-medium">
        <button onClick={onContinue} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-white hover:bg-emerald-800">
          Continue discussion <ArrowRight size={15} />
        </button>
        <button onClick={onFollowUp} className="inline-flex items-center gap-2 rounded-lg border border-emerald-800/20 px-3 py-2 hover:bg-emerald-100 dark:border-emerald-200/20 dark:hover:bg-emerald-900">
          <MessageSquarePlus size={15} /> Ask a follow-up
        </button>
      </div>}
    </section>
  );
}

export default function Discussion({ result, onRetry, retrying, retryError, streaming, onContinue, onFollowUp }) {
  const { openings, replies, silent } = discussionView(result);
  const hasDiscussion = replies.length > 0;
  const interrupted = result.stop_reason === "interrupted";
  return (
    <div className="space-y-5">
      {result.unavailable.length > 0 && (
        <p className="text-sm text-amber-700 dark:text-amber-400" role="status">
          Couldn’t join this discussion — {result.unavailable.map((id) => PERSONA_NAMES[id] || id).join(", ")}
        </p>
      )}
      {openings.length > 0 && (
        <details open={!streaming && !hasDiscussion} className="group rounded-xl border border-slate-200 dark:border-slate-800">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-medium text-slate-700 [&::-webkit-details-marker]:hidden dark:text-slate-300">
            <MessagesSquare size={16} /> Opening views
            <span className="ml-auto text-xs font-normal text-slate-500 dark:text-slate-400">{openings.length} {openings.length === 1 ? "expert" : "experts"}</span>
            <ChevronDown size={16} className="shrink-0 text-slate-500 group-open:rotate-180" />
          </summary>
          <div className="space-y-5 border-t border-slate-200 p-4 dark:border-slate-800"><SpeakerMessages turns={openings} /></div>
        </details>
      )}
      {hasDiscussion && <section className="space-y-6" aria-label="Expert discussion">
        {groupTurns(replies).map(({ round, turns }) => (
          <div key={round} className="space-y-5">
            <h3 className="flex items-center gap-3 text-xs font-semibold tracking-wide text-emerald-800 dark:text-emerald-300">
              {result.continued && round === 2 ? "Discussion continued" : ROUND_TITLES[round]}
              <span className="h-px flex-1 bg-emerald-900/15 dark:bg-emerald-100/15" />
            </h3>
            <SpeakerMessages turns={turns} />
          </div>
        ))}
      </section>}
      {!streaming && (!hasDiscussion || silent.length > 0 || interrupted || retryError) &&
        <div role="status" className="text-sm text-slate-600 dark:text-slate-400">
          {silent.length > 0 && `Insufficient evidence for ${silent.join(", ")}. `}
          {interrupted ? REASONS.interrupted : !hasDiscussion &&
            (result.continued ? REASONS[result.stop_reason] : "No supported exchange emerged. Try a more specific question.")}
          {result.continued && !hasDiscussion && onFollowUp && onContinue &&
            <button className="ml-2 font-semibold text-emerald-700 hover:underline dark:text-emerald-400" onClick={onFollowUp}>Ask a follow-up</button>}
          {onRetry && <button type="button" disabled={retrying} onClick={onRetry}
            className="ml-2 font-semibold text-emerald-700 hover:underline disabled:opacity-60 dark:text-emerald-400">
            {retrying ? "Retrying…" : "Retry discussion"}
          </button>}
          {retryError && !retrying && <p className="mt-2 text-rose-600 dark:text-rose-400">{retryError}</p>}
        </div>}
      {!streaming && hasDiscussion && !interrupted && result.summary &&
        <RoundtableSummary result={result} onContinue={onContinue} onFollowUp={onFollowUp} />}
    </div>
  );
}
