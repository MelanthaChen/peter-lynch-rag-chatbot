# Private corpus ingestion (Stage A)

This builder does not download books, crawl websites, infer rights from public availability, contact a generation service, or scan the repository's corpus. Supply a **private**, human-reviewed manifest and exact UTF-8 plain-text files **outside any Git checkout**. Keep both the raw files and every built index private. API deployment, quoted excerpts, regeneration and redistribution each need separate review; this workflow only records permission to index. A source label or date is not license verification.

Example entry (synthetic schema example, not approved investment material):

```json
{"sources":[{"persona":"buffett","path":"buffett/example.txt","label":"Example title and date","source_url":"https://example.invalid/source","source_author":"Actual author of this edition","attribution":"first_party","rights":"licensed-for-indexing","rights_reference":"Record of specific permission for this use","sha256":"<64 lowercase hexadecimal characters for the original UTF-8 bytes>"}]}
```

The other rights categories are `original-owned` and `public-domain-reviewed`. Each requires a nonempty rights reference, e.g. edition-, jurisdiction- and use-specific evidence. `attribution` is `first_party` or `interpretive`: a literary account about Livermore by Edwin Lefèvre is **not** Livermore speaking. Never list unreviewed documents. Hash each reviewed file with `sha256sum` or `shasum -a 256`. Source URLs are recorded for citation only, never fetched.

Prepare existing repository Python dependencies and the official `sentence-transformers/paraphrase-MiniLM-L6-v2` model in an approved local Hugging Face cache. The loader is offline-only; the tested package pair is in
`requirements-phase-a-constraints.txt`. Use the same cache for the builder and
server: default Hugging Face cache, or pass `--model-cache /private/cache` and
set the server's `PERSONA_MODEL_CACHE=/private/cache`. Set `PERSONA_INDEX_ROOT` to a dedicated private data directory (not under Git), then:

```sh
export PERSONA_INDEX_ROOT=/private/path/to/index-release-1
python persona_ingest.py --source-root /private/path/to/texts --manifest /private/path/to/approved.json --persona buffett
```

Repeat for each approved persona. Partial availability is intentional. The command validates every persona-specific record, provenance, path, and digest before indexing. Chunks target 800–1,200 normalized characters with approximately 150 characters of overlap; short sources/final chunks may be shorter. Normalize and retain paragraph breaks; character offsets refer to the normalized string. Each record includes its source SHA, source identity, offsets, author and a stable chunk ID; title is stored in the existing question field and the passage in answer. Dense encoding pools short windows within the encoder's context, then L2-normalizes; sparse BM25 uses lowercase English words. Readers combine dense and sparse ranks. No corpus-specific relevance threshold is assumed.

The index is staged privately and published locally by renaming a completed directory, not by writing into a live index. Exact repeat runs verify the digest of each artifact and reuse the index. For changed input, use a fresh private release directory; finish and validate all personas, switch the service's configured root, and retain the prior release for rollback. Index artifacts can expose original text. Never commit, serve, upload to a remote model, or load downloaded pickles. Only the producer's private directory or its trusted operator should be able to alter files. SHA checks detect accidental mismatches, not malicious edits by the directory owner.

Test without investor material: `python -m unittest discover -s tests -p test_persona_ingest.py -v`. The hybrid round-trip uses real FAISS/BM25 with a deterministic test encoder. It is a serialization, retrieval and idempotency test, **not** a semantic MiniLM benchmark or an evaluation of any of the six investors.

## Serving and verifying privately

`GET /api/personas` reflects installed index metadata, not licenses or model
readiness. Use the application's excerpts-only default unless you have explicitly
approved model synthesis. Do not enable hosted generation with a private index
unless the content owner permits the exact third-party use. The project retains
its existing Lynch backend configuration independently.

With the official checkpoint already in the local cache, run the private
synthetic end-to-end smoke test from the repository root:

```sh
HF_HUB_OFFLINE=1 PYTHONPATH=. python tests/manual_persona_smoke.py
```

Set `TMPDIR` to a directory outside any Git checkout if your platform's default
temporary directory is a checkout. This in-process FastAPI check writes six
separate synthetic indexes using the real MiniLM encoder, tests answer attribution
and out-of-scope abstention, then removes all its generated data.
