import { createContext, useContext, useEffect, useRef, useState } from "react";
import { streamPanel, sendMessage } from "../services/api";
import { addToChat, GROUP, historyFor } from "../utils/personaChat";
import { previousDiscussion, readGroupResult } from "../utils/groupChat";

// Keep the old storage key so pre-existing Lynch conversations remain readable.
const KEY = "lynch-conversations";
const ChatContext = createContext(null);

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(saved) ? saved.filter((c) => c && typeof c.id === "string"
      && typeof c.title === "string" && Array.isArray(c.messages)) : [];
  } catch {
    return [];
  }
}

async function getReply({ persona, participants }, question, history, previous, onEvent) {
  if (persona === GROUP) {
    const result = readGroupResult(await streamPanel(participants, question, history, previous, onEvent));
    if (result.turns.some((turn) => !participants.includes(turn.persona) || (turn.reply_to && !participants.includes(turn.reply_to))))
      throw new Error("The speakers did not match your group.");
    if (!result.turns.length && !result.continued) throw new Error("Fewer than two investors could respond. Check the group and try again.");
    return { role: "assistant", result };
  }
  const r = await sendMessage(question, history, persona);
  if (!r?.answer || (r.persona && r.persona !== persona)) throw new Error("Unexpected response for this chat.");
  return { role: "assistant", content: r.answer, sources: r.sources, generator: r.generator,
    stock_data: r.stock_data, citation_offset: r.citation_offset };
}

// This provider stays mounted across routes so a long discussion can finish
// in the background without adding its answers to a different conversation.
export function ChatProvider({ children }) {
  const [chats, setChats] = useState(loadChats);
  const [saveError, setSaveError] = useState(false);
  const inFlight = useRef(new Set());
  const [pending, setPending] = useState(new Map());

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(chats));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [chats]);

  function send(active, target, question, { retry = false, resume = false } = {}) {
    const id = active?.id ?? (crypto.randomUUID?.() || Date.now().toString(36));
    if (inFlight.current.has(id)) return;
    inFlight.current.add(id);

    const chat = active || { id, ...target, title: question.slice(0, 60), messages: [], createdAt: Date.now() };
    const before = retry ? chat.messages.slice(0, -2) : chat.messages;
    const history = historyFor({ ...chat, messages: before }, target.persona);
    const continuing = retry ? chat.messages.at(-2)?.resume : resume;
    const previous = continuing ? previousDiscussion(before) : undefined;
    const user = { role: "user", content: question, ...(previous && { resume: true }) };
    let live = { question, topic: previous?.topic || question, turns: [], unavailable: [], continued: !!previous, retry };
    const update = (event) => {
      if (event.type === "turn") live = { ...live, turns: [...live.turns, event.turn] };
      if (event.type === "progress") live = { ...live, progress: event };
      const snapshot = live;
      setPending((prev) => new Map(prev).set(id, snapshot));
    };
    update({});
    if (!retry) setChats((prev) => [{ ...chat, messages: [...chat.messages, user] }, ...prev.filter((c) => c.id !== id)]);
    // Keep the previous answer visible until its replacement succeeds.
    const append = (reply) => setChats((prev) => {
      if (!retry) return addToChat(prev, id, target.persona, reply);
      return prev.map((c) => {
        if (c.id !== id) return c;
        const last = reply.error ? { ...c.messages.at(-1), retryError: reply.content } : reply;
        return { ...c, messages: [...c.messages.slice(0, -1), last] };
      });
    });
    getReply(target, question, history, previous, update).then(append).catch((e) => {
      if (!retry && live.turns.length) {
        append({ role: "assistant", result: { ...live, stop_reason: "interrupted" }, retryError: e.message });
      } else append({ role: "assistant", content: e.message, error: true });
    }).finally(() => {
      inFlight.current.delete(id);
      setPending((prev) => { const next = new Map(prev); next.delete(id); return next; });
    });
    return id;
  }

  const remove = (id) => setChats((prev) => prev.filter((c) => c.id !== id));
  return <ChatContext.Provider value={{ chats, send, remove, pending, saveError }}>{children}</ChatContext.Provider>;
}

export const useChats = () => useContext(ChatContext);
