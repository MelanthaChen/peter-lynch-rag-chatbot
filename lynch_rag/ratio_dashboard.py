"""Ratio dashboard tab — Part II of the Team Lynch UI.

Implements component (2) from Prof. Zhao's notebook (PeterLynch_Assignment.ipynb):
"a dashboard to display the key financial ratios of all selected stocks, see
DataFrame fin_data_df", with the Dow Jones portfolio as the default selection
and users free to add/remove stocks.

Data comes from the notebook's own method: ``yahooquery.Ticker(symbols)
.financial_data``. One gap in that module: it carries no PEG ratio (or
forward P/E), and PEG is Lynch's signature number — so those fields are
merged in from the same Ticker's ``key_stats`` (defaultKeyStatistics).
Fetched data is cached to ``data/fin_data_live.csv`` so the dashboard still
opens when Yahoo is unreachable; the cache is refreshed by the "Refresh
live data" button.

Interpretations come from Mel's 52 Financial Ratios Q&A pairs
(``data/Ratio_Interpretation_QA_DRAFT.csv``) — the same pairs indexed by the
RAG pipeline — so the dashboard and the chatbot explain ratios the same way.
"""

import csv
import os

import pandas as pd
import streamlit as st

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
CACHE_PATH = os.path.join(DATA_DIR, "fin_data_live.csv")
RATIO_QA_PATH = os.path.join(DATA_DIR, "Ratio_Interpretation_QA_DRAFT.csv")

# Dow Jones Industrial Average, 30 components — verified 2026-12-08 against
# the current published list (last change Nov 2024: NVDA and SHW replaced
# INTC and DOW; NKE still a component). Ticker first, company second.
DOW_30 = [
    ("MMM", "3M"),
    ("AXP", "American Express"),
    ("AMGN", "Amgen"),
    ("AMZN", "Amazon"),
    ("AAPL", "Apple"),
    ("BA", "Boeing"),
    ("CAT", "Caterpillar"),
    ("CVX", "Chevron"),
    ("CSCO", "Cisco"),
    ("KO", "Coca-Cola"),
    ("DIS", "Disney"),
    ("GS", "Goldman Sachs"),
    ("HD", "Home Depot"),
    ("HON", "Honeywell"),
    ("IBM", "IBM"),
    ("JNJ", "Johnson & Johnson"),
    ("JPM", "JPMorgan Chase"),
    ("MCD", "McDonald's"),
    ("MRK", "Merck"),
    ("MSFT", "Microsoft"),
    ("NKE", "Nike"),
    ("NVDA", "Nvidia"),
    ("PG", "Procter & Gamble"),
    ("CRM", "Salesforce"),
    ("SHW", "Sherwin-Williams"),
    ("TRV", "Travelers"),
    ("UNH", "UnitedHealth"),
    ("VZ", "Verizon"),
    ("V", "Visa"),
    ("WMT", "Walmart"),
]
DOW_TICKERS = [t for t, _ in DOW_30]
COMPANY = dict(DOW_30)

# Columns shown, in Lynch's reading order: story -> growth -> balance sheet
# -> price. (field name, friendly label). Only fields actually present in the
# fetched data are displayed.
KEY_RATIOS = [
    ("currentPrice", "Price ($)"),
    ("trailingPE", "Trailing P/E"),
    ("forwardPE", "Forward P/E"),
    ("pegRatio", "PEG"),
    ("earningsGrowth", "Earnings growth"),
    ("revenueGrowth", "Revenue growth"),
    ("profitMargins", "Profit margin"),
    ("grossMargins", "Gross margin"),
    ("operatingMargins", "Operating margin"),
    ("returnOnEquity", "Return on equity"),
    ("returnOnAssets", "Return on assets"),
    ("debtToEquity", "Debt / equity"),
    ("equityToDebt", "Equity / debt"),
    ("totalCash", "Total cash ($)"),
    ("totalDebt", "Total debt ($)"),
    ("freeCashflow", "Free cash flow ($)"),
    ("operatingCashflow", "Operating cash flow ($)"),
    ("priceToBook", "Price / book"),
    ("priceToSalesTrailing12Months", "Price / sales"),
    ("dividendYield", "Dividend yield"),
    ("beta", "Beta"),
    ("targetMeanPrice", "Analyst target (mean)"),
]


def fetch_fin_data(symbols):
    """Fetch financial_data the notebook's way; return stocks-as-rows DataFrame.

    Mirrors PeterLynch_Assignment.ipynb cell 5, including the debtToEquity
    inversion (the notebook flips it to equity-to-debt for clustering).
    Raises on network / Yahoo failure so the caller can fall back to cache.
    """
    from yahooquery import Ticker

    ticker = Ticker(symbols)
    raw = ticker.financial_data
    df = pd.DataFrame.from_dict(raw, orient="index").T  # rows = ratio names
    df = df.T  # rows = tickers
    df.index.name = "Ticker"
    if "debtToEquity" in df.columns:
        # Notebook: flip to equity-to-debt; keep the original too for display.
        df["equityToDebt"] = 1 / df["debtToEquity"]
    try:
        # financial_data has no pegRatio / forwardPE / priceToBook; pull them
        # from key_stats (defaultKeyStatistics) for the same tickers. A
        # failure here must never break the main fetch.
        stats = pd.DataFrame.from_dict(ticker.key_stats, orient="index")
        df = merge_key_stats(df, stats)
    except Exception:  # noqa: BLE001
        pass
    return df


