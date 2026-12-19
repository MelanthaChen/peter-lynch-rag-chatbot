import { test } from "node:test";
import assert from "node:assert/strict";
import {
  togglePersona, selectionError,
  orderedSelection, readGroupResult, groupTurns, isAbstention, threadItems,
  ROUND_TITLES,
} from "../src/utils/groupChat.js";
import { runPanel } from "../src/services/api.js";

const roster = [
  { id: "lynch", name: "Peter Lynch", available: true },
  { id: "buffett", name: "Warren Buffett", available: true },
  { id: "soros", name: "George Soros", available: false },
];

test("toggle adds and removes, never exceeding the group maximum", () => {
  assert.deepEqual(togglePersona(["lynch"], "buffett"), ["lynch", "buffett"]);
  assert.deepEqual(togglePersona(["lynch", "buffett"], "lynch"), ["buffett"]);
  const full = ["a", "b", "c", "d", "e", "f", "g"];
  assert.deepEqual(togglePersona(full, "h"), full);
});

test("group chat requires two to seven distinct available investors", () => {
  assert.equal(selectionError(["lynch", "buffett"], roster), null);
  for (const invalid of [[], ["lynch"], ["lynch", "lynch"], ["lynch", "soros"],
                         ["soros"], ["lynch", "buffett", "unknown"]])
    assert.ok(selectionError(invalid, roster));
  const eight = Array.from({ length: 8 }, (_, i) => ({ id: String(i), available: true }));
  const ids = eight.map((r) => r.id);
  assert.equal(selectionError(ids.slice(0, 7), eight), null);
  assert.ok(selectionError(ids, eight));
});

test("participants render in roster order regardless of click order", () => {
  assert.deepEqual(orderedSelection(["buffett", "lynch"], roster), ["lynch", "buffett"]);
  assert.deepEqual(orderedSelection(["soros", "buffett"], roster), ["buffett", "soros"]);
  assert.deepEqual(orderedSelection([], roster), []);
});

test("group chat results are shape-checked before rendering", () => {
  const ok = { question: "Q?", unavailable: ["soros"], turns: [
    { persona: "lynch", name: "Peter Lynch", round: 1, answer: "a", sources: [], generator: "groq" },
    { persona: "buffett", name: "Warren Buffett", round: 2, answer: "b", sources: [], generator: "abstained" },
  ] };
  assert.equal(readGroupResult(ok), ok);
  for (const bad of [null, {}, { turns: [], unavailable: "x" },
                     { turns: [{ persona: "lynch", round: 3, answer: "a" }], unavailable: [] },
                     { turns: [{ persona: "lynch", name: "L", round: 1, answer: 4 }], unavailable: [] },
                     { turns: [{ persona: "lynch", name: "L", round: 1, answer: "a", generator: 7 }], unavailable: [] }])
    assert.throws(() => readGroupResult(bad), /Group chat response is invalid/);
});

test("turns group by round in order for the discussion thread", () => {
  const turns = [
    { persona: "a", round: 1 }, { persona: "b", round: 1 },
    { persona: "a", round: 2 }, { persona: "b", round: 2 },
  ];
  const groups = groupTurns(turns);
  assert.deepEqual(groups.map((g) => g.round), [1, 2]);
  assert.deepEqual(groups[0].turns.map((t) => t.persona), ["a", "b"]);
  assert.deepEqual(groups[1].turns.map((t) => t.persona), ["a", "b"]);
  assert.equal(ROUND_TITLES[2], "Round 2 — The discussion");
});

test("an abstention is exactly a turn the backend marked generator=abstained", () => {
  assert.equal(isAbstention({ generator: "abstained" }), true);
  assert.equal(isAbstention({ generator: "groq:openai/gpt-oss-120b" }), false);
  assert.equal(isAbstention({ generator: null }), false);
  assert.equal(isAbstention({}), false);
  assert.equal(isAbstention(null), false);
  assert.equal(isAbstention(undefined), false);
});

