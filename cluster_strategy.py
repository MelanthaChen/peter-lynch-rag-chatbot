"""
cluster_strategy.py - K-means long/short list (the professor's value-quality clustering).
Plays the role of trading_backtest.py in the reference repo.

Two modes:
  mode="professor"  (default; "Default" in the UI) faithful reproduction of the notebook: all numeric
                    financial_data columns, NaN->0, MinMax scaling, KMeans(4, random_state=100) with
                    scikit-learn's default n_init, long = cluster 3, short = cluster 2.
  mode="ratios"     ("Ratio mode" in the UI) clusters scale-free value & quality ratios; LONG/SHORT are chosen
                    by each cluster's average value+quality score, so labels have meaning.

Why two modes? The notebook has three quirks the team should know about and be able to explain:
  1. It clusters raw dollar columns (totalCash, totalRevenue, ebitda...), so clusters mostly
     separate mega-caps from everyone else (its short list was AAPL/AMZN/MSFT/NVDA).
  2. Its plot axes are just the first two columns after dropping fields (not "value"/"quality").
  3. Cluster ids 3 and 2 are arbitrary - K-means numbering changes with data, so "3 = long"
     is only true for that one run.
This is a teaching/screening tool, not investment advice.
"""
import base64
import io
from collections import Counter

import numpy as np
import pandas as pd

import config

VALUE_FEATURES = ["targetUpside", "fcfYield", "earningsYield"]          # higher = cheaper
QUALITY_FEATURES = ["returnOnEquity", "returnOnAssets", "profitMargins", "operatingMargins",
                    "grossMargins", "earningsGrowth", "revenueGrowth", "currentRatio", "equityToDebt"]
PROF_DROP = ['maxAge', 'currentPrice', 'targetHighPrice', 'targetLowPrice', 'targetMeanPrice',
             'targetMedianPrice', 'recommendationMean', 'recommendationKey', 'numberOfAnalystOpinions',
             'financialCurrency']
PROF_COLUMNS = ['totalCash', 'totalCashPerShare', 'ebitda', 'totalDebt', 'quickRatio', 'currentRatio',
                'totalRevenue', 'debtToEquity', 'revenuePerShare', 'returnOnAssets', 'returnOnEquity',
                'grossProfits', 'freeCashflow', 'operatingCashflow', 'earningsGrowth', 'revenueGrowth',
                'grossMargins', 'ebitdaMargins', 'operatingMargins', 'profitMargins']


def _pct_rank(df, cols):
    """Percentile rank (0..1) per feature; missing values get 0.5 (neutral) instead of 0."""
    out = {}
    for c in cols:
        if c in df.columns:
            x = pd.to_numeric(df[c], errors="coerce").replace([np.inf, -np.inf], np.nan)
            if x.notna().sum() >= 2:
                out[c] = x.rank(pct=True).fillna(0.5)
    return pd.DataFrame(out, index=df.index)


def score_table(df):
    v, q = _pct_rank(df, VALUE_FEATURES), _pct_rank(df, QUALITY_FEATURES)
    s = pd.DataFrame(index=df.index)
    s["value_score"] = v.mean(axis=1) if not v.empty else 0.5
    s["quality_score"] = q.mean(axis=1) if not q.empty else 0.5
    s["composite"] = (s["value_score"] + s["quality_score"]) / 2
    return s, pd.concat([v, q], axis=1)


def _kmeans(X, k, seed, n_init=10):
    """n_init=None leaves scikit-learn's default (as the notebook does: 1 start in sklearn >= 1.4)."""
    from sklearn.cluster import KMeans
    kw = {} if n_init is None else {"n_init": n_init}
    return KMeans(n_clusters=k, random_state=seed, **kw).fit_predict(X)


def _pick_roles(cluster_stats, rule):
    """cluster_stats: DataFrame indexed by cluster id with columns value, quality, composite.
    rule="composite": LONG = best average of value and quality; SHORT = worst average.
    rule="balanced":  LONG = the cluster whose WEAKER dimension is best (cheap AND good, i.e. GARP);
                      SHORT = the cluster whose STRONGER dimension is worst (neither cheap nor good).
    Why: with composite, a "cheap but average" cluster and a "great but expensive" cluster have almost the
    same average, so which one is LONG flips with the K-means seed. 'balanced' breaks that tie."""
    if rule == "balanced":
        long_id = (cluster_stats[["value", "quality"]].min(axis=1)).idxmax()
        rest = cluster_stats.drop(index=long_id)
        short_id = (rest[["value", "quality"]].max(axis=1)).idxmin() if len(rest) else None
    else:
        long_id = cluster_stats["composite"].idxmax()
        rest = cluster_stats.drop(index=long_id)
        short_id = rest["composite"].idxmin() if len(rest) else None
    roles = {int(c): "NEUTRAL" for c in cluster_stats.index}
    roles[int(long_id)] = "LONG"
    if short_id is not None and len(cluster_stats) >= 3:     # need a middle group, else LONG/SHORT cover everyone
        roles[int(short_id)] = "SHORT"
    return roles


