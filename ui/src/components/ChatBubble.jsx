import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, X, Send, Maximize2, RotateCcw } from "lucide-react";
import Logo from "./Logo";
import ChatMessage from "./ChatMessage";
import { sendMessage } from "../services/api";

// Floating "Ask Lynch" bubble shown on every page except the full chat page.
const KEY = "lynch-bubble-chat";
const QUICK = [
  "What is a ten-bagger?",
  "How should I read the PEG ratio?",
  "What would Peter Lynch think of KO?",
];

export default function ChatBubble() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(messages));
  }, [messages]);
  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading, open]);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function send(text) {
    const q = text.trim();
    if (!q || loading) return;
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: q }]);
    setInput("");
    setLoading(true);
    try {
      const r = await sendMessage(q, history);
      setMessages((m) => [
        ...m,
        { role: "assistant", content: r.answer, sources: r.sources, stock_data: r.stock_data, citation_offset: r.citation_offset },
      ]);
    } catch (e) {
      const msg =
        e.status === 503
          ? `${e.message}\nAdd the API key to the .env file and restart the server.`
          : `Sorry, something went wrong (${e.message}).`;
      setMessages((m) => [...m, { role: "assistant", content: msg, error: true }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
      {open && (
        <div className="flex h-[min(600px,calc(100vh-7rem))] w-[min(400px,calc(100vw-3rem))] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl animate-fade-in dark:border-slate-700 dark:bg-[#0f1a15]">
          {/* Header */}
          <div className="flex items-center gap-3 bg-gradient-to-r from-emerald-600 to-emerald-700 px-4 py-3 text-white">
            <Logo size={34} />
            <div className="flex-1 leading-tight">
              <div className="text-sm font-semibold">Ask Lynch</div>
              <div className="text-[11px] text-emerald-100">Answers from the Lynch Q&A dataset</div>
            </div>
            {messages.length > 0 && (
              <button onClick={() => setMessages([])} title="Clear chat" className="rounded-md p-1.5 hover:bg-white/15">
                <RotateCcw size={15} />
              </button>
            )}
            <Link to="/chat" title="Open full chat" className="rounded-md p-1.5 hover:bg-white/15">
              <Maximize2 size={15} />
            </Link>
            <button onClick={() => setOpen(false)} title="Close" className="rounded-md p-1.5 hover:bg-white/15">
              <X size={17} />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.length === 0 && (
              <div className="pt-4 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Hi! Ask me about Lynch's strategy, a financial ratio, or a stock like <b>AAPL</b>.
                </p>
                <div className="mt-4 space-y-2">
                  {QUICK.map((q) => (
                    <button
                      key={q}
                      onClick={() => send(q)}
                      className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-600 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <ChatMessage key={i} message={m} compact />
            ))}
            {loading && (
              <div className="flex gap-1 pl-11">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-emerald-500" style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your question…"
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              disabled={loading || !input.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
              aria-label="Send"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      {/* Bubble */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close chat" : "Ask Lynch"}
        className="group flex h-14 items-center gap-2 rounded-full bg-emerald-600 pl-4 pr-5 text-white shadow-lg shadow-emerald-900/30 transition-all hover:scale-105 hover:bg-emerald-700"
      >
        {open ? <X size={22} /> : <MessageCircle size={22} />}
        <span className="text-sm font-semibold">{open ? "Close" : "Ask Lynch"}</span>
        {!open && <span className="absolute right-1 top-1 h-3 w-3 rounded-full bg-amber-400 ring-2 ring-white dark:ring-[#0b1410]" />}
      </button>
    </div>
  );
}
