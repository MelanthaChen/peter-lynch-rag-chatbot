"""
server.py -- FastAPI endpoints for investor research and discussion.

Run with:  uvicorn server:app --reload --port 8000
"""
from contextlib import asynccontextmanager
import os
import json
import sys
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field


# On macOS the FAISS and PyTorch wheels bundle separate libomp runtimes.
# A Torch worker can enter FAISS's thread-suspension code and segfault the
# entire API. Set process-wide limits before either runtime is loaded, so
# they also apply to FastAPI's worker threads, not just the startup thread.
if sys.platform == "darwin":
    os.environ["OMP_NUM_THREADS"] = "1"
    os.environ["OMP_THREAD_LIMIT"] = "1"


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Warm up the Lynch index separately from general and other expert chats.
    import chat_backend
    chat_backend.warmup()
    yield


app = FastAPI(title="Investor Research API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    question: str
    history: list[ChatMessage] = Field(default_factory=list)

    def recent_history(self):
        from chat_backend import bounded_history
        return bounded_history([m.model_dump() for m in self.history[-8:]])


class QuestionRequest(ChatRequest):
    persona: str = "neutral"


@app.get("/api/health")
def health():
    return {"status": "ok"}



class LynchTakeRequest(BaseModel):
    symbol: str
    passing: list
    failing: list


@app.post("/api/stock/lynch-take")
def lynch_take(req: LynchTakeRequest):
    from chat_backend import ask

    question = (
        f"Using Peter Lynch's principles, evaluate {req.symbol}. "
        f"Criteria passed: {', '.join(req.passing) or 'none'}. "
        f"Criteria failed: {', '.join(req.failing) or 'none'}. "
        f"Which of Lynch's six stock categories does it fit, and would he buy it?"
    )
    try:
        return {"answer": ask(question, persona="lynch")["answer"]}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class LynchAnalysisRequest(BaseModel):
    symbol: str


@app.post("/api/stock/lynch-analysis")
def lynch_analysis(req: LynchAnalysisRequest):
    """Generate a Peter Lynch-style scorecard for a stock."""
    from stock_analysis import fetch_stock_data
    from chat_backend import ask

    d = fetch_stock_data(req.symbol)
    if not d:
        return {"error": f"Could not fetch data for {req.symbol}"}

    scorecard = []

    def add(metric, value, threshold, score, reason):
        scorecard.append({"metric": metric, "value": value, "threshold": threshold,
                          "score": score, "reason": reason})

    peg = d.get("peg_ratio")
    if peg is not None:
        add("PEG Ratio", f"{peg:.2f}", "< 1",
            "pass" if peg < 1 else "caution" if peg < 2 else "fail",
            "Lynch's favourite: a P/E below the growth rate means you're not overpaying for growth.")

    g = d.get("earnings_growth")
    if g is not None:
        add("Earnings Growth", f"{g * 100:.1f}%", "20-25%",
            "pass" if 0.20 <= g <= 0.25 else "caution" if 0.10 <= g <= 0.50 else "fail",
            "Lynch liked fast growers at 20-25% a year; much higher is hard to sustain.")

    dte = d.get("debt_to_equity")
    if dte is not None:
        add("Debt / Equity", f"{dte:.1f}", "< 50",
            "pass" if dte < 50 else "caution" if dte < 100 else "fail",
            "Companies with little debt can't go bankrupt in a downturn.")

    pe = d.get("trailing_pe")
    if pe is not None:
        add("P/E Ratio", f"{pe:.1f}", "< 25",
            "pass" if pe < 25 else "caution" if pe < 40 else "fail",
            "Lynch avoided stocks priced far ahead of their earnings.")

    passed = sum(s["score"] == "pass" for s in scorecard)
    total = len(scorecard)
    rating = "Strong" if passed >= total * 0.75 else "Mixed" if passed >= total * 0.5 else "Weak"
    rag = ask(f"What would Peter Lynch think of {req.symbol} stock?", persona="lynch")

    return {
        "stock_data": d,
        "scorecard": scorecard,
        "rating": rating,
        # The existing UI reads "moat" (Wide/Narrow/None); kept so it works until you relabel it.
        "moat": {"Strong": "Wide", "Mixed": "Narrow", "Weak": "None"}[rating],
        "passCount": passed,
        "totalCriteria": total,
        "verdict": rag.get("answer", ""),
        "sources": rag.get("sources", []),
    }


class ClusterRequest(BaseModel):
    tickers: list[str]
    n_clusters: int = 4                        # same default as config.N_CLUSTERS
    mode: str = "professor"                    # "professor" (default, notebook-faithful; "Default" in the UI) or "ratios" ("Ratio mode")
    max_missing: int = 1                       # ratios mode: exclude stocks missing more ratio inputs than this
    long_min_quality: float = 0.35             # ratios mode: LONG needs at least this quality score (0-1)
    n_runs: int = 50                           # ratios mode: K-means repeated this many times (consensus)
    consensus: float = 0.6                     # ratios mode: share of runs a stock must be in a group
    role_rule: str = "composite"               # ratios mode: "composite" (default) or "balanced" (experimental)
    include_figure: bool = True
    refresh: bool = False


@app.post("/api/stocks/clusters")
def clusters(req: ClusterRequest):
    """K-means value/quality clustering -> long / short lists (+ optional PNG figure)."""
    import stock_analysis as sa
    import cluster_strategy as cs

    tickers = sa.clean_tickers(req.tickers)
    try:
        df = sa.fetch_financial_df(tickers, refresh=req.refresh)
        result = cs.run_clustering(df, n_clusters=req.n_clusters, mode=req.mode,
                                   max_missing=req.max_missing, long_min_quality=req.long_min_quality,
                                   n_runs=req.n_runs, consensus=req.consensus,
                                   role_rule=req.role_rule)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(502, f"Could not fetch data: {e}")
    if req.include_figure:
        result["figure_png_base64"] = cs.figure_base64(result)      # <img src="data:image/png;base64,...">
    result["missing"] = [t for t in tickers if t not in df.index]
    return result


@app.get("/api/personas")
def personas():
    from persona_backend import catalog
    return catalog()


class PriorView(BaseModel):
    persona: str
    answer: str = Field(min_length=1, max_length=800)


class PreviousDiscussion(BaseModel):
    topic: str = Field(min_length=1, max_length=4000)
    views: list[PriorView] = Field(min_length=1, max_length=7)


class PanelRequest(ChatRequest):
    personas: list[str]
    previous: PreviousDiscussion | None = None

    def options(self):
        options = {"history": self.recent_history()}
        if self.previous:
            options["previous"] = self.previous.model_dump()
        return options


@app.post("/api/panel")
def panel(req: PanelRequest):
    """Return a completed moderated panel, including its stopping reason."""
    import panel as panel_module
    try:
        return panel_module.run_panel(req.personas, req.question, **req.options())
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.post("/api/panel/stream")
def stream_panel(req: PanelRequest):
    """Stream one JSON line per progress update, turn and final result."""
    import panel as panel_module
    options = req.options()
    try:
        panel_module.validate_panel(req.personas, req.question, options.get("previous"))
    except ValueError as e:
        raise HTTPException(422, str(e))

    def lines():
        for event in panel_module.panel_events(req.personas, req.question, **options):
            yield json.dumps(event, ensure_ascii=False) + "\n"

    return StreamingResponse(lines(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@app.post("/api/chat")
def chat(req: QuestionRequest):
    from chat_backend import ask
    from persona_backend import UnknownPersona

    try:
        return ask(req.question, req.recent_history(), persona=req.persona)
    except UnknownPersona as e:
        raise HTTPException(422, str(e))
    except ValueError as e:
        raise HTTPException(422, str(e))
    except RuntimeError as e:          # known persona unavailable, including missing local index
        raise HTTPException(503, str(e))


# ------------------------------------------------------------- stock universe + ratio dashboard
@app.get("/api/stocks/default")
def default_stocks():
    """Dow Jones 30 tickers: the default selection for the dashboard and clustering."""
    import stock_analysis as sa

    tickers, source = sa.get_default_tickers_info()
    return {"tickers": tickers, "source": source}


@app.get("/api/stocks/glossary")
def glossary():
    """Plain-English meaning of every dashboard ratio and how Lynch used it."""
    import stock_analysis as sa

    return sa.glossary_records()


class DashboardRequest(BaseModel):
    tickers: list[str]
    full: bool = False          # True = every numeric column of fin_data_df
    refresh: bool = False


@app.post("/api/stocks/dashboard")
def dashboard(req: DashboardRequest):
    """Key financial ratios (the notebook's fin_data_df) for the selected stocks."""
    import stock_analysis as sa

    tickers = sa.clean_tickers(req.tickers)
    if not tickers:
        raise HTTPException(400, "Select at least one stock.")
    try:
        df = sa.fetch_financial_df(tickers, refresh=req.refresh)
    except Exception as e:
        raise HTTPException(502, f"Could not fetch data: {e}")
    records = sa.dashboard_records(df, full=req.full)
    for rec in records:
        rec["category"] = sa.estimate_category(df.loc[rec["ticker"]])
    return {"records": records,
            "columns": [c for c in sa.DASHBOARD_COLUMNS if c in df.columns],
            "missing": [t for t in tickers if t not in df.index]}

@app.get("/api/evaluation/search-methods")
def eval_search_methods():
    """Run evaluation comparing FAISS-only, Hybrid, and Hybrid+Reranking."""
    from evaluate import evaluate_retrieval
    from retriever import get_vectorstore, hybrid_search, retrieve

    vs = get_vectorstore()

    methods = {
        "FAISS Only": lambda q, k: vs.similarity_search(q, k=k),
        "Hybrid (BM25 + FAISS)": lambda q, k: hybrid_search(q, k=k),
        "Hybrid + Reranking": lambda q, k: retrieve(q, k_retrieve=10, k_final=k),
    }

    results = {}
    for name, fn in methods.items():
        metrics, details = evaluate_retrieval(fn)
        results[name] = {"metrics": metrics, "details": details}

    return results


@app.get("/api/evaluation/chunk-sizes")
def eval_chunk_sizes():
    """Run evaluation comparing different chunking strategies."""
    from evaluate import compare_chunk_sizes

    return compare_chunk_sizes()


@app.get("/api/evaluation/test-suite")
def eval_test_suite():
    """Return the test suite used for evaluation."""
    from evaluate import TEST_SUITE

    return TEST_SUITE


@app.get("/api/evaluation/embedding-projection")
def embedding_projection():
    """Return the pre-computed UMAP 2D projection of document embeddings."""
    import json
    import os
    from config import VECTORSTORE_DIR

    path = os.path.join(VECTORSTORE_DIR, "umap_projection.json")
    if not os.path.exists(path):
        raise HTTPException(
            status_code=404,
            detail="Projection not yet computed. Run: python visualize.py",
        )
    with open(path) as f:
        return json.load(f)