def _labels_ratios(df, scores, feats, k, seed, rule="composite"):
    labels = _kmeans(feats.to_numpy(), k, seed)
    g = pd.DataFrame({"value": scores["value_score"].values, "quality": scores["quality_score"].values,
                      "composite": scores["composite"].values}).groupby(labels).mean()
    return labels, _pick_roles(g, rule)


def _labels_professor(df, k, seed):
    from sklearn.preprocessing import MinMaxScaler
    d = df.copy()
    if "debtToEquity" in d:
        d["debtToEquity"] = 1 / pd.to_numeric(d["debtToEquity"], errors="coerce")   # as in the notebook
    cols = [c for c in PROF_COLUMNS if c in d.columns]
    X = d[cols].apply(pd.to_numeric, errors="coerce").replace([np.inf, -np.inf], np.nan).fillna(0)
    labels = _kmeans(MinMaxScaler().fit_transform(X.to_numpy()), k, seed, n_init=None)   # notebook sets no n_init
    roles = {c: "NEUTRAL" for c in range(k)}
    if k > 3:
        roles[3], roles[2] = "LONG", "SHORT"
    return labels, roles


def _usable_columns(df):
    """Ratio columns that have data for at least two stocks (same rule score_table uses)."""
    cols = []
    for c in VALUE_FEATURES + QUALITY_FEATURES:
        if c in df.columns and pd.to_numeric(df[c], errors="coerce").replace([np.inf, -np.inf], np.nan).notna().sum() >= 2:
            cols.append(c)
    return cols


def split_by_data_quality(df, max_missing):
    """Missing ratios are NOT neutral: a loss-making company has no ROE or P/E because it is
    loss-making. Stocks missing more than `max_missing` of the ratio inputs are set aside."""
    cols = _usable_columns(df)
    num = df[cols].apply(pd.to_numeric, errors="coerce").replace([np.inf, -np.inf], np.nan)
    miss = num.isna().sum(axis=1)
    keep = miss <= max_missing
    excluded = [{"ticker": t, "missing": [c for c in cols if pd.isna(num.loc[t, c])]} for t in df.index[~keep]]
    return df[keep], excluded


def apply_quality_floor(points, floor):
    """A stock inherits its cluster's role, so a weak business can land in a good cluster. Demote
    any LONG stock whose own quality score is below `floor`. Returns the demoted tickers."""
    demoted = []
    for p in points:
        if p["role"] == "LONG" and p["quality_score"] < floor:
            p["role"] = "NEUTRAL"; p["demoted_from"] = "LONG"; demoted.append(p["ticker"])
    return demoted


def rank_baseline(scores, frac=0.2):
    """Simple comparison list: top / bottom `frac` of stocks by combined value+quality score."""
    m = max(1, round(len(scores) * frac))
    order = scores["composite"].sort_values(ascending=False)
    return {"long": sorted(order.index[:m]), "short": sorted(order.index[-m:])}


