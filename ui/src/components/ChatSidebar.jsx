import { Loader2, MessageSquare, PanelLeftClose, Plus, Trash2, Users } from "lucide-react";
import { useChats } from "../context/ChatContext";
import { GROUP, NEUTRAL, ownerOf } from "../utils/personaChat";
import { PERSONA_NAMES } from "../utils/experts";
import Avatar from "./Avatar";

export default function ChatSidebar({ activeId, onChat, onChoose, onClose, className }) {
  const { chats, pending, remove, saveError } = useChats();
  return (
    <aside className={`w-[268px] shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0d1916] ${className}`}>
      <div className="flex items-center justify-between px-5 pb-3 pt-5">
        <h2 className="text-sm font-semibold">Conversations</h2>
        <button onClick={onClose} aria-label="Hide sidebar" className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><PanelLeftClose size={18} /></button>
      </div>
      <div className="space-y-2 px-4">
        <button onClick={() => onChat(null)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
          <Plus size={17} /> New chat
        </button>
        <button onClick={onChoose} className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-700/30 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-500/40 dark:text-emerald-300 dark:hover:bg-emerald-500/10">
          <Users size={17} /> Ask Expert
        </button>
      </div>
      <div className="mt-7 px-5 text-[11px] font-semibold uppercase tracking-[.12em] text-slate-500 dark:text-slate-400">Recent chats</div>
      <div className="mt-2 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {chats.length === 0 && <p className="px-2 py-2 text-xs leading-5 text-slate-500 dark:text-slate-400">Your conversations will appear here.</p>}
        {chats.map((chat) => {
          const id = ownerOf(chat);
          const label = id === NEUTRAL ? "General chat" : id === GROUP ? `Group · ${chat.participants.length} experts` : PERSONA_NAMES[id] || id;
          return (
            <div key={chat.id} className={`group flex items-center rounded-xl pr-1 ${chat.id === activeId
              ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"
              : "hover:bg-slate-50 dark:hover:bg-slate-800/60"}`}>
              <button onClick={() => onChat(chat.id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2.5 text-left">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                  {pending.has(chat.id) ? <Loader2 className="animate-spin" size={15} /> : id === GROUP ? <Users size={15} /> :
                    id === NEUTRAL ? <MessageSquare size={14} /> : <Avatar id={id} name={label} size={28} />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{chat.title}</span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{label}</span>
                </span>
              </button>
              <button aria-label={`Delete conversation ${chat.title}`} onClick={() => { remove(chat.id); if (chat.id === activeId) onChat(null); }}
                className="p-2 text-slate-400 hover:text-rose-600 focus:opacity-100 md:opacity-0 md:group-hover:opacity-100">
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
      </div>
      <p className="border-t border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {saveError ? "Browser storage unavailable. New messages will only last for this session." : "Chats are saved in this browser."}
      </p>
    </aside>
  );
}
