"""
stock_analysis.py - the professor's notebook, turned into reusable functions.

  notebook step                          -> function here
  si.tickers_dow()                       -> get_default_tickers()
  Ticker(list).financial_data -> DF      -> fetch_financial_df()  (rows = tickers)
  fin_data_df dashboard                  -> dashboard_records() + RATIO_GLOSSARY
  extra value/quality inputs             -> add_derived_ratios()

NOTE on orientation: the notebook's fin_data_df has ratios as ROWS and tickers as COLUMNS
(it transposes after loading). Here rows = tickers because that is what pandas/sklearn
expect. Use df.T to get the notebook's layout.
"""
import re
import time

import numpy as np
import pandas as pd

import config

_CACHE = {}   # (tuple(tickers)) -> (timestamp, DataFrame)


# ------------------------------------------------------------------ universe
_DEFAULT = None   # cached (tickers, source); the live attempt is made once per process, not on every chat message


def _live_dow():
    import yahoo_fin.stock_info as si
    return si.tickers_dow()


def get_default_tickers_info():
    """(Dow Jones 30 tickers, source). Tries yahoo_fin's live list first, as in the notebook, then falls back to the
    snapshot printed in the professor's notebook (config.FALLBACK_DOW).
    As of Dec 2026 the live list does not work: yahoo_fin reads a 'constituents' table that Wikipedia removed from
    the Dow Jones page, so the snapshot is what the app shows. Update FALLBACK_DOW if the index changes."""
    global _DEFAULT
    if _DEFAULT is None:
        try:
            t = _live_dow()
            if t and len(t) >= 25:
                _DEFAULT = (sorted(t), "live (yahoo_fin)")
        except Exception:
            pass
        if _DEFAULT is None:
            _DEFAULT = (list(config.FALLBACK_DOW), "notebook snapshot (config.FALLBACK_DOW)")
    return list(_DEFAULT[0]), _DEFAULT[1]


def get_default_tickers():
    return get_default_tickers_info()[0]


def clean_tickers(raw):
    out = []
    for t in raw or []:
        t = re.sub(r"[^A-Za-z0-9.\-]", "", str(t)).upper()
        if t and t not in out:
            out.append(t)
    return out


def extract_tickers(text, universe=None):
    """Find tickers in a chat message: '$AAPL' always; bare 'AAPL' only if in the universe
    and longer than one letter (avoids matching 'V' or 'A')."""
    universe = set(universe or get_default_tickers())
    found = []
    for m in re.finditer(r"(\$)?\b([A-Z]{1,5})\b", text or ""):
        sym, dollar = m.group(2), bool(m.group(1))
        if (dollar or (len(sym) > 1 and sym in universe)) and sym not in found:
            found.append(sym)
    return found


# --------------------------------------------------------------------- fetch
def _frame(d):
    """yahooquery returns {symbol: dict | error-string}; keep only the dict rows."""
    rows = {k: v for k, v in (d or {}).items() if isinstance(v, dict)}
    return pd.DataFrame.from_dict(rows, orient="index")


def fetch_financial_df(tickers, refresh=False):
    """financial_data (the notebook's fin_data_df) + a few valuation columns, cached 1h."""
    tickers = clean_tickers(tickers)
    key = tuple(sorted(tickers))
    hit = _CACHE.get(key)
    if hit and not refresh and time.time() - hit[0] < config.CACHE_TTL_SECONDS:
        return hit[1].copy()
    from yahooquery import Ticker           # imported lazily so the rest of the app loads without it
    t = Ticker(tickers)
    df = _frame(t.financial_data)
    if df.empty:
        raise RuntimeError("Yahoo returned no data for: " + ", ".join(tickers))
    for src, cols in ((t.summary_detail, ["marketCap", "trailingPE", "forwardPE", "dividendYield", "payoutRatio"]),
                      (t.key_stats, ["pegRatio", "priceToBook"])):
        extra = _frame(src)
        for c in cols:
            if c in extra.columns:
                df[c] = extra[c]
    df = add_derived_ratios(df)
    _CACHE[key] = (time.time(), df)
    return df.copy()


