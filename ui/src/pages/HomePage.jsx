import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Check, X } from "lucide-react";
import Avatar from "../components/Avatar";
import { fetchPersonas } from "../services/api";
import { readRoster } from "../utils/personaChat";
import {
  CATEGORIES, TRAY_KEY, buildCards, filterByCategory, toggleTray,
  groupChatEnabled, groupChatPath, readTray, writeTray, pruneTray,
} from "../utils/experts";

// Experts directory: pick an investor for a 1:1 chat, or build a selection
// tray and hand it to /group-chat. Roster and availability come from
// GET /api/personas; the tray persists in localStorage across visits.
export default function HomePage() {
  const navigate = useNavigate();
  const [roster, setRoster] = useState(null); // null = still loading
  const [rosterError, setRosterError] = useState(false);
  const [category, setCategory] = useState("All");
  const [tray, setTray] = useState(() => {
    try {
      return readTray(localStorage.getItem(TRAY_KEY));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const ctl = new AbortController();
    fetchPersonas(ctl.signal)
      .then(readRoster)
      .then((rows) => {
        if (ctl.signal.aborted) return;
        setRoster(rows);
        setTray((t) => pruneTray(t, rows));
      })
      .catch(() => {
        if (!ctl.signal.aborted) {
          setRoster([]);
          setRosterError(true);
        }
      });
    return () => ctl.abort();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(TRAY_KEY, writeTray(tray));
    } catch {
      /* storage unavailable; the tray still works for this visit */
    }
  }, [tray]);

  const cards = useMemo(() => buildCards(roster || []), [roster]);
  const visible = useMemo(() => filterByCategory(cards, category), [cards, category]);
  const byId = useMemo(() => Object.fromEntries(cards.map((c) => [c.id, c])), [cards]);
  const canGroup = groupChatEnabled(tray);
  const toggle = (id) => setTray((t) => toggleTray(t, id));

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10">
      {/* Selected-investor tray */}
      <div className="flex min-h-[76px] items-start justify-center">
        {tray.length === 0 ? (
          <p className="pt-6 text-center text-sm text-neutral-500">
            Add investors with the + on their card to start a group chat.
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3">
            {tray.map((id, i) => {
              const card = byId[id];
              const last = i === tray.length - 1;
              return (
                <div key={id} className={`relative p-1.5 ${last ? "rounded-[22px] ring-2 ring-white" : ""}`}>
                  <Avatar id={id} name={card?.name || id} size={52} />
                  <button
                    onClick={() => toggle(id)}
                    aria-label={`Remove ${card?.name || id} from the group chat selection`}
                    className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-[#26262b] text-neutral-300 transition-colors hover:text-white"
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <h1 className="font-display mt-4 text-center text-5xl font-medium tracking-tight text-white">
        Experts
      </h1>
      <p className="mt-3 text-center text-base text-neutral-400">to help you complete your project</p>

      {/* Category filter + group chat */}
      <div className="mt-10 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                category === c
                  ? "bg-white text-neutral-900"
                  : "text-neutral-400 hover:bg-white/5 hover:text-neutral-100"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <button
          disabled={!canGroup}
          onClick={() => navigate(groupChatPath(tray))}
          className="ml-auto flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={15} /> Group Chat
        </button>
      </div>

      {rosterError && (
        <p role="status" className="mt-8 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          The investor directory could not be reached, so no experts can be shown right now.
          Check that the backend is running, then reload.
        </p>
      )}
      {roster === null && !rosterError && (
        <p className="mt-10 text-center text-sm text-neutral-500">Loading experts…</p>
      )}
      {roster !== null && !rosterError && visible.length === 0 && (
        <p className="mt-10 text-center text-sm text-neutral-500">No experts in this category yet.</p>
      )}

      {/* Expert cards */}
      <div className="mt-6 grid gap-4 pb-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {visible.map((card) => {
          const inTray = tray.includes(card.id);
          return (
            <div
              key={card.id}
              onClick={() => card.openable && navigate(`/chat?persona=${card.id}`)}
              className={`relative rounded-2xl border bg-[#141416] p-5 transition-colors ${
                inTray ? "border-white/30" : "border-white/10"
              } ${card.openable ? "cursor-pointer hover:border-white/25 hover:bg-[#17171a]" : "opacity-50"}`}
            >
              <div className="flex items-start gap-3.5">
                <Avatar id={card.id} name={card.name} size={56} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 pr-8">
                    <h3 className="text-[15px] font-semibold text-white">{card.name}</h3>
                    {card.chip && (
                      <span className="rounded-full border border-white/20 px-2 py-px text-[10px] font-medium uppercase tracking-wide text-neutral-300">
                        {card.chip}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-sm leading-snug text-neutral-400">
                    {card.description}
                  </p>
                  {!card.available && (
                    <p className="mt-1.5 text-[11px] font-medium uppercase tracking-wide text-neutral-500">
                      Unavailable
                    </p>
                  )}
                </div>
              </div>
              <button
                disabled={!card.selectable}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(card.id);
                }}
                aria-label={inTray ? `Remove ${card.name} from the group chat selection` : `Add ${card.name} to the group chat selection`}
                aria-pressed={inTray}
                className={`absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                  inTray
                    ? "border-white bg-white text-neutral-900"
                    : "border-white/20 text-neutral-300 hover:border-white/50 hover:text-white"
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {inTray ? <Check size={15} /> : <Plus size={15} />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
