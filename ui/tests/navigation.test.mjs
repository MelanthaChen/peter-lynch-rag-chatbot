import { test } from "node:test";
import assert from "node:assert/strict";
import { NAVBAR_LINKS } from "../src/utils/navigation.js";

test("Ask Expert starts with a blank chat, Group Chat has its own entry", () => {
  assert.deepEqual(NAVBAR_LINKS.map((l) => l.label),
    ["Home", "Ask Expert", "Group Chat", "Ratio Dashboard", "Long / Short"]);
  assert.deepEqual(NAVBAR_LINKS.map((l) => l.to),
    ["/", "/chat", "/group-chat", "/dashboard", "/long-short"]);
});
