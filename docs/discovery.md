# Discovery: finding hackathons across the web

**Short answer:** yes, use an AI search API — but treat it as the **finder**, not the whole pipeline. The finder returns URLs; you still fetch the page, extract one structured event, deduplicate and get a human to approve it. And do not build the product on scraping WhatsApp, Instagram or LinkedIn.

---

## 1. Two jobs, not one

| Job | Tool class | Examples |
|---|---|---|
| Find candidate URLs | AI / web search API | Exa, Parallel, Tavily, Brave Search |
| Read a page properly | Crawler / reader | Firecrawl, Jina Reader, direct fetch |
| Turn a page into fields | LLM | Gemini Flash, GPT-4o-mini, DeepSeek |
| Decide what goes live | Human | the `/admin` queue |

Firecrawl is a crawler with a search endpoint; it is not a discovery index. Exa and Parallel find pages but do not guarantee a clean article. xAI is a model provider with live search, not a general web index. Kagi is a premium search API with no real free tier. None of them replaces the queue.

## 2. Recommendation under a zero-cost constraint

1. **Exa first** — semantic search is the best fit for “hackathons in Kano this March” and finds pages a keyword index misses. Free credits cover the first weeks.
2. **Tavily or Brave as fallback** — generous free tiers, independent indexes. Run both only when Exa returns fewer than 5 candidates.
3. **Firecrawl for the fetch** — JS-heavy event pages (Luma, Eventbrite) clean up better as markdown than raw HTML. It is already the fallback in `lib/ingest.ts`.
4. **Parallel** — add as a fourth adapter when you have a key; it returns ranked, excerpted results for agents. Its endpoint differs, so keep it behind the provider interface.
5. **Skip xAI and Kagi for discovery.** Spend that budget on Exa/Firecrawl credits. Use an LLM for extraction, not as the search index.

Current adapters: `exa`, `tavily`, `firecrawl`, `brave`. Add `parallel` in `lib/discovery.ts` without touching the rest.

## 3. Authoritative sources for Nigeria

Search engines find pages; a **source registry** decides which pages are worth trusting. Start with these categories, then let the queue teach you which domains actually publish dates.

**Event platforms**
- Luma (`lu.ma`) — the default for Nigerian tech events now.
- Eventbrite — company and community events.
- Devpost, MLH, Devfolio, Unstop — mostly global, but Nigerian organisers appear.
- University and hub event pages.

**Hubs, programmes and institutions**
- Co-Creation Hub (CcHUB), Ventures Platform, Yaba/Enspire, Startup Garage.
- GDG chapters: Lagos, Abuja, Port Harcourt, Kano; Google Developer Groups and Women Techmakers.
- Microsoft Learn Student Ambassadors, GitHub Education clubs.
- NITDA, NCC and other public innovation programmes.
- University tech clubs: UNILAG, UI, ABU, OAU, UNN, FUTA and the like.

**Media**
- TechCabal, Techpoint Africa, and the events sections of Nigerian tech publications.
- Company blogs and newsletters that announce their own hackathons.

**Social**
- X accounts of the hubs and organisers above.
- Instagram and LinkedIn pages of the same organisations.
- **WhatsApp:** the community you already have. Flyers forwarded by organisers are the highest-signal source in Nigeria — and the hardest to scrape. Keep the flyer inbox.

Do **not** build on scraping Instagram, WhatsApp or LinkedIn. Their APIs do not offer public search at a sane price, their terms prohibit it, and the data is fragile. Use the community + organiser submission + X API for a curated account list only.

## 4. Query patterns

Discovery asks **what is open**, never which year. A query pinned to “2027” finds nothing today,
misses calls already open for the current season, and has to be rewritten every January. The year
belongs to the directory filters; the finder stays timeless.

Run the brief as a small plan, not one generic query:

```
Nigeria hackathon applications open
hackathon Nigeria "applications close"
hackathon (Lagos|Abuja|Kano|Port Harcourt|Ibadan|Enugu) applications open
site:lu.ma hackathon Nigeria
site:eventbrite.com hackathon Nigeria
site:devpost.com Nigeria hackathon
site:devfolio.co Nigeria hackathon
site:gdg.community.dev Lagos hackathon
```

Rules:

- **No years, months or “this weekend” in a query.** Season, month and status are display filters
  (`/hackathons` and `/search`), applied after the page is mapped.
- `lib/discovery.withoutYears` strips a year defensively, so an old saved query cannot silently
  empty the sweep.
- `plannedQueries()` returns the whole plan with group labels; `discoverMany()` runs a selected
  subset in one pass and records which queries found each URL.
- Store queries in `discoveryQueries` so the daily cron can run them and the admin can tune them.
  Keep the stored strings timeless.
