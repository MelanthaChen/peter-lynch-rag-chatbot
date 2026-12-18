import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DIRECTORY_LINK, CHAT_LINK, GROUP_CHAT_LINK, SHELL_LINKS, NAVBAR_LINKS,
} from "../src/utils/navigation.js";

// The user's IA: no standalone "Panel" anywhere in navigation, the 1:1 view
// is "Chat" (not "Ask Lynch" — it is not only Lynch anymore), and the
// multi-persona view is "Group Chat" at /group-chat.

test("chat page top bar: Experts, Chat, Group Chat, Stock Dashboard, Clusters", () => {
  assert.deepEqual(NAVBAR_LINKS.map((l) => l.label),
    ["Experts", "Chat", "Group Chat", "Stock Dashboard", "Clusters"]);
  assert.deepEqual(NAVBAR_LINKS.map((l) => l.to),
    ["/", "/chat", "/group-chat", "/dashboard", "/long-short"]);
});

test("app sidebar below the Experts list: Group Chat, Stock Dashboard, Clusters", () => {
  assert.deepEqual(SHELL_LINKS.map((l) => l.label), ["Group Chat", "Stock Dashboard", "Clusters"]);
  assert.deepEqual(SHELL_LINKS.map((l) => l.to), ["/group-chat", "/dashboard", "/long-short"]);
});

test("no nav label or route mentions a panel or Ask Lynch", () => {
  for (const link of [...NAVBAR_LINKS, ...SHELL_LINKS, DIRECTORY_LINK, CHAT_LINK, GROUP_CHAT_LINK]) {
    assert.ok(!/panel/i.test(link.label), `label "${link.label}" must not mention a panel`);
    assert.ok(!/panel/i.test(link.to), `route "${link.to}" must not mention a panel`);
    assert.notEqual(link.label, "Ask Lynch");
  }
  assert.equal(CHAT_LINK.label, "Chat");
  assert.equal(GROUP_CHAT_LINK.to, "/group-chat");
  assert.equal(DIRECTORY_LINK.to, "/");
});
