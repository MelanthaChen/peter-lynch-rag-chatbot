import { useEffect, useState } from "react";
import { fetchPersonas } from "../services/api";
import { readRoster } from "../utils/personaChat";
import { PERSONA_NAMES } from "../utils/experts";

const placeholders = Object.entries(PERSONA_NAMES).map(([id, name]) => ({ id, name, available: false }));

export default function useExperts() {
  const [roster, setRoster] = useState(placeholders);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    fetchPersonas(controller.signal).then(readRoster).then((rows) => {
      if (controller.signal.aborted) return;
      setRoster(rows);
      setStatus("ready");
    }).catch(() => {
      if (!controller.signal.aborted) setStatus("error");
    });
    return () => controller.abort();
  }, [attempt]);
  return { roster, status, retry: () => setAttempt((n) => n + 1) };
}
