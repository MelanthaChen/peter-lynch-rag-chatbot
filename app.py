import pandas as pd
import streamlit as st
from rag_chain import ask

st.title("Peter Lynch Chatbot")
tab_chat, tab_cluster = st.tabs(["💬 Ask Lynch", "🎯 Long / Short"])

# ---------------------------------------------------------------- chat (unchanged)
with tab_chat:
    if "history" not in st.session_state:
        st.session_state.history = []

    for m in st.session_state.history:
        st.chat_message(m["role"]).write(m["content"])

    if q := st.chat_input("Ask about Peter Lynch..."):
        st.chat_message("user").write(q)
        result = ask(q, st.session_state.history)
        st.chat_message("assistant").write(result["answer"])
        with st.expander("Sources"):
            for s in result["sources"]:
                st.caption(s["content"][:300])
        st.session_state.history += [{"role": "user", "content": q},
                                     {"role": "assistant", "content": result["answer"]}]

# ---------------------------------------------------------------- K-means long / short
with tab_cluster:
    import stock_analysis as sa
    import cluster_strategy as cs

    st.caption("K-means value/quality clustering on live Yahoo data. Pick at least 4 stocks (the full Dow works best).")
    universe = sa.get_default_tickers()
    picked = st.multiselect("Stocks", universe, default=universe)
    extra = st.text_input("Add other tickers (comma separated)", "")
    tickers = sa.clean_tickers(picked + extra.split(","))

    c1, c2, c3 = st.columns(3)
    mode = c1.selectbox("Method", ["professor", "ratios"],
                        format_func=lambda m: "Default" if m == "professor" else "Ratio mode")
    k = c2.slider("Clusters", 2, 6, 4)
    floor = c3.slider("LONG quality floor", 0.0, 1.0, 0.35, 0.05, disabled=(mode == "professor"))

    if len(tickers) < 4:
        st.info("Select at least 4 stocks.")
    if st.button("Run clustering", type="primary", disabled=len(tickers) < 4):
        with st.spinner("Fetching data and clustering…"):
            try:
                df = sa.fetch_financial_df(tickers)
                res = cs.run_clustering(df, n_clusters=k, mode=mode, long_min_quality=floor)
                res["figure_png"] = cs.make_figure(res)
                res["missing"] = [t for t in tickers if t not in df.index]
                st.session_state.clusters = res
            except Exception as e:
                st.error(f"Clustering failed: {e}")

    res = st.session_state.get("clusters")
    if res:
        a, b = st.columns(2)
        a.success("**LONG**: " + (", ".join(res.get("long", [])) or "none"))
        b.error("**SHORT**: " + (", ".join(res.get("short", [])) or "none"))
        st.image(res["figure_png"])
        if res.get("missing"):
            st.warning("No Yahoo data for: " + ", ".join(res["missing"]))
        if res.get("excluded"):
            st.warning("Excluded for missing data: " + "; ".join(
                f"{e['ticker']} (missing {', '.join(e['missing'])})" for e in res["excluded"]))
        for n in res.get("notes") or []:
            st.caption("• " + n)
        if res.get("points"):
            with st.expander("Scores per stock"):
                st.dataframe(pd.DataFrame(res["points"]), width="stretch", hide_index=True)
