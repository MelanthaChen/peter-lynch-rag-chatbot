import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { LayoutGrid, Users, Table2, ScatterChart, Plus, MessageSquare } from "lucide-react";
import Logo from "./Logo";
import { PERSONA_NAMES } from "../utils/experts";
import { ownerOf } from "../utils/personaChat";

// Same localStorage conversation state ChatPage maintains (see ChatPage.jsx).
const CONV_KEY = "lynch-conversations";
const ACTIVE_KEY = "lynch-active-chat";

const NAV = [
  { to: "/", label: "Experts", icon: LayoutGrid, end: true },
  { to: "/panel", label: "Panel", icon: Users },
  { to: "/dashboard", label: "Stock Dashboard", icon: Table2 },
  { to: "/long-short", label: "Clusters", icon: ScatterChart },
];

function readRecent() {
  try {
    const chats = JSON.parse(localStorage.getItem(CONV_KEY)) || [];
    if (!Array.isArray(chats)) return [];
    return chats.filter((c) => c && typeof c.id === "string" && typeof c.title === "string").slice(0, 8);
  } catch {
    return [];
  }
}

const navClass = ({ isActive }) =>
  `flex items-center gap-2.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
    isActive ? "bg-white/10 text-white" : "text-neutral-400 hover:bg-white/5 hover:text-neutral-100"
  }`;

export default function AppShell({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [recent, setRecent] = useState(readRecent);

  // Re-read the conversation list whenever the user lands on a shell page.
  useEffect(() => {
    setRecent(readRecent());
  }, [location.pathname]);

  function openChat(chat) {
    try {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify(chat.id));
    } catch {
      /* storage unavailable; the ?chat= param below still opens it */
    }
    navigate(`/chat?persona=${ownerOf(chat)}&chat=${encodeURIComponent(chat.id)}`);
  }

  return (
    <div className="flex min-h-screen bg-[#0a0a0b] text-neutral-100">
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-screen w-[250px] shrink-0 flex-col border-r border-white/10 bg-[#0e0e10] md:flex">
        <div className="flex items-center gap-2.5 px-5 pb-2 pt-6">
          <Logo />
          <div className="leading-tight">
            <div className="font-display text-lg font-semibold tracking-tight text-white">Lynch Insights</div>
            <div className="text-[11px] text-neutral-500">Invest in what you know</div>
          </div>
        </div>

        <div className="px-4 pt-4">
          <button
            onClick={() => navigate("/chat")}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-2.5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-200"
          >
            <Plus size={16} /> New chat
          </button>
        </div>

        <nav className="mt-6 flex flex-col gap-1 px-3">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={navClass}>
              <Icon size={16} /> {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-8 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
            Recent chats
          </p>
          {recent.length === 0 ? (
            <p className="px-2 text-xs text-neutral-600">No conversations yet.</p>
          ) : (
            <div className="space-y-0.5">
              {recent.map((chat) => (
                <button
                  key={chat.id}
                  onClick={() => openChat(chat)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/5"
                >
                  <MessageSquare size={13} className="shrink-0 text-neutral-500" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-neutral-300">{chat.title}</span>
                    <span className="block text-[11px] text-neutral-500">
                      {PERSONA_NAMES[ownerOf(chat)] || ownerOf(chat)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact top bar (small screens, where the sidebar is hidden) */}
        <header className="flex items-center gap-3 overflow-x-auto border-b border-white/10 bg-[#0e0e10] px-4 py-3 md:hidden">
          <span className="flex items-center gap-2">
            <Logo size={28} />
            <span className="font-display whitespace-nowrap text-base font-semibold text-white">Lynch Insights</span>
          </span>
          <nav className="flex items-center gap-1">
            {NAV.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end} className={navClass}>
                {label}
              </NavLink>
            ))}
            <button
              onClick={() => navigate("/chat")}
              className="flex items-center gap-1 whitespace-nowrap rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-neutral-900"
            >
              <Plus size={14} /> New chat
            </button>
          </nav>
        </header>

        <main className="flex-1">{children}</main>
        <footer className="border-t border-white/10 px-6 py-4 text-center text-xs text-neutral-600">
          CSYE7380 · Team Lynch · Educational project, not investment advice.
        </footer>
      </div>
    </div>
  );
}
