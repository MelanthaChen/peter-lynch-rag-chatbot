"""Lynch-persona answering over the hybrid retriever.

Generator chain (config.GENERATOR_MODE, default "auto"):
  1. Groq (config.GROQ_MODEL; default openai/gpt-oss-120b, GROQ_MODEL env override) — only if env GROQ_API_KEY is set
  2. Local FLAN-T5-base   — via transformers, if it loads
  3. Extractive fallback  — composes the answer from retrieved answers

If the best dense hit is weaker than config.MIN_DENSE_SCORE, the grounded
fallback is returned instead of generating, so the bot never invents
answers on topics the corpus does not cover.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config
from retriever import Retriever

_retriever = None
_flan = None
_flan_failed = False


def get_retriever():
    global _retriever
    if _retriever is None:
        _retriever = Retriever()
    return _retriever


def _context_block(results, clip=None):
    blocks = []
    for r in results:
        answer = r["answer"] if clip is None else r["answer"][:clip]
        blocks.append(f"[{r['label']}] Q: {r['question']}\nA: {answer}")
    return "\n\n".join(blocks)


def _prompt(question, results, clip=None):
    return (f"{config.PERSONA}\n\nContext:\n{_context_block(results, clip)}\n\n"
            f"Question: {question}\n\nAnswer (in Peter Lynch's voice, grounded "
            "only in the context, in the user's language, with the source label cited):")


# --- generators ---------------------------------------------------------------
def _gen_groq(question, results):
    from groq import Groq  # imported lazily; package only needed on this path
    client = Groq(api_key=os.environ["GROQ_API_KEY"], timeout=30, max_retries=0)
    resp = client.chat.completions.create(
        model=config.GROQ_MODEL,
        messages=[{"role": "user", "content": _prompt(question, results)}],
        temperature=0.3, max_tokens=1024)
    return resp.choices[0].message.content.strip()


def _flan_prompt(question, results):
    """FLAN-T5 does best with a plain instruction-first prompt (the persona
    preamble makes it answer in two words). Beam search + a minimum length
    stop it from stopping at 'The stomach'."""
    return ("Answer the question in a complete paragraph based only on the "
            f"context, in the voice of Peter Lynch.\n\nContext:\n"
            f"{_context_block(results, clip=500)}\n\n"
            f"Question: {question}\n\nAnswer:")


def _gen_flan(question, results):
    """Local FLAN-T5 via the model API directly — transformers >= 5 removed
    the 'text2text-generation' pipeline task, so the pipeline route is not
    used. Answers in the prompt are clipped so the question (at the end of
    the prompt) is never truncated away."""
    global _flan, _flan_failed
    if _flan_failed:
        raise RuntimeError("FLAN unavailable")
    if _flan is None:
        try:
            import torch
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
            tok = AutoTokenizer.from_pretrained(config.FLAN_MODEL)
            model = AutoModelForSeq2SeqLM.from_pretrained(config.FLAN_MODEL)
            model.eval()
            _flan = (tok, model, torch)
        except Exception:
            _flan_failed = True
            raise
    tok, model, torch = _flan
    inputs = tok(_flan_prompt(question, results), return_tensors="pt",
                 truncation=True, max_length=1400)
    with torch.no_grad():
        out = model.generate(**inputs,
                             max_new_tokens=config.FLAN_MAX_NEW_TOKENS,
                             num_beams=4, min_new_tokens=40, early_stopping=True)
    return tok.decode(out[0], skip_special_tokens=True).strip()


def _gen_extractive(question, results):
    top = results[0]
    answer = top["answer"]
    # Add a supporting sentence from the runner-up when it shares the label
    # and is not a near-duplicate of the top answer.
    for other in results[1:]:
        if other["label"] == top["label"] and other["answer"][:60] != answer[:60]:
            first_sentence = other["answer"].split(". ")[0].rstrip(".") + "."
            answer = f"{answer}\n\nRelated point: {first_sentence}"
            break
    return answer


# --- main entry -----------------------------------------------------------------
def answer_question(question, top_k=config.TOP_K, *, search_query=None, allow_remote=True,
                    include_answers=False):
    """Search by topic, keeping conversation and peer replies out of retrieval."""
    retriever = get_retriever()
    results, best_dense, _ = retriever.retrieve(search_query or question, top_k=top_k)
    sources = [{"label": r["label"], "question": r["question"],
                "score": r["score"]} for r in results]
    if include_answers:
        for source, result in zip(sources, results):
            source["answer"] = result["answer"]

    if not results or best_dense < config.MIN_DENSE_SCORE:
        return {"answer": config.GROUNDED_FALLBACK, "sources": [],
                "generator": "grounded-fallback", "best_dense_score": best_dense}

    mode = config.GENERATOR_MODE
    attempts = []
    if allow_remote and mode in ("auto", "groq") and os.environ.get("GROQ_API_KEY"):
        attempts.append(("groq:" + config.GROQ_MODEL, _gen_groq))
    if mode in ("auto", "flan"):
        attempts.append(("flan-t5-base", _gen_flan))
    attempts.append(("extractive", _gen_extractive))

    for name, fn in attempts:
        try:
            text = fn(question, results)
            if not text:
                print(f"[rag_chain] generator returned empty: {name}",
                      file=sys.stderr, flush=True)
            if text:
                return {"answer": text, "sources": sources, "generator": name,
                        "best_dense_score": best_dense}
        except Exception as exc:
            print(f"[rag_chain] generator attempt failed: {name}: {type(exc).__name__}",
                  file=sys.stderr, flush=True)
    return {"answer": _gen_extractive(question, results), "sources": sources,
            "generator": "extractive",
            "best_dense_score": best_dense}
