import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { fetchDefaultStocks } from "../services/api";

// The selected stock list shared by the Dashboard and Long/Short pages.
// Default = Dow Jones 30 (from the backend); users can add or remove tickers.

const KEY = "lynch-selected-tickers";
const PortfolioContext = createContext(null);

export function PortfolioProvider({ children }) {
  const [defaults, setDefaults] = useState([]);
  const [source, setSource] = useState("");
  const [tickers, setTickers] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || null;
    } catch {
      return null;
    }
  });
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchDefaultStocks()
      .then(({ tickers: t, source: s }) => {
        setDefaults(t);
        setSource(s);
        setTickers((cur) => cur ?? t);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (tickers) localStorage.setItem(KEY, JSON.stringify(tickers));
  }, [tickers]);

  const add = useCallback((raw) => {
    const list = String(raw)
      .split(/[\s,]+/)
      .map((t) => t.replace(/[^A-Za-z0-9.\-]/g, "").toUpperCase())
      .filter(Boolean);
    setTickers((cur) => [...(cur || []), ...list.filter((t) => !(cur || []).includes(t))]);
  }, []);
  const remove = useCallback((t) => setTickers((cur) => (cur || []).filter((x) => x !== t)), []);
  const reset = useCallback(() => setTickers(defaults), [defaults]);
  const clear = useCallback(() => setTickers([]), []);

  return (
    <PortfolioContext.Provider
      value={{ tickers: tickers || [], defaults, source, error, add, remove, reset, clear }}
    >
      {children}
    </PortfolioContext.Provider>
  );
}

export const usePortfolio = () => useContext(PortfolioContext);
