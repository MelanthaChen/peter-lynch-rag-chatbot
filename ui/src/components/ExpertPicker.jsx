import { useEffect, useRef, useState } from "react";
import { Check, MessageSquare, Users, X } from "lucide-react";
import Avatar from "./Avatar";
import { buildCards, CATEGORIES, filterByCategory } from "../utils/experts";
import { GROUP_MAX, GROUP_MIN, orderedSelection, selectionError, togglePersona } from "../utils/groupChat";

export default function ExpertPicker({ directory, initialGroup, initialIds, onChoose, onClose }) {
  const dialog = useRef(null);
  const [group, setGroup] = useState(initialGroup);
  const [selected, setSelected] = useState(initialIds);
  const [filter, setFilter] = useState("All");
  const { roster, status, retry } = directory;
  const available = roster.filter((row) => row.available).map((row) => row.id);
  const limit = Math.min(available.length, GROUP_MAX);
  const valid = status === "ready" && (group ? !selectionError(selected, roster)
    : selected.length === 1 && available.includes(selected[0]));

  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="picker-title" onCancel={onClose}
      onClick={(e) => { if (e.target === dialog.current) onClose(); }}
      className="expert-dialog m-auto max-h-[94dvh] w-[min(540px,94vw)] max-w-none overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-slate-100">
      <div className="flex max-h-[94dvh] flex-col">
        <div className="px-5 pt-5 sm:px-6">
          <div className="flex items-center justify-between">
            <h2 id="picker-title" className="text-xl font-semibold tracking-tight">Ask Expert</h2>
            <button aria-label="Close expert picker" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={19} /></button>
          </div>
          <div className="mt-4 flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {[["One expert", MessageSquare, false], ["Group Chat", Users, true]].map(([label, Icon, multi]) => (
              <button key={label} aria-pressed={group === multi}
                onClick={() => { setGroup(multi); if (!multi) setSelected((ids) => ids.slice(0, 1)); }}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold ${group === multi
                  ? "bg-white text-emerald-800 shadow-sm dark:bg-slate-700 dark:text-emerald-300" : "text-slate-500 dark:text-slate-400"}`}>
                <Icon size={16} />{label}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-300">
            {status === "loading" ? "Checking available investors…" : status === "error"
              ? <button onClick={retry} className="text-rose-600 underline">Couldn’t load investors. Try again</button>
              : group ? limit < GROUP_MIN ? "At least two investors must be available." : `Choose ${GROUP_MIN}–${limit} investors to discuss your question.`
              : "Choose an investor for a one-on-one chat."}
            {group && limit >= GROUP_MIN && (
              <button onClick={() => { setSelected(selected.length === limit ? [] : available.slice(0, limit)); setFilter("All"); }}
                className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400">{selected.length === limit ? "Clear all" : "Select all"}</button>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {CATEGORIES.map((item) => (
              <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}
                className={`rounded-full px-2 py-1 text-xs font-medium sm:px-3 ${filter === item
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"}`}>{item}</button>
            ))}
          </div>
        </div>
        <div className="my-2 min-h-0 space-y-1 overflow-y-auto px-4 py-1 sm:px-5">
          {filterByCategory(buildCards(roster), filter).map(({ id, name, description, selectable }) => {
            const checked = selected.includes(id);
            return (
              <button key={id} aria-pressed={checked} aria-label={name} disabled={!selectable}
                onClick={() => setSelected((ids) => group ? togglePersona(ids, id) : [id])}
                className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left disabled:opacity-50 ${checked
                  ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10"
                  : "border-transparent hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
                <Avatar id={id} name={name} size={39} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{name}</span>
                  <span className="block text-xs leading-5 text-slate-500 dark:text-slate-400">
                    {status === "ready" && !selectable ? "Unavailable" : description}
                  </span>
                </span>
                <span className={`grid size-5 shrink-0 place-items-center border ${group ? "rounded-md" : "rounded-full"} ${checked ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-300 dark:border-slate-600"}`}>
                  {checked && <Check size={14} strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-4 text-sm dark:border-slate-800 sm:px-6">
          <span aria-live="polite" className="text-slate-500 dark:text-slate-400">{group ? `${selected.length} selected` : "One expert"}</span>
          <button disabled={!valid} onClick={() => onChoose(orderedSelection(selected, roster))}
            className="rounded-xl bg-emerald-700 px-5 py-2.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-40">
            {group ? "Start group chat" : "Start chat"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
