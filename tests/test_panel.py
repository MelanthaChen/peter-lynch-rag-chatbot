"""Offline panel-orchestration tests; deterministic fakes and synthetic
indexes only -- no authentic investor material, no model downloads."""
import hashlib
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import chat_backend
import panel
import persona_backend as p
import persona_ingest as ingest
import server
from fastapi import HTTPException


class FakeResponder:
    """Records the orchestration and echoes identifiable answers."""

    def __init__(self, available, fail_r1=(), fail_r2=()):
        self.available = set(available)
        self.fail_r1, self.fail_r2 = set(fail_r1), set(fail_r2)
        self.calls = []
        self.r2_requests = {}

    def is_available(self, pid):
        return pid in self.available

    def round1(self, pid, question):
        self.calls.append(("r1", pid))
        if pid in self.fail_r1:
            raise RuntimeError("fixture round-1 failure")
        return {"answer": f"{pid} first answer", "sources": [{"content": "x"}], "generator": "fake"}

    def round2(self, pid, question, request):
        self.calls.append(("r2", pid))
        self.r2_requests[pid] = request
        if pid in self.fail_r2:
            raise RuntimeError("fixture round-2 failure")
        return {"answer": f"{pid} responds", "sources": [], "generator": "fake"}


class Orchestration(unittest.TestCase):
    def run_fake(self, personas, question="What makes a stock worth buying?", **kw):
        fake = FakeResponder(**kw)
        return panel.run_panel(personas, question, responder=fake), fake

    def test_all_round1_turns_precede_round2_in_request_order(self):
        out, fake = self.run_fake(["graham", "buffett", "lynch"],
                                  available={"graham", "buffett", "lynch"})
        self.assertEqual([t["round"] for t in out["turns"]], [1, 1, 1, 2, 2, 2])
        self.assertEqual([t["persona"] for t in out["turns"]],
                         ["graham", "buffett", "lynch", "graham", "buffett", "lynch"])
        self.assertEqual([c for c in fake.calls],
                         [("r1", "graham"), ("r1", "buffett"), ("r1", "lynch"),
                          ("r2", "graham"), ("r2", "buffett"), ("r2", "lynch")])
        self.assertEqual(out["unavailable"], [])
        self.assertEqual(out["turns"][0]["name"], "Benjamin Graham")

    def test_round2_context_holds_others_answers_labeled_not_own(self):
        _, fake = self.run_fake(["buffett", "graham", "lynch"],
                                available={"buffett", "graham", "lynch"})
        ctx = fake.r2_requests["buffett"]["context"]
        self.assertIn("Benjamin Graham: graham first answer", ctx)
        self.assertIn("Peter Lynch: lynch first answer", ctx)
        self.assertNotIn("buffett first answer", ctx)
        prompt = fake.r2_requests["buffett"]["prompt"]
        self.assertIn("Group discussion reply", prompt)
        self.assertIn("leave the moderator's own views unspecified", prompt)
        self.assertIn("graham first answer", prompt)

    def test_unknown_and_unavailable_are_reported_never_substituted(self):
        out, _ = self.run_fake(["buffett", "soros", "nobody", "lynch"],
                               available={"buffett", "lynch"})
        self.assertEqual(out["unavailable"], ["soros", "nobody"])
        self.assertEqual({t["persona"] for t in out["turns"]}, {"buffett", "lynch"})

    def test_single_available_panelist_does_not_start_a_group(self):
        out, fake = self.run_fake(["buffett", "soros"], available={"buffett"})
        self.assertEqual(out["unavailable"], ["soros"])
        self.assertEqual(out["turns"], [])
        self.assertEqual(fake.calls, [])

    def test_one_successful_opening_does_not_reply_to_itself(self):
        out, fake = self.run_fake(["buffett", "soros"], available={"buffett", "soros"},
                                  fail_r1={"soros"})
        self.assertEqual(out["unavailable"], ["soros"])
        self.assertEqual([t["round"] for t in out["turns"]], [1])
        self.assertEqual(fake.r2_requests, {})

    def test_all_seven_can_participate(self):
        out, fake = self.run_fake(list(panel.NAMES), available=panel.NAMES)
        self.assertEqual([t["persona"] for t in out["turns"] if t["round"] == 1], list(panel.NAMES))
        self.assertEqual(len(fake.r2_requests), panel.moderator.MAX_SPEAKERS)

    def test_no_available_panelists_returns_empty_transcript(self):
        out, _ = self.run_fake(["soros", "munger"], available=set())
        self.assertEqual(out["turns"], [])
        self.assertEqual(out["unavailable"], ["soros", "munger"])

    def test_round1_failure_moves_persona_to_unavailable(self):
        out, _ = self.run_fake(["buffett", "graham", "lynch"],
                               available={"buffett", "graham", "lynch"}, fail_r1={"graham"})
        self.assertEqual(out["unavailable"], ["graham"])
        self.assertEqual([t["persona"] for t in out["turns"]],
                         ["buffett", "lynch", "buffett", "lynch"])

    def test_round2_failure_keeps_the_round1_turn(self):
        out, _ = self.run_fake(["buffett", "graham"],
                               available={"buffett", "graham"}, fail_r2={"graham"})
        self.assertEqual([(t["persona"], t["round"]) for t in out["turns"]],
                         [("buffett", 1), ("graham", 1), ("buffett", 2)])
        self.assertEqual(out["unavailable"], [])

    def test_duplicates_and_case_are_normalized(self):
        out, fake = self.run_fake([" Buffett ", "buffett", "GRAHAM"],
                                  available={"buffett", "graham"})
        self.assertEqual([c for c in fake.calls if c[0] == "r1"],
                         [("r1", "buffett"), ("r1", "graham")])
        self.assertEqual(out["unavailable"], [])

    def test_validation(self):
        fake = FakeResponder(available={"buffett", "graham"})
        for personas, question in [(["buffett", "graham"], " "), ([], "Q?"), ("buffett", "Q?"),
                                   (["buffett", 3], "Q?"), (["buffett", "graham"], "x" * 4001),
                                   (["buffett", " "], "Q?"), (["buffett", " BUFFETT "], "Q?")]:
            with self.assertRaises(ValueError):
                panel.run_panel(personas, question, responder=fake)


