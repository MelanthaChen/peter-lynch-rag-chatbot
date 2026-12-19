import { threadItems } from "../utils/groupChat";
import { PERSONA_NAMES } from "../utils/experts";
import ChatMessage from "./ChatMessage";

export default function Discussion({ result }) {
  const replies = new Set(result.turns.filter((t) => t.round === 2).map((t) => t.persona));
  const missingReplies = result.turns.filter((t) => t.round === 1 && !replies.has(t.persona));
  return (
    <div className="space-y-5">
      {result.unavailable.length > 0 && (
        <p className="text-sm text-amber-700 dark:text-amber-400" role="status">
          Couldn’t join this discussion — {result.unavailable.map((id) => PERSONA_NAMES[id] || id).join(", ")}
        </p>
      )}
      {threadItems(result).map((item) => item.kind === "round" ? (
        <h3 key={item.key} className="flex items-center gap-3 text-xs font-semibold tracking-wide text-emerald-800 dark:text-emerald-300">
          {item.title}<span className="h-px flex-1 bg-emerald-900/15 dark:bg-emerald-100/15" />
        </h3>
      ) : (
        <ChatMessage key={item.key} speaker={item} message={{ role: "assistant", content: item.answer, sources: item.sources, generator: item.generator }} />
      ))}
      {missingReplies.length > 0 && <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
        No second-round reply from {missingReplies.map((t) => t.name).join(", ")}.
      </p>}
    </div>
  );
}
