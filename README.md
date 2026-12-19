# Investor Roundtable

Investor Roundtable is an educational investment research app. Ask a general
question, explore one investor's approach, or compare several perspectives
on the same decision. All expert replies are AI simulations.

## Start a conversation

| From the home page | What opens |
| --- | --- |
| **Ask Expert** → `/chat` | A new, neutral conversation. **New chat** also starts here. |
| **Investor portrait** → e.g. `/chat?persona=buffett` | A one-on-one conversation grounded in that investor's own collection. |
| **Discussion topic** | A suggested group and an editable question. |

Inside chat, use **Ask Expert** below **New chat** to pick one investor or
choose **Group Chat** for 2–7 investors. The existing `/group-chat` and
`/panel` links still open the group picker. Send a question or an instruction such as “Debate when a low P/E might
signal a value trap.” Each investor opens independently. Up to three speakers
per later round question specific claims and respond to objections using
their own collections. Opening views are collapsible. Replies arrive as
they finish and show whom each speaker is addressing.

The moderator normally closes after three rounds. It can finish earlier for
agreement, explained differences, repetition or insufficient evidence, and
extend to five rounds for a specific unresolved objection. The summary
distinguishes agreement, disagreement, revisions, open questions and further
research when supported. If the moderator is unavailable, the app shows
speaker highlights and applies local stopping rules. An excerpt alone cannot
count as a response.

**Continue discussion** carries forward the latest views and open issue.
**Ask a follow-up** lets you narrow the topic or address a speaker directly,
for example “Munger, challenge Lynch on valuation.” Neither repeats the
opening round.

The **Ratio Dashboard** compares valuation, earnings and debt across your
watchlist. **Long / Short** uses K-means to group stocks by value and quality.

## Run locally

Use Python 3.12 and a shell with `GROQ_API_KEY` exported for general chat.
Keep secrets and private indexes outside the repository. From the project root
in that same shell, install the backend and start FastAPI.

```bash
python3.12 -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
# Optional. Set this to the directory containing buffett/index/, graham/index/, etc.
# export PERSONA_INDEX_ROOT=/private/path/to/index-release-1
python -m uvicorn server:app --port 8000 --reload
```

In a second terminal, start the React UI and open [localhost:5173](http://localhost:5173).

```bash
cd ui
npm ci
npm run dev
```

Vite proxies `/api` to port 8000. Restart FastAPI after changing environment
variables. Check [investor availability](http://localhost:8000/api/personas) to
see which indexes the backend recognizes.

On macOS the API limits OpenMP to one thread per operation before loading
FAISS and PyTorch. This prevents a native crash when both packages load
their own OpenMP runtimes. It does not limit the number of investors.

## Data and privacy

- **General chat** sends the question and recent chat history to Groq. It has
  no investor index or live market feed. `GROQ_MODEL` defaults to
  `openai/gpt-oss-120b`.
- **Peter Lynch** uses the bundled `lynch_rag/index/` collection. With a Groq
  key, the default Lynch pipeline can send retrieved context to Groq. Local
  fallbacks include FLAN-T5 and source excerpts. The original Claude adapter
  is available via `CHAT_BACKEND=anthropic` with `ANTHROPIC_API_KEY` and a
  root vector store built with `ingest.py`.
- **Warren Buffett, Charlie Munger, Benjamin Graham, George Soros, Richard D.
  Wyckoff and Jesse Livermore** each need a separate private index. See the
  [private index guide](PERSONA_INGEST.md) for setup and the local embedding
  model cache. The [source manifest](corpus_sources/MANIFEST.md) contains
  references only. Missing indexes are shown as unavailable.
  For trusted Q&A indexes built with the Lynch pipeline, set
  `PERSONA_BACKEND=qa` and point `PERSONA_INDEX_ROOT` at the Q&A release.
  The default uses passage indexes. Both modes support follow-ups and groups.
- **Private collections** return retrieved excerpts by default. To enable
  Groq synthesis for these collections, set both `PERSONA_GENERATOR=groq`
  and `PERSONA_ALLOW_REMOTE=1` in the backend shell before starting the
  server. Enable this only if you have permission to send retrieved passages
  and discussion context to Groq. `PERSONA_GROQ_MODEL` can override the model.

## API and limitations

- `POST /api/chat` takes `question` and an optional `persona`. Omitting the
  investor or using `neutral` opens general chat. Unknown IDs are rejected.
- `POST /api/panel` takes `question` and a `personas` array. At least two
  distinct available investors are needed for discussion. The response
  contains ordered `turns`, `unavailable`, `summary` and `stop_reason`.
  The UI uses `POST /api/panel/stream` with the same fields and reads
  newline-delimited JSON events (`progress`, `turn`, `done`). Optional
  `previous` contains the original `topic` and the latest `views` (one
  `persona` and `answer` per investor). These are context only.
- Both endpoints accept up to 4,000 characters per question and use up to
  eight recent `history` messages with `role` and `content`. Group chat can
  take longer as each investor retrieves sources for each round.
- The collections are in English. Sources can be incomplete, investors can
  abstain, and locally extracted replies may repeat passages. Check citations
  before relying on a reconstruction. The first Lynch request may need model
  downloads. The dashboard and clustering depend on Yahoo Finance availability.
- The working Lynch retrieval benchmark is `lynch_rag/evaluate.py`. The root
  `/api/evaluation/*` endpoints are unfinished.

## Tests and standalone app

```bash
python -m unittest discover -s tests
(cd ui && node --test tests/*.test.mjs && npm run build)
```

The original Lynch-only Streamlit app and command-line examples are in the
[standalone app guide](lynch_rag/README.md).

## Origin and credit

This is my personal build of the **CSYE7380 (Generative AI) Team Lynch
final project at Northeastern University** (Prof. Yizhen Zhao), forked from
the team repo `m-jayashreee/peter-lynch-chatbot-final-project` (branch
`manasi-frontend`).

- **Manasi Mhaske and Aayush Kumar** integrated React and FastAPI.
- **Diya Gandhi** built the K-means clustering in `cluster_strategy.py`
  and `stock_analysis.py`.
- **Jayashree Murugesan** built the original Claude chatbot scaffold in
  the root `rag_chain.py`, `retriever.py` and `ingest.py`.
- **The whole team** created the label datasets, one Lynch label per member.

### My contributions (Yuxuan Chen)

- **The 1,052-pair Q&A corpus** in `lynch_rag/data/` — 1,000 Peter Lynch
  *Psychology* pairs I authored, plus the 52 *Financial Ratios*
  interpretation pairs the assignment notebook asked to be added to the
  chatbot data.
- **The `lynch_rag/` RAG pipeline** — hybrid retrieval (FAISS dense +
  BM25 sparse, reciprocal-rank fusion, cross-encoder reranking) with a
  dense-score confidence gate and a generator chain (Groq if a key is set
  → local FLAN-T5 → extractive fallback). In the `lynch_rag/evaluate.py`
  benchmark, Recall@5 for 100 original questions was 0.990 for FAISS and
  1.000 for BM25, hybrid and hybrid with reranking. On paraphrased questions
  it was **0.917**.
- **The ratio dashboard** (`lynch_rag/ratio_dashboard.py`, and the data
  method the integrated dashboard shares) — I merged PEG, forward P/E
  and price-to-book from each ticker's `key_stats` to fill gaps in Yahoo's
  `financial_data` module.
- **Investor Roundtable** extends that research project with neutral chat,
  isolated investor collections and moderated multi-round discussions.
