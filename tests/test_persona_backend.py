"""Offline contract tests; no model or authentic investor material is used."""
import hashlib
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, Mock
from fastapi import HTTPException
import chat_backend
import persona_backend as p
import server


class Contracts(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/"buffett"/"index"
        self.path.mkdir(parents=True)
        ev=patch.dict(os.environ, {"PERSONA_INDEX_ROOT":self.tmp.name,"PERSONA_GENERATOR":"extractive"})
        ev.start()
        self.addCleanup(ev.stop)
        self.doc={"persona":"buffett","question":"Synthetic fixture","answer":"Copper gauges indicate temperature. That is the test fixture.",
                  "source_file":"fixture.txt","source_url":"https://example.org/fixture","label":"Independent test fixture",
                  "chunk_id":"demo","source_author":"Test author","attribution":"first_party"}
        for name in p.ARTIFACTS:
            (self.path/name).write_bytes(b"fixture" if name!="docs.jsonl" else (json.dumps(self.doc)+"\n").encode())
        self.meta={"format_version":1,"persona":"buffett","embedding_model":p.MODEL,"embedding_dim":384,"total_docs":1,
                   "sha256":{n:hashlib.sha256((self.path/n).read_bytes()).hexdigest() for n in p.ARTIFACTS}}
        self.write_meta()

    def write_meta(self):
        (self.path/"metadata.json").write_text(json.dumps(self.meta))

    def test_registry_from_disk_not_model_evaluation(self):
        row={r["id"]:r["available"] for r in server.personas()["personas"]}
        self.assertEqual(len(row),7)
        self.assertTrue(row["buffett"])
        self.assertFalse(row["soros"])

    def test_mismatched_persona_is_never_ready(self):
        self.meta["persona"]="graham";self.write_meta()
        with self.assertRaises(p.PersonaError): p.metadata("buffett")

    def test_explicit_lynch_while_blank_unknown_and_traversal_refused(self):
        with patch.object(chat_backend, "BACKEND", "local"), patch.object(chat_backend,"_ask_local",return_value={"answer":"legacy"}) as lynch:
            self.assertEqual(server.chat(server.QuestionRequest(question="hello", persona="lynch")),{"answer":"legacy"})
            for bad in ("", " ", "../lynch","unknown"):
                with self.assertRaises(HTTPException) as err:
                    server.chat(server.QuestionRequest(question="Q",persona=bad))
                self.assertEqual(err.exception.status_code,422)
            lynch.assert_called_once()

    def test_followup_uses_search_query_for_sources_and_history_for_response(self):
        history = [{"role":"user","content":"What do copper gauges indicate?"}]
        with patch.object(p,"candidates",return_value=[self.doc]) as retrieve, \
             patch.object(p,"generate",return_value=("Copper gauges [1].", "groq")) as generate:
            reply = chat_backend.ask("How about it?", history, persona="buffett", search_query="copper gauges")
        retrieve.assert_called_once_with("buffett", "copper gauges")
        self.assertIn("What do copper gauges indicate?", generate.call_args.args[1])
        self.assertIn("How about it?", generate.call_args.args[1])
        self.assertEqual(reply["sources"][0]["persona"], "buffett")

    def test_citation_checks_on_chinese_sentences(self):
        self.assertTrue(p.valid_citations("看温度（temperature）[1]。", [self.doc]))
        self.assertFalse(p.valid_citations("看温度（temperature）[1]。没有引用。", [self.doc]))

    def test_valid_missing_data_is_503_not_lynch(self):
        with self.assertRaises(HTTPException) as err:
            server.chat(server.QuestionRequest(question="Q",persona="graham"))
        self.assertEqual(err.exception.status_code,503)

    def test_citations_preserve_persona_and_provenance(self):
        with patch.object(p,"candidates",return_value=[self.doc]):
            reply=server.chat(server.QuestionRequest(question="Copper gauges?",persona="buffett"))
        self.assertEqual(reply["generator"],"extractive")
        self.assertIn("[1]",reply["answer"])
        self.assertEqual(reply["sources"][0]["persona"],"buffett")
        self.assertEqual(reply["sources"][0]["source_author"],"Test author")
        self.assertEqual(reply["sources"][0]["chunk_id"],"demo")

    def test_unrelated_query_abstains_before_generation(self):
        idx=Mock()
        idx.search.return_value=([[.9]],[[0]])
        emb=Mock()
        emb.encode.return_value=[[.01]*384]
        bm25=Mock()
        bm25.get_scores.return_value=[0.]
        with patch.object(p,"encoder",return_value=emb),patch.object(p,"materialize",return_value=([self.doc],idx,bm25)),patch.object(p,"generate") as generate:
            reply=server.chat(server.QuestionRequest(question="Saturn orbit?",persona="buffett"))
            self.assertEqual(reply["sources"],[])
            self.assertEqual(reply["generator"],"abstained")
            generate.assert_not_called()

    def test_index_mismatch_fails_before_faiss_reads(self):
        import sys
        faiss=Mock()
        with patch.dict(sys.modules,{"faiss":faiss,"rank_bm25":Mock()}), self.assertRaisesRegex(p.PersonaError,"integrity"):
            p.materialize("buffett",self.path,(("docs.jsonl","0"*64),))
        faiss.read_index.assert_not_called()

    def test_answer_checks_each_sentence_against_its_own_citations(self):
        self.assertTrue(p.valid_citations("Copper gauges show temperature [1].",[self.doc]))
        self.assertFalse(p.valid_citations("Copper gauges show temperature [2].",[self.doc]))
        self.assertFalse(p.valid_citations("Quartz prisms spin [1].",[self.doc]))
        self.assertFalse(p.valid_citations("Copper gauges show temperature [1]. They guarantee success.",[self.doc]))

    def test_local_fallback_when_generator_cites_nonexistent_source(self):
        import sys
        tokenizer=Mock()
        tokenizer.return_value={}
        tokenizer.decode.return_value="Copper gauges show temperature [2]."
        with patch.dict(os.environ,{"PERSONA_GENERATOR":"groq","PERSONA_ALLOW_REMOTE":"0","GROQ_API_KEY":"not-an-actual-key"}), patch.dict(sys.modules,{"groq":None}), patch.object(p,"local_generator",return_value=(tokenizer,Mock())):
            answer,gen=p.generate("buffett","copper?",[self.doc])
        self.assertEqual(gen,"extractive")
        self.assertIn("[1]",answer)

    def test_rejects_unsafe_external_source_urls(self):
        for url in ("javascript:alert(1)","https://name:pass@example.org","https://","//other.example","https://evil.example\\\\site","https://a.example/\\nfoo"):
            self.assertFalse(p.safe_source_url(url))
        self.assertTrue(p.safe_source_url("https://example.org/lecture?a=1"))

    def test_default_generator_is_local_extractive(self):
        with patch.dict(os.environ,{},clear=True),patch.object(p,"local_generator") as gen:
            answer,mode=p.generate("buffett","Copper gauges?",[self.doc])
            self.assertEqual(mode,"extractive")
            gen.assert_not_called()

    def test_endpoints_registered(self):
        routes={(r.path,m) for r in server.app.routes for m in getattr(r,"methods",[])}
        for path,method in [("/api/personas","GET"),("/api/chat","POST"),("/api/stocks/dashboard","POST"),("/api/stocks/clusters","POST")]:
            self.assertIn((path,method),routes)

if __name__=="__main__":
    unittest.main()
