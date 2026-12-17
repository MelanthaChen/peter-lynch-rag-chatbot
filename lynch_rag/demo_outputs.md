# Demo outputs — verified live runs, 2026-12-06

Corpus: 1,052 Q&A pairs (Psychology 1,000 + Financial Ratios 52), 0 dropped at ingest.
Retrieval: FAISS (MiniLM-L6-v2) + BM25 hybrid, RRF merge, optional cross-encoder rerank.
Generator in these runs: local FLAN-T5-base.

## Retrieval evaluation (Recall@5)

| Method | Self-retrieval (n=100) | Unseen questions, label match (n=10) |
|---|---|---|
| FAISS only | 0.990 | 1.000 |
| BM25 only | 1.000 | 1.000 |
| Hybrid (RRF) | 1.000 | 1.000 |
| Hybrid + rerank | 1.000 | 1.000 |

## Sample Q&A (verbatim)

**Q: What is the PEG ratio and why did Lynch use it?**
> The PEG ratio divides a stock's price-to-earnings ratio by its earnings growth rate, so it prices growth instead of just earnings. Lynch loved it because a fast-growing company can still be a bad buy if the price has already run ahead of its earnings.
> — Sources: [Financial Ratios] "What is the PEG ratio, and why did Peter Lynch rely on it so much?" + 4 more

**Q: How did Lynch react during the 1987 crash?**
> The Dow fell 22.6 percent in a single day, still one of the worst days in market history. Lynch entered 1987 having already managed through repeated declines and recessions, and having researched the companies Magellan owned. That preparation meant the crash presented familiar questions about businesses he knew, not mysteries he had to solve under fire. Lynch lived through repeated crash predictions, including the confident depression forecasts after 1987 that proved wrong.
> — Sources: [Psychology]

**Q: What is the most important organ in investing?**
> The stomach. (FLAN-T5-base adds some context fragments after the core answer — known weakness of the small local model; a Groq key or extractive mode removes it.)
> — Sources: [Psychology]

**Q: What is the best way to bake sourdough bread?** (out of scope on purpose)
> I don't have enough grounded information in our Peter Lynch material to answer that reliably. …
> — The confidence gate (best dense score 0.124 < 0.22 threshold) refuses instead of hallucinating.

## Paraphrase robustness test (2026-12-08)

Same pipeline, but the stored questions were reworded before asking (closer to how people actually ask):

- Recall@5 = **0.917** (11 of 12 reworded questions found their source pair in the top 5)
- Top-1 = **0.833** (10 of 12 ranked first), mean rank of hits 1.18
- The one miss ("which body part matters most") was crowded out by near-duplicate "stomach" questions — the answer direction was still correct.

## Upgrade paths (one step each)

- Free Groq API key: `export GROQ_API_KEY=...` → generator switches to Llama 3.3-70B (code path ready).
- `GENERATOR_MODE = "extractive"` in config.py → answers are the retrieved source text verbatim, no model prose.
