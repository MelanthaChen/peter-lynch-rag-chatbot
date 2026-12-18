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
        self.assertFalse(fake.r2_requests["buffett"]["solo"])
        prompt = fake.r2_requests["buffett"]["prompt"]
        self.assertIn("Panel discussion", prompt)
        self.assertIn("graham first answer", prompt)

    def test_unknown_and_unavailable_are_reported_never_substituted(self):
        out, _ = self.run_fake(["buffett", "soros", "nobody", "lynch"],
                               available={"buffett", "lynch"})
        self.assertEqual(out["unavailable"], ["soros", "nobody"])
        self.assertEqual({t["persona"] for t in out["turns"]}, {"buffett", "lynch"})

    def test_single_available_panelist_gets_solo_second_look(self):
        out, fake = self.run_fake(["buffett", "soros"], available={"buffett"})
        self.assertEqual(out["unavailable"], ["soros"])
        self.assertEqual([t["round"] for t in out["turns"]], [1, 2])
        req = fake.r2_requests["buffett"]
        self.assertTrue(req["solo"])
        self.assertIn("buffett first answer", req["context"])
        self.assertIn("only panelist", req["prompt"])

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
        for personas, question in [(["buffett"], " "), ([], "Q?"), ("buffett", "Q?"),
                                   (["buffett", 3], "Q?"), (["buffett"], "x" * 4001)]:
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

    def test_panel_requires_one_to_seven_ids(self):
        for personas in ([], ["a"] * 8):
            with self.assertRaises(HTTPException) as err:
                server.panel(server.PanelRequest(personas=personas, question="Q?"))
            self.assertEqual(err.exception.status_code, 422)

    def test_panel_solo_persona_delegates(self):
        # Group Chat allows a single selected investor; panel.py's solo
        # fallback gives them a second-look round against their own answer.
        sentinel = {"question": "Q?", "turns": [], "unavailable": []}
        with patch.object(panel, "run_panel", return_value=sentinel) as run:
            out = server.panel(server.PanelRequest(personas=["buffett"], question="Q?"))
        self.assertIs(out, sentinel)
        run.assert_called_once_with(["buffett"], "Q?")

    def test_panel_blank_question_is_422(self):
        with self.assertRaises(HTTPException) as err:
            server.panel(server.PanelRequest(personas=["buffett", "graham"], question="  "))
        self.assertEqual(err.exception.status_code, 422)

    def test_panel_endpoint_delegates_to_orchestration(self):
        sentinel = {"question": "Q?", "turns": [], "unavailable": []}
        with patch.object(panel, "run_panel", return_value=sentinel) as run:
            out = server.panel(server.PanelRequest(personas=["buffett", "graham"], question="Q?"))
        self.assertIs(out, sentinel)
        run.assert_called_once_with(["buffett", "graham"], "Q?")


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
