import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Send, Trash2, MessageSquare, PanelLeftClose, PanelLeft } from "lucide-react";
import Navbar from "../components/Navbar";
import Logo from "../components/Logo";
import ChatMessage from "../components/ChatMessage";
import { sendMessage } from "../services/api";

const CONV_KEY = "lynch-conversations";
const ACTIVE_KEY = "lynch-active-chat";

const SAMPLES = [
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

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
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
  const [loading, setLoading] = useState(false);
  const [sidebar, setSidebar] = useState(true);
  const bottomRef = useRef(null);
  const [params, setParams] = useSearchParams();

  const active = conversations.find((c) => c.id === activeId);
  const messages = active?.messages || [];

  useEffect(() => {
    localStorage.setItem(CONV_KEY, JSON.stringify(conversations));
  }, [conversations]);
  useEffect(() => {
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(activeId));
  }, [activeId]);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading]);

  // /chat?q=... (from the dashboard's "Ask Lynch" buttons) starts a fresh chat with that question.
  // The ref stops React StrictMode (dev only) from sending it twice.
  const handledQuery = useRef(false);
  useEffect(() => {
    const q = params.get("q");
    if (q && !handledQuery.current) {
      handledQuery.current = true;
      setParams({}, { replace: true });
      send(q, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function appendTo(id, msg, title) {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: title ?? c.title, messages: [...c.messages, msg] } : c))
    );
  }

  async function send(text, forceNew = false) {
    const question = text.trim();
    if (!question || loading) return;
    let id = forceNew ? null : activeId;
    const history = forceNew ? [] : messages.map(({ role, content }) => ({ role, content }));
    if (!id || !conversations.some((c) => c.id === id)) {
      id = newId();
      setConversations((prev) => [{ id, title: question.slice(0, 48), messages: [], createdAt: Date.now() }, ...prev]);
      setActiveId(id);
    }
    appendTo(id, { role: "user", content: question });
    setInput("");
    setLoading(true);
    try {
      const r = await sendMessage(question, history);
      appendTo(id, {
        role: "assistant",
        content: r.answer,
        sources: r.sources,
        stock_data: r.stock_data,
        citation_offset: r.citation_offset,
      });
    } catch (e) {
      const hint =
        e.status === 503
          ? `${e.message}\nAdd the API key to the .env file in the project root and restart the server.`
          : `Sorry, something went wrong (${e.message}). Make sure the backend is running: uvicorn server:app --port 8000`;
      appendTo(id, { role: "assistant", content: hint, error: true });
    } finally {
      setLoading(false);
    }
  }

  function remove(id) {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (id === activeId) setActiveId(null);
  }

  return (
    <div className="fixed inset-0 flex bg-slate-50 dark:bg-[#0b1410]">
      {/* Sidebar */}
      {sidebar && (
        <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Conversations</span>
            <button onClick={() => setSidebar(false)} className="text-slate-400 hover:text-slate-600" aria-label="Hide sidebar">
              <PanelLeftClose size={18} />
            </button>
          </div>
          <div className="p-3">
            <button
              onClick={() => setActiveId(null)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <Plus size={16} /> New chat
            </button>
          </div>
          <div className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
            {conversations.map((c) => (
              <div
                key={c.id}
                onClick={() => setActiveId(c.id)}
                className={`group flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                  c.id === activeId
                    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/60"
                }`}
              >
                <MessageSquare size={14} className="shrink-0" />
                <span className="flex-1 truncate">{c.title}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(c.id);
                  }}
                  className="hidden text-slate-400 hover:text-rose-500 group-hover:block"
                  aria-label="Delete conversation"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            {conversations.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">No conversations yet.</p>}
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative">
          {!sidebar && (
            <button
              onClick={() => setSidebar(true)}
              className="absolute left-2 top-5 z-50 text-slate-400 hover:text-slate-600"
              aria-label="Show sidebar"
            >
              <PanelLeft size={18} />
            </button>
          )}
          <Navbar compact className={sidebar ? "" : "pl-10"} />
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-3xl pt-6 animate-fade-in">
              <div className="mb-8 flex flex-col items-center text-center">
                <Logo size={56} />
                <h1 className="mt-4 text-2xl font-semibold text-slate-900 dark:text-slate-100">Ask Peter Lynch</h1>
                <p className="mt-1 max-w-lg text-sm text-slate-500 dark:text-slate-400">
                  Answers are grounded in the team's Lynch Q&A dataset, with numbered sources. Mention a Dow ticker
                  (or any ticker with a $, like $TSLA) to bring in live financial ratios.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {SAMPLES.map(({ group, items }) => (
                  <div key={group}>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{group}</p>
                    <div className="space-y-2">
                      {items.map((q) => (
                        <button
                          key={q}
                          onClick={() => send(q)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-sm text-slate-600 transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-emerald-500/40"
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
                <ChatMessage key={i} message={m} />
              ))}
              {loading && (
                <div className="flex items-center gap-3">
                  <div className="animate-pulse">
                    <Logo size={32} />
                  </div>
                  <div className="flex gap-1 rounded-2xl rounded-tl-sm bg-white px-4 py-3 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                    {[0, 150, 300].map((d) => (
                      <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-emerald-500" style={{ animationDelay: `${d}ms` }} />
                    ))}
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 bg-white/80 px-6 py-4 backdrop-blur dark:border-slate-800 dark:bg-[#0b1410]/80">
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
              placeholder="Ask about Lynch's strategy, a ratio, or a stock like AAPL…"
              className="max-h-40 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              disabled={loading || !input.trim()}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
              aria-label="Send"
            >
              <Send size={18} />
            </button>
          </form>
          <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-slate-400">
            Educational tool, not investment advice. Answers are generated from retrieved Lynch Q&A.
          </p>
        </div>
      </div>
    </div>
  );
}
