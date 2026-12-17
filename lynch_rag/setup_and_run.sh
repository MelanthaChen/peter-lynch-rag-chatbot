#!/bin/bash
# Team Lynch RAG pipeline — one-shot setup + launch (macOS)
# Run from Terminal:  bash setup_and_run.sh
set -e
cd "$(dirname "$0")"

PY=$(command -v python3.12 || command -v python3.11 || command -v python3)
echo "Using Python: $PY ($($PY --version))"

if [ ! -d venv ]; then
  "$PY" -m venv venv
fi
source venv/bin/activate

pip install -U pip
pip install torch --index-url https://download.pytorch.org/whl/cpu || pip install torch
pip install -r requirements.txt

# Index is bundled; rebuild only if it's missing.
if [ ! -f index/faiss.index ]; then
  python ingest.py
fi

echo ""
echo "Starting the chat UI — your browser should open at http://localhost:8501"
echo "Press Ctrl+C in this Terminal window to stop it."
streamlit run app.py
