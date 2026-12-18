import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Send, Trash2, MessageSquare, PanelLeftClose, PanelLeft, ArrowLeft } from "lucide-react";
import Navbar from "../components/Navbar";
import Avatar from "../components/Avatar";
import ChatMessage from "../components/ChatMessage";
import { fetchPersonas, sendMessage } from "../services/api";
import { LYNCH, readRoster, ownerOf, visibleChats, historyFor, addToChat } from "../utils/personaChat";

const CONV_KEY = "lynch-conversations";
const ACTIVE_KEY = "lynch-active-chat";

const LYNCH_SAMPLES = [
  { group: "Lynch's philosophy", items: [
    "What does 'invest in what you know' really mean?",
    "What are Lynch's six stock categories?",
    "What is a ten-bagger?",
    "Why does Lynch dislike stop orders?",
  ]},
  { group: "Financial ratios", items: [
    "What is the PEG ratio and why did Lynch rely on it?",
    "How did Lynch judge whether a P/E ratio was attractive?",
    "Why did Lynch care so much about debt?",
    "What is the difference between trailing and forward P/E?",
  ]},
  { group: "Live stocks", items: [
    "What would Peter Lynch think of AAPL?",
    "Compare KO and PG the way Lynch would",
    "Is NVDA a fast grower or a stalwart?",
    "Would Lynch buy $COST at today's price?",
  ]},
];

const STARTERS = {
  buffett: "How do these letters describe intrinsic value?",
  munger: "Why does Munger recommend using multiple mental models?",
  graham: "How does Graham explain a margin of safety?",
  soros: "What is reflexivity, and how can it affect market prices?",
  wyckoff: "What does Wyckoff mean by tape reading?",
  livermore: "What does the account in Reminiscences mean by sitting tight?",
};
const newId = () => globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36) + Math.random().toString(36).slice(2));
const load = (k, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? fallback;
  } catch {
    return fallback;
  }
};

