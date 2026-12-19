export const GROUP_MIN = 2;
export const GROUP_MAX = 7;

export function togglePersona(selected, id) {
  if (selected.includes(id)) return selected.filter((p) => p !== id);
  if (selected.length >= GROUP_MAX) return selected;
  return [...selected, id];
}

export function selectionError(selected, roster) {
  const available = new Set(roster.filter((r) => r.available).map((r) => r.id));
  if (new Set(selected).size < GROUP_MIN)
    return `Pick at least ${GROUP_MIN} available investors for the group chat.`;
  if (selected.length > GROUP_MAX || new Set(selected).size !== selected.length)
    return `Choose ${GROUP_MIN}–${GROUP_MAX} different investors.`;
  if (selected.some((id) => !available.has(id))) return "Choose investors who are available.";
  return null;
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
export const isAbstention = (turn) => ["abstained", "grounded-fallback"].includes(turn?.generator);

// Older saved chats may contain "Compare ... with this passage" in round
// two. A source can support an opening, but it isn't a reply to a peer.
export const isContribution = (turn) =>
  !isAbstention(turn) && !(turn.round === 2 && turn.generator === "extractive") && !!turn.answer.trim();

export function discussionView(result) {
  const messages = threadItems(result).filter((item) => item.kind === "turn");
  const firstRound = messages.filter((turn) => turn.round === 1);
  const openings = firstRound.filter(isContribution);
  const replies = messages.filter((turn) => turn.round === 2 && isContribution(turn));
  const present = new Set([...openings, ...replies].map((turn) => turn.persona));
  const silent = firstRound.filter((turn) => !present.has(turn.persona)).map((turn) => turn.name);
  return { openings, replies, silent };
}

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
