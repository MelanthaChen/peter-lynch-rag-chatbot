import os

# Base directory (where this file lives)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# --- Paths ---
DATA_DIR = os.path.join(BASE_DIR, "data")
CSV_FILES = [
    os.path.join(DATA_DIR, f) for f in [
        "Peter_Lynch_Dataset_Clean.csv",
    ]
]
VECTORSTORE_DIR = os.path.join(BASE_DIR, "vectorstore")

# --- Chunking ---
CHUNK_SIZE = 1000       # characters per chunk
CHUNK_OVERLAP = 200     # overlap between consecutive chunks

# --- Embedding model ---
EMBEDDING_MODEL = "sentence-transformers/paraphrase-MiniLM-L6-v2"

# --- Generation model ---
CLAUDE_MODEL = "claude-haiku-5-5"   # needs ANTHROPIC_API_KEY in .env
MAX_TOKENS = 1024                    # max length of each answer
# --- Retrieval ---
TOP_K = 5               # number of chunks to retrieve from FAISS

# --- Citations ---
ENABLE_CITATIONS = True   # inline [1], [2] markers in answers; set False to disable

# --- UI ---
APP_TITLE = "Peter Lynch Knowledge Base"

# ---- stocks / clustering (professor's notebook defaults) ----------------------
N_CLUSTERS = 4
RANDOM_STATE = 100
CACHE_TTL_SECONDS = 3600
# Snapshot of the 30 Dow stocks printed in the professor's notebook. Used only if
# yahoo_fin's live scrape fails (it breaks often). Update if the index changes.
FALLBACK_DOW = ['AAPL','AMGN','AMZN','AXP','BA','CAT','CRM','CSCO','CVX','DIS','GS','HD','HON','IBM',
                'JNJ','JPM','KO','MCD','MMM','MRK','MSFT','NKE','NVDA','PG','SHW','TRV','UNH','V','VZ','WMT']
