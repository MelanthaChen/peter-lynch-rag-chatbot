import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, buildCards, filterByCategory, initialsOf } from "../src/utils/experts.js";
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

test("all seven roster rows become directory cards with category and description", () => {
  const cards = buildCards(roster);
  assert.equal(cards.length, 7);
  assert.deepEqual(cards.map((c) => c.id),
    ["lynch", "buffett", "munger", "graham", "soros", "wyckoff", "livermore"]);
  assert.deepEqual(cards.map((c) => c.category),
    ["Growth", "Value", "Value", "Value", "Macro", "Technical", "Technical"]);
  for (const card of cards) {
    assert.equal(card.name, roster.find((r) => r.id === card.id).name);
    assert.ok(card.description.length > 0, `${card.id} needs a description`);
    assert.equal(card.selectable, true);
  }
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

test("unavailable roster rows render as non-selectable cards", () => {
  const mixed = roster.map((r) => (r.id === "soros" ? { ...r, available: false } : r));
  const cards = buildCards(mixed);
  const soros = cards.find((c) => c.id === "soros");
  assert.equal(soros.available, false);
  assert.equal(soros.selectable, false);
  assert.equal(cards.find((c) => c.id === "lynch").selectable, true);
});

test("monogram initials use first and last name parts", () => {
  assert.equal(initialsOf("Peter Lynch"), "PL");
  assert.equal(initialsOf("Richard D. Wyckoff"), "RW");
  assert.equal(initialsOf("Livermore"), "L");
});
