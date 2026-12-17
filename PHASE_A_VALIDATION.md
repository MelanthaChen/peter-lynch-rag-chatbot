# Multi-investor prototype: validation and release boundary

The prototype adds independent per-investor FAISS/BM25 indexes, a catalog
endpoint, one-person chat routing, and an investor picker with distinct local
histories. Existing Lynch endpoints and the stocks dashboard/clustering
contracts are retained. This is a source-backed educational demo, not an
authentic statement by an investor or a tool that places trades.

No historical source text, derived index, API key, paid API call, or externally
published change is included in this handoff. Build private indexes from files
you have reviewed and are allowed to use. A manifest is an operator allowlist,
not an automatic determination of license status. Do not publish raw texts,
stored passages, or indexes unless permissions cover that distribution.
Availability means the expected index exists; an installed/cached model is
also needed to answer. When an index is rebuilt, restart the service using the
new trusted directory.

## Focused checks

- `python -m pytest -q tests` for local source validation and backend API behavior.
- `cd ui && node --test tests/personaChat.test.mjs && npm run build` for the selector, history isolation, safe citations and build.
- Reproduction: `HF_HUB_OFFLINE=1 PYTHONPATH=. python tests/manual_persona_smoke.py` with the open MiniLM checkpoint cached locally.
- Each persona has a separate synthetic fixture in the test suite or smoke
  checks. Results on those fixtures verify the plumbing, not historical
  accuracy, style fidelity, or expected retrieval quality on real letters.
- Next acceptance step: privately review sources and the right to use them,
  build approved indexes, then evaluate one in-scope and one out-of-scope
  question per persona and check that each citation actually supports the
  answer. Add more questions before tuning thresholds. Panel work is out of scope.
