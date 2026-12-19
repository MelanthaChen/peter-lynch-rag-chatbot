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
        || !Number.isInteger(t.round) || t.round < 1 || t.round > 5
        || (t.reply_to != null && (typeof t.reply_to !== "string" || t.reply_to === t.persona)) || typeof t.answer !== "string"
        || (t.sources !== undefined && !Array.isArray(t.sources))
        || (t.generator !== undefined && t.generator !== null && typeof t.generator !== "string"))
      throw new Error("Group chat response is invalid.");
  }
  if (!payload.unavailable.every((id) => typeof id === "string"))
    throw new Error("Group chat response is invalid.");
  if (payload.summary != null && (typeof payload.summary !== "object" ||
      Object.entries(payload.summary).some(([field, value]) => field === "highlights"
        ? !Array.isArray(value) || value.some((item) => typeof item?.name !== "string" || typeof item?.text !== "string")
        : typeof value !== "string"))) throw new Error("Invalid moderator summary.");
  return payload;
}

// Preserve speaking order within each round.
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
  2: "Round 2 — Challenges",
  3: "Round 3 — Responses",
  4: "Round 4 — Open questions",
  5: "Round 5 — Final responses",
};

// The backend marks a turn whose persona had no grounded answer with
// generator "abstained" or "grounded-fallback". Neither is a peer argument.
export const isAbstention = (turn) => ["abstained", "grounded-fallback"].includes(turn?.generator);

// Older saved chats may contain "Compare ... with this passage" in round
// two. A source can support an opening, but it isn't a reply to a peer.
export const isContribution = (turn) =>
  !isAbstention(turn) && !(turn.round > 1 && turn.generator === "extractive") && !!turn.answer.trim();

export function discussionView(result) {
  const messages = threadItems(result).filter((item) => item.kind === "turn");
  const firstRound = messages.filter((turn) => turn.round === 1);
  const openings = firstRound.filter(isContribution);
  const replies = messages.filter((turn) => turn.round > 1 && isContribution(turn));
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
        replyTo: turn.reply_to,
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

// Only conversation text travels back to the panel. Sources stay attached
// to the original speaker in the original transcript.
export function continuationFor(result) {
  const views = new Map();
  for (const turn of result.turns.filter(isContribution)) {
    views.set(turn.persona, { persona: turn.persona, answer: turn.answer.slice(0, 800) });
  }
  const topic = result.topic || result.question;
  return topic && views.size ? { topic, views: [...views.values()] } : null;
}

// Walk only the current exchange. A continuation that stalled before a new
// turn was produced must not orphan the original discussion.
export function previousDiscussion(messages) {
  const turns = [];
  let topic;
  for (let i = messages.length - 1; i >= 0; i--) {
    const result = messages[i].result;
    if (!result) continue;
    const current = result.topic || result.question;
    if (topic && current !== topic) break;
    topic = current;
    turns.unshift(...result.turns);
    if (!result.continued) break;
  }
  return continuationFor({ topic, turns });
}

export function continuePrompt(result) {
  const issue = result.summary?.unresolved || result.summary?.research;
  return /[\u3400-\u9fff]/.test(result.topic || result.question)
    ? (issue ? `继续讨论这个问题，提出新的理由或反例。${issue}` : "继续讨论，检验一个尚未讨论的假设，不要重复之前的观点。")
    : (issue ? `Continue the discussion. Address this open point with a new argument or counterexample. ${issue}`
      : "Continue the discussion. Examine an assumption you have not yet challenged and avoid repeating earlier points.");
}
