"""
panel.py -- multi-persona panel discussion orchestration (Phase B).

POST /api/panel runs a FIXED two-round discussion among 2-7 investors:

  Round 1 (independent)
      Every selected, *available* persona answers the question through the
      existing single-persona routing (chat_backend.ask: the Lynch pipeline
      for "lynch", persona_backend's private indexes for the other six),
      grounded only in its own corpus. Panelists cannot see each other, so
      round-1 answers stay independent.

  Round 2 (discussion)
      Every round-1 panelist is prompted again with the question plus the
      OTHER panelists' round-1 answers (speaker-labeled, extractively
      truncated -- see caps below) and answers from a FRESH retrieval over
      its own corpus, using the question plus up to MAX_ADDED_TERMS key
      terms drawn from the others' answers. Round 2 responds to round 1
      only; round-2 turns never feed other round-2 prompts, and there is
      no round 3. Personas keep their single-persona honesty rules: a
      persona whose corpus has nothing to say to the discussion abstains
      instead of inventing a position.

Availability is partial by design (PERSONA_INGEST.md): a persona whose
private index is not installed on this machine is reported in
``unavailable`` and never silently replaced by another voice. Unknown
ids are reported the same way. If exactly one selected persona is
available, round 2 becomes a solo second look -- the lone panelist
stress-tests its own round-1 answer (strongest objection / missing
consideration from its own framework) instead of replying to nobody.

Context caps (characters) keep prompts sane on local models:
  PER_SPEAKER_CHARS  each round-1 answer excerpt inside a round-2 context
  CONTEXT_CHARS      total speaker-labeled context per round-2 request
  PROMPT_*           tighter budgets where a backend truncates anyway
                     (persona_backend.generate embeds the prompt in a
                     1,250-char question slot; the Lynch pipeline is a
                     single-turn Q&A retriever, so its composed question
                     stays short with the original question first)

MAX_ADDED_TERMS is deliberately small: persona_backend.candidates()
fails closed unless a passage lexically covers >= 60% of the query's
content terms, so stuffing the retrieval query with panel vocabulary
would make round-2 retrieval abstain almost every time. Three salient
terms keep the fresh retrieval both discussion-aware and passable.

Generation reuses the existing chains unchanged (no new keys/services):
the Lynch turns follow lynch_rag's chain (Groq if GROQ_API_KEY is set --
model from GROQ_MODEL env, default openai/gpt-oss-120b, the verified
model on the connected account -- else local FLAN-T5 / extractive), and
persona turns follow persona_backend's serving rules (extractive by
default; hosted synthesis only under its existing operator opt-ins,
model PERSONA_GROQ_MODEL or GROQ_MODEL, same default).
"""

import logging
from collections import Counter

import chat_backend
import persona_backend

log = logging.getLogger(__name__)

LYNCH_ID = "lynch"
NAMES = {LYNCH_ID: "Peter Lynch", **{pid: row[0] for pid, row in persona_backend.P.items()}}

PER_SPEAKER_CHARS = 400
CONTEXT_CHARS = 2000
MAX_ADDED_TERMS = 3
PROMPT_QUESTION_CHARS = 320
PROMPT_CONTEXT_CHARS = 640
LYNCH_QUESTION_CHARS = 800
LYNCH_CONTEXT_CHARS = 1000

ABSTAINED_ROUND2 = "The indexed sources do not give enough evidence to respond to the panel."


# --------------------------------------------------------------------------
# text helpers (pure, unit-tested)
# --------------------------------------------------------------------------

def truncate(text, cap):
    """Extractive truncation: cut at ``cap`` chars, preferring a sentence
    boundary inside the cut; mark the cut with an ellipsis."""
    text = " ".join(str(text).split())
    if len(text) <= cap:
        return text
    cut = text[:cap]
    for mark in (". ", "! ", "? "):
        idx = cut.rfind(mark)
        if idx >= cap // 2:
            return cut[: idx + 1] + " …"
    return cut.rstrip() + " …"


def discussion_context(pairs, per_speaker=PER_SPEAKER_CHARS, total=CONTEXT_CHARS):
    """Speaker-labeled round-1 excerpts: ``[(name, answer), ...]`` -> one
    bounded string, blocks kept whole while they fit."""
    blocks, used = [], 0
    for name, answer in pairs:
        block = f"{name}: {truncate(answer, per_speaker)}"
        if used + len(block) + 1 > total:
            room = total - used - len(name) - 2
            if room >= 80:
                blocks.append(f"{name}: {truncate(answer, room)}")
            break
        blocks.append(block)
        used += len(block) + 1
    return "\n".join(blocks)


def _name_tokens():
    toks = set()
    for name in NAMES.values():
        toks.update(persona_backend.tokens(name))
    return toks


def key_terms(texts, exclude, limit=MAX_ADDED_TERMS):
    """Most frequent content terms in ``texts`` (deterministic order),
    skipping stopwords, the question's own terms and persona-name tokens."""
    counts = Counter()
    for text in texts:
        counts.update(
            t for t in persona_backend.tokens(text)
            if len(t) >= 3 and t not in persona_backend.STOP
        )
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    return [t for t, _ in ranked if t not in exclude][:limit]


def retrieval_query(question, others_answers):
    """Fresh-retrieval query for round 2: the original question plus a few
    key terms from the other panelists' answers (see module docstring for
    why the added-term count is capped so low)."""
    exclude = set(persona_backend.tokens(question)) | _name_tokens()
    terms = key_terms(others_answers, exclude)
    return f"{question} {' '.join(terms)}".strip() if terms else question


