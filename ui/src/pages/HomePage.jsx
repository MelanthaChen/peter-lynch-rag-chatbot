import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ArrowRight, MessageSquare, Users, Table2, ScatterChart } from "lucide-react";
import { Card } from "../components/Card";
import { usePortfolio } from "../context/PortfolioContext";
import { fetchDashboard } from "../services/api";
import useExperts from "../hooks/useExperts";
import LiveTape from "../components/home/LiveTape";
import CheapestGrowth from "../components/home/CheapestGrowth";
import { DESCRIPTIONS } from "../utils/experts";

const TOPICS = [
  { title: "Price vs. value", question: "What is the difference between price and value?", ids: ["buffett", "graham"] },
  { title: "Growth & risk", question: "Discuss when to buy a stock and how to manage risk.", ids: ["lynch", "munger", "soros"] },
  { title: "Market timing", question: "How do you tell when a market trend is changing?", ids: ["wyckoff", "livermore"] },
];

function useLiveRecords(tickers, listLoaded) {
  const [state, setState] = useState({ status: "loading", records: [] });
  const key = tickers.join(",");
  useEffect(() => {
    if (!key) return;
    let alive = true;
    setState((s) => ({ ...s, status: "loading" }));
    fetchDashboard(key.split(","))
      .then(({ records }) => alive && setState({ status: "ready", records }))
      .catch(() => alive && setState({ status: "error", records: [] }));
    return () => { alive = false; };
  }, [key]);
  return !key && listLoaded ? { status: "ready", records: [] } : state;
}

function Hero({ roster, status, retry }) {
  return (
    <section className="roundtable-hero relative grid items-center gap-9 overflow-hidden rounded-[26px] px-6 py-9 text-white shadow-sm sm:px-10 sm:py-12 lg:grid-cols-[.97fr_1.03fr] lg:gap-5 xl:px-14 xl:py-14">
      <div className="relative">
        <div className="mb-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.2em] text-emerald-200">
          <span className="h-px w-8 bg-emerald-300/70" /> Investment research
        </div>
        <h1 className="display-type text-[clamp(1.8rem,9.55vw,3.95rem)] lg:text-[clamp(2.8rem,4.9vw,3.95rem)] leading-[1.04] tracking-[-.045em]">
          One question.<br /><em className="text-[#b5f2d2]">Seven perspectives.</em>
        </h1>
        <p className="mt-5 max-w-[26rem] text-[15px] leading-6 text-emerald-50/85 sm:text-base sm:leading-7">
          Start with a neutral answer, explore one investor’s approach, or bring several into a group discussion.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/chat" className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-emerald-950 shadow-sm transition-colors hover:bg-emerald-50 sm:px-5">
            <MessageSquare size={17} /> Ask Expert
          </Link>
          <Link to="/group-chat" className="flex items-center gap-2 rounded-xl border border-emerald-100/40 px-4 py-3 text-sm font-semibold transition-colors hover:bg-white/10 sm:px-5">
            <Users size={17} /> Group Chat
          </Link>
        </div>
      </div>
      <div className="relative mx-auto flex w-full max-w-[550px] flex-wrap justify-center gap-y-6" aria-label="Investor directory">
        {roster.map(({ id, name, available }) => (
          <Link key={id} to={available ? `/chat?persona=${id}` : null}
            aria-disabled={!available} tabIndex={available ? undefined : -1}
            onClick={(e) => { if (!available) e.preventDefault(); }}
            aria-label={`Ask ${name}`} title={available ? `${name} · ${DESCRIPTIONS[id] || ""}` : name}
            className={`group flex w-1/4 flex-col items-center gap-2 ${status === "ready" && !available ? "cursor-default opacity-55" : ""}`}>
            <span className="block aspect-square w-[82%] rounded-full border border-emerald-100/45 bg-white/5 p-1 shadow-md transition-transform group-hover:-translate-y-1 group-hover:border-emerald-100 motion-reduce:transition-none">
              <img src={`/avatars/${id}.png`} alt="" className="h-full w-full rounded-full object-cover" />
            </span>
            <span className="text-center text-[11px] font-medium text-emerald-50 sm:text-[13px] lg:text-xs xl:text-[13px]">
              <span className="hidden sm:inline">{name.replace(" D. ", " ")}</span>
              <span className="sm:hidden">{name.split(" ").at(-1)}</span>
              {status === "ready" && !available && <span className="block text-[10px]">Unavailable</span>}
            </span>
          </Link>
        ))}
        {status === "error" && <button onClick={retry} className="w-full text-sm underline">Reload investor availability</button>}
      </div>
    </section>
  );
}

function TopicCard({ topic, roster }) {
  const { ids, title, question } = topic;
  const experts = ids.map((id) => roster.find((r) => r.id === id)).filter(Boolean);
  const ready = experts.length === ids.length && experts.every((r) => r.available);
  const query = new URLSearchParams({ q: question, ...(ready ? { personas: ids.join(",") } : { mode: "group" }) });
  return (
    <Link to={`/chat?${query}`} className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-emerald-600">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[.1em] text-emerald-700 dark:text-emerald-400">
        {title}<ArrowUpRight size={17} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </div>
      <p className="mt-3 max-w-xs flex-1 text-[17px] font-medium leading-6 tracking-tight text-slate-900 dark:text-slate-100">{question}</p>
      <div className="mt-5 flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex -space-x-1.5">
          {experts.map(({ id }) => <img key={id} src={`/avatars/${id}.png`} alt="" className="size-7 rounded-full ring-2 ring-white dark:ring-slate-900" />)}
        </div>
        {ready ? experts.map((r) => r.name.split(" ").at(-1)).join(" · ") : "Choose your group"}
      </div>
    </Link>
  );
}

export default function HomePage() {
  const { tickers, defaults, error } = usePortfolio();
  const directory = useExperts();
  const live = useLiveRecords(tickers, defaults.length > 0 || !!error);
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6 sm:py-8">
      <div className="space-y-4">
        <Hero {...directory} />
        <LiveTape {...live} />
      </div>
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Start a discussion</h2>
          <Link to="/group-chat" className="flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400">
            Build your own group <ArrowRight size={15} />
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {TOPICS.map((topic) => <TopicCard key={topic.title} topic={topic} roster={directory.roster} />)}
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Research tools</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {[
            { to: "/dashboard", icon: Table2, title: "Ratio Dashboard", text: "Compare earnings, valuation and debt across your watchlist." },
            { to: "/long-short", icon: ScatterChart, title: "Long / Short", text: "Group stocks by value and business quality." },
          ].map(({ to, icon: Icon, title, text }) => (
            <Link to={to} key={to} className="group">
              <Card className="flex h-full items-center gap-4 p-5 group-hover:border-emerald-400 dark:group-hover:border-emerald-600">
                <Icon className="shrink-0 text-emerald-600 dark:text-emerald-400" size={25} />
                <div className="flex-1">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{text}</p>
                </div>
                <ArrowRight size={17} className="text-slate-400" />
              </Card>
            </Link>
          ))}
        </div>
      </section>
      <CheapestGrowth {...live} />
    </div>
  );
}
