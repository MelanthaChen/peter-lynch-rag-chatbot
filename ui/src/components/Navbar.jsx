import { NavLink } from "react-router-dom";
import { Home, MessageSquare, Users, Table2, ScatterChart, Sun, Moon } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import Logo from "./Logo";

export const NAV_LINKS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/chat", label: "Ask Lynch", icon: MessageSquare },
  { to: "/panel", label: "Investor Panel", icon: Users },
  { to: "/dashboard", label: "Ratio Dashboard", icon: Table2 },
  { to: "/long-short", label: "Long / Short", icon: ScatterChart },
];

export default function Navbar({ className = "", compact = false }) {
  const { dark, toggle } = useTheme();
  return (
    <nav
      className={`sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/80 px-6 backdrop-blur-xl dark:border-slate-800 dark:bg-[#0b1410]/80 ${className}`}
    >
      <NavLink to="/" className="flex items-center gap-2.5">
        <Logo />
        <div className={`hidden whitespace-nowrap leading-tight ${compact ? "xl:block" : "sm:block"}`}>
          <div className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Lynch Insights
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Invest in what you know</div>
        </div>
      </NavLink>
      <div className="flex items-center gap-1">
        {NAV_LINKS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
              }`
            }
          >
            <Icon size={16} />
            <span className={compact ? "hidden lg:inline" : "hidden md:inline"}>{label}</span>
          </NavLink>
        ))}
        <button
          onClick={toggle}
          aria-label="Toggle theme"
          className="ml-2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </nav>
  );
}
