"""Central configuration for the Team Lynch RAG pipeline (Part I chatbot)."""
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
INDEX_DIR = os.path.join(BASE_DIR, "index")

# --- Corpus / ingest ---
MIN_ANSWER_CHARS = 20          # rows with shorter answers are dropped
EMBEDDING_MODEL = "sentence-transformers/paraphrase-MiniLM-L6-v2"
EMBED_BATCH_SIZE = 32

# --- Retrieval ---
TOP_K = 5                      # documents handed to the generator
CANDIDATE_K = 20               # per-method candidates before fusion
RRF_K = 60                     # reciprocal-rank-fusion constant
RERANK_ENABLED = True          # cross-encoder rerank if it loads; else skipped
RERANK_MODEL = "cross-encoder/ms-marco-MiniLM-L-6-v2"

# If the best dense (cosine) hit is below this, we answer with the grounded
# fallback instead of generating — keeps the bot from inventing answers.
MIN_DENSE_SCORE = 0.22

# --- Generation ---
# "auto"      -> Groq (if GROQ_API_KEY set) -> local FLAN-T5 -> extractive
# "groq"      -> force Groq (falls back down the chain if unavailable)
# "flan"      -> force local FLAN-T5 (falls back to extractive)
# "extractive"-> always compose from retrieved answers (no model download)
GENERATOR_MODE = "auto"
# The connected Groq account's catalog has no llama-3.3-70b-versatile;
# gpt-oss-120b is the verified default there. Override with the GROQ_MODEL
# environment variable -- no code edit needed.
GROQ_MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b")
FLAN_MODEL = "google/flan-t5-base"
FLAN_MAX_NEW_TOKENS = 220

GROUNDED_FALLBACK = (
    "I don't have enough grounded information in our Peter Lynch material to "
    "answer that reliably. My knowledge here comes from the team's Lynch Q&A "
    "dataset — try asking about Lynch's investing psychology, his stock-picking "
    "rules (like the PEG ratio), or how to read the ratios on the dashboard."
)

PERSONA = (
    "You are a chatbot that answers strictly in the spirit of Peter Lynch's "
    "investing philosophy (One Up on Wall Street / Beating the Street), using "
    "ONLY the retrieved context below. Plain-spoken, practical, story-driven. "
    "If the context does not answer the question, say you don't have enough "
    "grounded information instead of inventing anything. Cite the label of "
    "the source material you used, like [Psychology] or [Financial Ratios]."
)