- Cap each sweep (6 queries) so a misconfigured run cannot burn the provider budget.

The extracted event is the mapping: title, city/state, start, end, deadline, prize, eligibility,
tracks, organiser and apply link. The year and status shown to a builder are computed from those
fields at read time — extracted once, filtered many ways.

## 5. Pipeline

```
discovery_queries
      │  (Exa / Tavily / Brave / Firecrawl search)
      ▼
discovery_candidates  ── canonical URL, domain, score, provider
      │  (admin picks one)
      ▼
lib/ingest.extractEventFromUrl
      │  direct fetch → Firecrawl markdown → LLM JSON → zod
      ▼
ingestion_items (status new)
      │  admin approves
      ▼
events (published) + code + OG image
```

Rules:

- **Canonicalise** URLs (strip `utm_*`, `fbclid`, trailing slash) before storing.
- **Score** by domain authority + “hackathon” keyword + how many providers returned it.
- **Dedupe** on canonical URL, then on `(title, organiser, start date)`.
- **Cache** page text so the same URL is not paid for twice.
- **Cap** each run (e.g. 10 results per provider, 5 queries/day) so a misconfigured cron cannot burn credits.

### 5.1 The engine (`lib/engine/`)

The daily engine removes the per-listing review. It is a staged loop, not one function:

```
discover  ── 13 categories × 8 timeless phrasings, cursor rotated per run (Exa)
   ▼
candidate ── canonical URL, prefilter, excluded/social domains dropped
   ▼
fetch     ── direct fetch, JS fallback; page text + links + image kept as a source
   ▼
extract   ── Gemini returns every field with quoted evidence and a confidence
   ▼
verify    ── authenticity · relevance · application · deadline · location
             prize · image · duplicate (seven modules, each pass/warn/fail)
   ▼
score     ── 100-point weighted rubric (source 25, application 20, relevance 15, …)
   ▼
decide    ── publish ≥ 85 · quarantine ≥ 70 · reject below with a real failure
   ▼
publish   ── a normal `events` doc + code + organiser + sources/versions
```

- **No human approval** on the happy path. Every run is logged in `discoveryJobs/{kind}/runs`;
  candidates keep their verification result, score and decision.
- **Remote calls** publish with `city: "Remote"`, `state: "Nigeria"`, `venue: "Online"`;
  physical calls must survive the location module.
- **Retries, monitoring and lifecycle** are separate jobs: `runRetries`, `runMonitor`,
  `runClosingSoon` (deadline moved, link broken, event cancelled → versioned, retracted).
- **Kill switch** — `engineConfig/config` sets `autoPublish: false` to turn the engine into a
  queue that never publishes on its own.
- **Undo** is one click: `/admin/events` lists everything the engine published with Archive.
- **Run it now** from `/admin/engine`; the job routes are `/api/engine/{discover,extract,retry,monitor,run}`.

## 6. What is implemented

- `lib/discovery.ts` — Exa, Tavily, Firecrawl, Brave adapters; canonical URLs; scoring;
  `withoutYears`; `plannedQueries()`; `discoverMany()` for a manual sweep.
- `lib/engine/` — discovery, extraction, seven verifiers, scoring, decisions, publishing,
  job locks, retries, monitoring and lifecycle, with Vitest coverage under `tests/`.
- `supabase/migrations/0003_discovery.sql` — `discovery_queries`, `discovery_candidates`, RLS
  (legacy; the live app stores these in Firestore).
- `/admin/discover` — run the engine, or one query / broad sweep, inspect candidates, queue or ignore.
- `/admin/events` — drafts plus everything the engine auto-published, with Archive.
- `/hackathons` — filters by search, city, track, format, year and status; count of open calls.
- `/search` — plain-English filters, including a year (“Lagos in 2027”) kept out of the text query.
- `lib/ingest.ts` — the manual path: direct fetch, Firecrawl for JS pages, LLM extraction.
- `/api/engine/run` — daily engine run (Vercel cron); `/api/cron/ingest` — daily run of enabled `ingestion_sources`.

Not yet: Parallel adapter, saved search profiles, per-provider cost accounting.

## 7. Keys

Add any of these to `.env.local` and Vercel; the UI shows which are on:

```
EXA_API_KEY=
TAVILY_API_KEY=
FIRECRAWL_API_KEY=
BRAVE_API_KEY=
```

`AI_API_KEY` (Gemini) is still required for extraction. Without it, discovery can find URLs but cannot turn them into events.

## 8. The honest trade-off

Search APIs return **candidates**, not truth. Expect 30–50% of results to be stale, global, already-finished or SEO spam. The product's quality comes from the review queue and the source registry, not from the search provider. Budget for one human hour a day during launch, and let organiser submissions carry the rest.
