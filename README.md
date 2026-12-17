# Peter Lynch Chatbot — Personal Build

An integrated Peter Lynch investment app with three parts in one UI:

1. **Chatbot** — answers questions in Lynch's framework, grounded in a Q&A
   corpus about his investing psychology and rules. The app also supports
   separate, locally indexed research personas; see [Phase A](PERSONA_INGEST.md).
2. **Ratio dashboard** — the assignment notebook's `fin_data_df`: key
   financial ratios for the Dow 30 (or any ticker list), fetched live from
   Yahoo Finance, with plain-English ratio definitions and Lynch-style
   readings (PEG, growth, margins, balance sheet).
3. **Long / short lists** — K-Means clustering of the same ratios into
   value/quality groups (MinMax scaling, K=4, the notebook's method),
   producing long and short candidate lists with a scatter figure.

## Origin and credit

This is my personal build of the **CSYE7380 (Generative AI) Team Lynch
final project at Northeastern University** (Prof. Yizhen Zhao), forked from
the team repo `m-jayashreee/peter-lynch-chatbot-final-project` (branch
`manasi-frontend`, the most complete team build). Team credit, honestly
assigned:

- **UI integration** (React app, FastAPI wiring): Manasi Mhaske, Aayush Kumar
- **K-Means clustering** (`cluster_strategy.py`, `stock_analysis.py`):
  Diya Gandhi
- **Original chatbot scaffold** (root `rag_chain.py` / `retriever.py` /
  `ingest.py`, Claude-based): Jayashree Murugesan
- **Label datasets**: the whole team (one Lynch label per member)

### My contributions (Yuxuan Chen)

- **The 1,052-pair Q&A corpus** in `lynch_rag/data/` — 1,000 Peter Lynch
  *Psychology* pairs I authored, plus the 52 *Financial Ratios*
  interpretation pairs the assignment notebook asked to be added to the
  chatbot data.
- **The `lynch_rag/` RAG pipeline** — hybrid retrieval (FAISS dense +
  BM25 sparse, reciprocal-rank fusion, cross-encoder reranking) with a
  dense-score confidence gate and a generator chain (Groq if a key is set
  → local FLAN-T5 → extractive fallback). Retrieval evaluation
  (Recall@5, `lynch_rag/evaluate.py`): self-retrieval n=100 — FAISS 0.990,
  BM25 1.000, hybrid 1.000, hybrid+rerank 1.000; on reworded (paraphrase)
  questions — **0.917**.
- **The ratio dashboard** (`lynch_rag/ratio_dashboard.py`, and the data
  method the integrated dashboard shares) — including the fix for a real
  data gap: Yahoo's `financial_data` module returns **no PEG ratio at
  all**, so PEG / forward P/E / price-to-book are merged in from the same
  tickers' `key_stats`.
- **This personal build's chat rewire** (below).

## What this personal build changes

The team build's `/api/chat` generated answers with Claude through a
teammate's `ANTHROPIC_API_KEY` — which is out of credits — and the root
vectorstore was never committed, so the shipped chat could not actually
run. In this build:

- `chat_backend.py` is a small adapter that routes chat to **my own
  `lynch_rag/` pipeline by default** (prebuilt index in
  `lynch_rag/index/`, local FLAN-T5 generation — **no API key needed**).
- The original Claude path is preserved behind an environment flag:
  `CHAT_BACKEND=anthropic` restores `./rag_chain.py` (requires
  `ANTHROPIC_API_KEY` and a root vectorstore built with `ingest.py`).
- `/api/stock/lynch-take` and `/api/stock/lynch-analysis` go through the
  same adapter, so the whole app is key-free by default.
- **Investor selector:** `GET /api/personas` lists the investor catalog and
  local index readiness. `POST /api/chat` accepts an optional `persona` and
  continues to default to Lynch only when it is omitted. The other six
  positions use separately built private indexes; unavailable investors do
  not answer in someone else's voice. The UI keeps histories separate and
  links passage citations to their sources.
- **Panel discussion mode (Phase B):** `POST /api/panel` convenes 2–7
  investors on one question in a fixed two-round exchange, orchestrated by
  `panel.py`. Round 1: each selected, available investor answers
  independently through the same single-persona routing, grounded only in
  their own corpus. Round 2: each panelist sees the others' round-1
  answers (speaker-labeled, extractively truncated) and responds —
  agree, disagree, or add — from a *fresh* retrieval over their own
  corpus (original question + up to 3 key terms from the others'
  answers). The response is a structured transcript
  (`turns: [{persona, name, round, answer, sources, generator}]`) plus an
  `unavailable` list: investors without a local index are reported, never
  silently substituted. If only one selected investor is available,
  round 2 becomes a solo second look (the lone panelist stress-tests its
  own answer). The UI has a Panel view (`/panel`) with a multi-select
  picker driven by the same catalog and a round-separated discussion
  thread. Panel turns reuse the existing generation chains and serving
  rules — no new keys or services.

Verified 2026-12-17: backend boots, `GET /api/health` ok,
`POST /api/chat` answers from the local pipeline (generator
`flan-t5-base`), `POST /api/stocks/dashboard` returns live Yahoo data,
`npm run build` succeeds for the UI.

## Architecture

```
ui/  (React + Vite)                server.py  (FastAPI, :8000)
  ChatPage  ── /api/chat ────────►   chat_backend.py
  PanelPage ── /api/panel ───────►   panel.py (2-round orchestration over
  Dashboard ── /api/stocks/* ────►     the same chat_backend/persona_backend)
  LongShort ── /api/stocks/           │    retriever.py + rag_chain.py
             clusters                 │    (FAISS+BM25+rerank, FLAN-T5)
                                      └─ anthropic (flag): rag_chain.py
                                           (Claude, needs key+vectorstore)
                                     stock_analysis.py / cluster_strategy.py
                                       (yahooquery -> fin_data_df, K-Means)
lynch_rag/  standalone Streamlit app (chatbot + dashboard + long/short
            placeholder tabs) and CLI -- the same pipeline, no server.
```

Note: `lynch_rag/` modules share file names with the root modules
(`config.py`, `retriever.py`, `rag_chain.py`). `chat_backend.py` loads
his pipeline with a temporary `sys.modules`/`sys.path` swap so both can
coexist in one process; don't import them interchangeably.

## Run the integrated app

Backend (Python 3.12):

```bash
python3.12 -m venv venv && source venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -c requirements-phase-a-constraints.txt -r requirements.txt -r lynch_rag/requirements.txt
uvicorn server:app --port 8000
```

First run downloads/loads the embedding, reranker and FLAN-T5 models
(~1–2 min); the first Lynch chat answer loads FLAN-T5. New investor
personas default to source excerpts; optional synthesis is not necessary for retrieval.
If Hugging Face is unreachable, `HF_ENDPOINT=https://hf-mirror.com` works.

Frontend:

```bash
cd ui && npm ci && npm run dev     # http://localhost:5173
# or: npm run build                 # static build in ui/dist/
```

Environment variables: `CHAT_BACKEND` (`local` default | `anthropic`),
`GROQ_API_KEY` (optional; upgrades local generation), `GROQ_MODEL`
(optional; Groq model name, default `openai/gpt-oss-120b` — the model
verified on the connected Groq account, whose catalog does not include
`llama-3.3-70b-versatile`), `PERSONA_GROQ_MODEL` (persona-specific
override of the same), `ANTHROPIC_API_KEY` (only for
`CHAT_BACKEND=anthropic`).

## Run the standalone lynch_rag app

```bash
cd lynch_rag && bash setup_and_run.sh   # Streamlit on :8501, 3 tabs
python cli.py "What is the PEG ratio?"  # or just the CLI
python evaluate.py                      # Recall@5 benchmark
```

## Known limitations

- Local chat is **single-turn** (the adapter accepts `history` but the
  `lynch_rag` pipeline grounds each answer in a fresh retrieval).
- Panel mode is **sequential and fixed at two rounds**: each turn is a
  full retrieval + generation call, so a 3-investor panel on local
  FLAN-T5 takes ~1.5–2 minutes (measured 95 s for Lynch + Wyckoff +
  Livermore on this VM). Round 2 responds to round 1 only. Voice
  separation between panelists is limited with local FLAN-T5 /
  extractive persona answers; a Groq key (`GROQ_API_KEY`, model
  `openai/gpt-oss-120b` by default) is what makes the discussion read
  like distinct investors.
- Dashboard/clustering data is live Yahoo data via `yahooquery`; if Yahoo
  is unreachable those endpoints return an error rather than stale data
  (the standalone Streamlit dashboard caches its last fetch instead).
- The root `/api/evaluation/*` endpoints come from the team scaffold and
  are not functional in this build (`evaluate.py` at the root is an empty
  placeholder, and the root vectorstore is not committed). The working
  benchmark is `lynch_rag/evaluate.py`.

## Roadmap

- **Multi-persona chat (Phase A)** — index builder, isolated persona routing
  and UI selector implemented. Enable and evaluate each source collection
  only after its permissions are reviewed; the implementation does not
  grant any rights in the original corpus.
- **Panel discussion mode** — implemented (`panel.py`, `POST /api/panel`,
  `/panel` UI): two fixed rounds, partial-availability aware, solo
  fallback for a single available panelist. Remaining polish: streaming
  or per-turn progress instead of one long request, and per-persona
  threshold calibration for round-2 retrieval.
- Merge the team's integrated build and this personal build into one
  canonical repo.
