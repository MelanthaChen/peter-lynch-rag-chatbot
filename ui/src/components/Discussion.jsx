import { ChevronDown } from "lucide-react";
import { threadItems } from "../utils/groupChat";
import { PERSONA_NAMES } from "../utils/experts";
import ChatMessage from "./ChatMessage";

function SpeakerMessages({ turns }) {
  return turns.map((turn) => (
    <ChatMessage
      key={turn.key}
      speaker={turn}
      message={{ role: "assistant", content: turn.answer, sources: turn.sources, generator: turn.generator }}
    />
  ));
}

export default function Discussion({ result }) {
  const messages = threadItems(result).filter((item) => item.kind === "turn");
  const openings = messages.filter((turn) => turn.round === 1);
  const replies = messages.filter((turn) => turn.round === 2);
  const speakers = new Set(replies.map((turn) => turn.persona));
  const missingReplies = openings.filter((turn) => !speakers.has(turn.persona));
  const hasDiscussion = replies.some((turn) => !turn.abstained);
  return (
    <div className="space-y-5">
      {result.unavailable.length > 0 && (
        <p className="text-sm text-amber-700 dark:text-amber-400" role="status">
          Couldn’t join this discussion — {result.unavailable.map((id) => PERSONA_NAMES[id] || id).join(", ")}
        </p>
      )}
      {replies.length > 0 && (
        <section className="space-y-5" aria-label="Expert discussion">
          <h3 className="flex items-center gap-3 text-xs font-semibold tracking-wide text-emerald-800 dark:text-emerald-300">
            Expert discussion<span className="h-px flex-1 bg-emerald-900/15 dark:bg-emerald-100/15" />
          </h3>
          <SpeakerMessages turns={replies} />
        </section>
      )}
      {missingReplies.length > 0 && <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
        No second-round reply from {missingReplies.map((t) => t.name).join(", ")}.
      </p>}
      {openings.length > 0 && (
        <details open={!hasDiscussion} className="group rounded-xl border border-slate-200 dark:border-slate-800">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-slate-700 [&::-webkit-details-marker]:hidden dark:text-slate-300">
            Opening views <ChevronDown size={16} className="shrink-0 text-slate-500 group-open:rotate-180" />
          </summary>
          <div className="space-y-5 border-t border-slate-200 p-4 dark:border-slate-800">
            <SpeakerMessages turns={openings} />
          </div>
        </details>
      )}
    </div>
  );
}
