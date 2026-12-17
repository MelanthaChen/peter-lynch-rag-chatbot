"""Retrieval benchmark for the Lynch RAG pipeline.

Two tests, Recall@5 for each method (FAISS-only, BM25-only, hybrid RRF,
hybrid + cross-encoder rerank):

  (a) Self-retrieval: sample stored questions, query with the question text,
      check the question's own document appears in the top-5.
  (b) Unseen questions: hand-written questions the corpus was not built from,
      check any top-5 document carries the expected label.

Usage:  python evaluate.py
"""
import random
import sys

import config
from retriever import Retriever

TOP = 5
SAMPLE_N = 100
SEED = 42

UNSEEN = [
    ("How should an investor keep emotions in check when the market drops?",
     "Psychology"),
    ("Why do people lose money trying to predict or prepare for corrections?",
     "Psychology"),
    ("How many of Lynch's stock picks actually lost money?", "Psychology"),
    ("What should I do when a stock I own falls sharply in price?", "Psychology"),
    ("Why does Lynch say to understand what a company does before buying it?",
     "Psychology"),
    ("What does a high debt-to-equity ratio tell me about a company?",
     "Financial Ratios"),
    ("How do I interpret a stock's price-to-earnings growth ratio?",
     "Financial Ratios"),
    ("What is return on equity and why does it matter for investors?",
     "Financial Ratios"),
    ("How should I read the earnings growth figure on the dashboard?",
     "Financial Ratios"),
    ("Why did Lynch pay little attention to analyst price targets?",
     "Financial Ratios"),
]


def main():
    r = Retriever()
    docs = r.docs
    rng = random.Random(SEED)
    sample_ids = rng.sample(range(len(docs)), min(SAMPLE_N, len(docs)))

    methods = ["faiss", "bm25", "hybrid", "hybrid+rerank"]
    self_hits = {m: 0 for m in methods}
    unseen_hits = {m: 0 for m in methods}
    rerank_available = None

    def run_methods(query):
        dense = r.dense_search(query, config.CANDIDATE_K)
        sparse = r.bm25_search(query, config.CANDIDATE_K)
        fused = r.rrf([dense, sparse])
        out = {
            "faiss": [i for i, _ in dense[:TOP]],
            "bm25": [i for i, _ in sparse[:TOP]],
            "hybrid": [i for i, _ in fused[:TOP]],
        }
        pool = fused[: max(TOP, config.CANDIDATE_K // 2)]
        reranked, used = r.rerank(query, pool, TOP)
        out["hybrid+rerank"] = [i for i, _ in reranked]
        return out, used

    for doc_id in sample_ids:
        results, used = run_methods(docs[doc_id]["question"])
        if rerank_available is None:
            rerank_available = used
        for m in methods:
            if doc_id in results[m]:
                self_hits[m] += 1

    for query, expected_label in UNSEEN:
        results, used = run_methods(query)
        if rerank_available is None:
            rerank_available = used
        for m in methods:
            if any(docs[i]["label"] == expected_label for i in results[m]):
                unseen_hits[m] += 1

    print(f"\nRecall@{TOP} — self-retrieval (n={len(sample_ids)} stored questions)")
    print(f"Recall@{TOP} — unseen questions, label match (n={len(UNSEEN)})")
    print(f"Rerank available: {rerank_available}\n")
    print(f"{'Method':<16} {'Self-retrieval':>15} {'Unseen (label)':>15}")
    print("-" * 48)
    for m in methods:
        if m == "hybrid+rerank" and not rerank_available:
            print(f"{m:<16} {'n/a (rerank unavailable)':>32}")
            continue
        print(f"{m:<16} {self_hits[m] / len(sample_ids):>15.3f} "
              f"{unseen_hits[m] / len(UNSEEN):>15.3f}")
    print()


if __name__ == "__main__":
    main()