class TextHelpers(unittest.TestCase):
    def test_truncate_prefers_sentence_boundary_and_marks_cut(self):
        text = "First sentence here. Second sentence runs on and on and on."
        out = panel.truncate(text, 30)
        self.assertTrue(out.startswith("First sentence here."))
        self.assertIn("…", out)
        self.assertEqual(panel.truncate("short", 30), "short")

    def test_context_caps_per_speaker_and_total(self):
        pairs = [("A A", "word " * 500), ("B B", "term " * 500), ("C C", "text " * 500)]
        ctx = panel.discussion_context(pairs)
        self.assertLessEqual(len(ctx), panel.CONTEXT_CHARS)
        for line in ctx.split("\n"):
            self.assertLessEqual(len(line), panel.PER_SPEAKER_CHARS + 8)

    def test_full_group_keeps_every_peer_and_strips_peer_citations(self):
        opening = [{"name": name, "persona": pid, "answer": "[1] " + "argument " * 200,
                    "generator": "fake"} for pid, name in panel.NAMES.items()]
        request = panel.round2_request("lynch", "Discuss.", opening)
        for name in list(panel.NAMES.values())[1:]:
            self.assertIn(name, request["prompt"])
        self.assertNotIn("Peter Lynch", request["prompt"])
        self.assertNotIn("[1]", request["prompt"])
        self.assertLessEqual(len(request["context"]), panel.CONTEXT_CHARS)

    def test_source_excerpt_cannot_pass_as_a_response_even_with_shared_terms(self):
        request = {"peers": [("Peter Lynch", "Review the market price and cash flow.")]}
        result = {"generator": "extractive", "answer": "Market price and cash flow.",
                  "sources": [{"content": "Market price and cash flow."}]}
        reply = panel.discussion_reply(result, request)
        self.assertEqual(reply["generator"], "abstained")
        self.assertEqual(reply["sources"], [])
        self.assertNotIn("Compare", reply["answer"])

    def test_buying_and_risk_have_distinct_anchored_sources(self):
        question = "Discuss when to buy a stock and how to manage risk."
        facets = panel.search_facets("munger", question)
        self.assertEqual(len(facets), 3)
        self.assertFalse(panel.search_facets("munger", "How do incentives affect decisions?"))
        self.assertFalse(panel.search_facets("buffett", question))
        noise = {"chunk_id": "0", "answer": "The market sets the price."}
        relevant = [{"chunk_id": str(i), "answer": " ".join(sorted(words))}
                    for i, (_, words) in enumerate(facets, 1)]
        with patch.object(p, "candidates", return_value=[noise, *relevant]):
            docs = p.discussion_candidates("munger", question, facets)
        self.assertEqual([d["chunk_id"] for d in docs], ["1", "2", "3"])
        self.assertNotIn("focus_query", relevant[0])

    def test_retrieval_query_adds_few_terms_and_skips_names_and_stopwords(self):
        q = panel.retrieval_query("What is value?",
                                  ["Buffett Buffett Buffett cash cash cash the the the"])
        added = q.replace("What is value?", "").split()
        self.assertLessEqual(len(added), panel.MAX_ADDED_TERMS)
        self.assertIn("cash", added)
        self.assertNotIn("buffett", added)
        self.assertNotIn("the", added)


