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
  lynch: "Earnings growth and everyday businesses",
  buffett: "Competitive advantages and intrinsic value",
  munger: "Mental models and decision-making biases",
  graham: "Balance sheets and margins of safety",
  soros: "Reflexivity and market cycles",
  wyckoff: "Price, volume and accumulation",
  livermore: "Momentum, timing and trading discipline",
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

export const categoryOf = (id) => CATEGORY_OF[id] ?? null;

export function initialsOf(name) {
  const parts = String(name || "?").replace(/[^A-Za-z ]/g, "").split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function buildCards(roster) {
  return (roster || []).map((row) => {
    const category = categoryOf(row.id);
    const selectable = row.available === true;
    return {
      id: row.id,
      name: row.name,
      available: selectable,
      category,
      description: DESCRIPTIONS[row.id] ?? "",
      selectable,
    };
  });
}

export function filterByCategory(cards, category) {
  if (!category || category === "All") return cards;
  return cards.filter((card) => card.category === category);
}