def run_clustering(df, n_clusters=config.N_CLUSTERS, random_state=config.RANDOM_STATE, mode="professor",
                   max_missing=1, long_min_quality=0.35, n_runs=50, consensus=0.6, role_rule="composite"):
    """
    mode="ratios" ("Ratio mode")
      * stocks missing more than `max_missing` ratio inputs are excluded (see "excluded");
      * K-means is run `n_runs` times with different seeds. A stock is LONG (SHORT) only if it lands in the
        long (short) group in at least `consensus` of the runs - one K-means run is a coin flip, so the
        list keeps only picks that survive re-clustering. LONG also needs quality score >= `long_min_quality`.
        `role_rule` picks which cluster is LONG/SHORT: "composite" (default) = plain average of value and
        quality; "balanced" = judged on the weaker dimension (EXPERIMENTAL: on simulated data it was no more
        stable than composite, so it is not the default);
      * `baseline` is a plain rank-based top/bottom 20% list, and `agreement` shows where it matches K-means.
    mode="professor" (default, "Default" in the UI): one run exactly as in the notebook (no exclusion,
      no consensus, no floor, scikit-learn's default n_init).
    """
    if len(df) < 4:
        raise ValueError("Select at least 4 stocks to cluster.")
    notes, excluded, extra = [], [], {}
    if mode != "professor":
        df, excluded = split_by_data_quality(df, max_missing)
        if excluded:
            notes.append(f"{len(excluded)} stock(s) excluded for missing more than {max_missing} ratio input(s): "
                         + ", ".join(e["ticker"] for e in excluded) + ".")
        if len(df) < 4:
            raise ValueError(f"Only {len(df)} stock(s) have enough ratio data; need at least 4 "
                             f"(excluded for missing data: {[e['ticker'] for e in excluded]}).")
    k = min(n_clusters, len(df))
    scores, feats = score_table(df)
    freq = {t: (None, None) for t in df.index}

    if mode == "professor":
        labels, roles = _labels_professor(df, k, random_state)
        features_used = [c for c in PROF_COLUMNS if c in df.columns]
        final = {t: roles[int(l)] for t, l in zip(df.index, labels)}
        notes.append("Notebook-faithful mode: cluster ids 3 (long) and 2 (short) are hard-coded and arbitrary; "
                     "missing values are filled with 0 as in the notebook, which distorts banks and loss-makers.")
    else:
        if feats.shape[1] < 2:
            raise ValueError("Not enough ratio data to cluster.")
        runs = max(1, int(n_runs))
        long_ct, short_ct, raw_long_ct = Counter(), Counter(), Counter()
        for i in range(runs):
            lab, rl = _labels_ratios(df, scores, feats, k, random_state + i, role_rule)
            if i == 0:
                labels, roles = lab, rl                       # reference run: cluster ids and summary
            for t, l in zip(df.index, lab):
                role = rl[int(l)]
                if role == "LONG":
                    raw_long_ct[t] += 1
                    if scores.loc[t, "quality_score"] >= long_min_quality:
                        long_ct[t] += 1
                elif role == "SHORT":
                    short_ct[t] += 1
        features_used = list(feats.columns)
        final = {}
        for t in df.index:
            lf, sf = long_ct[t] / runs, short_ct[t] / runs
            freq[t] = (round(lf, 3), round(sf, 3))
            final[t] = "LONG" if lf >= consensus and lf > sf else "SHORT" if sf >= consensus and sf > lf else "NEUTRAL"
        blocked = sorted(t for t in df.index if raw_long_ct[t] / runs >= consensus and long_ct[t] / runs < consensus)
        if blocked:
            notes.append(f"Kept out of LONG by the quality floor ({long_min_quality}): {', '.join(blocked)}.")
        notes.append(f"Roles are consensus over {runs} K-means runs (a stock needs to be in the group in >= "
                     f"{int(consensus * 100)}% of runs). Cluster ids and the cluster summary come from the first run only; "
                     f"the chart is coloured by the consensus roles.")
        remaining = int(df[_usable_columns(df)].isna().any(axis=1).sum())
        if remaining:
            notes.append(f"{remaining} included stock(s) are missing one ratio; it was treated as neutral (median rank).")
        base = rank_baseline(scores)
        km_long, km_short = {t for t, r in final.items() if r == "LONG"}, {t for t, r in final.items() if r == "SHORT"}
        extra = {"n_runs": runs, "consensus": consensus, "role_rule": role_rule, "baseline": base,
                 "agreement": {"long": sorted(km_long & set(base["long"])), "short": sorted(km_short & set(base["short"]))}}

    pts = []
    for tic, lab in zip(df.index, labels):
        pts.append({"ticker": tic, "cluster": int(lab), "role": final[tic],
                    "long_freq": freq[tic][0], "short_freq": freq[tic][1],
                    "value_score": round(float(scores.loc[tic, "value_score"]), 4),
                    "quality_score": round(float(scores.loc[tic, "quality_score"]), 4),
                    "composite": round(float(scores.loc[tic, "composite"]), 4)})
    summary = []
    for c in sorted(set(int(x) for x in labels)):
        m = [p for p in pts if p["cluster"] == c]
        summary.append({"cluster": c, "reference_role": roles[c], "size": len(m),
                        "mean_value": round(float(np.mean([p["value_score"] for p in m])), 4),
                        "mean_quality": round(float(np.mean([p["quality_score"] for p in m])), 4),
                        "members": sorted(p["ticker"] for p in m)})
    return {"mode": mode, "n_clusters": k, "features_used": features_used, "points": pts,
            "clusters": summary, "excluded": excluded,
            "long": sorted(p["ticker"] for p in pts if p["role"] == "LONG"),
            "short": sorted(p["ticker"] for p in pts if p["role"] == "SHORT"),
            "notes": notes, **extra}


def make_figure(result, title="Value-Quality clustering"):
    """Scatter of value vs quality score coloured by role. Returns PNG bytes."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    colors = {"LONG": "#1a9850", "SHORT": "#d73027", "NEUTRAL": "#9e9e9e"}
    fig, ax = plt.subplots(figsize=(8, 6), dpi=110)
    for role in ("NEUTRAL", "SHORT", "LONG"):
        pts = [p for p in result["points"] if p["role"] == role]
        if not pts:
            continue
        ax.scatter([p["value_score"] for p in pts], [p["quality_score"] for p in pts],
                   s=70, c=colors[role], label=f"{role.title()} ({len(pts)})", alpha=0.85, edgecolors="white")
        for p in pts:
            ax.annotate(p["ticker"], (p["value_score"], p["quality_score"]), fontsize=8,
                        xytext=(4, 4), textcoords="offset points")
    ax.set_xlabel("Value score (higher = cheaper)")
    ax.set_ylabel("Quality score (higher = stronger business)")
    ax.set_title(title)
    ax.set_xlim(-0.02, 1.02); ax.set_ylim(-0.02, 1.02)
    ax.grid(alpha=0.25); ax.legend(loc="lower left")
    buf = io.BytesIO(); fig.tight_layout(); fig.savefig(buf, format="png"); plt.close(fig)
    return buf.getvalue()


def figure_base64(result):
    return base64.b64encode(make_figure(result)).decode()