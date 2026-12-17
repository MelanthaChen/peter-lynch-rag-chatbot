import { test } from "node:test";
import assert from "node:assert/strict";
import {
  togglePersona, selectionError, defaultSelection, readPanelResult, groupTurns,
} from "../src/utils/panelChat.js";
import { runPanel } from "../src/services/api.js";

const roster = [
  { id: "lynch", name: "Peter Lynch", available: true },
  { id: "buffett", name: "Warren Buffett", available: true },
  { id: "soros", name: "George Soros", available: false },
];

test("toggle adds and removes, never exceeding the panel maximum", () => {
  assert.deepEqual(togglePersona(["lynch"], "buffett"), ["lynch", "buffett"]);
  assert.deepEqual(togglePersona(["lynch", "buffett"], "lynch"), ["buffett"]);
  const full = ["a", "b", "c", "d", "e", "f", "g"];
  assert.deepEqual(togglePersona(full, "h"), full);
});

test("selection needs two AVAILABLE investors; unavailable picks do not count", () => {
  assert.equal(selectionError(["lynch", "buffett"], roster), null);
  assert.match(selectionError(["lynch"], roster), /at least 2/);
  assert.match(selectionError(["lynch", "soros"], roster), /at least 2/);
  assert.match(selectionError([], roster), /at least 2/);
});

test("default selection is Lynch plus the first other available investor", () => {
  assert.deepEqual(defaultSelection(roster), ["lynch", "buffett"]);
  assert.deepEqual(defaultSelection(roster.slice(1)), ["buffett"]);
  assert.deepEqual(defaultSelection([{ id: "soros", name: "S", available: false }]), []);
});

test("panel results are shape-checked before rendering", () => {
  const ok = { question: "Q?", unavailable: ["soros"], turns: [
    { persona: "lynch", name: "Peter Lynch", round: 1, answer: "a", sources: [] },
  ] };
  assert.equal(readPanelResult(ok), ok);
  for (const bad of [null, {}, { turns: [], unavailable: "x" },
                     { turns: [{ persona: "lynch", round: 3, answer: "a" }], unavailable: [] },
                     { turns: [{ persona: "lynch", name: "L", round: 1, answer: 4 }], unavailable: [] }])
    assert.throws(() => readPanelResult(bad));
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
});

test("panel API posts the selection and question to /api/panel", async () => {
  const prev = globalThis.fetch;
  const calls = [];
  try {
    globalThis.fetch = async (path, opts) => { calls.push({ path, opts }); return { ok: true, json: async () => ({}) }; };
    await runPanel(["lynch", "buffett"], "What is value?");
    assert.equal(calls[0].path, "/api/panel");
    assert.deepEqual(JSON.parse(calls[0].opts.body), { personas: ["lynch", "buffett"], question: "What is value?" });
  } finally { globalThis.fetch = prev; }
});
