// Thin wrappers around the FastAPI backend (server.py). Vite proxies /api to localhost:8000.

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.detail) detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* response was not JSON */
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

const post = (path, body) => request(path, { method: "POST", body: JSON.stringify(body) });

export const health = () => request("/api/health");
export const fetchPersonas = (signal) => request("/api/personas", { signal });
export const sendMessage = (question, history = [], persona = "neutral") =>
  post("/api/chat", { question, history, persona });
export const runPanel = (personas, question, history = []) => post("/api/panel", { personas, question, history });
export const fetchDefaultStocks = () => request("/api/stocks/default");
export const fetchGlossary = () => request("/api/stocks/glossary");
export const fetchDashboard = (tickers, refresh = false) => post("/api/stocks/dashboard", { tickers, refresh });
export const runClustering = (params) => post("/api/stocks/clusters", params);
export const fetchLynchAnalysis = (symbol) => post("/api/stock/lynch-analysis", { symbol });
