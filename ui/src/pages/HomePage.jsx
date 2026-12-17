import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MessageSquare, Table2, ScatterChart, ArrowRight } from "lucide-react";
import { Card } from "../components/Card";
import { usePortfolio } from "../context/PortfolioContext";
import { fetchDashboard } from "../services/api";
import { useRotate } from "../hooks/useMotion";
import Reveal from "../components/home/Reveal";
import StatCounter from "../components/home/StatCounter";
import LiveTape from "../components/home/LiveTape";
import CheapestGrowth from "../components/home/CheapestGrowth";
import CategoryExplorer from "../components/home/CategoryExplorer";
import PegPlayground from "../components/home/PegPlayground";

const QUOTES = [
  "Know what you own, and know why you own it.",
  "Behind every stock is a company. Find out what it's doing.",
  "The person that turns over the most rocks wins the game.",
  "Go for a business that any idiot can run.",
];

const FEATURES = [
  { to: "/chat", icon: MessageSquare, title: "Ask Lynch", text: "Chat with his ideas, with cited sources." },
  { to: "/dashboard", icon: Table2, title: "Ratio Dashboard", text: "Live P/E, PEG, growth and debt." },
  { to: "/long-short", icon: ScatterChart, title: "Long / Short", text: "K-means value-quality screen." },
];

/** Live ratios for the selected stocks, shared by the tape, the top-3 and the category explorer. */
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
    return () => {
      alive = false;
    };
  }, [key]);

  // An empty selection (after the defaults loaded) means nothing to show, not "still loading".
  return !key && listLoaded ? { status: "ready", records: [] } : state;
}

function Hero({ count }) {
  const [q] = useRotate(QUOTES.length, 6000);

  return (
    <section className="relative min-h-[460px] overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-800 via-emerald-900 to-emerald-950 text-white shadow-lg">
      <div className="absolute -left-24 -top-24 h-80 w-80 animate-float rounded-full bg-emerald-400/20 blur-3xl" />
      <div className="absolute -bottom-32 left-1/3 h-72 w-72 animate-float rounded-full bg-amber-300/10 blur-3xl [animation-delay:-3s]" />

      {/* Photo (public/peter-lynch.jpg) fades into the green; hidden on small screens */}
      <div className="absolute inset-y-0 right-0 hidden w-[46%] md:block">
        <img
          src="/peter-lynch.jpg"
          alt="Peter Lynch"
          onError={(e) => (e.currentTarget.style.display = "none")}
          style={{
            maskImage: "linear-gradient(to right, transparent 0%, black 45%)",
            WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 45%)",
          }}
          className="h-full w-full object-cover object-[center_20%]"
        />
        <blockquote className="absolute bottom-6 right-6 w-72 rounded-2xl border border-white/10 bg-emerald-950/75 p-5 shadow-xl backdrop-blur-md">
          <span className="block text-2xl font-bold leading-none text-amber-300">&ldquo;</span>
          <p key={q} className="animate-fade-in mt-1 min-h-[3.5rem] text-base font-semibold leading-snug text-white">
            {QUOTES[q]}
          </p>
          <footer className="mt-3 flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.18em] text-emerald-200/80">
            — Peter Lynch
            <span className="flex gap-1">
              {QUOTES.map((_, i) => (
                <span key={i} className={`h-1 rounded-full transition-all ${i === q ? "w-4 bg-amber-300" : "w-1 bg-white/30"}`} />
              ))}
            </span>
          </footer>
        </blockquote>
      </div>

      <div className="relative flex min-h-[460px] max-w-xl flex-col justify-center px-8 py-12 md:px-14">
        <p className="animate-fade-in mb-4 w-fit rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-100">
          Fidelity Magellan · 1977 – 1990
        </p>
        <h1 className="animate-fade-in text-4xl font-bold leading-tight tracking-tight [animation-delay:80ms] md:text-5xl">
          Invest in what <span className="bg-gradient-to-r from-emerald-200 to-amber-200 bg-clip-text text-transparent">you know.</span>
        </h1>
        <p className="animate-fade-in mt-4 text-base text-emerald-50/85 [animation-delay:160ms]">
          Peter Lynch's playbook, applied to live market data.
        </p>

        <div className="mt-8 grid max-w-md grid-cols-3 gap-6">
          <StatCounter value={29.2} decimals={1} suffix="%" label="Avg. return / yr" />
          <StatCounter value={14} prefix="$" suffix="B" label="Fund size" />
          <StatCounter value={13} suffix=" yrs" label="At the helm" />
        </div>

        <div className="mt-9 flex flex-wrap gap-3">
          <Link
            to="/chat"
            className="flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-emerald-800 shadow-lg shadow-emerald-950/30 transition-transform hover:-translate-y-0.5 hover:bg-emerald-50 active:translate-y-0"
          >
            <MessageSquare size={16} /> Ask Lynch
          </Link>
          <Link
            to="/dashboard"
            className="group flex items-center gap-2 rounded-xl border border-white/30 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
          >
            Analyse {count || 30} stocks <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const { tickers, defaults, error } = usePortfolio();
  const live = useLiveRecords(tickers, defaults.length > 0 || !!error);

  return (
    <div className="mx-auto max-w-7xl space-y-14 px-6 py-10">
      <div className="space-y-4">
        <Hero count={tickers.length} />
        <LiveTape {...live} />
      </div>

      <section className="grid gap-5 md:grid-cols-3">
        {FEATURES.map(({ to, icon: Icon, title, text }, i) => (
          <Reveal key={to} delay={i * 100}>
            <Link to={to} className="group block h-full">
              <Card className="flex h-full items-center gap-4 p-5 transition-all group-hover:-translate-y-1 group-hover:border-emerald-300 group-hover:shadow-lg dark:group-hover:border-emerald-500/40">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 transition-colors group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-500/10 dark:text-emerald-400">
                  <Icon size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{text}</p>
                </div>
                <ArrowRight size={18} className="shrink-0 text-slate-300 transition-all group-hover:translate-x-1 group-hover:text-emerald-500" />
              </Card>
            </Link>
          </Reveal>
        ))}
      </section>

      <CheapestGrowth {...live} />
      <CategoryExplorer {...live} />
      <PegPlayground />
    </div>
  );
}
