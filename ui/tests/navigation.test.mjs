import { test } from "node:test";
import assert from "node:assert/strict";
import { NAVBAR_LINKS } from "../src/utils/navigation.js";

test("Ask Expert is the only chat destination in the main navigation", () => {
  assert.deepEqual(NAVBAR_LINKS.map((l) => l.label),
    ["Home", "Ask Expert", "Ratio Dashboard", "Long / Short"]);
  assert.deepEqual(NAVBAR_LINKS.map((l) => l.to),
    ["/", "/chat", "/dashboard", "/long-short"]);
});