class Endpoint(unittest.TestCase):
    def test_panel_route_registered(self):
        routes = {(r.path, m) for r in server.app.routes for m in getattr(r, "methods", [])}
        self.assertIn(("/api/panel", "POST"), routes)

    def test_panel_requires_two_to_seven_ids(self):
        for personas in (["buffett"], ["lynch", "LYNCH"], [*panel.NAMES, "lynch"]):
            with self.assertRaises(HTTPException) as err:
                server.panel(server.PanelRequest(personas=personas, question="Q?"))
            self.assertEqual(err.exception.status_code, 422)

    def test_panel_blank_question_is_422(self):
        with self.assertRaises(HTTPException) as err:
            server.panel(server.PanelRequest(personas=["buffett", "graham"], question="  "))
        self.assertEqual(err.exception.status_code, 422)

    def test_panel_endpoint_delegates_to_orchestration(self):
        sentinel = {"question": "Q?", "turns": [], "unavailable": []}
        with patch.object(panel, "run_panel", return_value=sentinel) as run:
            out = server.panel(server.PanelRequest(personas=["buffett", "graham"], question="Q?"))
        self.assertIs(out, sentinel)
        run.assert_called_once_with(["buffett", "graham"], "Q?", history=[])

    def test_panel_endpoint_forwards_prior_messages(self):
        history = [{"role": "user", "content": "What is value?"}]
        with patch.object(panel, "run_panel") as run:
            server.panel(server.PanelRequest(personas=["buffett", "graham"],
                                             question="How is it measured?", history=history))
        run.assert_called_once_with(["buffett", "graham"], "How is it measured?", history=history)


