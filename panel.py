"""Two-round group chat over each investor's own retrieval pipeline.

Opening answers are independent. Each reply sees the other speakers' opening
answers as discussion context, never as evidence or as a source of citations.
"""

import logging
import re
from collections import Counter
from functools import cached_property

import chat_backend
import persona_backend

log = logging.getLogger(__name__)

LYNCH_ID = "lynch"
NAMES = {LYNCH_ID: "Peter Lynch", **{pid: row[0] for pid, row in persona_backend.P.items()}}
MIN_PARTICIPANTS = 2
PER_SPEAKER_CHARS = 420
CONTEXT_CHARS = 1600
MAX_ADDED_TERMS = 3
ABSTENTIONS = {"abstained", "grounded-fallback"}
DOWNTURN = re.compile(
    r"\b(?:falling (?:stock )?markets?|(?:stock )?market "
    r"(?:declines?|downturns?|crash(?:es)?|sell[- ]?offs?)|bear markets?)\b",
    re.IGNORECASE,
)
DOWNTURN_QUERY = "How should investors respond to stock market declines and volatility?"
CHINESE_SURNAMES = {
    "Lynch": ("林奇",),
    "Buffett": ("巴菲特",),
    "Munger": ("芒格",),
    "Graham": ("格雷厄姆", "葛拉漢"),
    "Soros": ("索罗斯", "索羅斯"),
    "Wyckoff": ("威科夫", "威考夫"),
    "Livermore": ("利弗莫尔", "李佛摩爾"),
}


def truncate(text, cap):
    """Prefer a sentence boundary and keep the ellipsis within the budget."""
    text = " ".join(str(text).split())
    if len(text) <= cap:
        return text
    cut = text[:cap - 2]
    idx = max(cut.rfind(mark) for mark in (". ", "! ", "? ", "。", "？", "！"))
    if idx >= cap // 2:
        cut = cut[:idx + 1]
    return cut.rstrip() + " …"


