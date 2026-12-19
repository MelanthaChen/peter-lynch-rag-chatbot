import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { ArrowRight, ArrowUp, Loader2, PanelLeft, Plus, Users } from "lucide-react";
import Navbar from "../components/Navbar";
import Logo from "../components/Logo";
import Avatar from "../components/Avatar";
import ChatMessage from "../components/ChatMessage";
import ChatSidebar from "../components/ChatSidebar";
import Discussion from "../components/Discussion";
import ExpertPicker from "../components/ExpertPicker";
import { useChats } from "../context/ChatContext";
import useExperts from "../hooks/useExperts";
import { DESCRIPTIONS, PERSONA_NAMES } from "../utils/experts";
import { GROUP, NEUTRAL, chatTarget } from "../utils/personaChat";
import { selectionError, continuePrompt } from "../utils/groupChat";

const STARTERS = {
  neutral: [
    "How do I read a company’s balance sheet?",
    "Why can a profitable business run out of cash?",
    "What can a P/E ratio tell me, and what does it miss?",
  ],
  group: [
    "What makes a stock worth buying?",
    "Discuss when to buy a stock and how to manage risk.",
    "Compare your approaches to a falling market. Where do you disagree?",
  ],
  lynch: ["What is the PEG ratio and why did Lynch use it?", "How do fast growers differ from stalwarts?"],
  buffett: ["What is intrinsic value and why does it matter?", "How do owner earnings differ from reported earnings?"],
  munger: ["What are mental models and why should an investor use them?", "What is the lollapalooza effect?"],
  graham: ["How should an analyst judge a company’s earning power?", "How does Graham distinguish speculation from investment?"],
  soros: ["What is reflexivity?", "How do boom-bust processes develop in financial markets?"],
  wyckoff: ["What do accumulation and distribution mean in Wyckoff’s method?", "What is the Composite Man?"],
  livermore: ["Why is sitting tight so important in speculation?", "How should a speculator handle losses?"],
};

function Welcome({ persona, members, onSample, disabled }) {
  const neutral = persona === NEUTRAL;
  const group = persona === GROUP;
  return (
    <section className="animate-fade-in mx-auto flex w-full max-w-xl flex-col items-center py-5 text-center sm:py-10">
      <div className="flex -space-x-3">
        {neutral ? <Logo size={54} /> : members.map(({ id, name }) => (
          <Avatar key={id} id={id} name={name} size={members.length > 4 ? 44 : 54} className="ring-3 ring-slate-50 dark:ring-[#0b1410]" />
        ))}
      </div>
      <h1 className="display-type mt-5 text-3xl leading-tight tracking-tight text-slate-900 sm:text-[40px] dark:text-slate-100">
        {neutral ? "What would you like to explore?" : group ? "Start a group discussion" : `Ask ${members[0]?.name || "an expert"}`}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
        {neutral ? "Ask about investing, company fundamentals or market trends."
          : group ? "Experts open independently, challenge each other and respond. A moderator sums up the discussion in up to five rounds."
          : DESCRIPTIONS[persona]}
      </p>
      {group && <p className="mt-2 text-sm font-medium text-emerald-800 dark:text-emerald-300">{members.map((m) => m.name).join(" · ")}</p>}
      <div className="mt-7 w-full max-w-[490px] space-y-2 text-left">
        {(STARTERS[persona] || []).map((q) => (
          <button key={q} disabled={disabled} onClick={() => onSample(q)}
            className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-600 transition-colors hover:border-emerald-400 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-emerald-600">
            {q}<ArrowRight size={16} className="shrink-0 text-slate-400 group-hover:text-emerald-600" />
          </button>
        ))}
      </div>
    </section>
  );
}

