import { test } from "node:test";
import assert from "node:assert/strict";
import { readRoster, ownerOf, chatTarget, addToChat, historyFor, sourceLink } from "../src/utils/personaChat.js";
import { fetchPersonas, sendMessage } from "../src/services/api.js";

test("roster preserves backend order, names and unavailable states", () => {
  const rows=[{id:"other",name:"A new investor",available:false},{id:"lynch",name:"Peter Lynch",available:true}];
  assert.deepEqual(readRoster({personas:rows}),rows);
  for (const payload of [null,{personas:[]},{personas:[...rows, rows[0]]},{personas:[{...rows[0],available:"yes"}]}])
    assert.throws(()=>readRoster(payload));
});

test("legacy conversations belong only to Lynch; failures and local fields never enter history", () => {
  const chat={id:"old", messages:[{role:"user",content:"q",extra:"ignore"},{role:"assistant",content:"bad",error:true}]};
  assert.equal(ownerOf(chat),"lynch");
  assert.deepEqual(historyFor(chat,"neutral"),[]);
  assert.deepEqual(historyFor(chat,"other"),[]);
  assert.deepEqual(historyFor(chat,"lynch"),[{role:"user",content:"q"}]);
});

test("late responses only update the originating conversation, not a newly selected or deleted chat", () => {
  const a={id:"a",persona:"lynch",messages:[]}, b={id:"b",persona:"other",messages:[]};
  const reply={role:"assistant",content:"for A"};
  const chats=addToChat([a,b],"a","lynch",reply);
  assert.deepEqual(chats[0].messages,[reply]); assert.equal(chats[1],b);
  assert.deepEqual(addToChat([b],"a","lynch",reply),[b]);
  assert.deepEqual(addToChat([a,b],"b","lynch",reply),[a,b]);
});

test("source links permit ordinary web URLs, not scripts, credentials or relative paths", () => {
  assert.equal(sourceLink("https://example.com/work"),"https://example.com/work");
  for (const raw of [null,{}, "javascript:alert(1)", "data:text/plain,...","https://a:b@example.com/","/on-this-site"])
    assert.equal(sourceLink(raw),null);
});

test("API calls use the roster endpoint and an explicit investor; omitted persona is neutral", async () => {
  const prev=globalThis.fetch;
  const calls=[];
  try {
    globalThis.fetch=async (path,opts)=>{calls.push({path,opts});return {ok:true,json:async()=>({})}};
    await fetchPersonas(); await sendMessage("q",[],"other"); await sendMessage("general");
    assert.equal(calls[0].path,"/api/personas");
    assert.deepEqual(JSON.parse(calls[1].opts.body),{question:"q",history:[],persona:"other"});
    assert.equal(JSON.parse(calls[2].opts.body).persona,"neutral");
  } finally {globalThis.fetch=prev}
});

test("blank chat is always neutral and bookmarked chats keep their participants", () => {
  const target = (query, active) => chatTarget(new URLSearchParams(query), active);
  assert.deepEqual(target(""), { persona: "neutral", participants: [] });
  assert.equal(target("q=Question").persona, "neutral");
  assert.equal(target("persona=munger").persona, "munger");
  assert.equal(target("persona=unknown").persona, "unknown");
  assert.deepEqual(target("personas=buffett,graham"), { persona: "group", participants: ["buffett", "graham"] });
  assert.deepEqual(target("persona=soros", { persona: "group", participants: ["lynch", "munger"] }),
    { persona: "group", participants: ["lynch", "munger"] });
  assert.deepEqual(target("personas=buffett,graham", { id: "legacy" }), { persona: "lynch", participants: [] });
});

test("group follow-ups have bounded, labelled context and omit source metadata and failures", () => {
  const turns = [1, 2].flatMap((round) => Array.from({ length: 7 }, (_, i) => ({
    round, name: "Investor " + i, answer: "A".repeat(2000), sources: [{ content: "private excerpt" }],
  })));
  const chat = { persona: "group", messages: [
    { role: "user", content: "Discuss risk" }, { role: "assistant", result: { turns } },
    { role: "assistant", content: "failure", error: true },
  ] };
  const history = historyFor(chat, "group");
  assert.equal(history.length, 2);
  assert.match(history[1].content, /Investor 0 \(R1\)/);
  assert.match(history[1].content, /Investor 6 \(R2\)/);
  assert.doesNotMatch(history[1].content, /private excerpt|failure/);
  assert.ok(history[1].content.length <= 1500);
  assert.deepEqual(historyFor(chat, "neutral"), []);
  assert.deepEqual(historyFor(chat, "lynch"), []);
});
