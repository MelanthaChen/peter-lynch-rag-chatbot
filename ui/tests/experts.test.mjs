import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CATEGORIES, buildCards, filterByCategory, toggleTray, groupChatEnabled,
  groupChatPath, readTray, writeTray, pruneTray, initialsOf, sidebarExperts,
} from "../src/utils/experts.js";

// Roster fixture in backend order (persona_backend catalog), all available.
const roster = [
  { id: "lynch", name: "Peter Lynch", available: true },
  { id: "buffett", name: "Warren Buffett", available: true },
  { id: "munger", name: "Charlie Munger", available: true },
  { id: "graham", name: "Benjamin Graham", available: true },
  { id: "soros", name: "George Soros", available: true },
  { id: "wyckoff", name: "Richard D. Wyckoff", available: true },
  { id: "livermore", name: "Jesse Livermore", available: true },
];

test("all seven roster rows become directory cards with chip and description", () => {
  const cards = buildCards(roster);
  assert.equal(cards.length, 7);
  assert.deepEqual(cards.map((c) => c.id),
    ["lynch", "buffett", "munger", "graham", "soros", "wyckoff", "livermore"]);
  assert.deepEqual(cards.map((c) => c.chip),
    ["Growth", "Value", "Value", "Value", "Macro", "Technical", "Technical"]);
  for (const card of cards) {
    assert.equal(card.name, roster.find((r) => r.id === card.id).name);
    assert.ok(card.description.length > 0, `${card.id} needs a description`);
    assert.equal(card.selectable, true);
    assert.equal(card.openable, true);
  }
  assert.equal(cards[0].description, "Growth investor. Invest in what you know, hunting tenbaggers.");
  assert.equal(cards[6].description, "Momentum trading pioneer of Reminiscences of a Stock Operator.");
  assert.deepEqual(CATEGORIES, ["All", "Value", "Growth", "Macro", "Technical"]);
});

test("category filter narrows the grid: Value 3, Growth 1, Macro 1, Technical 2", () => {
  const cards = buildCards(roster);
  assert.deepEqual(filterByCategory(cards, "Value").map((c) => c.id), ["buffett", "munger", "graham"]);
  assert.deepEqual(filterByCategory(cards, "Growth").map((c) => c.id), ["lynch"]);
  assert.deepEqual(filterByCategory(cards, "Macro").map((c) => c.id), ["soros"]);
  assert.deepEqual(filterByCategory(cards, "Technical").map((c) => c.id), ["wyckoff", "livermore"]);
  assert.equal(filterByCategory(cards, "All").length, 7);
  assert.equal(filterByCategory(cards, undefined).length, 7);
});

test("tray toggle adds, then removes, preserving insertion order", () => {
  assert.deepEqual(toggleTray([], "buffett"), ["buffett"]);
  assert.deepEqual(toggleTray(["buffett"], "graham"), ["buffett", "graham"]);
  assert.deepEqual(toggleTray(["buffett", "graham"], "buffett"), ["graham"]);
  assert.deepEqual(toggleTray(["buffett", "graham"], "graham"), ["buffett"]);
});

test("group chat is disabled at zero selected and enabled from one up", () => {
  assert.equal(groupChatEnabled([]), false);
  assert.equal(groupChatEnabled(["lynch"]), true); // solo second-look fallback
  assert.equal(groupChatEnabled(["lynch", "buffett"]), true);
  assert.equal(groupChatPath(["buffett", "graham"]), "/group-chat?personas=buffett,graham");
  assert.equal(groupChatPath(["lynch"]), "/group-chat?personas=lynch");
});

test("sidebar Experts section lists all seven in roster order, unavailable not clickable", () => {
  const rows = sidebarExperts(roster);
  assert.deepEqual(rows.map((r) => r.id),
    ["lynch", "buffett", "munger", "graham", "soros", "wyckoff", "livermore"]);
  assert.ok(rows.every((r) => r.available && r.clickable));
  const mixed = roster.map((r) => (r.id === "wyckoff" ? { ...r, available: false } : r));
  const mixedRows = sidebarExperts(mixed);
  assert.equal(mixedRows.length, 7);
  assert.deepEqual(mixedRows.find((r) => r.id === "wyckoff"),
    { id: "wyckoff", name: "Richard D. Wyckoff", available: false, clickable: false });
  assert.equal(mixedRows.find((r) => r.id === "lynch").clickable, true);
  assert.deepEqual(sidebarExperts(null), []);
  assert.deepEqual(sidebarExperts(undefined), []);
});

test("unavailable roster rows render as non-selectable, non-openable cards", () => {
  const mixed = roster.map((r) => (r.id === "soros" ? { ...r, available: false } : r));
  const cards = buildCards(mixed);
  const soros = cards.find((c) => c.id === "soros");
  assert.equal(soros.available, false);
  assert.equal(soros.selectable, false);
  assert.equal(soros.openable, false);
  assert.equal(cards.find((c) => c.id === "lynch").selectable, true);
  // Pruning drops unavailable and unknown ids from a persisted tray.
  assert.deepEqual(pruneTray(["soros", "lynch", "nobody"], mixed), ["lynch"]);
});

test("tray persistence round-trips and rejects garbage", () => {
  assert.deepEqual(readTray(writeTray(["buffett", "graham"])), ["buffett", "graham"]);
  assert.deepEqual(readTray(writeTray([])), []);
  assert.deepEqual(readTray(null), []);
  assert.deepEqual(readTray("not json"), []);
  assert.deepEqual(readTray('{"a":1}'), []);
  assert.deepEqual(readTray('["buffett", 4, "Bad Id", "buffett"]'), ["buffett"]);
});

test("monogram initials use first and last name parts", () => {
  assert.equal(initialsOf("Peter Lynch"), "PL");
  assert.equal(initialsOf("Richard D. Wyckoff"), "RW");
  assert.equal(initialsOf("Livermore"), "L");
});