export default function ChatPage() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { chats, send, pending } = useChats();
  const directory = useExperts();
  const { roster, status } = directory;
  const active = chats.find((c) => c.id === params.get("chat"));
  const target = chatTarget(params, active);
  const { persona, participants } = target;
  const neutral = persona === NEUTRAL;
  const group = persona === GROUP;
  const live = pending.get(active?.id);
  const loading = !!live;
  const progress = live?.progress;
  const [followUp, setFollowUp] = useState(false);
  const messages = active?.messages || [];
  const ids = neutral ? [] : group ? participants : [persona];
  const members = roster.filter((r) => ids.includes(r.id));
  const validIds = members.filter((r) => r.available).map((r) => r.id);
  const groupPicker = params.get("mode") === "group";
  const [picker, setPicker] = useState(false);
  const [sidebar, setSidebar] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [input, setInput] = useState("");
  const textarea = useRef(null);
  const lastMessage = useRef(null);

  const title = neutral ? "General chat" : group ? `Group Chat (${members.length})`
    : members[0]?.name || PERSONA_NAMES[persona] || "Unknown investor";
  const problem = neutral ? null : status === "loading" ? "Checking availability…" :
    status === "error" ? "Couldn’t load the investor directory." :
    group ? selectionError(participants, roster) : !members[0]?.available ? "This investor is unavailable." : null;

  useEffect(() => {
    setInput((location.state?.draft ?? params.get("q") ?? "").slice(0, 4000));
    setPicker(false);
    setDrawer(false);
    setFollowUp(false);
  }, [location.key, location.state, params]);

  useLayoutEffect(() => {
    const el = textarea.current;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input]);

  useLayoutEffect(() => {
    // Put the start of a long discussion in view.
    lastMessage.current?.scrollIntoView({ block: "start" });
  }, [active?.id, messages.length]);

  function choose() {
    setDrawer(false);
    setPicker(true);
  }

  function start(ids) {
    const next = ids.length === 1 ? { persona: ids[0] } : { personas: ids.join(",") };
    setParams(next, { replace: groupPicker, state: { draft: input } });
  }

  function closePicker() {
    setPicker(false);
    if (groupPicker) setParams({}, { replace: true, state: { draft: input } });
  }

  function submit(text) {
    const question = text.trim();
    if (loading || problem || !question) return;
    const directed = /\b(challenge|rebut|respond to|continue|follow up)\b|质疑|反驳|回应|继续讨论/i.test(question);
    const id = send(active, target, question, { resume: group && (followUp || directed) });
    setFollowUp(false);
    if (!id) return;
    setInput("");
    if (!active) setParams({ chat: id }, { replace: true });
    textarea.current.focus();
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-slate-50 dark:bg-[#0b1410]">
      <Navbar />
      <div className="relative flex min-h-0 flex-1">
        {drawer && <button onClick={() => setDrawer(false)} aria-label="Dismiss sidebar" className="absolute inset-0 z-20 bg-slate-950/30 md:hidden" />}
        <ChatSidebar activeId={active?.id} onChat={(id) => setParams(id ? { chat: id } : {})} onChoose={choose}
          onClose={() => { if (drawer) setDrawer(false); else setSidebar(false); }}
          className={`${drawer ? "absolute inset-y-0 left-0 z-30 flex" : "hidden"} md:static ${sidebar ? "md:flex" : "md:hidden"}`} />
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-14 shrink-0 items-center gap-2 border-b border-slate-200/90 bg-white/80 px-3 sm:px-5 dark:border-slate-800 dark:bg-[#0d1916]">
            <button aria-label="Show sidebar" onClick={() => { setSidebar(true); setDrawer(!window.matchMedia("(min-width: 768px)").matches); }}
              className={`rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 ${sidebar ? "md:hidden" : ""}`}><PanelLeft size={19} /></button>
            <div className="flex min-w-0 items-center gap-2 px-2 py-1.5 text-sm font-semibold">
              {!neutral && (group ? <Users size={17} /> : members[0] && <Avatar id={persona} name={title} size={24} />)}
              <span className="truncate">{title}</span>
            </div>
            <div className={`ml-auto shrink-0 items-center gap-2 ${drawer ? "hidden" : "flex"} ${sidebar ? "md:hidden" : "md:flex"}`}>
              <button aria-label="New chat" onClick={() => setParams({})} className="rounded-lg p-1.5"><Plus size={18} /></button>
              <button onClick={choose} className="rounded-lg bg-emerald-700 px-2.5 py-2 text-xs font-semibold text-white">Ask Expert</button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
            {!messages.length ? (
              <div className="flex min-h-full items-center">
                <Welcome persona={persona} members={members} disabled={!!problem} onSample={submit} />
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-6 py-6">
                {messages.map((m, i) => (
                  <div key={`${active.id}:${i}`} ref={i === messages.length - 1 ? lastMessage : undefined} className="scroll-mt-5">
                    {m.result ? <Discussion result={m.result} retryError={m.retryError}
                      onContinue={i === messages.length - 1 && !problem && !loading ? () => {
                        setFollowUp(false);
                        send(active, target, continuePrompt(m.result), { resume: true });
                      } : null}
                      onFollowUp={() => { setFollowUp(true); textarea.current.focus(); }}
                      retrying={loading} onRetry={i === messages.length - 1 && messages[i - 1]?.role === "user" && !problem
                        ? () => send(active, target, messages[i - 1].content, { retry: true }) : null} /> : <ChatMessage message={m}
                      speaker={!neutral && !group && !m.error ? { persona, name: title } : null} />}
                    {m.error && i > 0 && <button className="ml-11 mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                      onClick={() => { setInput(messages[i - 1].content); textarea.current.focus(); }}>Edit and retry</button>}
                  </div>
                ))}
                {group && live?.turns.length > 0 && !live.retry && <Discussion result={live} streaming />}
                {loading && <div role="status" className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <Loader2 size={17} className="animate-spin text-emerald-600" />
                  {group ? !progress ? "Preparing discussion…" : progress.persona === "moderator"
                    ? "Moderator is reviewing the discussion…"
                    : `Round ${progress.round} · ${PERSONA_NAMES[progress.persona]} is reviewing sources…`
                    : neutral ? "Thinking…" : `Searching ${title}’s sources…`}
                </div>}
              </div>
            )}
          </div>
          <div className="shrink-0 px-3 pb-3 pt-2 sm:px-6 sm:pb-5">
            {problem && <div role="status" className="mx-auto mb-3 max-w-3xl text-sm text-amber-700 dark:text-amber-400">
              {problem} {status !== "loading" && <button className="underline" onClick={status === "error" ? directory.retry : choose}>
                {status === "error" ? "Retry" : "Choose experts"}</button>}
            </div>}
            {group && followUp && <div className="mx-auto mb-2 flex max-w-3xl items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
              Following up on the last discussion
              <button onClick={() => setFollowUp(false)} className="underline">Cancel</button>
            </div>}
            <form onSubmit={(e) => { e.preventDefault(); submit(input); }}
              className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-300 bg-white p-2.5 shadow-sm focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-900">
              <textarea ref={textarea} value={input} rows={1} aria-label="Question" maxLength={4000}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                    e.preventDefault();
                    submit(input);
                  }
                }}
                placeholder={group ? (followUp ? "Ask about a specific point or name an expert…" : "Ask or instruct the group…") : neutral ? "Ask an investing question…" : `Ask ${title}…`}
                className="max-h-[min(25dvh,160px)] min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-base leading-6 outline-none focus-visible:outline-none sm:text-[15px]" />
              <button type="submit" aria-label="Send" disabled={!!problem || loading || !input.trim()}
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-40">
                <ArrowUp size={20} />
              </button>
            </form>
            <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
              {neutral ? "General AI answers · No investor selected" : "AI-simulated perspectives · Check the sources"} · For education only
            </p>
          </div>
        </main>
      </div>
      {(picker || groupPicker) && <ExpertPicker directory={directory} initialGroup={groupPicker || group} initialIds={groupPicker ? [] : validIds} onChoose={start} onClose={closePicker} />}
    </div>
  );
}