export default function ChatPage() {
  const [conversations, setConversations] = useState(() => load(CONV_KEY, []));
  const [activeId, setActiveId] = useState(() => load(ACTIVE_KEY, null));
  const [input, setInput] = useState("");
  const [roster, setRoster] = useState([LYNCH]);
  const [rosterError, setRosterError] = useState(false);
  const [draftPersona, setDraftPersona] = useState(LYNCH.id);
  const pending = useRef(new Set());
  const [pendingIds, setPendingIds] = useState(new Set());
  const draftId = useRef(null);
  const [sidebar, setSidebar] = useState(true);
  const bottomRef = useRef(null);
  const [params, setParams] = useSearchParams();

  const active = conversations.find((c) => c.id === activeId);
  const persona = active ? ownerOf(active) : draftPersona;
  const person = roster.find((row) => row.id === persona);
  const name = person?.name || persona;
  const messages = active?.messages || [];
  const loading = pendingIds.has(activeId);
  const canSend = person?.available === true;
  const chats = visibleChats(conversations, persona);
  const starter = typeof person?.starter_question === "string" ? person.starter_question : STARTERS[persona];
  const samples = persona === LYNCH.id ? LYNCH_SAMPLES
    : (starter ? [{ group: "Start with a source question", items: [starter] }] : []);

  function fresh(nextPersona) {
    setDraftPersona(nextPersona);
    draftId.current = null;
    setActiveId(null);
    setInput("");
  }

  useEffect(() => {
    const ctl = new AbortController();
    fetchPersonas(ctl.signal).then(readRoster).then((rows) => {
      if (!ctl.signal.aborted) setRoster(rows);
    }).catch(() => {
      if (!ctl.signal.aborted) setRosterError(true);
    });
    return () => ctl.abort();
  }, []);

  useEffect(() => {
    localStorage.setItem(CONV_KEY, JSON.stringify(conversations));
  }, [conversations]);
  useEffect(() => {
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(activeId));
  }, [activeId]);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading]);

  // Entry links: /chat?persona=<id> (Experts directory cards) starts a fresh
  // draft for that investor; /chat?chat=<id> (sidebar recent chats) reopens
  // that conversation. The ref stops React StrictMode (dev only) applying it
  // twice.
  const handledEntry = useRef(false);
  useEffect(() => {
    if (handledEntry.current) return;
    handledEntry.current = true;
    const chatId = params.get("chat");
    const p = params.get("persona");
    if (chatId) {
      setActiveId(chatId);
    } else if (p && /^[a-z][a-z0-9_-]*$/.test(p)) {
      fresh(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // /chat?q=... (from the dashboard's "Chat about" buttons) starts a fresh chat with that question.
  // The ref stops React StrictMode (dev only) from sending it twice.
  const handledQuery = useRef(false);
  useEffect(() => {
    const q = params.get("q");
    if (q && !handledQuery.current) {
      handledQuery.current = true;
      setParams({}, { replace: true });
      send(q, true, LYNCH.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(text, forceNew = false, target = persona) {
    const question = text.trim();
    if (!question || !roster.some((row) => row.id === target && row.available)) return;
    const prior = !forceNew && active && ownerOf(active) === target ? active : null;
    const id = prior?.id || (!forceNew && draftId.current) || newId();
    if (pending.current.has(id)) return;
    pending.current.add(id);
    setPendingIds(new Set(pending.current));
    if (!prior) {
      draftId.current = id;
      setConversations((prev) => [{ id, persona: target, title: question.slice(0, 48),
        messages: [], createdAt: Date.now() }, ...prev]);
      setDraftPersona(target);
      setActiveId(id);
    }
    const append = (msg) => setConversations((prev) => addToChat(prev, id, target, msg));
    const history = historyFor(prior, target);
    append({ role: "user", content: question });
    setInput("");
    try {
      const r = await sendMessage(question, history, target);
      if (r.persona && r.persona !== target) throw new Error("The response did not match the requested investor.");
      append({ role: "assistant", content: r.answer, sources: r.sources,
        stock_data: r.stock_data, citation_offset: r.citation_offset });
    } catch (e) {
      append({ role: "assistant", content: e.status === 503
        ? `This investor is currently unavailable: ${e.message}`
        : `The question could not be answered: ${e.message}`, error: true });
    } finally {
      pending.current.delete(id);
      setPendingIds(new Set(pending.current));
    }
  }

  function remove(id) {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (id === activeId) fresh(persona);
  }

  return (
    <div className="fixed inset-0 flex bg-[#0a0a0b] text-neutral-100">
      {/* Sidebar */}
      {sidebar && (
        <aside className="flex w-64 shrink-0 flex-col border-r border-white/10 bg-[#0e0e10]">
          <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
            <Link to="/" className="flex items-center gap-1.5 text-sm font-medium text-neutral-300 transition-colors hover:text-white">
              <ArrowLeft size={15} /> Experts
            </Link>
            <button onClick={() => setSidebar(false)} className="text-neutral-500 hover:text-neutral-200" aria-label="Hide sidebar">
              <PanelLeftClose size={18} />
            </button>
          </div>
          <div className="p-3">
            <button
              onClick={() => fresh(persona)}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-2 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-200"
            >
              <Plus size={16} /> New chat
            </button>
          </div>
          <p className="px-4 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
            Conversations
          </p>
          <div className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
            {chats.map((c) => (
              <div
                key={c.id}
                onClick={() => { setInput(""); draftId.current = null; setActiveId(c.id); }}
                className={`group flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                  c.id === activeId
                    ? "bg-white/10 text-white"
                    : "text-neutral-400 hover:bg-white/5"
                }`}
              >
                <MessageSquare size={14} className="shrink-0" />
                <span className="flex-1 truncate">{c.title}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(c.id);
                  }}
                  className="hidden text-neutral-500 hover:text-rose-400 group-hover:block"
                  aria-label="Delete conversation"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            {chats.length === 0 && <p className="px-3 py-2 text-xs text-neutral-600">No conversations yet.</p>}
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative">
          {!sidebar && (
            <button
              onClick={() => setSidebar(true)}
              className="absolute left-2 top-5 z-50 text-neutral-500 hover:text-neutral-200"
              aria-label="Show sidebar"
            >
              <PanelLeft size={18} />
            </button>
          )}
          <Navbar compact className={sidebar ? "" : "pl-10"} />
        </div>

        <div className="border-b border-white/10 bg-[#0e0e10] px-6 py-3 text-sm">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3">
            <label htmlFor="investor" className="font-semibold text-neutral-200">Investor perspective</label>
            <select id="investor" value={persona} onChange={(e) => fresh(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#141416] px-2 py-1.5 text-neutral-100">
              {!person && <option value={persona} disabled>{name} · unavailable</option>}
              {roster.map((row) => <option key={row.id} value={row.id} disabled={!row.available}>
                {row.name}{row.available ? "" : " · unavailable"}
              </option>)}
            </select>
            {rosterError && <span role="status" className="text-xs text-rose-300">Investor directory unavailable. Only Lynch chat can send questions.</span>}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-3xl pt-6 animate-fade-in">
              <div className="mb-8 flex flex-col items-center text-center">
                <Avatar id={persona} name={name} size={56} />
                <h1 className="font-display mt-4 text-3xl font-semibold text-white">Ask {name}</h1>
                <p className="mt-1 max-w-lg text-sm text-neutral-400">
                  {persona === LYNCH.id
                    ? "Answers draw on the Lynch Q&A collection. Mention a Dow ticker (or use $TSLA) for financial ratios."
                    : "Explore this investor’s ideas through the indexed sources. Open a citation to check the evidence."}
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {samples.map(({ group, items }) => (
                  <div key={group}>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">{group}</p>
                    <div className="space-y-2">
                      {items.map((q) => (
                        <button
                          key={q}
                          disabled={!canSend || loading}
                          onClick={() => send(q)}
                          className="w-full rounded-xl border border-white/10 bg-[#141416] px-3 py-2.5 text-left text-sm text-neutral-300 transition-colors hover:border-white/30 hover:bg-[#17171a] disabled:opacity-40"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((m, i) => (
                <ChatMessage key={`${activeId}:${i}`} message={m} />
              ))}
              {loading && (
                <div className="flex items-center gap-3">
                  <div className="animate-pulse">
                    <Avatar id={persona} name={name} size={32} />
                  </div>
                  <div className="flex gap-1 rounded-2xl rounded-tl-sm bg-[#17171a] px-4 py-3 ring-1 ring-white/10">
                    {[0, 150, 300].map((d) => (
                      <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-white" style={{ animationDelay: `${d}ms` }} />
                    ))}
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="border-t border-white/10 bg-[#0a0a0b]/80 px-6 py-4 backdrop-blur">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="mx-auto flex max-w-3xl items-end gap-2"
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              disabled={!canSend}
              aria-label="Question"
              placeholder={canSend ? `Ask about ${name}’s investing ideas…` : "This investor is unavailable."}
              className="max-h-40 flex-1 resize-none rounded-xl border border-white/10 bg-[#141416] px-4 py-3 text-sm text-neutral-100 outline-none placeholder:text-neutral-500 focus:border-white/40"
            />
            <button
              disabled={!canSend || loading || !input.trim()}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-neutral-900 transition-colors hover:bg-neutral-200 disabled:opacity-40"
              aria-label="Send"
            >
              <Send size={18} />
            </button>
          </form>
          <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-neutral-500">
            Educational simulation, not the investor speaking or giving investment advice.
          </p>
        </div>
      </div>
    </div>
  );
}
