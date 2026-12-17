"""Streamlit UI for the Team Lynch project — chatbot + ratio dashboard.

    streamlit run app.py

Tabs (Prof. Zhao's notebook, "UI Suggestions"):
  1. Chatbot — Part I: RAG over the team's Lynch Q&A dataset.
  2. Ratio Dashboard — Part II (1): key financial ratios for the selected
     stocks (the notebook's fin_data_df), Dow 30 by default.
  3. Long / Short — Part II (2): K-Means long-short list (Manasi's part;
     placeholder until her clustering output lands here).
"""
import json
import os

import streamlit as st

import config
from rag_chain import answer_question
from ratio_dashboard import render_dashboard

st.set_page_config(page_title="Peter Lynch — Team Lynch", page_icon="📈")
st.title("📈 Peter Lynch — Team Lynch")
st.caption("CSYE7380 Team Lynch — chatbot, ratio dashboard and long/short list.")

tab_chat, tab_ratios, tab_ls = st.tabs(
    ["💬 Chatbot", "📊 Ratio Dashboard", "📈 Long / Short"]
)

with tab_chat:
    st.caption("Part I: RAG over the team's Lynch Q&A dataset. "
               "Answers are grounded in the retrieved Q&A pairs only.")

    with st.sidebar:
        st.header("Corpus")
        meta_path = os.path.join(config.INDEX_DIR, "metadata.json")
        if os.path.exists(meta_path):
            meta = json.load(open(meta_path))
            st.metric("Documents indexed", meta["total_docs"])
            for label, n in meta["per_label"].items():
                st.write(f"- **{label}**: {n}")
            st.write(f"Embedding: `{meta['embedding_model']}`")
            st.write(f"Index built: {meta['built_at']}")
        else:
            st.warning("No index found — run `python ingest.py` first.")
        st.write(f"Generator mode: `{config.GENERATOR_MODE}` "
                 "(Groq if GROQ_API_KEY is set, else FLAN-T5, else extractive)")

    if "history" not in st.session_state:
        st.session_state.history = []

    for turn in st.session_state.history:
        with st.chat_message("user"):
            st.write(turn["q"])
        with st.chat_message("assistant"):
            st.write(turn["a"]["answer"])
            with st.expander("Retrieved sources"):
                for s in turn["a"]["sources"]:
                    st.write(f"- [{s['label']}] {s['question']} (score {s['score']})")
            st.caption(f"generator: {turn['a']['generator']}")

    question = st.chat_input("Ask Peter Lynch something…")
    if question:
        with st.chat_message("user"):
            st.write(question)
        with st.spinner("Thinking like Lynch…"):
            result = answer_question(question)
        st.session_state.history.append({"q": question, "a": result})
        with st.chat_message("assistant"):
            st.write(result["answer"])
            with st.expander("Retrieved sources"):
                for s in result["sources"]:
                    st.write(f"- [{s['label']}] {s['question']} (score {s['score']})")
            st.caption(f"generator: {result['generator']}")

with tab_ratios:
    render_dashboard()

with tab_ls:
    st.header("📈 Long / Short List (K-Means)")
    st.caption(
        "Part II (2) of the team UI — the long/short recommendation list from "
        "K-Means clustering on the Dow 30 (notebook cell 6: MinMaxScaler, "
        "KMeans n_clusters=4, random_state=100)."
    )
    st.info(
        "Manasi's part — she has the clustering running on the Dow 30 with "
        "four clusters and a long/short list. Once her output is in, this tab "
        "shows the Value-vs-Quality scatter and the two lists side by side "
        "with this dashboard. The dashboard tab already shares its data: "
        "the clustering runs on the same `fin_data_df` (debtToEquity flipped "
        "to equity-to-debt)."
    )
