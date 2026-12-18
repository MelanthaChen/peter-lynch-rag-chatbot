import { NavLink } from "react-router-dom";
import { LayoutGrid, MessageSquare, Users, Table2, ScatterChart } from "lucide-react";
import Logo from "./Logo";

// Top bar used by the full-screen chat page (shell pages use AppShell's
// sidebar instead). Dark charcoal to match the rest of the app.
export const NAV_LINKS = [
  { to: "/", label: "Experts", icon: LayoutGrid },
  { to: "/chat", label: "Ask Lynch", icon: MessageSquare },
  { to: "/panel", label: "Panel", icon: Users },
  { to: "/dashboard", label: "Stock Dashboard", icon: Table2 },
  { to: "/long-short", label: "Clusters", icon: ScatterChart },
];

export default function Navbar({ className = "", compact = false }) {
  return (
    <nav
      className={`sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between border-b border-white/10 bg-[#0e0e10]/90 px-6 backdrop-blur-xl ${className}`}
    >
      <NavLink to="/" className="flex items-center gap-2.5">
        <Logo />
        <div className={`hidden whitespace-nowrap leading-tight ${compact ? "xl:block" : "sm:block"}`}>
          <div className="font-display text-base font-semibold tracking-tight text-white">
            Lynch Insights
          </div>
          <div className="text-[11px] text-neutral-500">Invest in what you know</div>
        </div>
      </NavLink>
      <div className="flex items-center gap-1">
        {NAV_LINKS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-white/10 text-white"
                  : "text-neutral-400 hover:bg-white/5 hover:text-neutral-100"
              }`
            }
          >
            <Icon size={16} />
            <span className={compact ? "hidden lg:inline" : "hidden md:inline"}>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
