import { createContext, useContext, useEffect, useRef, useState } from "react";
import { runPanel, sendMessage } from "../services/api";
import { addToChat, GROUP, historyFor } from "../utils/personaChat";
import { readGroupResult } from "../utils/groupChat";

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

async function getReply({ persona, participants }, question, history) {
  if (persona === GROUP) {
    const result = readGroupResult(await runPanel(participants, question, history));
    if (result.turns.some((turn) => !participants.includes(turn.persona)))
      throw new Error("The speakers did not match your group.");
    if (!result.turns.length) throw new Error("Fewer than two investors could respond. Check the group and try again.");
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
  const [pending, setPending] = useState(new Set());

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(chats));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [chats]);

  function send(active, target, question, { retry = false } = {}) {
    const id = active?.id ?? (crypto.randomUUID?.() || Date.now().toString(36));
    if (inFlight.current.has(id)) return;
    inFlight.current.add(id);
    setPending(new Set(inFlight.current));
    const chat = active || { id, ...target, title: question.slice(0, 60), messages: [], createdAt: Date.now() };
    const history = historyFor(retry ? { ...chat, messages: chat.messages.slice(0, -2) } : active, target.persona);
    const user = { role: "user", content: question };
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
    getReply(target, question, history).then(append).catch((e) => {
      append({ role: "assistant", content: e.message, error: true });
    }).finally(() => {
      inFlight.current.delete(id);
      setPending(new Set(inFlight.current));
    });
    return id;
  }

  const remove = (id) => setChats((prev) => prev.filter((c) => c.id !== id));
  return <ChatContext.Provider value={{ chats, send, remove, pending, saveError }}>{children}</ChatContext.Provider>;
}

export const useChats = () => useContext(ChatContext);