// A full discussion as POST /api/panel returns it: both rounds, one
// abstention in round 2. The thread model must keep every turn in order,
// with the right names/avatar ids, and flag the abstention as muted.
const DISCUSSION = {
  question: "What makes a stock worth buying?",
  unavailable: [],
  turns: [
    { persona: "lynch", name: "Peter Lynch", round: 1, answer: "Know what you own.",
      sources: [{ content: "…", source: "qa_psychology" }], generator: "groq" },
    { persona: "buffett", name: "Warren Buffett", round: 1, answer: "A wonderful company at a fair price.",
      sources: [], generator: "extractive" },
    { persona: "lynch", name: "Peter Lynch", round: 2, answer: "Warren is right about price discipline.",
      sources: [], generator: "groq" },
    { persona: "buffett", name: "Warren Buffett", round: 2,
      answer: "The indexed sources do not give enough evidence to respond to the panel.",
      sources: [], generator: "abstained" },
  ],
};

test("thread items flatten a mocked discussion in order with dividers", () => {
  const items = threadItems(readGroupResult(DISCUSSION));
  assert.deepEqual(items.map((i) => i.kind), ["round", "turn", "turn", "round", "turn", "turn"]);
  assert.deepEqual(items.filter((i) => i.kind === "round").map((i) => i.title),
    ["Round 1 — Independent answers", "Round 2 — The discussion"]);
  const turns = items.filter((i) => i.kind === "turn");
  assert.deepEqual(turns.map((t) => t.persona), ["lynch", "buffett", "lynch", "buffett"]);
  assert.deepEqual(turns.map((t) => t.name),
    ["Peter Lynch", "Warren Buffett", "Peter Lynch", "Warren Buffett"]);
  assert.deepEqual(turns.map((t) => t.round), [1, 1, 2, 2]);
  // Citations ride along untouched for the renderer.
  assert.deepEqual(turns[0].sources, DISCUSSION.turns[0].sources);
});

test("an abstained turn renders muted with its answer kept, others do not", () => {
  const turns = threadItems(DISCUSSION).filter((i) => i.kind === "turn");
  const abstained = turns.find((t) => t.abstained);
  assert.equal(abstained.persona, "buffett");
  assert.equal(abstained.round, 2);
  assert.equal(abstained.muted, true);
  assert.match(abstained.answer, /do not give enough evidence/);
  for (const t of turns.filter((t) => !t.abstained)) assert.equal(t.muted, false);
});

test("group chat API posts the selection and question to /api/panel", async () => {
  const prev = globalThis.fetch;
  const calls = [];
  try {
    globalThis.fetch = async (path, opts) => {
      calls.push({ path, opts });
      return { ok: true, json: async () => DISCUSSION };
    };
    const payload = await runPanel(["lynch", "buffett"], "What is value?", [{ role: "user", content: "Discuss stocks" }]);
    assert.equal(calls[0].path, "/api/panel");
    assert.deepEqual(JSON.parse(calls[0].opts.body), { personas: ["lynch", "buffett"], question: "What is value?", history: [{ role: "user", content: "Discuss stocks" }] });
    // The mocked response flows through validation into the thread model.
    const items = threadItems(readGroupResult(payload));
    assert.equal(items.filter((i) => i.kind === "turn").length, 4);
  } finally { globalThis.fetch = prev; }
});

test("saved excerpt-only replies cannot hide the supported opening or contaminate follow-ups", async () => {
  const { discussionView } = await import("../src/utils/groupChat.js");
  const { historyFor } = await import("../src/utils/personaChat.js");
  const result = { turns: [
    { persona: "lynch", name: "Peter Lynch", round: 1, generator: "groq", answer: "Check earnings." },
    { persona: "munger", name: "Charlie Munger", round: 1, generator: "abstained", answer: "No evidence." },
    { persona: "lynch", name: "Peter Lynch", round: 2, generator: "abstained", answer: "No peer." },
    { persona: "munger", name: "Charlie Munger", round: 2, generator: "extractive", answer: "Compare this passage." },
  ] };
  const view = discussionView(result);
  assert.equal(view.replies.length, 0);
  assert.deepEqual(view.silent, ["Charlie Munger"]);
  assert.equal(view.openings.length, 1);
  assert.deepEqual(historyFor({ persona: "group", messages: [{ role: "assistant", result }] }, "group"),
    [{ role: "assistant", content: "Peter Lynch (R1): Check earnings." }]);
  result.turns[3] = { ...result.turns[3], generator: "groq", answer: "Lynch, earnings depend on margins." };
  assert.equal(discussionView(result).replies.length, 1);
  assert.deepEqual(discussionView(result).silent, []);
});