class GroupRouting(unittest.TestCase):
    def setUp(self):
        self.history = [{"role": "user", "content": "What is value?"},
                        {"role": "assistant", "content": "Private passage"}]
        self.roster = {"personas": [{"id": pid, "available": True} for pid in panel.NAMES]}

    def test_followup_rewrites_once_and_passes_context_separately_from_evidence(self):
        with patch.object(p, "catalog", return_value=self.roster), \
             patch.object(p, "remote_enabled", return_value=True), \
             patch.object(chat_backend, "search_question", return_value="intrinsic value") as rewrite, \
             patch.object(chat_backend, "ask", return_value={"answer": "A business has assets."}) as ask:
            panel.run_panel(["buffett", "graham"], "Debate that.", history=self.history)
        rewrite.assert_called_once_with("Debate that.", self.history, group=True, allow_remote=True)
        self.assertEqual(ask.call_count, 4)
        for call in ask.call_args_list:
            self.assertEqual(call.args[1], self.history)
            self.assertTrue(call.kwargs["search_query"].startswith("intrinsic value"))
            self.assertNotIn("Private passage", call.kwargs["search_query"])
        self.assertIn("Benjamin Graham: A business has assets.", ask.call_args_list[2].args[0])
        self.assertIn("Warren Buffett: A business has assets.", ask.call_args_list[3].args[0])

    def test_lynch_cannot_send_private_peer_text_without_opt_in(self):
        with patch.object(p, "catalog", return_value=self.roster), \
             patch.object(p, "remote_enabled", return_value=False), \
             patch.object(chat_backend, "ask", return_value={"answer": "Private text."}) as ask:
            panel.run_panel(["lynch", "graham"], "Discuss.", history=self.history)
        first, second = [c for c in ask.call_args_list if c.kwargs["persona"] == "lynch"]
        self.assertEqual(first.args[1], [self.history[0]])
        self.assertIn("Private text.", second.args[0])
        self.assertFalse(second.kwargs["allow_remote"])

    def test_retries_original_topic_if_peer_terms_block_retrieval(self):
        miss = {"answer": "Insufficient evidence.", "generator": "abstained"}
        answer = {"answer": "Evidence about value.", "generator": "fake"}
        with patch.object(p, "catalog", return_value=self.roster), \
             patch.object(p, "remote_enabled", return_value=False), \
             patch.object(chat_backend, "ask", side_effect=[answer, answer, miss, answer, answer]) as ask:
            response = panel.run_panel(["buffett", "graham"], "Discuss risk.")
        self.assertIn("value", ask.call_args_list[2].kwargs["search_query"])
        self.assertEqual(ask.call_args_list[3].kwargs["search_query"], "Discuss risk.")
        self.assertEqual(ask.call_args_list[2].args[0], ask.call_args_list[3].args[0])
        self.assertEqual(response["turns"][2]["answer"], answer["answer"])

    def test_downturn_rephrasing_keeps_generation_prompt_and_other_topics_intact(self):
        question = "Compare your approaches to a falling market. Where do you disagree?"
        miss = {"answer": "Insufficient evidence.", "generator": "abstained"}
        hit = {"answer": "Consider price volatility.", "generator": "extractive"}
        with patch.object(p, "catalog", return_value=self.roster), \
             patch.object(p, "remote_enabled", return_value=False), \
             patch.object(chat_backend, "ask", side_effect=[miss, hit, miss]) as ask:
            self.assertEqual(panel.BackendResponder(question, []).round1("munger", question), hit)
            self.assertEqual(panel.BackendResponder("What is a moat?", []).round1("munger", "What is a moat?"), miss)
        first, retry, other = ask.call_args_list
        self.assertIn(question, first.args[0])
        self.assertEqual(retry.args[0], first.args[0])
        self.assertEqual(retry.kwargs["search_query"], panel.DOWNTURN_QUERY)
        self.assertEqual(other.kwargs["search_query"], "What is a moat?")

    def test_recovered_speaker_can_receive_a_response_after_missing_the_opening(self):
        miss = {"answer": "No evidence.", "generator": "abstained"}
        lynch = {"answer": "Look for an attractive price.", "generator": "groq"}
        munger = {"answer": "Lynch, price depends on business quality [1].", "generator": "groq"}
        reply = {"answer": "Munger, I judge business quality by earnings.", "generator": "groq"}
        with patch.object(p, "catalog", return_value=self.roster), \
             patch.object(p, "remote_enabled", return_value=False), \
             patch.object(panel.moderator, "review", return_value={"decision": "explained"}), \
             patch.object(chat_backend, "ask", side_effect=[lynch, miss, munger, reply]) as ask:
            response = panel.run_panel(["lynch", "munger"], "Discuss when to buy a stock and how to manage risk.")
        self.assertEqual([t["persona"] for t in response["turns"]], ["lynch", "munger", "munger", "lynch"])
        self.assertIn("Charlie Munger: Lynch, price depends", ask.call_args.args[0])
        self.assertNotIn("[1]", ask.call_args.args[0])
        self.assertTrue(ask.call_args_list[1].kwargs["search_facets"])
        self.assertEqual(ask.call_args_list[1].kwargs["search_facets"], ask.call_args_list[2].kwargs["search_facets"])

    def test_no_peer_means_no_empty_reply_or_self_response(self):
        miss = {"answer": "No evidence.", "generator": "abstained"}
        with patch.object(p, "catalog", return_value=self.roster), \
             patch.object(p, "remote_enabled", return_value=False), \
             patch.object(chat_backend, "ask", return_value=miss) as ask:
            response = panel.run_panel(["lynch", "munger"], "Discuss risk.")
        self.assertEqual(ask.call_count, 2)
        self.assertEqual([t["round"] for t in response["turns"]], [1, 1])

    def test_round_two_rejects_a_generic_answer_without_a_peer_connection(self):
        request = {"peers": [("Warren Buffett", "Look at cash flow.")], "opening": "Earlier evidence."}
        unrelated = {"answer": "Here is what you would do.", "generator": "groq",
                     "sources": [{"content": "Watch inflation."}]}
        self.assertEqual(panel.discussion_reply(unrelated, request)["generator"], "abstained")
        named = {**unrelated, "answer": "Buffett's point on cash flow raises a related question."}
        self.assertEqual(panel.discussion_reply(named, request), named)
        translated = {**named, "answer": "巴菲特提到的现金流也影响估值。"}
        self.assertEqual(panel.discussion_reply(translated, request), translated)

    def test_opening_falls_back_when_local_model_echoes_instructions(self):
        result = {"generator": "flan-t5-base", "answer": "Give the moderator's point of view.",
                  "sources": [{"content": "Q: What to check?\nA: Compare earnings and debt."}]}
        grounded = panel.grounded_opening(result)
        self.assertEqual(grounded["generator"], "extractive")
        self.assertEqual(grounded["answer"], "“Compare earnings and debt.” [1].")