def add_derived_ratios(df):
    """Scale-free ratios used for value/quality scoring. Missing inputs become NaN, not 0."""
    df = df.copy()
    num = lambda c: pd.to_numeric(df[c], errors="coerce") if c in df else pd.Series(np.nan, index=df.index)
    de = num("debtToEquity")
    df["equityToDebt"] = np.where(de > 0, 100.0 / de, np.nan)            # Yahoo reports D/E in percent
    px, tgt = num("currentPrice"), num("targetMeanPrice")
    df["targetUpside"] = np.where(px > 0, tgt / px - 1, np.nan)
    df["fcfYield"] = np.where(num("marketCap") > 0, num("freeCashflow") / num("marketCap"), np.nan)
    pe = num("trailingPE")
    df["earningsYield"] = np.where(pe > 0, 1.0 / pe, np.nan)
    g = num("earningsGrowth")
    df["pegCalc"] = np.where((pe > 0) & (g > 0), pe / (g * 100), np.nan)  # P/E divided by growth in %
    dy = num("dividendYield").fillna(0)
    dy_pct = np.where(dy <= 0.5, dy * 100, dy)                          # fraction -> percent (Yahoo gives a fraction)
    df["pegDivAdj"] = np.where((pe > 0) & (g > 0), pe / (g * 100 + dy_pct), np.nan)   # P/E / (growth% + yield%)
    df["netCashToMarketCap"] = np.where(num("marketCap") > 0,
                                        (num("totalCash") - num("totalDebt")) / num("marketCap"), np.nan)
    return df.replace([np.inf, -np.inf], np.nan)


def fetch_stock_data(symbol):
    """One stock as a plain dict, for server.py's /api/stock/lynch-analysis scorecard.
    Returns None if Yahoo has no data. Missing values are None (JSON-safe), never NaN.
    peg_ratio: Yahoo's pegRatio, else our pegCalc. debt_to_equity is in percent (Yahoo's units)."""
    tickers = clean_tickers([symbol])
    if not tickers:
        return None
    try:
        df = fetch_financial_df(tickers)
    except Exception:
        return None
    if tickers[0] not in df.index:
        return None
    r = df.loc[tickers[0]]

    def val(*cols):
        for c in cols:
            x = pd.to_numeric(r.get(c), errors="coerce")
            if pd.notna(x) and np.isfinite(x):
                return float(x)
        return None

    return {"symbol": tickers[0],
            "current_price": val("currentPrice"),
            "market_cap": val("marketCap"),
            "peg_ratio": val("pegRatio", "pegCalc"),
            "earnings_growth": val("earningsGrowth"),
            "debt_to_equity": val("debtToEquity"),
            "trailing_pe": val("trailingPE")}