def discussion_context(pairs, per_speaker=PER_SPEAKER_CHARS, total=CONTEXT_CHARS):
    """Reserve space for every speaker, including the last in a full group."""
    if not pairs:
        return ""
    overhead = sum(len(name) + 3 for name, _ in pairs)
    budget = min(per_speaker, (total + 1 - overhead) // len(pairs))
    if budget < 3:
        return ""
    return "\n".join(f"{name}: {truncate(answer, budget)}" for name, answer in pairs)


def _name_tokens():
    return {t for name in NAMES.values() for t in persona_backend.tokens(name)}


def key_terms(texts, exclude, limit=MAX_ADDED_TERMS):
    counts = Counter(
        t for text in texts for t in persona_backend.tokens(text)
        if len(t) >= 3 and t not in persona_backend.EXCERPT_STOP and t not in exclude
    )
    return [t for t, _ in counts.most_common(limit)]


def retrieval_query(question, others_answers):
    """Add a few peer terms without stuffing the lexical relevance gate."""
    exclude = set(persona_backend.tokens(question)) | _name_tokens()
    exclude.update(("closest", "passage", "source"))
    terms = key_terms(others_answers, exclude)
    return f"{question} {' '.join(terms)}".strip() if terms else question


def opening_prompt(question):
    framing = (
        "Group discussion opening. Give your own approach to the moderator's topic. "
        "Save comparison and disagreement for the replies to other experts. "
        "Avoid assumptions about the moderator's habits or holdings. "
        "Use two concise sentences. If evidence covers only part of a compound "
        "question, answer that part and make the limit clear.\n"
    )
    return framing + truncate(question, 4000 - len(framing))


def round2_request(pid, question, round1_turns):
    # Citation numbers are local to the originating speaker. Their [1] must
    # never be copied into another speaker's prompt as a reference.
    peers = [(t["name"], re.sub(r"\[\d+\]", "", t["answer"]).strip())
             for t in round1_turns
             if t["persona"] != pid and t["generator"] not in ABSTENTIONS]
    context = discussion_context(peers)
    prompt = (
        "Group discussion reply. Start by naming another expert listed below and "
        "using a key phrase from one concrete point they made. Explain how your own "
        "sources support, qualify or challenge that point. Give a reason in one short "
        "paragraph. Address the named expert and leave the moderator's own views "
        "unspecified. Combine the peer point and your reason in the same sentence. "
        "Use peer comments as context and cite your own evidence. Never ask the "
        "reader to compare passages or invent a disagreement.\n"
        f"Moderator's topic: {truncate(question, 600)}\n"
        "Other experts' views:\n"
        f"{context}"
    )
    return {"context": context, "prompt": prompt, "peers": peers}


def source_text(source):
    # Lynch and the Q&A backend return Q&A pairs. Quote only the answer.
    return source["content"].split("\nA: ", 1)[-1].strip()


def grounded_opening(result):
    """Use a source excerpt if the local model mostly echoed the instructions."""
    generator = result.get("generator") or ""
    sources = result.get("sources") or []
    if not generator.startswith("flan") or not sources:
        return result
    terms = set(key_terms([result["answer"]], _name_tokens(), limit=40))
    words = set(persona_backend.tokens(" ".join(map(source_text, sources))))
    if len(terms & words) >= 2:
        return result
    quote = truncate(source_text(sources[0]), PER_SPEAKER_CHARS)
    return {**result, "generator": "extractive", "answer": f"“{quote}” [1]."}


def discussion_reply(result, request):
    """A quotation by itself cannot respond to someone else's argument."""
    generator = result.get("generator") or ""
    if generator.startswith(("groq", "flan")):
        for name, argument in request["peers"]:
            surname = name.split()[-1]
            answer = result["answer"]
            named = re.search(rf"\b{re.escape(surname)}\b", answer, re.IGNORECASE)
            if not named and not any(alias in answer for alias in CHINESE_SURNAMES.get(surname, ())):
                continue
            # A name by itself isn't an argument. Ask for an anchor from the
            # peer's claim in English. Translations may use a different script.
            if re.search(r"[\u3400-\u9fff]", answer + argument):
                return result
            terms = key_terms([argument], _name_tokens(), limit=40)
            if set(terms).intersection(persona_backend.tokens(answer)):
                return result
    elif generator != "extractive":
        return result
    return {"answer": "No supported response to another investor’s point.",
            "sources": [], "generator": "abstained"}


def search_facets(pid, topic):
    """Map common group topics to the vocabulary of the indexed talks."""
    if pid != "munger":
        return ()
    buying = (re.search(r"\b(?:buy(?:ing)?|purchas(?:e|ing)|entry)\b", topic, re.I)
              and re.search(r"\b(?:stocks?|shares?|equities)\b", topic, re.I)
              or re.search(r"买入?股票|股票.{0,8}买|買入?股票|股票.{0,8}買", topic))
    downturn = DOWNTURN.search(topic) or re.search(r"股市下跌|市场下跌|熊市|股災|股灾", topic)
    risk = re.search(r"\b(?:risk|risks|diversification|sizing)\b|风险|風險", topic, re.I)
    facets = []
    if buying or downturn:
        facets.append(("long term business returns stock price", {"stock", "business", "return"}))
    if buying and not downturn:
        facets.append(("stock price business quality bargain", {"bargain", "value"}))
    if downturn or (buying and risk):
        facets.insert(0, ("investment volatility mispriced bet", {"mispriced", "diversified"}))
    return facets


class BackendResponder:
    """Resolve the topic once and keep prior messages separate from retrieval."""

    def __init__(self, question, history):
        self.question = question
        self.history = chat_backend.bounded_history(history)
        self.remote = persona_backend.remote_enabled()
        self.available = {row["id"] for row in persona_backend.catalog()["personas"] if row["available"]}

    def is_available(self, pid):
        return pid in self.available

    @cached_property
    def search_query(self):
        return chat_backend.search_question(self.question, self.history, group=True, allow_remote=self.remote)

    def facets(self, pid):
        # Peer vocabulary must never change which user topic is being answered.
        return search_facets(pid, f"{self.question} {self.search_query}")

    def with_topic_retry(self, reply, *queries, facets=()):
        # A synonym can match a passage that the original literal wording misses.
        # The full user question stays in the generation prompt on every attempt.
        if DOWNTURN.search(self.search_query) or DOWNTURN.search(self.question):
            queries += (DOWNTURN_QUERY,)
        for index, query in enumerate(dict.fromkeys(queries)):
            result = reply(query, facets if index == 0 else ())
            if result.get("generator") not in ABSTENTIONS:
                return result
        return result

    def round1(self, pid, question):
        # Lynch can use a hosted model separately. Prior group answers may
        # contain private passages, so never forward them through that route
        # without the opt-in used by the other six indexes.
        history = self.history
        if pid == LYNCH_ID and not self.remote:
            history = [m for m in history if m["role"] == "user"]
        prompt = opening_prompt(question)

        def reply(search_query, facets):
            result = chat_backend.ask(prompt, history, persona=pid, search_query=search_query,
                                      search_facets=facets)
            return grounded_opening(result)

        return self.with_topic_retry(reply, self.search_query, facets=self.facets(pid))

    def round2(self, pid, question, request):
        query = retrieval_query(self.search_query, [text for _, text in request["peers"]])

        def reply(search_query, facets):
            result = chat_backend.ask(request["prompt"], self.history, persona=pid,
                                      search_query=search_query, allow_remote=self.remote,
                                      search_facets=facets)
            return discussion_reply(result, request)

        return self.with_topic_retry(reply, query, self.search_query, facets=self.facets(pid))


def _turn(pid, round_no, result):
    return {
        "persona": pid,
        "name": NAMES[pid],
        "round": round_no,
        "answer": result.get("answer", ""),
        "sources": result.get("sources", []),
        "generator": result.get("generator"),
    }


def run_panel(personas, question, responder=None, *, history=None):
    """Return ordered turns and report missing participants without substitution."""
    if not isinstance(question, str) or not question.strip() or len(question) > 4000:
        raise ValueError("A question of 1–4,000 characters is required.")
    if not isinstance(personas, (list, tuple)) or not all(isinstance(pid, str) for pid in personas):
        raise ValueError("personas must be a list of investor ids.")
    ids = list(dict.fromkeys(pid.strip().lower() for pid in personas if pid.strip()))
    if len(ids) < MIN_PARTICIPANTS or len(personas) > len(NAMES):
        raise ValueError(f"Select between {MIN_PARTICIPANTS} and {len(NAMES)} distinct investors.")

    responder = responder or BackendResponder(question, history)
    unavailable, panelists = [], []
    for pid in ids:
        if pid not in NAMES or not responder.is_available(pid):
            unavailable.append(pid)
        else:
            panelists.append(pid)

    turns = []
    response = {"question": question, "turns": turns, "unavailable": unavailable}
    if len(panelists) < MIN_PARTICIPANTS:
        return response

    for pid in panelists:
        try:
            turns.append(_turn(pid, 1, responder.round1(pid, question)))
        except Exception:
            log.warning("Opening answer failed for %s", pid, exc_info=True)
            unavailable.append(pid)

    opening = list(turns)
    if len(opening) < MIN_PARTICIPANTS:
        return response
    def respond(pid, views):
        request = round2_request(pid, question, views)
        if not request["peers"]:
            return
        try:
            turns.append(_turn(pid, 2, responder.round2(pid, question, request)))
        except Exception:
            log.warning("Discussion reply failed for %s", pid, exc_info=True)

    # If only one opening is usable, give the others a chance to engage
    # with it first. The original speaker can then answer a genuine reply.
    supported = [t for t in opening if t["generator"] not in ABSTENTIONS]
    if not supported:
        return response
    deferred = supported[0]["persona"] if len(supported) == 1 else None
    for turn in opening:
        if turn["persona"] != deferred:
            respond(turn["persona"], opening)
    if deferred:
        respond(deferred, [t for t in turns if t["round"] == 2 and t["generator"] != "extractive"])

    return response