class SyntheticIndexIntegration(unittest.TestCase):
    """Real BackendResponder over tiny synthetic FAISS/BM25 indexes with a
    deterministic encoder (the pattern from test_persona_ingest.py), plus a
    stubbed Lynch route. Verifies the wiring, not semantic quality."""

    FIXTURES = {
        "buffett": "Intrinsic value is the discounted cash a business can distribute. "
                   "Owners look at cash and value over the long run.",
        "graham": "Intrinsic value is estimated from facts, and a margin of safety "
                  "protects the buyer when the estimate of value is wrong.",
    }

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        base = Path(self.tmp.name).resolve()
        self.src, self.idx = base / "src", base / "idx"
        self.src.mkdir()
        env = patch.dict(os.environ, {"PERSONA_INDEX_ROOT": str(self.idx),
                                      "PERSONA_GENERATOR": "extractive"})
        env.start()
        self.addCleanup(env.stop)

        import numpy as np

        class Tokenizer:
            def num_special_tokens_to_add(self, pair=False):
                return 2

            def encode(self, t, **kwargs):
                return t.split()

            def decode(self, ids, **kwargs):
                return " ".join(ids)

        class Encoder:
            max_seq_length = 256
            tokenizer = Tokenizer()

            def get_sentence_embedding_dimension(self):
                return 384

            def encode(self, windows, **kwargs):
                vectors = np.zeros((len(windows), 384), dtype="float32")
                for i, w in enumerate(windows):
                    vectors[i, 0 if "intrinsic" in w else 1] = 1.0
                return vectors

        self.encoder = Encoder()
        for pid, body in self.FIXTURES.items():
            path = self.src / f"{pid}.txt"
            path.write_text(body, encoding="utf-8")
            record = dict(persona=pid, path=path.name, source_url=f"https://example.invalid/{pid}",
                          label=f"Synthetic fixture: {pid}", rights="original-owned",
                          rights_reference="QA fixture authored for this test",
                          sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                          source_author="QA fixture writer", attribution="interpretive")
            def writer(stage, docs, model, _enc=self.encoder):
                ingest._indexes(stage, docs, model, encoder=_enc)
            ingest.build({"sources": [record]}, self.src, self.idx, pid, writer=writer)

    def test_panel_over_synthetic_indexes(self):
        lynch_reply = {"answer": "Lynch fixture answer about knowing the story.",
                       "sources": [{"content": "Q/A fixture", "source": "qa_psychology", "page": None}],
                       "generator": "fake"}
        with patch.object(p, "encoder", return_value=self.encoder), \
             patch.object(chat_backend, "_ask_local", return_value=lynch_reply):
            out = panel.run_panel(["buffett", "graham", "lynch", "soros"],
                                  "What is intrinsic value?")
        self.assertEqual(out["unavailable"], ["soros"])
        self.assertEqual([t["round"] for t in out["turns"]], [1, 1, 1, 2, 2, 2])
        self.assertEqual([t["persona"] for t in out["turns"]],
                         ["buffett", "graham", "lynch"] * 2)
        r1 = {t["persona"]: t for t in out["turns"] if t["round"] == 1}
        for pid in ("buffett", "graham"):
            self.assertEqual(r1[pid]["generator"], "extractive")
            self.assertTrue(r1[pid]["sources"])
            self.assertEqual(r1[pid]["sources"][0]["persona"], pid)
            self.assertIn("intrinsic", r1[pid]["answer"].lower())
        self.assertEqual(r1["lynch"]["answer"], lynch_reply["answer"])
        # Round 2 turns exist for every round-1 panelist (a persona whose
        # fresh retrieval finds nothing abstains in its turn, by design).
        self.assertEqual({t["persona"] for t in out["turns"] if t["round"] == 2},
                         {"buffett", "graham", "lynch"})


if __name__ == "__main__":
    unittest.main()
