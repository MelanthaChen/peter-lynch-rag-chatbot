"""Original test fixtures only; never opens or scans corpus_sources/."""
import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock
import persona_ingest as ingest


class TestIngest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name).resolve()
        self.raw = self.base / "sources"
        self.raw.mkdir()
        self.idx = self.base / "indexes"

    def record(self, filename="red.txt", body="Red teapots survive cloudburst mornings.",
               owner="buffett"):
        b = body.encode()
        (self.raw / filename).write_bytes(b)
        return dict(persona=owner, path=filename, source_url="https://example.invalid/demo",
                    label=filename, rights="original-owned", rights_reference="QA fixture authored for this test",
                    sha256=hashlib.sha256(b).hexdigest(), source_author="QA fixture writer",
                    attribution="interpretive")

    def test_passages_have_stable_offsets_overlap_and_bounds(self):
        text=ingest.normalized(("\n\nAn invented island has a brass bell. "+ "An invented red teapot. " * 6) * 35)
        chunks = list(ingest.chunks(text))
        self.assertEqual(chunks, list(ingest.chunks(text)))
        self.assertGreater(len(chunks), 3)
        self.assertEqual(chunks[0][0], 0)
        self.assertEqual(chunks[-1][1], len(text))
        for a,b,section in chunks:
            self.assertEqual(text[a:b], section)
            self.assertLessEqual(b-a, 1200)
        for (a,b,_),(c,d,_) in zip(chunks, chunks[1:]):
            self.assertGreater(c,a)
            self.assertLessEqual(c,b)
            self.assertLessEqual(b-c,150)
            self.assertGreaterEqual(b-a,800)

    def test_rights_boundary_and_other_personas_are_not_opened(self):
        a=self.record()
        denied=self.record("blue.txt",owner="munger")
        denied.update(rights="publicly-readable")
        (self.raw/"blue.txt").unlink()
        missing_file=self.raw/"not-in-manifest.txt"
        missing_file.write_text("never index this")
        m={"sources":[denied,a]}
        ds=ingest.documents(m,self.raw,"buffett")
        self.assertEqual([d["source_file"] for d in ds],["red.txt"])
        self.assertEqual(ds[0]["source_author"],"QA fixture writer")
        self.assertEqual(ds[0]["attribution"],"interpretive")
        with self.assertRaisesRegex(ValueError,"reviewed rights"):
            ingest.documents(m,self.raw,"munger")
        with self.assertRaisesRegex(ValueError,"no approved"):
            ingest.documents(m,self.raw,"soros")

    def test_reject_changed_hash_and_path_escape(self):
        r=self.record()
        r["sha256"]="0"*64
        with self.assertRaisesRegex(ValueError,"digest mismatch"):
            ingest.documents({"sources":[r]},self.raw,"buffett")
        r["path"]="../elsewhere.txt"
        with self.assertRaisesRegex(ValueError,"relative"):
            ingest.documents({"sources":[r]},self.raw,"buffett")
        r["path"]="alias.txt"
        (self.raw/"alias.txt").symlink_to(self.raw/"red.txt")
        with self.assertRaisesRegex(ValueError,"symlinked"):
            ingest.documents({"sources":[r]},self.raw,"buffett")

    def test_unsafe_attribution_and_checkout_rejected(self):
        r=self.record()
        for key,val in (("source_url","file:///hidden"),("source_author",""),
                        ("attribution","implied"),("rights_reference","")):
            with self.subTest(key=key),self.assertRaises(ValueError):
                ingest.documents({"sources":[{**r,key:val}]},self.raw,"buffett")
        (self.raw/".git").mkdir()
        with self.assertRaisesRegex(ValueError,"checkout"):
            ingest.documents({"sources":[r]},self.raw,"buffett")

    def test_ordering_and_stable_ids(self):
        a,b=self.record(),self.record("green.txt","Green wheels sprout after rain.")
        m={"sources":[a,b]}
        x=ingest.documents(m,self.raw,"buffett")
        y=ingest.documents({"sources":[b,a]},self.raw,"buffett")
        self.assertEqual(x,y)
        self.assertEqual(len({d["chunk_id"] for d in x}),2)

    def test_failed_build_is_not_visible(self):
        r=self.record()
        def broken(stage, docs, path):
            (stage/"faiss.index").write_bytes(b"partial")
            raise RuntimeError("deliberate fixture failure")
        with self.assertRaisesRegex(RuntimeError,"deliberate"):
            ingest.build({"sources":[r]},self.raw,self.idx,"buffett",writer=broken)
        self.assertEqual(list((self.idx/"buffett").iterdir()),[])

    def test_real_faiss_and_bm25_roundtrip_on_synthetic_embeddings(self):
        import faiss
        import numpy as np
        import pickle
        class Tokenizer:
            def num_special_tokens_to_add(self,pair=False): return 2
            def encode(self,t,**kwargs): return t.split()
            def decode(self,ids,**kwargs): return " ".join(ids)
        class Encoder:
            max_seq_length=64
            tokenizer=Tokenizer()
            def get_sentence_embedding_dimension(self): return 384
            def encode(self,windows,**kwargs):
                vectors=np.zeros((len(windows),384),dtype="float32")
                for i,window in enumerate(windows):
                    vectors[i,0 if "cloudburst" in window else 1]=1
                return vectors
        rows=[self.record(),self.record("blue.txt","Blue pianos remember fog."),
              self.record("green.txt","Green baskets grow beside springs.")]
        m={"sources":rows}
        def writer(stage,docs,model):
            ingest._indexes(stage,docs,model,encoder=Encoder())
        out=ingest.build(m,self.raw,self.idx,"buffett",writer=writer)
        db=faiss.read_index(str(out/"faiss.index"))
        docs=[json.loads(line) for line in (out/"docs.jsonl").read_text().splitlines()]
        md=json.loads((out/"metadata.json").read_text())
        self.assertEqual((db.d,db.ntotal,md["total_docs"]),(384,3,3))
        query=np.zeros((1,384),dtype="float32");query[0,0]=1
        _,I=db.search(query,1)
        self.assertEqual(docs[int(I[0,0])]["source_file"],"red.txt")
        # Only reads the trusted pickle produced inside this test's private directory.
        bm=pickle.loads((out/"bm25.pkl").read_bytes())
        self.assertEqual(docs[int(np.argmax(bm.get_scores(["cloudburst"])))]["source_file"],"red.txt")
        self.assertEqual(md["sha256"],{k:ingest.digest_path(out/k) for k in ingest.ARTIFACTS})
        self.assertEqual(out,ingest.build(m,self.raw,self.idx,"buffett",writer=mock.Mock(side_effect=AssertionError())))
        (out/"bm25.pkl").write_bytes(b"tampered")
        with self.assertRaisesRegex(ValueError,"index differs"):
            ingest.build(m,self.raw,self.idx,"buffett",writer=writer)


if __name__ == "__main__":
    unittest.main()
