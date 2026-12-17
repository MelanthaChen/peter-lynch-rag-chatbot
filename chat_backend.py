"""
chat_backend.py -- pluggable chat backend for server.py (personal build).

Selected with the CHAT_BACKEND environment variable:

  "local" (default)
      Melantha's own pipeline in lynch_rag/ -- hybrid FAISS + BM25 retrieval
      with cross-encoder reranking over his 1,052-pair Peter Lynch Q&A
      corpus (prebuilt index in lynch_rag/index/), generation by local
      FLAN-T5 (or Groq if GROQ_API_KEY is set, or an extractive fallback).
      No API key required.

  "anthropic"
      The original team pipeline in ./rag_chain.py -- Claude generation via
      ANTHROPIC_API_KEY, on top of the root vectorstore (built by
      ./ingest.py). Kept intact for reference; not the default because the
      key is a teammate's and is out of credits.

ask(question, history=None) returns the same shape as the original
rag_chain.ask -- {"answer": str, "sources": [{"content", "source", "page"}]}
-- so server.py and the React UI need no other changes. The local backend
is single-turn (history is accepted and ignored): lynch_rag's pipeline
grounds each answer in a fresh retrieval.

Persona seam: ask() also accepts persona="lynch". Only the Lynch persona
exists today; any other persona raises RuntimeError (the /api/chat handler
turns that into a 503) instead of silently answering as Lynch. A future
persona (e.g. "buffett") plugs in by adding its own corpus + pipeline
behind that parameter -- see "Roadmap" in README.md.
"""

import importlib
import os
import sys

BACKEND = os.environ.get("CHAT_BACKEND", "local").strip().lower()

_ROOT = os.path.dirname(os.path.abspath(__file__))
_LYNCH_DIR = os.path.join(_ROOT, "lynch_rag")

_chain = None        # lynch_rag.rag_chain module, once loaded
_load_error = None   # sticky load failure for the local backend


def _load_local_chain():
    """Import lynch_rag/rag_chain.py despite module-name collisions.

    lynch_rag/{config,retriever,rag_chain}.py share their module names with
    the root modules of this repo, and his modules do plain
    ``import config`` / ``from retriever import Retriever``. So: temporarily
    evict the root modules from sys.modules, put lynch_rag/ at the front of
    sys.path, and import his modules -- they bind their own config/retriever
    objects at import time and keep those references. Then restore
    sys.modules and sys.path so the root modules import normally afterwards.
    """
    global _chain, _load_error
    if _chain is not None:
        return _chain
    if _load_error is not None:
        raise _load_error

    names = ("config", "retriever", "rag_chain")
    saved = {name: sys.modules.get(name) for name in names}
    saved_path = list(sys.path)
    try:
        for name in names:
            sys.modules.pop(name, None)
        sys.path.insert(0, _LYNCH_DIR)
        _chain = importlib.import_module("rag_chain")
    except Exception as exc:  # index missing, deps missing, ...
        _load_error = RuntimeError(f"local chat backend failed to load: {exc}")
        raise _load_error
    finally:
        for name, module in saved.items():
            if module is not None:
                sys.modules[name] = module
            else:
                sys.modules.pop(name, None)
        sys.path[:] = saved_path
    return _chain


def _source_name(label):
    """Match the root pipeline's source naming (UI strips 'qa_' and
    underscores for display): 'Financial Ratios' -> 'qa_financial_ratios'."""
    return "qa_" + str(label).strip().lower().replace(" ", "_")


def _ask_local(question, history=None):
    chain = _load_local_chain()
    result = chain.answer_question(question)

    # answer_question() reports only label/question/score per source. Run the
    # (cached, deterministic) retrieval once more to attach the full matched
    # Q&A text, which is what the UI renders under "sources".
    sources = []
    try:
        docs, _best_dense, _reranked = chain.get_retriever().retrieve(question)
        sources = [
            {
                "content": f"Q: {doc['question']}\nA: {doc['answer']}",
                "source": _source_name(doc.get("label", "lynch_qa")),
                "page": None,
            }
            for doc in docs
        ]
    except Exception:
        sources = [
            {
                "content": s["question"],
                "source": _source_name(s.get("label", "lynch_qa")),
                "page": None,
            }
            for s in result.get("sources", [])
        ]

    return {
        "answer": result["answer"],
        "sources": sources,
        "generator": result.get("generator"),
        "backend": "local-lynch_rag",
    }


def ask(question, history=None, persona="lynch"):
    """Answer a chat question with the selected backend (see module docstring).

    persona is the multi-persona seam: only "lynch" is implemented. Any
    other persona raises RuntimeError rather than answering in the wrong
    voice.
    """
    persona = (persona or "lynch").strip().lower()
    if persona != "lynch":
        raise RuntimeError(
            f"Persona '{persona}' is not available yet -- only 'lynch' is "
            "implemented (multi-persona support is planned; see README)."
        )
    if BACKEND == "anthropic":
        from rag_chain import ask as _anthropic_ask

        return _anthropic_ask(question, history)
    return _ask_local(question, history)


def warmup():
    """Load the selected backend's models/index at server startup.

    Never raises: if the backend cannot load, the server still boots and the
    chat endpoints report the problem per-request (503 on RuntimeError),
    while the dashboard / clustering endpoints keep working.
    """
    if BACKEND == "anthropic":
        try:
            from retriever import get_vectorstore, get_bm25, get_reranker
            from rag_chain import get_llm

            get_vectorstore()
            get_bm25()
            get_reranker()
            try:
                get_llm()
            except RuntimeError as e:  # still serve the rest without a key
                print(f"WARNING: {e} Chat endpoints will return 503 until it is set.")
        except Exception as e:  # e.g. root vectorstore not built in this repo
            print(f"WARNING: anthropic chat backend not ready ({e}). "
                  "Chat endpoints will fail until the vectorstore is built "
                  "and ANTHROPIC_API_KEY is set.")
        return

    try:
        chain = _load_local_chain()
        chain.get_retriever()  # FAISS index + embedder now, not on first question
        print("Chat backend: local lynch_rag pipeline "
              "(hybrid FAISS+BM25+rerank, FLAN-T5 generation, no API key).")
    except Exception as e:
        print(f"WARNING: local chat backend not ready ({e}). "
              "Chat endpoints will return 503 until this is fixed.")
