"""No provider calls, model loading or private passages."""
import asyncio
import json
import unittest
from unittest.mock import patch

import moderator
import panel
import server


class Speakers:
    remote = False

    def __init__(self):
        self.requests = []

    def is_available(self, pid):
        return True

    def round1(self, pid, question):
        return {"generator": "fixture", "answer": "Consider business quality [1].",
                "sources": [{"content": "hidden source"}]}

    def round2(self, pid, question, request):
        self.requests.append((pid, request))
        peer = request["peers"][0][0]
        reason = {2: "Consider how margins affect business quality.",
                  3: "Check the sensitivity of earnings to interest costs.",
                  4: "Debt refinancing terms put a ceiling on future growth.",
                  5: "We still lack the maturity schedule."}[request["round"]]
        return {"generator": "fixture", "answer": f"{peer}, {reason} [1]."}


class Moderation(unittest.TestCase):
    def setUp(self):
        self.group = ["lynch", "munger"]
        self.speakers = Speakers()

    def run_group(self, **kw):
        return panel.run_panel(self.group, "Discuss business quality.", self.speakers, **kw)

    def test_default_rebuttal_uses_latest_other_argument_and_prior_position(self):
        out = self.run_group()
        self.assertEqual([t["round"] for t in out["turns"]], [1, 1, 2, 2, 3, 3])
        self.assertEqual(out["stop_reason"], "complete")
        self.assertEqual(len(out["summary"]["highlights"]), 2)
        for pid, req in self.speakers.requests[2:]:
            self.assertIn("margins", req["context"])
            self.assertIn("Your earlier position", req["prompt"])
            self.assertNotIn("[1]", req["prompt"])
            self.assertNotIn("hidden source", req["prompt"])
            self.assertNotIn(panel.NAMES[pid] + ":", req["context"])
        self.assertTrue(all(t["reply_to"] != t["persona"] for t in out["turns"][2:]))

    def test_consensus_after_first_exchange(self):
        with patch.object(moderator, "review", return_value={
                "decision": "consensus", "summary": {"consensus": "Both considered margins."}}):
            out = self.run_group()
        self.assertEqual(out["stop_reason"], "consensus")
        self.assertEqual(out["turns"][-1]["round"], 2)
        self.assertIn("margins", out["summary"]["consensus"])

    def test_extensions_require_a_specific_focus_and_never_exceed_five(self):
        for focus, expected in [("", 3), ("How do interest costs affect margins?", 5)]:
            with patch.object(moderator, "review", return_value={
                    "decision": "continue", "focus": focus, "speakers": ["soros"]}):
                out = self.run_group()
            self.assertEqual(out["turns"][-1]["round"], expected)
            self.assertTrue(all(t["persona"] in self.group for t in out["turns"]))
        self.assertEqual(out["stop_reason"], "limit")
        self.assertIn("interest costs", self.speakers.requests[-1][1]["prompt"])

    def test_repetition_is_not_a_new_turn(self):
        original = self.speakers.round2
        self.speakers.round2 = lambda pid, q, req: original(pid, q, {**req, "round": 2})
        out = self.run_group()
        self.assertEqual(out["stop_reason"], "repetition")
        self.assertEqual(out["turns"][-1]["round"], 2)

    def test_continuation_skips_openings_and_honors_directed_challenge(self):
        previous = {"topic": "What is business quality?", "views": [
            {"persona": "lynch", "answer": "Look at the sales trend [4]."},
            {"persona": "munger", "answer": "Review the economics."}]}
        out = panel.run_panel(self.group, "Munger, challenge Lynch.", self.speakers, previous=previous)
        self.assertTrue(out["continued"])
        self.assertEqual([(t["persona"], t["round"]) for t in out["turns"]], [("munger", 2), ("lynch", 3)])
        first = self.speakers.requests[0][1]
        self.assertIn("sales trend", first["context"])
        self.assertNotIn("[4]", first["context"])
        self.assertIn(previous["topic"], first["prompt"])
        self.assertIn("challenge Lynch", first["prompt"])
        previous["views"][0]["persona"] = "soros"
        with self.assertRaises(ValueError):
            self.run_group(previous=previous)

    def test_stream_publishes_each_turn_before_the_final_result(self):
        req = server.PanelRequest(question="Business quality?", personas=self.group)
        async def collect():
            return [json.loads(line) async for line in server.stream_panel(req).body_iterator]
        with patch.object(panel, "BackendResponder", return_value=self.speakers):
            events = asyncio.run(collect())
        self.assertEqual(events[0]["type"], "progress")
        self.assertEqual(events[-1]["type"], "done")
        self.assertEqual([e["turn"] for e in events if e["type"] == "turn"], events[-1]["result"]["turns"])
        self.assertTrue(any(e.get("persona") == "moderator" for e in events))

    def test_remote_requires_provider_opt_in_and_omits_sources(self):
        turns = self.run_group()["turns"]
        with patch.object(moderator.chat_backend, "_complete") as send, \
             patch.object(moderator.persona_backend, "remote_enabled", return_value=False) as enabled:
            self.assertIsNone(moderator.review("Topic", turns, 3, remote=True))
            send.assert_not_called()
            enabled.return_value = True
            send.return_value = json.dumps({"decision": "continue", "focus": "Compare debt",
                                            "speakers": ["lynch", "lynch", "soros"],
                                            "unresolved": "Are margins stable?"})
            result = moderator.review("Topic", turns, 3, remote=True)
            self.assertEqual(result["speakers"], ["lynch"])
            self.assertNotIn("hidden source", send.call_args.args[0][1]["content"])
            send.return_value = "invalid"
            self.assertIsNone(moderator.review("Topic", turns, 3, remote=True))
            send.side_effect = RuntimeError("provider unavailable")
            self.assertIsNone(moderator.review("Topic", turns, 3, remote=True))
