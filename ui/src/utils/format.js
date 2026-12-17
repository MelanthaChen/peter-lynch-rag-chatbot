// Display helpers. Values arrive as plain numbers (or null) from the backend.

const isNum = (v) => typeof v === "number" && Number.isFinite(v);

export const fmtNum = (v, d = 2) => (isNum(v) ? v.toFixed(d) : "—");
export const fmtPct = (v, d = 1) => (isNum(v) ? `${(v * 100).toFixed(d)}%` : "—");
export const fmtPrice = (v) => (isNum(v) ? `$${v.toFixed(2)}` : "—");

export function fmtMoney(v) {
  if (!isNum(v)) return "—";
  const a = Math.abs(v);
  if (a >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return `$${v.toFixed(0)}`;
}

// How each dashboard column is shown. debtToEquity is already in percent (Yahoo's units).
export const COLUMN_FORMAT = {
  currentPrice: fmtPrice,
  marketCap: fmtMoney,
  trailingPE: (v) => fmtNum(v, 1),
  pegCalc: (v) => fmtNum(v, 2),
  pegDivAdj: (v) => fmtNum(v, 2),
  earningsGrowth: fmtPct,
  revenueGrowth: fmtPct,
  returnOnEquity: fmtPct,
  profitMargins: fmtPct,
  operatingMargins: fmtPct,
  debtToEquity: (v) => (isNum(v) ? `${v.toFixed(0)}%` : "—"),
  currentRatio: (v) => fmtNum(v, 2),
  totalCashPerShare: fmtPrice,
  fcfYield: fmtPct,
  targetUpside: fmtPct,
  recommendationMean: (v) => fmtNum(v, 1),
  dividendYield: (v) => fmtPct(v, 2),
};

export const formatValue = (col, v) => (COLUMN_FORMAT[col] || fmtNum)(v);

export const SIGNAL_STYLE = {
  attractive: "text-emerald-600 dark:text-emerald-400",
  fair: "text-amber-600 dark:text-amber-400",
  unattractive: "text-rose-600 dark:text-rose-400",
};

export const ROLE_COLOR = { LONG: "#10b981", SHORT: "#f43f5e", NEUTRAL: "#94a3b8" };
