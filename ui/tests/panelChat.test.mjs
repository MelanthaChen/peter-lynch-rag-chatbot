import { test } from "node:test";
import assert from "node:assert/strict";
import {
  togglePersona, selectionError, parsePersonasParam, defaultSelection, readPanelResult, groupTurns,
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

test("selection needs one AVAILABLE investor; a solo panel is allowed", () => {
  assert.equal(selectionError(["lynch", "buffett"], roster), null);
  // One available investor runs as a solo panel (backend solo fallback).
  assert.equal(selectionError(["lynch"], roster), null);
  assert.equal(selectionError(["lynch", "soros"], roster), null);
  // Zero usable picks (none chosen, or only unavailable ones) still blocks.
  assert.match(selectionError(["soros"], roster), /at least 1/);
  assert.match(selectionError([], roster), /at least 1/);
});

test("directory handoff param keeps known available ids, deduped, in order", () => {
  assert.deepEqual(parsePersonasParam("buffett,lynch", roster), ["buffett", "lynch"]);
  assert.deepEqual(parsePersonasParam("lynch,lynch,buffett", roster), ["lynch", "buffett"]);
  // Unavailable and unknown ids are dropped; nothing usable means no handoff.
  assert.deepEqual(parsePersonasParam("soros,buffett", roster), ["buffett"]);
  assert.equal(parsePersonasParam("soros", roster), null);
  assert.equal(parsePersonasParam("nobody", roster), null);
  assert.equal(parsePersonasParam("", roster), null);
  assert.equal(parsePersonasParam(null, roster), null);
  assert.equal(parsePersonasParam(undefined, roster), null);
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
