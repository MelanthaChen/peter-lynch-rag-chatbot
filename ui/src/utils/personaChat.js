import { isContribution } from "./groupChat.js";

export const NEUTRAL = "neutral";
export const GROUP = "group";

export function readRoster(payload) {
  if (!Array.isArray(payload?.personas) || !payload.personas.length) throw new Error("Investor directory is unavailable.");
  const seen = new Set();
  return payload.personas.map((row) => {
    if (!row || typeof row.id !== "string" || !/^[a-z][a-z0-9_-]*$/.test(row.id)
        || typeof row.name !== "string" || !row.name.trim()
        || typeof row.available !== "boolean" || seen.has(row.id)) throw new Error("Investor directory is invalid.");
    seen.add(row.id);
    return { ...row, name: row.name.trim() };
  });
}

// Chats saved before persona routing belong to Lynch only.
export const ownerOf = (chat) => chat.persona || "lynch";
// A bare /chat always starts a blank, neutral conversation. Saved chats own
// their participant list, even when a URL also supplies different ids.
export function chatTarget(params, active) {
  if (active) return { persona: ownerOf(active), participants: active.participants || [] };
  if (params.has("personas")) {
    const participants = params.get("personas").split(",").map((id) => id.trim()).filter(Boolean);
    return { persona: GROUP, participants };
  }
  return { persona: params.get("persona") ?? NEUTRAL, participants: [] };
}

function groupSummary(result) {
  const all = result.turns.filter(isContribution);
  // Reserve room for both ends of a long discussion and the unresolved issue.
  const turns = all.length > 14 ? [...all.slice(0, 7), ...all.slice(-7)] : all;
  const focus = result.summary?.unresolved ? "Open issue: " + result.summary.unresolved.slice(0, 200) + "\n" : "";
  const budget = Math.max(40, Math.floor((1450 - focus.length) / Math.max(1, turns.length)) - 24);
  return focus + turns.map((t) => `${t.name} (R${t.round}): ${t.answer.slice(0, budget)}`).join("\n");
}

export function historyFor(chat, id) {
  if (!chat || ownerOf(chat) !== id) return [];
  return (chat.messages ?? []).filter((m) => !m.error && ["user", "assistant"].includes(m.role))
    .map((m) => ({ role: m.role, content: id === GROUP && m.result ? groupSummary(m.result) : m.content }))
    .filter((m) => typeof m.content === "string" && m.content.trim()).slice(-8);
}
export function addToChat(chats, id, persona, message) {
  return chats.map((c) => c.id === id && ownerOf(c) === persona ? { ...c, messages: [...c.messages, message] } : c);
}
export function sourceLink(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
