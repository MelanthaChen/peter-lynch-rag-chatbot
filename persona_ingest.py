"""Build private per-persona FAISS + BM25 indexes from a reviewed local manifest.

Run: python persona_ingest.py --manifest /private/approved.json \
        --source-root /private/texts --persona buffett
Set PERSONA_INDEX_ROOT to a private directory outside the checkout. Point
--model-cache at a Hugging Face cache containing the official embedding model;
this command does not request a remote model or send source text to an API.
See PERSONA_INGEST.md for manifest fields and safe rebuild/cutover.
"""
import argparse
import hashlib
import json
import os
import pickle
import re
import shutil
import tempfile
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

MODEL = "sentence-transformers/paraphrase-MiniLM-L6-v2"
PERSONAS = frozenset("buffett graham munger soros wyckoff livermore".split())
RIGHTS = frozenset(("public-domain-reviewed", "licensed-for-indexing", "original-owned"))
ARTIFACTS = ("faiss.index", "bm25.pkl", "docs.jsonl")
CODE_ROOT = Path(__file__).resolve().parent


def sha(data):
    return hashlib.sha256(data).hexdigest()


def digest_path(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def outside_checkout(path):
    resolved = Path(path).expanduser().resolve()
    if resolved == CODE_ROOT or CODE_ROOT in resolved.parents or any(
        (p / ".git").exists() for p in (resolved, *resolved.parents)
    ):
        raise ValueError("use private storage outside any Git checkout")
    return resolved


def normalized(text):
    # Offsets reference this version, not UTF-8 byte offsets.
    return re.sub(r"\n\n+", "\n\n", "\n".join(
        " ".join(line.split()) for line in text.splitlines()
    )).strip()


def chunks(text, low=800, high=1200, overlap=150):
    if not 0 <= overlap < low <= high:
        raise ValueError("require 0 <= overlap < low <= high")
    start = 0
    while start < len(text):
        end = min(start + high, len(text))
        if end < len(text):
            for sep in ("\n\n", ". ", "\n", " "):
                k = text.rfind(sep, start + low - 1, end)
                if k >= 0:
                    end = k + len(sep)
                    break
        yield start, end, text[start:end]
        if end == len(text):
            break
        # Keep the overlap approximate, lining up with the next whole word.
        back = end - overlap
        gap = text.find(" ", back, end)
        start = gap + 1 if gap >= 0 else back


def documents(manifest, source_root, persona):
    """Allowlist before opening input: never glob or follow unlisted sources."""
    if persona not in PERSONAS:
        raise ValueError("unknown persona")
    root = outside_checkout(source_root)
    entries = manifest.get("sources")
    if not isinstance(entries, list) or any(not isinstance(r, dict) for r in entries):
        raise ValueError("sources must be a list of objects")
    rows = [r for r in entries if r.get("persona") == persona]
    if not rows:
        raise ValueError("no approved files listed for this persona")
    checked, seen = [], set()
    for row in rows:
        def required(key):
            value = row.get(key)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"missing {key}")
            return value.strip()

        if required("rights") not in RIGHTS:
            raise ValueError("explicitly reviewed rights required")
        required("rights_reference")
        ref = required("source_url")
        parsed = urlsplit(ref)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            raise ValueError("expected a public HTTPS source attribution URL")
        label = required("label")
        expected = required("sha256")
        if not re.fullmatch(r"[0-9a-f]{64}", expected):
            raise ValueError("expected lowercase SHA-256")
        rel = Path(required("path"))
        if rel.is_absolute() or ".." in rel.parts or rel.suffix.lower() != ".txt":
            raise ValueError("expected a relative .txt path")
        p = root / rel
        if p.resolve() != p or not p.is_file() or root not in p.parents:
            raise ValueError("missing or symlinked source")
        outside_checkout(p)
        if p in seen:
            raise ValueError("duplicate manifest entry")
        seen.add(p)
        author = required("source_author")
        provenance = required("attribution")
        if provenance not in {"first_party", "interpretive"}:
            raise ValueError("expected an explicit source attribution")
        checked.append((rel.as_posix(), p, label, ref, expected, author, provenance,
                        required("rights"), required("rights_reference")))

    docs = []
    for name, p, label, ref, expected, author, provenance, rights, rights_ref in sorted(checked):
        raw = p.read_bytes()
        if sha(raw) != expected:
            raise ValueError(f"source digest mismatch: {name}")
        text = normalized(raw.decode("utf-8-sig"))
        if not text:
            raise ValueError(f"empty source: {name}")
        for i, (a, b, body) in enumerate(chunks(text), 1):
            sig = sha(json.dumps([persona, name, expected, a, b]).encode())
            docs.append({"persona": persona, "chunk_id": f"{persona}:{sig[:24]}",
                         "source_file": name, "source_url": ref, "label": label,
                         "question": label, "answer": body, "source_sha256": expected,
                         "source_author": author, "attribution": provenance, "rights": rights,
                         "rights_reference": rights_ref,
                         "start_char": a, "end_char": b, "chunk_number": i})
    return docs


