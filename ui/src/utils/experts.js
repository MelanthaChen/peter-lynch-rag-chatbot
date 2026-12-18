// Pure logic for the Experts directory (kept separate from HomePage so it can
// be unit-tested with node --test, like utils/personaChat.js / groupChat.js).

export const CATEGORIES = ["All", "Value", "Growth", "Macro", "Technical"];

export const CATEGORY_OF = {
  buffett: "Value",
  munger: "Value",
  graham: "Value",
  lynch: "Growth",
  soros: "Macro",
  wyckoff: "Technical",
  livermore: "Technical",
};

export const DESCRIPTIONS = {
  lynch: "Growth investor. Invest in what you know, hunting tenbaggers.",
  buffett: "Value investor. Decades of Berkshire Hathaway shareholder letters.",
  munger: "Mental models and multidisciplinary thinking. Buffett's partner.",
  graham: "Father of value investing. Margin of safety above all.",
  soros: "Reflexivity and global macro speculation.",
  wyckoff: "Tape reading and the Wyckoff market cycle method.",
  livermore: "Momentum trading pioneer of Reminiscences of a Stock Operator.",
};

// Display names as the backend roster reports them (persona_backend catalog).
export const PERSONA_NAMES = {
  lynch: "Peter Lynch",
  buffett: "Warren Buffett",
  munger: "Charlie Munger",
  graham: "Benjamin Graham",
  soros: "George Soros",
  wyckoff: "Richard D. Wyckoff",
  livermore: "Jesse Livermore",
};

// Distinct monogram hue per investor, used when no portrait image is available.
export const AVATAR_HUES = {
  lynch: 152,
  buffett: 36,
  munger: 205,
  graham: 262,
  soros: 348,
  wyckoff: 174,
  livermore: 22,
};

export const TRAY_KEY = "lynch-expert-tray";

export const categoryOf = (id) => CATEGORY_OF[id] ?? null;

export function initialsOf(name) {
  const parts = String(name || "?").replace(/[^A-Za-z ]/g, "").split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// One card model per roster row, in roster order. Unavailable investors stay
// visible but are neither openable (1:1 chat) nor selectable (group chat tray).
export function buildCards(roster) {
  return (roster || []).map((row) => {
    const category = categoryOf(row.id);
    const selectable = row.available === true;
    return {
      id: row.id,
      name: row.name,
      available: selectable,
      category,
      chip: category,
      description: DESCRIPTIONS[row.id] ?? "",
      selectable,
      openable: selectable,
    };
  });
}

export function filterByCategory(cards, category) {
  if (!category || category === "All") return cards;
  return cards.filter((card) => card.category === category);
}

// Tray toggle: add when absent, remove when present. Order is insertion
// order, so the last entry is the most recently added investor.
export function toggleTray(tray, id) {
  return tray.includes(id) ? tray.filter((t) => t !== id) : [...tray, id];
}

// Group chat needs at least one investor; a single pick runs solo (the lone
// investor answers, then takes a second look at their own answer).
export const groupChatEnabled = (tray) => Array.isArray(tray) && tray.length >= 1;

export const groupChatPath = (tray) => `/group-chat?personas=${(tray || []).join(",")}`;

// Sidebar Experts section: one row per roster entry, in roster order.
// Unavailable investors stay visible but are not clickable.
export function sidebarExperts(roster) {
  return (roster || []).map((row) => ({
    id: row.id,
    name: row.name,
    available: row.available === true,
    clickable: row.available === true,
  }));
}

// Tray persistence: localStorage holds the JSON string these produce/consume.
export function readTray(raw) {
  try {
    const ids = JSON.parse(raw);
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids.filter((id) => typeof id === "string" && /^[a-z][a-z0-9_-]*$/.test(id)))];
  } catch {
    return [];
  }
}

export const writeTray = (tray) => JSON.stringify(tray || []);

// Once the roster is known, drop tray ids that are unknown or unavailable.
export function pruneTray(tray, roster) {
  const ok = new Set((roster || []).filter((r) => r.available).map((r) => r.id));
  return (tray || []).filter((id) => ok.has(id));
}
