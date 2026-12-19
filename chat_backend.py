"""Route general chat to Groq and explicit investors to isolated indexes.

CHAT_BACKEND selects the Lynch implementation (local by default or anthropic).
Other investors honor the private-corpus provider opt-in in persona_backend.
"""

import importlib
import os
import re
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


GENERAL_PROMPT = (
    "You are a neutral investment education assistant. Give a direct, balanced answer "
    "in the user's language. Do not role-play, adopt any investor's perspective, or "
    "favor one investment style. Explain assumptions, risks, and trade-offs. "
    "You do not have live quotes or access to a source library. Never invent current "
    "figures, quotations, or citations. Avoid personalized investment instructions."
)


def bounded_history(history):
    """Only actual chat roles can precede the new question, never a system prompt."""
    return [{"role": m["role"], "content": m["content"][:1500]}
            for m in (history or [])[-8:]
            if m.get("role") in ("user", "assistant") and isinstance(m.get("content"), str)
            and m["content"].strip()]


def _complete(messages, *, model, max_tokens):
    """Avoid exposing provider errors (including request text or keys) in HTTP responses."""
    if not os.environ.get("GROQ_API_KEY"):
        raise RuntimeError("General chat requires GROQ_API_KEY on the server.")
    try:
        from groq import Groq
        result = Groq(timeout=30, max_retries=0).chat.completions.create(
            model=model, messages=messages, temperature=0.2, max_tokens=max_tokens)
        text = (result.choices[0].message.content or "").strip()
    except Exception as exc:
        raise RuntimeError("Groq could not complete the request. Please try again.") from exc
    if not text:
        raise RuntimeError("Groq returned an empty reply. Please try again.")
    return text


def _ask_neutral(question, history):
    model = os.environ.get("GROQ_MODEL") or "openai/gpt-oss-120b"
    messages = [{"role": "system", "content": GENERAL_PROMPT},
                *history, {"role": "user", "content": question}]
    return {"answer": _complete(messages, model=model, max_tokens=2048),
            "sources": [], "persona": "neutral", "backend": "general",
            "generator": "groq:" + model}


def search_question(question, history=None, *, group=False, allow_remote=None):
    """Produce a retrieval query, never evidence. Reuse it across a whole group.

    The indexes are in English. Only translate or resolve references when the
    appropriate provider is enabled. Keep ordinary standalone searches local.
    """
    import persona_backend
    history = bounded_history(history)
    if not history and not group and not re.search(r"[\u3400-\u9fff]", question):
        return question
    if allow_remote is None:
        allow_remote = persona_backend.remote_enabled()
    if allow_remote and os.environ.get("GROQ_API_KEY"):
        instruction = (
            "Return just one short standalone English search query for an investment "
            "library. Preserve the user's topic and specific terms, translate if needed, "
            "and resolve follow-up references from the conversation. Remove instructions "
            "about formatting or holding a debate. Do not answer or add new claims."
        )
        model = os.environ.get("PERSONA_GROQ_MODEL") or os.environ.get("GROQ_MODEL") or "openai/gpt-oss-120b"
        try:
            return _complete([{"role": "system", "content": instruction}, *history[-4:],
                              {"role": "user", "content": question}],
                             model=model, max_tokens=512)[:350]
        except RuntimeError:
            pass  # A failed rewrite must not prevent local retrieval.
    previous = next((m["content"] for m in reversed(history) if m["role"] == "user"), "")
    if previous and (len(question.split()) <= 4 or re.search(r"\b(it|that|those|they|this)\b", question, re.I)):
        return f"{previous[:250]} {question}"
    return question


def _with_context(question, history):
    if not history:
        return question
    context = "\n".join(f"{m['role']}: {m['content'][:375]}" for m in history[-4:])
    return (f"{question}\nEarlier conversation for resolving references only, "
            f"never as evidence:\n{context}")


def _ask_local(question, history=None, *, search_query=None, allow_remote=True):
    chain = _load_local_chain()
    result = chain.answer_question(_with_context(question, history), search_query=search_query,
                                   allow_remote=allow_remote, include_answers=True)
    sources = [
        {
            "content": f"Q: {doc['question']}\nA: {doc['answer']}",
            "source": _source_name(doc.get("label", "lynch_qa")),
            "page": None,
        }
        for doc in result.get("sources", [])
    ]
    return {
        "answer": result["answer"],
        "sources": sources,
        "generator": result.get("generator"),
        "backend": "local-lynch_rag",
        "persona": "lynch",
    }


def ask(question, history=None, persona="neutral", *, search_query=None, allow_remote=True,
        search_facets=()):
    """Choose the explicit investor, or an ungrounded general chat when omitted."""
    import persona_backend
    if not isinstance(question, str) or not question.strip() or len(question) > 4000:
        raise ValueError("A question of 1–4,000 characters is required.")
    if not isinstance(persona, str):
        raise persona_backend.UnknownPersona("Unknown persona.")
    persona = persona.strip().lower()
    history = bounded_history(history)
    if persona == "neutral":
        return _ask_neutral(question.strip(), history)
    if persona != "lynch" and persona not in persona_backend.P:
        raise persona_backend.UnknownPersona("Unknown persona.")
    if persona == "lynch" and BACKEND == "anthropic" and allow_remote:
        from rag_chain import ask as _anthropic_ask
        return _anthropic_ask(question, history)

    if not search_query:
        remote = allow_remote and (persona == "lynch" or persona_backend.remote_enabled())
        search_query = search_question(question, history, allow_remote=remote)
    if persona == "lynch":
        return _ask_local(question, history, search_query=search_query, allow_remote=allow_remote)
    return persona_backend.ask(persona, question, search_query=search_query, search_facets=search_facets,
                               prompt=_with_context(question, history), allow_remote=allow_remote)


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
        print("Investor Roundtable: local Peter Lynch index ready.")
    except Exception as e:
        print(f"WARNING: local Lynch retrieval unavailable ({e}).")