# ----------------------------------------------------------------- dashboard
# label, plain-English meaning, how it connects to Lynch's approach
RATIO_GLOSSARY = {
    "currentPrice": ("Price", "Latest share price.", ""),
    "trailingPE": ("P/E", "Price divided by last 12 months' earnings per share.", "Lynch compares P/E with the earnings growth rate, with its own history, and with its industry; fairly priced when P/E is about equal to growth."),
    "pegCalc": ("PEG (calc)", "P/E divided by earnings growth in percent. NOTE: Yahoo's growth figure is a recent year-over-year number, not the multi-year record Lynch uses, so treat it as a rough screen.", "Lynch: fairly priced when P/E is about equal to growth (PEG ~1). Per the AAII/CSULB Lynch summary, 0.5 or lower is attractive and above 2.0 is unattractive."),
    "pegDivAdj": ("PEG incl. dividend", "P/E divided by (earnings growth % + dividend yield %). The refinement for dividend payers.", "AAII/CSULB Lynch summary: below 0.5 is attractive, above 1.0 is poor."),
    "earningsGrowth": ("Earnings growth", "Year-over-year growth in earnings.", "Lynch's favorite fast growers grow roughly 20-25% a year."),
    "revenueGrowth": ("Revenue growth", "Year-over-year growth in sales.", "Growth in sales supports growth in earnings."),
    "returnOnEquity": ("ROE", "Net income divided by shareholders' equity.", "A quality measure; very high ROE can reflect heavy debt or buybacks."),
    "returnOnAssets": ("ROA", "Net income divided by total assets.", "Profitability independent of financing mix."),
    "profitMargins": ("Net margin", "Net income as a share of revenue.", "Higher and stable margins suggest pricing power."),
    "operatingMargins": ("Operating margin", "Operating profit as a share of revenue.", ""),
    "grossMargins": ("Gross margin", "Revenue minus cost of goods, as a share of revenue.", ""),
    "debtToEquity": ("Debt/Equity (%)", "Total debt divided by shareholders' equity, in percent (Yahoo's units).", "Lynch checks the balance sheet first: companies without heavy debt rarely go bankrupt."),
    "equityToDebt": ("Equity/Debt", "Inverse of debt-to-equity (100 / D/E). Higher means a safer balance sheet.", "Used as a quality input; the notebook inverts D/E for the same reason."),
    "currentRatio": ("Current ratio", "Current assets divided by current liabilities.", "Short-term liquidity; above 1 means near-term bills are covered."),
    "quickRatio": ("Quick ratio", "Liquid assets (excluding inventory) divided by current liabilities.", ""),
    "totalCashPerShare": ("Cash/share", "Cash per share outstanding.", "Lynch looks at cash (net of debt) as a floor under the price."),
    "netCashToMarketCap": ("Net cash / mkt cap", "(Cash - total debt) / market cap: net cash relative to the price of the whole company. Approximates 'net cash per share vs share price' (Yahoo debt includes short-term debt, so it is stricter than Lynch's long-term-debt version).", "AAII/CSULB Lynch summary: net cash per share relative to price should be high."),
    "freeCashflow": ("Free cash flow", "Operating cash flow minus capital spending.", "Cash left for owners after reinvestment."),
    "fcfYield": ("FCF yield", "Free cash flow divided by market cap.", "Value input: higher means more cash generated per dollar of price."),
    "earningsYield": ("Earnings yield", "Inverse of P/E (1 / P/E).", "Value input: higher means cheaper."),
    "targetUpside": ("Analyst upside", "Mean analyst target price divided by current price, minus 1.", "Value input; analyst targets are opinions, not facts."),
    "recommendationMean": ("Analyst rating", "1 = strong buy ... 5 = sell (average of analysts).", "Lynch prefers stocks few analysts follow, so this is context, not a buy signal."),
    "marketCap": ("Market cap", "Share price times shares outstanding.", "Size matters: Lynch says big companies make small moves."),
    "dividendYield": ("Dividend yield", "Annual dividend divided by price.", "Key for slow growers and stalwarts."),
}
DASHBOARD_COLUMNS = ["currentPrice", "marketCap", "trailingPE", "pegCalc", "pegDivAdj", "earningsGrowth", "revenueGrowth",
                     "returnOnEquity", "profitMargins", "operatingMargins", "debtToEquity", "currentRatio",
                     "totalCashPerShare", "fcfYield", "targetUpside", "recommendationMean", "dividendYield"]


def _jsonable(x):
    if isinstance(x, (np.floating, float)):
        return None if (np.isnan(x) or np.isinf(x)) else round(float(x), 4)
    if isinstance(x, np.integer):
        return int(x)
    return x


def peg_signal(value, adjusted=False):
    """Colour hint for the UI using the AAII/CSULB Lynch thresholds."""
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return None
    lo, hi = (0.5, 1.0) if adjusted else (0.5, 2.0)
    return "attractive" if value <= lo else "unattractive" if value > hi else "fair"


def dashboard_records(df, columns=None, full=False):
    """Rows for the UI dashboard table. NaN becomes None so it serializes to JSON null.
    full=True returns EVERY numeric column (the professor's whole fin_data_df plus our derived ratios)."""
    if full and columns is None:
        columns = [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])] + \
                  [c for c in ("recommendationKey",) if c in df.columns]
    cols = [c for c in (columns or [*DASHBOARD_COLUMNS, "pegRatio"]) if c in df.columns]
    out = []
    for tic, row in df[cols].iterrows():
        rec = {"ticker": tic}
        rec.update({c: _jsonable(row[c]) for c in cols})
        if "pegCalc" in cols:
            rec["pegSignal"] = peg_signal(rec["pegCalc"])
        if "pegDivAdj" in cols:
            rec["pegDivAdjSignal"] = peg_signal(rec["pegDivAdj"], adjusted=True)
        out.append(rec)
    return out


