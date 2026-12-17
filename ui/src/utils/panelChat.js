// Pure helpers for the panel view (kept separate from PanelPage so they can
// be unit-tested with node --test, like utils/personaChat.js).

export const PANEL_MIN = 2;
export const PANEL_MAX = 7;

export function togglePersona(selected, id) {
  if (selected.includes(id)) return selected.filter((p) => p !== id);
  if (selected.length >= PANEL_MAX) return selected;
  return [...selected, id];
}

export function selectionError(selected, roster) {
  const available = new Set(roster.filter((r) => r.available).map((r) => r.id));
  const usable = selected.filter((id) => available.has(id));
  if (usable.length < PANEL_MIN)
    return `Pick at least ${PANEL_MIN} available investors for a panel.`;
  return null;
}

// Default panel: Lynch plus the first other available investor, in roster order.
export function defaultSelection(roster) {
  const ready = roster.filter((r) => r.available).map((r) => r.id);
  const first = ready.includes("lynch") ? "lynch" : ready[0];
  const second = ready.find((id) => id !== first);
  return [first, second].filter(Boolean);
}

export function readPanelResult(payload) {
  if (!payload || !Array.isArray(payload.turns) || !Array.isArray(payload.unavailable))
    throw new Error("Panel response is invalid.");
  for (const t of payload.turns) {
    if (!t || typeof t.persona !== "string" || typeof t.name !== "string"
        || ![1, 2].includes(t.round) || typeof t.answer !== "string"
        || (t.sources !== undefined && !Array.isArray(t.sources)))
      throw new Error("Panel response is invalid.");
  }
  if (!payload.unavailable.every((id) => typeof id === "string"))
    throw new Error("Panel response is invalid.");
  return payload;
}

// Turns arrive ordered (all of round 1, then round 2); group them for display.
export function groupTurns(turns) {
  const rounds = new Map();
  for (const t of turns) {
    if (!rounds.has(t.round)) rounds.set(t.round, []);
    rounds.get(t.round).push(t);
  }
  return [...rounds.entries()]
    .sort(([a], [b]) => a - b)
    .map(([round, list]) => ({ round, turns: list }));
}

export const ROUND_TITLES = {
  1: "Round 1 — Independent answers",
  2: "Round 2 — The panel responds",
};