def _raw_value(v):
    """yahooquery sometimes wraps values as {'raw': x, 'fmt': '...'}."""
    if isinstance(v, dict) and "raw" in v:
        return v["raw"]
    return v


def merge_key_stats(df, stats_df):
    """Merge pegRatio / forwardPE / priceToBook from key_stats into fin_data.

    Only fills fields the fin_data frame does not already carry; values are
    unwrapped ({'raw': ...}) and coerced to numeric.
    """
    for col in ("pegRatio", "forwardPE", "priceToBook"):
        if col not in df.columns and col in stats_df.columns:
            df[col] = pd.to_numeric(
                stats_df[col].apply(_raw_value), errors="coerce"
            ).reindex(df.index)
    return df


def load_cached():
    """Return the cached fin_data frame, or None if there is no cache yet."""
    if not os.path.exists(CACHE_PATH):
        return None
    df = pd.read_csv(CACHE_PATH, index_col=0)
    df.index.name = "Ticker"
    return df


def save_cache(df):
    df.to_csv(CACHE_PATH)


def lynch_flags(row):
    """One-line Lynch read on a stock, from Mel's ratio Q&A rules.

    PEG <= 1.0: growth at a reasonable price. PEG > 2.0: expensive, Lynch
    would usually pass. Debt/equity >= 2.5: balance-sheet worry even when
    growth and PEG look good (Q&A #52). Returns a short string, "" if the
    fields needed are missing.
    """
    flags = []
    peg = row.get("pegRatio")
    if peg is not None and pd.notna(peg):
        if peg <= 1.0:
            flags.append("PEG ≤ 1.0 — growth at a reasonable price")
        elif peg > 2.0:
            flags.append("PEG > 2.0 — Lynch would usually pass")
    debt = row.get("debtToEquity")
    if debt is not None and pd.notna(debt) and debt >= 2.5:
        flags.append("Debt/equity ≥ 2.5 — balance sheet needs a closer look")
    return "; ".join(flags)


def build_display_table(df):
    """Stocks-as-rows table with friendly columns + the Lynch flag column."""
    cols = [c for c, _ in KEY_RATIOS if c in df.columns]
    labels = {c: label for c, label in KEY_RATIOS if c in cols}
    table = df[cols].copy()
    table.insert(0, "Company", [COMPANY.get(t, t) for t in table.index])
    table["Lynch read"] = [lynch_flags(df.loc[t]) for t in table.index]
    table = table.rename(columns=labels)
    return table


def build_peg_chart(df):
    """PEG bar chart with Lynch's 1.0 / 2.0 reference lines.

    Returns (chart, excluded_tickers). Only positive PEG values are plotted:
    with negative earnings growth the PEG stops meaning anything, so those
    stocks (and any with no PEG reported) are listed as excluded instead of
    drawn as if they were cheap. Bars are coloured by Lynch's zones.
    """
    import altair as alt

    if "pegRatio" not in df.columns:
        return None, list(df.index)
    peg = pd.to_numeric(df["pegRatio"], errors="coerce")
    excluded = [t for t in df.index if pd.isna(peg.get(t)) or peg.get(t) <= 0]
    plot = peg[(peg.notna()) & (peg > 0)].sort_values(ascending=False)
    if plot.empty:
        return None, excluded
    chart_df = plot.rename("PEG").reset_index()
    chart_df["Zone"] = chart_df["PEG"].apply(
        lambda p: "PEG ≤ 1.0 — reasonable price"
        if p <= 1.0
        else ("PEG > 2.0 — expensive" if p > 2.0 else "PEG 1.0–2.0 — in between")
    )
    bars = alt.Chart(chart_df).mark_bar().encode(
        x=alt.X("Ticker:N", sort="-y", title=None),
        y=alt.Y("PEG:Q", title="PEG ratio"),
        color=alt.Color(
            "Zone:N",
            scale=alt.Scale(
                domain=[
                    "PEG ≤ 1.0 — reasonable price",
                    "PEG 1.0–2.0 — in between",
                    "PEG > 2.0 — expensive",
                ],
                range=["#2ca02c", "#8c8c8c", "#d62728"],
            ),
            legend=alt.Legend(title="Lynch read"),
        ),
        tooltip=["Ticker", "PEG"],
    )

    def rule(value, label):
        line = (
            alt.Chart(pd.DataFrame({"v": [value]}))
            .mark_rule(color="#aaaaaa", strokeDash=[4, 4])
            .encode(y="v:Q")
        )
        text = (
            alt.Chart(pd.DataFrame({"v": [value], "label": [label]}))
            .mark_text(align="left", dx=4, dy=-5, color="#aaaaaa")
            .encode(y="v:Q", text="label:N")
        )
        return line + text

    chart = (
        bars + rule(1.0, "1.0 — fairly priced") + rule(2.0, "2.0 — expensive, usually pass")
    ).properties(height=320)
    return chart, excluded


