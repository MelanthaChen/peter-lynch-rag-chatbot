"""Build the FAISS + BM25 indexes from every CSV in data/.

Header handling: the reference (Buffett) repo's ingest only recognised
`Questions`/`question`, which silently dropped CSVs whose headers are the
lowercase-plural variant (`questions,answers,labels`). This loader normalises
all known variants, so no teammate's CSV can be silently lost:

    question <- Questions | questions | question
    answer   <- Answers   | answers   | answer
    label    <- Label     | labels    | label   | refined_category

Rows with an empty question or an answer shorter than MIN_ANSWER_CHARS are
dropped; duplicates are removed on normalised question text. The build is
idempotent: artifacts in index/ are rebuilt from scratch on every run.

Usage:  python ingest.py
"""
import json
import os
import pickle
import re
import sys
import time
from collections import Counter

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config

QUESTION_KEYS = {"questions", "question"}
ANSWER_KEYS = {"answers", "answer"}
LABEL_KEYS = {"label", "labels", "refined_category"}


def _pick_column(columns, keys):
    for col in columns:
        if str(col).strip().lower() in keys:
            return col
    return None


def _norm_question(q: str) -> str:
    return re.sub(r"\s+", " ", q.strip().lower()).strip(" ?.")


def load_documents():
    docs, seen = [], set()
    stats = {"files": {}, "dropped_short_or_empty": 0, "dropped_dupes": 0}
    csv_files = sorted(f for f in os.listdir(config.DATA_DIR) if f.endswith(".csv"))
    if not csv_files:
        raise SystemExit(f"No CSV files found in {config.DATA_DIR}")
    for fname in csv_files:
        path = os.path.join(config.DATA_DIR, fname)
        df = pd.read_csv(path, dtype=str, keep_default_na=False)
        qcol = _pick_column(df.columns, QUESTION_KEYS)
        acol = _pick_column(df.columns, ANSWER_KEYS)
        lcol = _pick_column(df.columns, LABEL_KEYS)
        if qcol is None or acol is None:
            print(f"  ! {fname}: no recognisable question/answer columns "
                  f"({list(df.columns)}); skipped")
            stats["files"][fname] = 0
            continue
        kept = 0
        for _, row in df.iterrows():
            q = str(row[qcol]).strip()
            a = str(row[acol]).strip()
            label = str(row[lcol]).strip() if lcol is not None else "Unknown"
            if not q or len(a) < config.MIN_ANSWER_CHARS:
                stats["dropped_short_or_empty"] += 1
                continue
            key = _norm_question(q)
            if key in seen:
                stats["dropped_dupes"] += 1
                continue
            seen.add(key)
            docs.append({"question": q, "answer": a, "label": label or "Unknown",
                         "source_file": fname})
            kept += 1
        stats["files"][fname] = kept
        print(f"  + {fname}: {kept} documents kept")
    return docs, stats


def main():
    t0 = time.time()
    print(f"Loading CSVs from {config.DATA_DIR} ...")
    docs, stats = load_documents()
    if not docs:
        raise SystemExit("No documents survived filtering; nothing to index.")
    per_label = Counter(d["label"] for d in docs)
    print(f"Documents: {len(docs)}  per label: {dict(per_label)}")
    print(f"Dropped: {stats['dropped_short_or_empty']} short/empty, "
          f"{stats['dropped_dupes']} duplicates")

    texts = [f"{d['question']} {d['answer']}" for d in docs]

    print(f"Embedding with {config.EMBEDDING_MODEL} ...")
    import faiss
    import numpy as np
    from sentence_transformers import SentenceTransformer

    model = SentenceTransformer(config.EMBEDDING_MODEL)
    emb = model.encode(texts, batch_size=config.EMBED_BATCH_SIZE,
                       show_progress_bar=False, normalize_embeddings=True)
    emb = np.asarray(emb, dtype="float32")
    index = faiss.IndexFlatIP(emb.shape[1])  # cosine via normalised vectors
    index.add(emb)

    print("Building BM25 index ...")
    from rank_bm25 import BM25Okapi
    tokenised = [re.findall(r"[a-z0-9']+", t.lower()) for t in texts]
    bm25 = BM25Okapi(tokenised)

    os.makedirs(config.INDEX_DIR, exist_ok=True)
    faiss.write_index(index, os.path.join(config.INDEX_DIR, "faiss.index"))
    with open(os.path.join(config.INDEX_DIR, "docs.jsonl"), "w") as f:
        for d in docs:
            f.write(json.dumps(d) + "\n")
    with open(os.path.join(config.INDEX_DIR, "bm25.pkl"), "wb") as f:
        pickle.dump(bm25, f)
    metadata = {
        "total_docs": len(docs),
        "per_label": dict(per_label),
        "per_file": stats["files"],
        "dropped_short_or_empty": stats["dropped_short_or_empty"],
        "dropped_dupes": stats["dropped_dupes"],
        "embedding_model": config.EMBEDDING_MODEL,
        "embedding_dim": int(emb.shape[1]),
        "built_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "build_seconds": round(time.time() - t0, 1),
    }
    with open(os.path.join(config.INDEX_DIR, "metadata.json"), "w") as f:
        json.dump(metadata, f, indent=2)
    print(f"Index written to {config.INDEX_DIR} in {metadata['build_seconds']}s")


if __name__ == "__main__":
    main()
