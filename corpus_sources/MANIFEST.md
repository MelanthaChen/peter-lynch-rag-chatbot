# Corpus Sources Manifest — Multi-Persona Investor RAG

Sources identified 2026-12-17 for six proposed investor personas. This public repository provides **bibliographic metadata and source links only**. It does not distribute those original texts or their derived indexes. Public accessibility, publication date, and hosting are not a redistribution license. Review each edition and intended use before privately acquiring or indexing a source; review separate permissions for any public demo, hosted processing, or excerpts.

**Historical inventory: 69 source items, ~906,000 words. None of those source files is included.**

| Persona | Files | Words (approx.) |
|---|---|---|
| buffett | 48 | 607,167 |
| munger | 2 | 25,311 |
| graham | 10 | 37,474 |
| soros | 5 | 25,383 |
| wyckoff | 3 | 102,013 |
| livermore | 1 | 109,069 |

---

## buffett — Warren Buffett, Berkshire Hathaway shareholder letters

Complete run, **1977–2024 (all 48 years)**, one file per year: `letter-<year>.txt`.

- Source: Berkshire Hathaway's official letters index, https://www.berkshirehathaway.com/letters/letters.html
  - 1977–1997, 2000–2001: HTML versions on berkshirehathaway.com (e.g. `/letters/1977.html`; 1998–1999 via `/letters/<year>htm.html`; 2000–2001 via `/<year>ar/<year>letter.html`), converted from HTML to text.
  - 2002–2024: official letter PDFs on berkshirehathaway.com (`/letters/<year>ltr.pdf` etc.), converted with pdftotext.
- Basis: letters are published free on the company's own website for public reading.
- Gaps: none — this is every year the site publishes.

## munger — Charlie Munger speeches

| File | Words | Source |
|---|---|---|
| `1995-harvard-psychology-of-human-misjudgment.txt` | 11,873 | "The Psychology of Human Misjudgment," Harvard Law School speech, June 1995. Whitney Tilson transcription, widely circulated; PDF via archive.org (ia601402.us.archive.org, item `umesh-heendeniya-files`), converted with pdftotext. |
| `1994-usc-elementary-worldly-wisdom.txt` | 13,438 | "A Lesson on Elementary, Worldly Wisdom As It Relates To Investment Management & Business," USC Business School, 1994. Complete transcript as published by Dividend Growth Investor (2013-11-02), https://www.dividendgrowthinvestor.com/2013/11/charles-munger-lesson-on-elementary.html — blog chrome trimmed, speech text unaltered. |

- Basis: transcripts of public speeches, circulated freely by the transcribers/publishers for public reading.
- Gaps: Daily Journal annual-meeting remarks were **not** collected — no single clean official transcript source; available versions are scattered news-site transcripts. A plain-text copy of the USC talk at raichev.net was blocked by that host ("Your request was blocked"), so the equivalent Dividend Growth Investor transcript was used instead.

## graham — Benjamin Graham lectures

Ten files, `1946-47-current-problems-lecture-<1-10>.txt` — transcripts of **"Current Problems in Security Analysis,"** the lecture series Graham presented at the New York Institute of Finance, September 1946 – February 1947.

- Source: Columbia Business School (Heilbrunn Center) official site — PDFs at https://business.columbia.edu/sites/default/files-efs/imce-uploads/Graham_Sept1946Feb1947_CurrentProblemsinSecurityAnalysis_Lecture<N>.pdf , converted with pdftotext.
- Per-lecture words: L1 4,903 · L2 2,332 · L3 3,706 · L4 7,175 · L5 3,021 · L6 933 · L7 3,641 · L8 3,505 · L9 1,771 · L10 6,487.
- Basis: lecture transcripts published openly by Columbia Business School for educational use. Caveat: the transcripts were republished in *The Rediscovered Benjamin Graham* (Wiley, 1999) and carry a Wiley copyright notice in the front matter; Columbia hosts them publicly regardless. Flagged here for honesty — this is the least "cleanly public-domain" corpus of the six.
- Gaps (deliberate): *The Intelligent Investor* and *Security Analysis* are under copyright and were **not** fetched; Graham's memoir is likewise copyrighted. Columbia's PDFs for Lectures 6 (3 pp.) and 9 (4 pp.) appear condensed relative to the full Wiley republication, so those two lectures are partial.

## soros — George Soros, CEU lectures on reflexivity

Complete five-lecture series, **Central European University, October 26–30, 2009**:

| File | Words | Lecture |
|---|---|---|
| `2009-ceu-lecture-1-general-theory-of-reflexivity.txt` | 5,496 | General Theory of Reflexivity (Oct 26) |
| `2009-ceu-lecture-2-financial-markets.txt` | 4,686 | Financial Markets (Oct 27) |
| `2009-ceu-lecture-3-open-society.txt` | 5,104 | Open Society (Oct 28) |
| `2009-ceu-lecture-4-capitalism-vs-open-society.txt` | 4,821 | Capitalism Versus Open Society (Oct 29) |
| `2009-ceu-lecture-5-the-way-ahead.txt` | 5,276 | The Way Ahead (Oct 30) |

- Source: official transcript PDFs published by the Open Society Foundations (opensocietyfoundations.org/uploads/… `george-soros-*-transcript.pdf`); Lecture 3 via the OSF file's Rackspace CDN mirror, Lecture 1 via a mirror PDF of the same OSF transcript (orianecohen.com). Converted with pdftotext.
- Basis: transcripts published by Soros's own foundation (© Open Society Foundations, "some rights reserved") for public distribution.
- Gaps: Project Syndicate essays were skipped (copyrighted); the lectures are the substantive corpus in any case.

## wyckoff — Richard D. Wyckoff

| File | Words | Work |
|---|---|---|
| `wyckoff-method-of-trading-in-stocks-1931.txt` | 24,851 | *The Richard D. Wyckoff Method of Trading and Investing in Stocks* (1931) |
| `how-i-trade-and-invest-in-stocks-and-bonds-1922.txt` | 35,527 | *How I Trade and Invest in Stocks and Bonds* (1922) |
| `studies-in-tape-reading-1910.txt` | 41,635 | *Studies in Tape Reading* (1910, as "Rollo Tape," Wyckoff's pseudonym) |

- Source: Internet Archive full-text (djvu.txt) downloads — item `TheRichardD.WyckoffMethodOfTradingInStocks` (opensource collection), item `cu31924031269552` (Cornell University Library scan, americana collection), item `studiesintaperea00wyckrich`. All openly downloadable, none lending-restricted.
- Rights review: verify each edition and jurisdiction separately. In particular, do not assume the 1931 course is redistributable based on the author's death or hosting status.
- Note: the djvu OCR text contains some character noise, typical of archive.org scans, worst in front matter. The main archive.org scans of *How I Trade and Invest* (the `0000wyck` items) are lending-restricted and were **not** used; the open Cornell scan of the same book was used instead.

## livermore — Jesse Livermore

| File | Words | Work |
|---|---|---|
| `reminiscences-of-a-stock-operator-1923.txt` | 109,069 | *Reminiscences of a Stock Operator* (1923), Edwin Lefèvre |

- Source: Project Gutenberg eBook #60979, https://www.gutenberg.org/cache/epub/60979/pg60979.txt — see that edition's license and attribution notice.
- Rights review: use the linked Project Gutenberg edition and its notice; confirm applicable terms and jurisdiction before reuse.
- Gaps: Livermore's *How to Trade in Stocks* (1940) was **skipped** — the only copies located are lending-restricted (archive.org in-library) or hosted on pirate sources (Anna's Archive); no clearly public-domain copy was found, per instructions.