def _indexes(stage, docs, model_path, *, encoder=None):
    import faiss
    import numpy as np
    from rank_bm25 import BM25Okapi
    if encoder is None:
        from sentence_transformers import SentenceTransformer
        encoder = SentenceTransformer(MODEL, cache_folder=str(model_path) if model_path else None,
                                      local_files_only=True)
    if encoder.get_sentence_embedding_dimension() != 384:
        raise ValueError("expected the configured 384-dimensional MiniLM encoder")
    # The backbone's default truncation would omit parts of a ~1000-character
    # passage. Embed shorter token windows and pool their vectors per passage.
    tok = encoder.tokenizer
    window = encoder.max_seq_length - tok.num_special_tokens_to_add(pair=False) - 4
    if window < 32:
        raise ValueError("unexpectedly short embedding context window")
    index = faiss.IndexFlatIP(384)
    sparse = []
    for offset in range(0, len(docs), 32):
        passages = docs[offset:offset + 32]
        windows, counts = [], []
        for d in passages:
            body = d["answer"]
            tokens = re.findall(r"[a-z0-9']+", (d["question"] + " " + body).lower())
            if not tokens:
                raise ValueError("English corpus has no indexable sparse tokens")
            sparse.append(tokens)
            ids = tok.encode(body, add_special_tokens=False, truncation=False)
            slices = [ids[n:n + window] for n in range(0, len(ids), window)]
            if not slices:
                raise ValueError("passage has no indexable embedding tokens")
            windows.extend(tok.decode(x, skip_special_tokens=True) for x in slices)
            counts.append(len(slices))
        raw = encoder.encode(windows, normalize_embeddings=True, batch_size=32,
                             show_progress_bar=False, convert_to_numpy=True)
        pooled, pos = [], 0
        for count in counts:
            pooled.append(raw[pos:pos+count].mean(axis=0))
            pos += count
        vectors = np.ascontiguousarray(pooled, dtype="float32")
        if not np.isfinite(vectors).all() or (np.linalg.norm(vectors, axis=1) == 0).any():
            raise ValueError("invalid dense embeddings")
        faiss.normalize_L2(vectors)
        index.add(vectors)
    faiss.write_index(index, str(stage / "faiss.index"))
    with (stage / "bm25.pkl").open("wb") as f:
        pickle.dump(BM25Okapi(sparse), f, protocol=pickle.HIGHEST_PROTOCOL)


def build(manifest, source_root, index_root, persona, model_path=None, *, writer=None):
    if not index_root:
        raise ValueError("set PERSONA_INDEX_ROOT to a private directory")
    root = outside_checkout(index_root)
    docset = documents(manifest, source_root, persona)
    payload = "".join(json.dumps(d, sort_keys=True, ensure_ascii=False) + "\n"
                      for d in docset).encode()
    target = root / persona / "index"
    if target.resolve() != target:
        raise ValueError("index target must not be a symlink")
    target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    if target.is_dir():
        meta = json.loads((target / "metadata.json").read_text())
        checks = meta.get("sha256", {})
        if (meta.get("format_version") == 1 and meta.get("persona") == persona and
                meta.get("embedding_model") == MODEL and
                sha(payload) == checks.get("docs.jsonl") and
                all(digest_path(target / key) == checks.get(key) for key in ARTIFACTS)):
            return target
        raise ValueError("index differs; build in a new root, then switch PERSONA_INDEX_ROOT")
    stage = Path(tempfile.mkdtemp(prefix=".building-", dir=target.parent))
    try:
        (stage / "docs.jsonl").write_bytes(payload)
        (writer or _indexes)(stage, docset, model_path)
        meta = {"format_version": 1, "persona": persona, "embedding_model": MODEL,
                "embedding_dim": 384, "total_docs": len(docset),
                "per_file": dict(Counter(d["source_file"] for d in docset)),
                "sha256": {key: digest_path(stage / key) for key in ARTIFACTS}}
        (stage / "metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        stage.rename(target)
    finally:
        if stage.is_dir():
            shutil.rmtree(stage)
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--source-root", type=Path, required=True)
    parser.add_argument("--persona", choices=sorted(PERSONAS), required=True)
    parser.add_argument("--model-cache", type=Path, help="Hugging Face cache containing the official MiniLM checkpoint")
    args = parser.parse_args()
    if args.model_cache is not None and not args.model_cache.is_dir():
        parser.error("--model-cache is not a directory")
    manifest = json.loads(outside_checkout(args.manifest).read_text(encoding="utf-8"))
    print(build(manifest, args.source_root, os.environ.get("PERSONA_INDEX_ROOT"),
                args.persona, args.model_cache))


if __name__ == "__main__":
    main()
