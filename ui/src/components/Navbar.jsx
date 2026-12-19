import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Home, MessageSquare, Users, Table2, ScatterChart, Sun, Moon, Menu, X } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { NAVBAR_LINKS } from "../utils/navigation";
import Logo from "./Logo";

const icons = { "/": Home, "/chat": MessageSquare, "/group-chat": Users, "/dashboard": Table2, "/long-short": ScatterChart };

export default function Navbar({ group = false }) {
  const { dark, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const current = group ? "/group-chat" : pathname;
  return (
    <header className="sticky top-0 z-40 shrink-0 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl dark:border-slate-800 dark:bg-[#0b1410]/95"
      onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-2.5">
          <Logo size={34} />
          <span className="whitespace-nowrap text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Investor <span className="text-emerald-700 dark:text-emerald-400">Roundtable</span>
          </span>
        </Link>
        <nav aria-label="Main" className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col gap-1 border-b border-slate-200 bg-white p-3 shadow-lg lg:static lg:flex lg:flex-row lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none dark:border-slate-800 dark:bg-[#0b1410] lg:dark:bg-transparent`}>
          {NAVBAR_LINKS.map(({ to, label }) => {
            const Icon = icons[to];
            return (
              <Link key={to} to={to} onClick={() => setOpen(false)} aria-current={current === to ? "page" : undefined}
                className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${current === to
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"}`}>
                <Icon size={16} /> {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
          <button onClick={toggle} aria-label="Toggle theme" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button onClick={() => setOpen(!open)} aria-label="Navigation menu" aria-expanded={open} className="rounded-lg p-2 lg:hidden">
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}
