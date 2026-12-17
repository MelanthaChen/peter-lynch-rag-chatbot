"""Hybrid retrieval: FAISS (dense) + BM25 (sparse), merged with Reciprocal
Rank Fusion, with an optional cross-encoder rerank on top."""
import json
import os
import pickle
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config

_reranker = None
_rerank_failed = False


def _tokens(text: str):
    return re.findall(r"[a-z0-9']+", text.lower())


class Retriever:
    def __init__(self, index_dir=None):
        import faiss
        import numpy as np
        from sentence_transformers import SentenceTransformer

        self.np = np
        index_dir = index_dir or config.INDEX_DIR
        self.index = faiss.read_index(os.path.join(index_dir, "faiss.index"))
        with open(os.path.join(index_dir, "docs.jsonl")) as f:
            self.docs = [json.loads(line) for line in f]
        with open(os.path.join(index_dir, "bm25.pkl"), "rb") as f:
            self.bm25 = pickle.load(f)
        self.embedder = SentenceTransformer(config.EMBEDDING_MODEL)

    # --- individual methods -------------------------------------------------
    def dense_search(self, query, k):
        import numpy as np
        q = self.embedder.encode([query], normalize_embeddings=True)
        scores, idxs = self.index.search(np.asarray(q, dtype="float32"), k)
        return [(int(i), float(s)) for i, s in zip(idxs[0], scores[0]) if i >= 0]

    def bm25_search(self, query, k):
        scores = self.bm25.get_scores(_tokens(query))
        order = sorted(range(len(scores)), key=lambda i: -scores[i])[:k]
        return [(int(i), float(scores[i])) for i in order]

    # --- fusion -------------------------------------------------------------
    @staticmethod
    def rrf(rankings, k_rrf=config.RRF_K):
        fused = {}
        for ranking in rankings:
            for rank, (doc_id, _score) in enumerate(ranking):
                fused[doc_id] = fused.get(doc_id, 0.0) + 1.0 / (k_rrf + rank + 1)
        return sorted(fused.items(), key=lambda kv: -kv[1])

    def hybrid_search(self, query, top_k=config.TOP_K, candidate_k=config.CANDIDATE_K):
        fused = self.rrf([self.dense_search(query, candidate_k),
                          self.bm25_search(query, candidate_k)])
        return fused[:top_k]

    # --- rerank (optional, degrades gracefully) ------------------------------
    def rerank(self, query, ranked, top_k=config.TOP_K):
        global _reranker, _rerank_failed
        if not config.RERANK_ENABLED or _rerank_failed:
            return ranked[:top_k], False
        try:
            if _reranker is None:
                from sentence_transformers import CrossEncoder
                _reranker = CrossEncoder(config.RERANK_MODEL)
            pairs = [(query, f"{self.docs[i]['question']} {self.docs[i]['answer']}")
                     for i, _ in ranked]
            scores = _reranker.predict(pairs)
            rescored = sorted(zip([i for i, _ in ranked], scores),
                              key=lambda kv: -kv[1])
            return [(i, float(s)) for i, s in rescored[:top_k]], True
        except Exception as exc:  # model unavailable / OOM -> keep hybrid order
            print(f"[retriever] rerank unavailable ({exc}); using hybrid order",
                  file=sys.stderr)
            _rerank_failed = True
            return ranked[:top_k], False

    # --- public API -----------------------------------------------------------
    def retrieve(self, query, top_k=config.TOP_K, use_rerank=True):
        """Returns (results, best_dense_score, rerank_used).
        results: list of doc dicts with an added 'score' key."""
        dense = self.dense_search(query, config.CANDIDATE_K)
        best_dense = dense[0][1] if dense else 0.0
        fused = self.rrf([dense, self.bm25_search(query, config.CANDIDATE_K)])
        pool = fused[: max(top_k, config.CANDIDATE_K // 2)]
        rerank_used = False
        if use_rerank:
            pool, rerank_used = self.rerank(query, pool, top_k)
        else:
            pool = pool[:top_k]
        results = []
        for doc_id, score in pool[:top_k]:
            doc = dict(self.docs[doc_id])
            doc["doc_id"] = doc_id
            doc["score"] = round(float(score), 4)
            results.append(doc)
        return results, best_dense, rerank_used