def load_ratio_qa():
    """The 52 Financial Ratios Q&A pairs as (question, answer) tuples."""
    if not os.path.exists(RATIO_QA_PATH):
        return []
    with open(RATIO_QA_PATH, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    return [(r["Questions"], r["Answers"]) for r in rows]


def render_dashboard():
    st.header("📊 Financial Ratios Dashboard")
    st.caption(
        "Part II of the team UI — key financial ratios for the selected stocks "
        "(the notebook's `fin_data_df`). Default selection is the Dow 30; "
        "add or remove tickers below. Ratios are explained in Lynch's own "
        "words from our Q&A data."
    )

    if "dash_symbols" not in st.session_state:
        st.session_state.dash_symbols = list(DOW_TICKERS)

    col_sel, col_add = st.columns([3, 1])
    with col_sel:
        selected = st.multiselect(
            "Stocks in the dashboard",
            options=sorted(set(st.session_state.dash_symbols) | set(DOW_TICKERS)),
            default=st.session_state.dash_symbols,
            format_func=lambda t: f"{t} — {COMPANY.get(t, '')}".strip(" —"),
            key="dash_multiselect",
        )
    with col_add:
        new_ticker = st.text_input("Add a ticker", placeholder="e.g. GOOGL").strip().upper()
        if st.button("Add") and new_ticker:
            if new_ticker not in st.session_state.dash_symbols:
                st.session_state.dash_symbols.append(new_ticker)
            selected = selected + [new_ticker] if new_ticker not in selected else selected
            st.rerun()
    st.session_state.dash_symbols = list(selected)

    refresh = st.button("🔄 Refresh live data")
    df = None
    source_note = ""
    if refresh:
        try:
            with st.spinner("Fetching fresh ratios from Yahoo Finance…"):
                df = fetch_fin_data(selected)
            save_cache(df)
            source_note = "Live data, just fetched from Yahoo Finance."
        except Exception as e:  # noqa: BLE001 — fall back to cache, tell the user
            st.warning(f"Live fetch failed ({e}). Showing the last cached data.")
            df = load_cached()
            source_note = "Cached data (live fetch failed)."
    else:
        df = load_cached()
        if df is None:
            try:
                with st.spinner("Fetching ratios from Yahoo Finance…"):
                    df = fetch_fin_data(selected)
                save_cache(df)
                source_note = "Live data, just fetched from Yahoo Finance."
            except Exception as e:  # noqa: BLE001
                st.error(
                    "Could not reach Yahoo Finance from here, and there is no "
                    f"cached data yet ({e}). Check the network and press "
                    "“Refresh live data” — on a normal home network this fetch "
                    "works; the notebook uses the same call."
                )
                df = None

    if df is not None:
        df = df.reindex([t for t in selected if t in df.index])
        missing = [t for t in selected if t not in df.index]
        if missing:
            st.info(f"No data returned for: {', '.join(missing)} — check the ticker.")
        if not df.empty:
            st.dataframe(build_display_table(df), use_container_width=True)
            st.caption(source_note + " Ratios are as reported by Yahoo Finance; "
                         "Lynch's rules (PEG ≤ 1.0 cheap, > 2.0 expensive) are "
                         "a starting point for homework, never a buy signal.")
            peg_chart, peg_excluded = build_peg_chart(df)
            if peg_chart is not None:
                st.subheader("PEG at a glance — Lynch's favorite ratio")
                st.altair_chart(peg_chart, use_container_width=True)
                if peg_excluded:
                    st.caption(
                        "Not charted (no PEG reported, or negative PEG — with "
                        "negative earnings growth the PEG stops meaning "
                        f"anything): {', '.join(peg_excluded)}."
                    )
            st.download_button(
                "⬇ Download this table as CSV",
                data=build_display_table(df).to_csv().encode("utf-8"),
                file_name="fin_data_dashboard.csv",
                mime="text/csv",
            )

    st.subheader("What do these ratios mean?")
    qa = load_ratio_qa()
    if qa:
        q = st.selectbox(
            "Ask in Lynch's words — pick a question",
            options=[q for q, _ in qa],
            index=0,
            key="ratio_qa_select",
        )
        answer = dict(qa)[q]
        st.write(answer)
    else:
        st.info("Ratio Q&A file not found — expected at data/Ratio_Interpretation_QA_DRAFT.csv.")
