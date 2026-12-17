# Peter Lynch RAG Chatbot — CSYE7380 Team Lynch, Final Project Part I

A retrieval-augmented chatbot that answers questions in the spirit of Peter
Lynch's investing philosophy, grounded **only** in the team's Q&A dataset.
It is component (1) of the three-part UI in `PeterLynch_Assignment.ipynb`.
Component (2), the ratio dashboard, is now in this package too
(`ratio_dashboard.py`, "📊 Ratio Dashboard" tab in `app.py`); component (3),
the K-Means long/short list, is a placeholder tab until Manasi's clustering
output lands.

## How it works

```
data/*.csv ──> ingest.py ──> index/ (FAISS + BM25 + docs + metadata)
                                  │
question ──> retriever.py ── hybrid: FAISS dense + BM25, merged with
             Reciprocal Rank Fusion, optional cross-encoder rerank
                                  │
             rag_chain.py ── Lynch-persona prompt, grounded in the top-5
             retrieved Q&A pairs, sources cited by label. If retrieval is
             weak, the bot returns a grounded fallback instead of inventing
             an answer.
```

Generator chain (`config.GENERATOR_MODE = "auto"`):
1. **Groq Llama 3.3-70B** — if the `GROQ_API_KEY` env var is set
2. **Local FLAN-T5-base** — via transformers, if it loads
3. **Extractive fallback** — composes the answer from the retrieved answers
   (always works, no downloads beyond the embedding model)

## Setup

```bash
cd lynch_rag
python3.12 -m venv venv
source venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
```

> **VM note (Mel's sandbox):** on this VM, `huggingface.co` and
> `download.pytorch.org` are unreachable through the proxy, and `/tmp` is a
> 512 MB tmpfs (pip needs a bigger TMPDIR for the torch wheel). Working
> setup used here:
> ```bash
> export TMPDIR=$HOME/.tmp_pip          # before pip install
> pip install torch                     # from PyPI, not the pytorch index
> export HF_ENDPOINT=https://hf-mirror.com   # before ingest / cli / app
> export HF_HUB_DISABLE_XET=1                # Xet downloads stall via the proxy
> ```
> Models cache under `~/.cache/huggingface` after the first download, so
> later runs are fast. On a normal network none of this is needed.

## Run

```bash
python ingest.py            # build the indexes (needed once, and after data changes)
python cli.py "What is the most important organ in investing?"
python cli.py               # interactive mode
streamlit run app.py        # 3-tab UI: chatbot + ratio dashboard + long/short
python evaluate.py          # retrieval benchmark (Recall@5 per method)
```

## Ratio dashboard (Mel + Yiyang's part, added 2026-12-08)

`app.py` now has three tabs. The "📊 Ratio Dashboard" tab is component (2)
of the notebook UI: it fetches `fin_data_df` the notebook's own way
(`yahooquery.Ticker(symbols).financial_data`, Dow 30 by default), flips
`debtToEquity` to equity-to-debt exactly as the notebook does, and shows
stocks as rows with a "Lynch read" flag column (PEG ≤ 1.0 = growth at a
reasonable price, PEG > 2.0 = Lynch would usually pass, debt/equity ≥ 2.5 =
balance-sheet warning — all from the 52 Financial Ratios Q&A pairs, which
are also the tab's built-in explainer: pick any ratio question and it
answers in Lynch's words). Users can add/remove tickers, refresh the live
data, and download the table as CSV. Fetched data is cached to
`data/fin_data_live.csv`; if Yahoo is unreachable the tab falls back to the
cache and says so. Same data feeds the K-Means tab once Manasi's output is
in — no second fetch needed.

Verified 2026-12-08 (VM): Dow 30 list matches the current published list;
flag/table logic tested on a synthetic fixture (real Yahoo fetch is blocked
from this VM, so the first live fetch happens on Mel's Mac — press
"🔄 Refresh live data" there and confirm all 30 rows load).

## Adding your label's data (teammates)

1. Export your label's Q&A pairs as a CSV with the header
   `Questions,Answers,Label` and drop the file into `data/`.
   (Lowercase `questions,answers,labels` also works — the loader normalises
   header variants instead of silently dropping rows.)
2. Re-run `python ingest.py`. The rebuild is idempotent: duplicates (by
   question text) and answers shorter than 20 characters are filtered out,
   and `index/metadata.json` reports the per-label counts.

## Optional: stronger answers with a free Groq key

1. Create a free key at https://console.groq.com (no card required).
2. `export GROQ_API_KEY=...` in the shell before running cli.py / app.py.
   Nothing in this repo stores the key; it is read from the environment only.

## Files

| File | Role |
|---|---|
| `config.py` | All paths, model names, thresholds in one place |
| `ingest.py` | CSV loading (header-normalising), dedupe, MiniLM embeddings, FAISS + BM25 build |
| `retriever.py` | Hybrid retrieval (RRF fusion) + optional cross-encoder rerank |
| `rag_chain.py` | Lynch-persona grounded answering, generator fallback chain |
| `cli.py` | Command-line chat |
| `app.py` | Streamlit chat UI |
| `evaluate.py` | Recall@5 benchmark: FAISS vs BM25 vs hybrid vs hybrid+rerank |
| `data/` | Seed corpus: Psychology (1,000 pairs) + Financial Ratios (52 pairs) |
| `index/` | Built artifacts (FAISS index, BM25 pickle, docs, metadata) |

## Known limitations

- Corpus is currently two labels only (Psychology, Financial Ratios);
  retrieval quality improves as the other four labels are added.
- FLAN-T5-base answers are terse and occasionally echo context fragments
  (it is a 250M model); the first run downloads ~1 GB and loads in about a
  minute on this VM, after which generation takes seconds. The Groq path
  gives much better answers when a key is available, and
  `GENERATOR_MODE = "extractive"` in `config.py` gives instant answers
  composed verbatim from the retrieved Q&A pairs.
- The confidence gate (`MIN_DENSE_SCORE` in `config.py`) is tuned for this
  corpus; revisit it after adding more labels.