def glossary_records():
    return [{"key": k, "label": v[0], "meaning": v[1], "lynch": v[2]} for k, v in RATIO_GLOSSARY.items()]


def estimate_category(r):
    """Rough Lynch category from ONE year of data (Yahoo's latest YoY earnings growth) and market cap.
    Lynch classifies from the multi-year record plus the company's story, so treat this as a starting point."""
    ok = lambda x: x is not None and not pd.isna(x)
    g, cap, pb = r.get("earningsGrowth"), r.get("marketCap"), r.get("priceToBook")
    if ok(pb) and pb < 1:
        return "asset play (candidate)"
    if not ok(g):
        return "unclassified (no earnings growth figure)"
    if g < 0:
        return "unclassified (earnings falling: could be a cyclical or a turnaround)"
    if g >= 0.20:
        return "fast grower"
    if g >= 0.08:
        return "stalwart" if ok(cap) and cap >= 10e9 else "fast grower (moderate)"
    return "slow grower"


def category_keyword(category):
    """Search words for a category ('stalwart', 'fast grower'...) or None if unclassified."""
    for kw in ("asset play", "fast grower", "stalwart", "slow grower"):
        if category.startswith(kw):
            return kw
    return None


def rule_checks(r):
    """Deterministic pass/fail for the numeric Lynch rules, so the LLM explains them instead of computing them
    (it sometimes got the arithmetic or the direction wrong). Thresholds:
      P/E vs growth - team Q&A: 'P/E about equal to the growth rate is fairly priced, around half is very attractive,
                      around twice is a warning sign'; AAII/CSULB screen: PEG <= 0.5 attractive, > 2.0 unattractive.
      PEG incl. dividend - AAII/CSULB screen: <= 0.5 attractive, > 1.0 poor (dividend payers only).
      Debt/equity - team Q&A: 'normal corporate balance sheet roughly 75% equity and 25% debt' (= D/E 33%).
      Fast-grower growth (growth >= 20%) - team Q&A: 'likes 20 to 25 percent a year; wary of those growing faster
                      than 25 percent, since 50 percenters are usually in hot industries'; 'hard to sustain'.
    Returns a list of (rule, status, detail) with status MEETS / BORDERLINE / FAILS / NOT CHECKABLE."""
    ok = lambda x: x is not None and not pd.isna(x)
    pe, g, peg, pega = r.get("trailingPE"), r.get("earningsGrowth"), r.get("pegCalc"), r.get("pegDivAdj")
    de, dy = r.get("debtToEquity"), r.get("dividendYield")
    out = []
    if ok(peg):
        detail = f"PEG {peg:.2f} = P/E {pe:.2f} / {g*100:.1f}% latest YoY earnings growth"
        if g > 0.25:
            detail += " (the growth figure is above the 25% Lynch considers sustainable, so this PEG may flatter the stock - see growth check)"
        if peg <= 0.5:
            out.append(("P/E vs growth (PEG)", "MEETS", f"{detail}; P/E at or below half the growth rate = very attractive"))
        elif peg <= 1.0:
            out.append(("P/E vs growth (PEG)", "MEETS", f"{detail}; P/E at or below the growth rate = fairly priced"))
        elif peg <= 2.0:
            out.append(("P/E vs growth (PEG)", "BORDERLINE", f"{detail}; P/E above the growth rate but below twice it"))
        else:
            out.append(("P/E vs growth (PEG)", "FAILS", f"{detail}; P/E more than twice the growth rate = warning sign "
                                                         "(screen: PEG above 2.0 is unattractive)"))
    else:
        why = "earnings growth is not positive" if ok(g) and g <= 0 else "P/E or growth unavailable"
        out.append(("P/E vs growth (PEG)", "NOT CHECKABLE", why))
    if ok(g) and g >= 0.20:                     # fast-grower range only; slower growers are judged on other rules
        one_year = "one year of growth only; Lynch judges the multi-year record"
        if g <= 0.25:
            out.append(("Fast-grower growth rate", "MEETS", f"{g*100:.1f}% is in Lynch's ideal 20-25% range ({one_year})"))
        elif g <= 0.50:
            out.append(("Fast-grower growth rate", "BORDERLINE", f"{g*100:.1f}% is above 25%: Lynch is wary of growth this fast, "
                                                                  f"as it is hard to sustain ({one_year})"))
        else:
            out.append(("Fast-grower growth rate", "BORDERLINE", f"{g*100:.1f}% is a '50 percenter': Lynch is wary of these - usually in "
                                                                  f"hot industries and hard to sustain ({one_year})"))
    if ok(dy) and dy > 0 and ok(pega):
        st = "MEETS" if pega <= 0.5 else "FAILS" if pega > 1.0 else "BORDERLINE"
        out.append(("PEG incl. dividend", st, f"{pega:.2f} (screen: <= 0.5 attractive, above 1.0 poor)"))
    if ok(de):
        if de <= 100 / 3:
            out.append(("Debt vs equity", "MEETS", f"debt/equity {de:.0f}%: at or below Lynch's normal 25% debt / 75% equity (D/E ~33%)"))
        elif de <= 100:
            out.append(("Debt vs equity", "BORDERLINE", f"debt/equity {de:.0f}%: above Lynch's normal 25/75 mix (D/E ~33%) but less debt than equity"))
        else:
            out.append(("Debt vs equity", "FAILS", f"debt/equity {de:.0f}%: more debt than equity, far above Lynch's normal 25/75 mix (D/E ~33%)"))
    else:
        out.append(("Debt vs equity", "NOT CHECKABLE", "debt/equity unavailable (common for banks)"))
    return out