def discussion_prompt(question, context, solo=False):
    """The 'question' handed to persona_backend.generate() in round 2; it
    sits inside generate()'s own grounded, citation-checked prompt."""
    q = truncate(question, PROMPT_QUESTION_CHARS)
    ctx = truncate(context, PROMPT_CONTEXT_CHARS)
    if solo:
        return (
            f"Panel discussion. The question put to the panel was: {q}\n"
            f"You are the only panelist whose sources are available. Your own first answer was:\n{ctx}\n"
            "Reconsider it from your own writings: what is the strongest objection or "
            "missing consideration within your own framework?"
        )
    return (
        f"Panel discussion. The question put to the panel was: {q}\n"
        f"The other panelists answered:\n{ctx}\n"
        "Respond to them from your own writings: say where you agree, where you "
        "disagree, and what they missed."
    )


def lynch_question(question, context, solo=False):
    """Composed single-turn question for the Lynch pipeline in round 2.
    The original question leads (his retriever keys off it); the panel
    context follows, bounded."""
    q = truncate(question, LYNCH_QUESTION_CHARS)
    ctx = truncate(context, LYNCH_CONTEXT_CHARS)
    if solo:
        return (
            f"{q}\n\nYou are the only panelist whose sources are available, and you "
            f"already answered this question once. Stress-test your own answer: what "
            f"is the strongest objection to it in your own approach, and what would "
            f"you watch to know you were wrong?"
        )
    return (
        f"{q}\n\nFellow panelists on an investor panel answered as follows:\n{ctx}\n\n"
        "Respond to them as Peter Lynch: where do you agree, where do you disagree, "
        "and what would you add from your own approach?"
    )


def round2_request(pid, question, round1_turns):
    """Build everything a responder needs for one panelist's round 2."""
    others = [t for t in round1_turns if t["persona"] != pid]
    solo = not others
    source_turns = others if not solo else [t for t in round1_turns if t["persona"] == pid]
    context = discussion_context([(t["name"], t["answer"]) for t in source_turns])
    return {
        "solo": solo,
        "context": context,
        "prompt": discussion_prompt(question, context, solo),
        "retrieval_query": retrieval_query(question, [t["answer"] for t in source_turns]),
        "lynch_question": lynch_question(question, context, solo),
    }


# --------------------------------------------------------------------------
# backend responder (the tests inject a fake with the same three methods)
# --------------------------------------------------------------------------

def _sources_from_docs(pid, question, docs):
    """Same source shape persona_backend.ask() returns."""
    return [
        {
            "content": persona_backend.excerpt(d, question),
            "source": d["label"],
            "page": None,
            "source_url": d["source_url"],
            "chunk_id": d["chunk_id"],
            "persona": pid,
            "source_author": d.get("source_author"),
            "attribution": d.get("attribution"),
        }
        for d in docs
    ]


class BackendResponder:
    """Round answers through the existing single-persona routing."""

    def __init__(self):
        self._availability = None

    def is_available(self, pid):
        if self._availability is None:
            self._availability = {
                row["id"]: bool(row["available"]) for row in persona_backend.catalog()["personas"]
            }
        return self._availability.get(pid, False)

    def round1(self, pid, question):
        return chat_backend.ask(question, [], persona=pid)

    def round2(self, pid, question, request):
        if pid == LYNCH_ID:
            return chat_backend.ask(request["lynch_question"], [], persona=LYNCH_ID)
        docs = persona_backend.candidates(pid, request["retrieval_query"])
        if not docs:
            return {"answer": ABSTAINED_ROUND2, "sources": [], "generator": "abstained"}
        answer, gen = persona_backend.generate(pid, request["prompt"], docs)
        sources = [] if gen == "abstained" else _sources_from_docs(pid, request["prompt"], docs)
        return {"answer": answer, "sources": sources, "generator": gen}


# --------------------------------------------------------------------------
# orchestration
# --------------------------------------------------------------------------

def _turn(pid, round_no, result):
    return {
        "persona": pid,
        "name": NAMES[pid],
        "round": round_no,
        "answer": result.get("answer", ""),
        "sources": result.get("sources", []),
        "generator": result.get("generator"),
    }


def run_panel(personas, question, responder=None):
    """Run the fixed two-round panel. Returns
    {"question", "turns", "unavailable"} with every round-1 turn (in
    request order) before every round-2 turn (same order)."""
    if not isinstance(question, str) or not question.strip() or len(question) > 4000:
        raise ValueError("A question of 1–4,000 characters is required.")
    if not isinstance(personas, (list, tuple)):
        raise ValueError("personas must be a list of investor ids.")
    ids = []
    for raw in personas:
        if not isinstance(raw, str):
            raise ValueError("personas must be a list of investor ids.")
        pid = raw.strip().lower()
        if pid and pid not in ids:
            ids.append(pid)
    if not ids:
        raise ValueError("Select at least one investor.")

    responder = responder or BackendResponder()
    unavailable, panelists = [], []
    for pid in ids:
        if pid not in NAMES or not responder.is_available(pid):
            unavailable.append(pid)
        else:
            panelists.append(pid)

    turns, alive = [], []
    for pid in panelists:
        try:
            result = responder.round1(pid, question)
        except Exception:
            log.warning("Panel round 1 failed for %s; treating as unavailable", pid, exc_info=True)
            unavailable.append(pid)
            continue
        turns.append(_turn(pid, 1, result))
        alive.append(pid)

    round1_turns = list(turns)
    for pid in alive:
        request = round2_request(pid, question, round1_turns)
        try:
            result = responder.round2(pid, question, request)
        except Exception:
            log.warning("Panel round 2 failed for %s; keeping its round-1 turn only", pid, exc_info=True)
            continue
        turns.append(_turn(pid, 2, result))

    return {"question": question, "turns": turns, "unavailable": unavailable}
