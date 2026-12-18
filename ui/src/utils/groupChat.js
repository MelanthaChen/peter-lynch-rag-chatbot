// Pure helpers for the Group Chat view (kept separate from GroupChatPage so
// they can be unit-tested with node --test, like utils/personaChat.js).
// The data still comes from POST /api/panel: a fixed two-round discussion
// (round 1 independent answers, round 2 each persona responds to the others).

// A group chat runs with a single participant too: the backend's solo
// fallback gives the lone investor a second-look round instead of a
// discussion round.
export const GROUP_MIN = 1;
export const GROUP_MAX = 7;

export function togglePersona(selected, id) {
  if (selected.includes(id)) return selected.filter((p) => p !== id);
  if (selected.length >= GROUP_MAX) return selected;
  return [...selected, id];
}

export function selectionError(selected, roster) {
  const available = new Set(roster.filter((r) => r.available).map((r) => r.id));
  const usable = selected.filter((id) => available.has(id));
  if (usable.length < GROUP_MIN)
    return `Pick at least ${GROUP_MIN} available investor for the group chat.`;
  return null;
}

// Experts-directory handoff: /group-chat?personas=buffett,graham initializes
// the selection. Only known, available ids survive (deduped, order preserved,
// capped at GROUP_MAX); returns null when nothing usable was handed over so
// the caller can fall back to the default selection.
export function parsePersonasParam(raw, roster) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const available = new Set(roster.filter((r) => r.available).map((r) => r.id));
  const ids = [];
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (available.has(id) && !ids.includes(id)) ids.push(id);
    if (ids.length >= GROUP_MAX) break;
  }
  return ids.length ? ids : null;
}

// Default group: Lynch plus the first other available investor, in roster order.
export function defaultSelection(roster) {
  const ready = roster.filter((r) => r.available).map((r) => r.id);
  const first = ready.includes("lynch") ? "lynch" : ready[0];
  const second = ready.find((id) => id !== first);
  return [first, second].filter(Boolean);
}

// The selection in roster order, so participant lists and transcript order
// are stable regardless of the order the user clicked in.
export function orderedSelection(selected, roster) {
  return roster.map((r) => r.id).filter((id) => selected.includes(id));
}

export function readGroupResult(payload) {
  if (!payload || !Array.isArray(payload.turns) || !Array.isArray(payload.unavailable))
    throw new Error("Group chat response is invalid.");
  for (const t of payload.turns) {
    if (!t || typeof t.persona !== "string" || typeof t.name !== "string"
        || ![1, 2].includes(t.round) || typeof t.answer !== "string"
        || (t.sources !== undefined && !Array.isArray(t.sources))
        || (t.generator !== undefined && t.generator !== null && typeof t.generator !== "string"))
      throw new Error("Group chat response is invalid.");
  }
  if (!payload.unavailable.every((id) => typeof id === "string"))
    throw new Error("Group chat response is invalid.");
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
  2: "Round 2 — The discussion",
};

// The backend marks a turn whose persona had no grounded answer with
// generator "abstained" (both rounds, via persona_backend). Such a turn is
// rendered as a muted note, never as an error.
export const isAbstention = (turn) => turn?.generator === "abstained";

// Flat render model for the discussion thread: a divider item per round,
// then that round's turns in order, each carrying everything a chat-message
// renderer needs (avatar id = persona id, name, sources) plus the muted
// flag for abstentions.
export function threadItems(result) {
  const items = [];
  for (const { round, turns } of groupTurns(result?.turns || [])) {
    items.push({ kind: "round", key: `round-${round}`, round, title: ROUND_TITLES[round] || `Round ${round}` });
    for (const turn of turns) {
      const abstained = isAbstention(turn);
      items.push({
        kind: "turn",
        key: `turn-${round}-${turn.persona}`,
        persona: turn.persona,
        name: turn.name,
        round,
        answer: turn.answer,
        sources: turn.sources || [],
        generator: turn.generator ?? null,
        abstained,
        muted: abstained,
      });
    }
  }
  return items;
}