def stock_context(tickers):
    """(text for the chatbot, {ticker: estimated category}). One Yahoo fetch serves both."""
    df = fetch_financial_df(tickers)
    lines, cats = [], {}
    for tic, r in df.iterrows():
        def f(c, pct=False, nd=2):
            v = r.get(c)
            if v is None or pd.isna(v):
                return "n/a"
            return f"{v*100:.1f}%" if pct else f"{v:.{nd}f}"
        def sig(c, adjusted=False):
            v = r.get(c)
            s = peg_signal(None if v is None or pd.isna(v) else float(v), adjusted)
            return f" ({s})" if s else ""
        cats[tic] = estimate_category(r)
        lines.append(f"{tic}: estimated Lynch category = {cats[tic]} (rough: from one year of earnings growth and market cap); "
                     f"price {f('currentPrice')}, P/E {f('trailingPE')}, PEG(calc) {f('pegCalc')}{sig('pegCalc')}, "
                     f"PEG incl. dividend {f('pegDivAdj')}{sig('pegDivAdj', True)}, latest year-over-year earnings growth {f('earningsGrowth', True)}, "
                     f"revenue growth {f('revenueGrowth', True)}, ROE {f('returnOnEquity', True)}, "
                     f"net margin {f('profitMargins', True)}, debt/equity {f('debtToEquity', nd=0)}%, "
                     f"current ratio {f('currentRatio')}, FCF yield {f('fcfYield', True)}, analyst upside {f('targetUpside', True)}")
        for rule, status, detail in rule_checks(r):
            lines.append(f"  RULE CHECK {tic} | {rule}: {status} - {detail}")
    if lines:
        lines.append("PEG labels use the AAII/CSULB Lynch screen: PEG <= 0.5 attractive, above 2.0 unattractive, in between fair; "
                     "PEG incl. dividend <= 0.5 attractive, above 1.0 unattractive. RULE CHECK statuses are computed in code.")
    return "\n".join(lines), cats


def snapshot_text(tickers):
    """Plain-text ratio summary handed to the chatbot as extra context."""
    return stock_context(tickers)[0]
