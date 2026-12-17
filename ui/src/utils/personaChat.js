export const LYNCH = { id: "lynch", name: "Peter Lynch", available: true };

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
export const ownerOf = (chat) => chat.persona || LYNCH.id;
export const visibleChats = (chats, id) => chats.filter((chat) => ownerOf(chat) === id);
export function historyFor(chat, id) {
  if (!chat || ownerOf(chat) !== id) return [];
  return (chat.messages ?? []).filter((m) => !m.error && ["user", "assistant"].includes(m.role)
    && typeof m.content === "string").map(({ role, content }) => ({ role, content }));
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
