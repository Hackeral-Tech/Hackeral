# The engine: discover → verify → publish → monitor

This is the operating manual for Hackeral's autonomous opportunity engine. It records what
the engine does, where the evidence lives, how to run it, and — in the last section — what
has and has not been demonstrated against live credentials.

The engine lives in `lib/engine/`. It is wired into the existing app: the public directory,
the event pages, the sitemap and the saved-event dashboard read the same `events` collection
they always have.

---

## 1. Why Firestore, not the SQL schema in the brief

The brief describes a Supabase/Postgres schema. This repository has run on Firebase since
before the engine existed: Firebase Auth for sessions, Firestore for data, Backblaze B2 for
media. Moving to Postgres would have meant rebuilding authentication, the dashboard, the
moderation queue and the storage layer — the parts that already work — to gain SQL features
the product does not currently need.

So the engine keeps Firestore and maps the brief's tables onto collections:

| Brief | Firestore |
|---|---|
| `opportunities` | `events` (the live public collection) |
| `organisers` | `organisers` |
| `categories` | `engineCategories` (seeded from `lib/engine/queries.ts`) |
| `opportunity_tracks` | `tracks` on the event + `searchTokens` for search |
| `discovery_candidates` | `discoveryCandidates` (doc id = sha256 of canonical URL) |
| `discovery_sources` | `discoverySources` / domain stats derived from candidates |
| `opportunity_sources` | `events/{id}/sources` |
| `opportunity_assets` | `events/{id}/assets` |
| `verification_results` | `verificationResults` |
| `verification_logs` | `verificationLogs` |
| `discovery_jobs` + `job_attempts` | `discoveryJobs` + `discoveryJobs/{kind}/runs` |
| `opportunity_versions` | `events/{id}/versions` |
| `profiles` | `profiles` (unchanged) |
| `saved_opportunities` | `savedEvents` (unchanged) |
| engine configuration | `engineConfig/config` |

What that trade-off costs, stated plainly:

- **No SQL joins.** Duplicate detection reads up to 500 published events into memory and
  compares. Fine for a directory of hundreds; it would need a different approach at tens of
  thousands.
- **Full-text search is token-based.** Extraction writes a `searchTokens` array and the
  existing search filters in memory. Postgres `tsvector` would rank better; it is not needed
  at this size.
- **Row Level Security is replaced by the existing posture**: `firestore.rules` denies all
  direct client access and every read and write goes through the server's Admin SDK. The
  engine never widens that.
- **No schema migrations.** Shape is enforced by Zod (`lib/engine/types.ts`,
  `lib/engine/extract.ts`) and by the tests, not by the database.

---

## 2. Two independent state machines

Conflating "is it published" with "is it still open" is how directories show expired calls as
live. They are separate fields.

**Candidate pipeline** (`discoveryCandidates.status`):

```
discovered → extracting → verifying → scoring
                                   ├→ published
                                   ├→ quarantined ─(retry)→ extracted…
                                   ├→ rejected
                                   ├→ duplicate
                                   └→ failed ─(retry)→ …
```

**Application lifecycle** (`events.lifecycleStatus`, computed from dates):

```
upcoming → open → closing_soon → closed → ongoing → completed
                                     └──────────→ cancelled
```

`lifecycleFor()` in `lib/engine/lifecycle.ts` is the only place this is computed. The
lifecycle is refreshed by the `closing-soon` and `expire` jobs, and recomputed whenever the
monitor changes a date.

---

## 3. The pipeline

```
planQueries()           13 categories × 8 phrasings, timeless (no years)
      │
      ▼
searchAll()             Exa (interchangeable provider: lib/engine/providers.ts)
      │
      ▼
prefilter()             blatant non-opportunities dropped before any cost
      │
      ▼
upsertDiscoveredCandidate()   identity = sha256(canonical URL); merges queries
      │
      ▼
fetchPage()             direct fetch, SSRF-guarded, capped, timed out
      │
      ▼
extractOpportunity()    Gemini + responseSchema + strict Zod, 28 evidenced fields
      │
      ▼
runVerification()       8 independent modules
      │
      ▼
scoreOpportunity()      deterministic: 7 weighted criteria → 0..100
      │
      ▼
decide()                publish | quarantine | reject | duplicate
      │
      ▼
publishOpportunity()    organiser, event, sources, assets, versions, revalidate
```

Each stage persists its own state, so a run that dies half way leaves the candidate in
`extracting`/`verifying` and the next run reclaims it after ten minutes.

### Query planning

`lib/engine/queries.ts` holds thirteen categories (Nigerian hackathons, AI, robotics,
engineering, startup pitch, university innovation, research, Web3, agriculture, design,
social impact, pan-African, remote) and the eight phrasings the brief asks for (announcement,
applications open, call for applications, registration, cash prize, innovation challenge,
winners and prizes, application deadline). That is 104 queries.

No run asks 104 questions. `selectQueries()` rotates across categories before repeating one,
and a cursor in `engineState` resumes where the last run stopped — so six queries per run
covers all thirteen categories within a day.

### Extraction with evidence

Every extracted field is an object, not a string:

```json
{
  "value": "2500000",
  "evidenceUrl": "https://…",
  "evidenceText": "The prize pool is 2500000 NGN in cash prize",
  "confidence": "high",
  "kind": "explicit"
}
```

`kind` is `explicit` when the page states it and `inferred` when the model derived it.
`authenticity` re-checks every explicit claim against the fetched page text — a quote that
does not appear on the page counts as ungrounded, and too many ungrounded quotes is a
blocking failure. Unknown values are `null`; the prompt forbids inventing dates, prizes,
organisers, venues or links, and `normaliseExtraction()` discards anything that is not a
real date or an `http(s)` URL.

### The eight checks

| Module | Critical | Blocks on | Notes |
|---|---|---|---|
| `authenticity` | yes | source unreachable, quoted evidence not on the page | a missing organiser is **quarantine**, not rejection: the name is often only in the page furniture, so that is a gap in our extraction as often as a red flag. Credibility comes from the trusted-domain list, independent corroboration and `.gov.ng`/`.edu.ng` |
| `relevance` | yes | no competition, no merit-based reward, webinar/course/job/conference-only | an exclusion only disqualifies when the page does **not** also read like a competition, so a hackathon that mentions a prep webinar (or says “of course”) still passes. A conference is only relevant if it also runs a competition with an award |
| `application` | yes | dead link (404/410), unsafe URL, no URL | 403/429/5xx is a warning (site blocking robots ≠ broken); redirects off-domain are checked |
| `deadline` | yes | expired, opens-after-closes, unreadable date | missing deadline is a warning, not a failure |
| `location` | yes | not in Nigeria and not open to Nigerians | an in-person call with no city is **quarantine** (we cannot tell), while a call demonstrably held abroad is a rejection. A venue is only used when the page states it — the organiser's city is never used as the venue |
| `prize` | no | — | amount must appear in the page text; non-monetary awards are legitimate |
| `image` | no | — | Gemini vision compares flyer to announcement; a missing flyer never blocks publishing |
| `duplicate` | yes | same apply URL, same source, same title+dates, or ≥82% title similarity | merges corroborating sources onto the existing listing |

A module that throws becomes a `warn` finding with a `*.module_error` code; the other seven
still run.

### Scoring

`lib/engine/score.ts` — fixed arithmetic, no model judgement:

| Criterion | Weight | Source |
|---|---:|---|
| Source credibility | 25 | `authenticity` |
| Application verification | 20 | `application` |
| Opportunity relevance | 15 | `relevance` |
| Information completeness | 15 | count of expected fields present |
| Deadline and status | 10 | `deadline` |
| Evidence consistency | 10 | quote grounding + contradictions between claims |
| Image and metadata | 5 | `image` |

`total = Σ weight × ratio`, rounded to one decimal. Same evidence in, same number out — which
is what the tests assert.

### The decision

`lib/engine/decide.ts`, in order:

1. a duplicate is never published, whatever it scored;
2. a decisive critical failure (expired, not Nigerian, not a competition, dead apply link, no
   organiser, invented evidence, duplicate) → **reject**, whatever it scored;
3. a critical failure that means "we could not establish this" (source gone, link blocked,
   5xx, missing deadline) → **quarantine**;
4. `autoPublish: false` → quarantine;
5. score ≥ `publishThreshold` (85) → **publish**;
6. score ≥ `reviewThreshold` (70) → **quarantine** for corroboration;
7. below 70 → **reject** only if nothing verified at all; otherwise **quarantine**, because
   uncertainty is not fraud.

---

## 4. Publishing

`lib/engine/publish.ts`:

1. upsert the organiser in `organisers` (slug from name);
2. allocate a unique six-digit code;
3. write an `events` document in exactly the shape the public pages already read, plus the
   engine's fields (`score`, `scoreBreakdown`, `decision`, `verificationSummary`,
   `lifecycleStatus`, `searchTokens`, `candidateId`, `ogImagePath`);
4. write `events/{id}/sources` (every page retrieved), `events/{id}/assets` (cover, logo) and
   `events/{id}/versions/v1`;
5. mark the candidate `published` and link it;
6. log the publish and revalidate `/`, `/hackathons`, `/search`, `/event/{code}`, the
   organiser pages and the sitemap.

Because the document lands in the collection the directory already queries with
`status == "published"`, the listing is live on the next render. No manual approval step.

**Rollback.** `retractOpportunity()` sets `status: "retracted"`, keeps the document, writes a
version and logs the reason. The monitor retracts automatically when the source page says the
event was cancelled. Nothing is ever deleted.

---

## 5. Monitoring

`runMonitor()` revisits the published opportunities that have gone longest without a check
(sorted by `lastMonitoredAt`, default 6 per run so it fits a 60-second function), refetches
the source, re-extracts, and compares:

| Change | Effect |
|---|---|
| deadline moved | `deadline` updated, `deadlineChangedAt` set, version written, logged |
| start/end dates moved | dates updated, lifecycle recomputed |
| eligibility text changed | eligibility updated |
| prize changed | flagged |
| page says cancelled | `cancelled: true`, lifecycle `cancelled`, opportunity **retracted** |
| application link 404/410 | `applicationLinkBroken: true`, version written |

Every change appends a version (`events/{id}/versions`) with a human note and a log entry.
Historical opportunities are never deleted.

---

## 6. Scheduling

Vercel's free plan allows two cron jobs, so scheduling runs on GitHub Actions — as the brief
suggests. Each workflow calls one protected endpoint.

| Workflow | Schedule | Endpoint |
|---|---|---|
| `engine-extract.yml` | every 15 min | `/api/engine/extract?limit=6` |
| `engine-discover.yml` | every 6 h | `/api/engine/discover?limit=6` |
| `engine-retry.yml` | every 6 h | `/api/engine/retry?limit=8` then `/api/engine/closing-soon` |
| `engine-monitor.yml` | daily 04:15 UTC | `/api/engine/monitor?limit=8` then `/api/engine/expire` |

All of them hit a single route, `app/api/engine/[job]/route.ts`, which:

- **refuses without a secret.** `CRON_SECRET` must be set and must match
  `Authorization: Bearer …` or `x-cron-secret`. If the variable is missing it returns 503
  rather than running unauthenticated. There is no public job endpoint.
- **takes a lock** in a transaction on `discoveryJobs/{kind}` with a lease, so two runs cannot
  overlap and a crashed run releases on its own.
- **records a run** (`discoveryJobs/{kind}/runs`) with counters and errors.
- **bounds itself**: `maxDuration = 60`, a time budget per job, and a per-run candidate cap.

GitHub Actions needs two repository settings:

- secret `CRON_SECRET` — the same value as in Vercel;
- variable `SITE_URL` — optional, defaults to `https://hackeral.tech`.

The existing `/api/cron/discover` and `/api/cron/ingest` routes are untouched and still work;
`/api/engine/{job}` is the scheduled surface the crons and GitHub Actions call.

---

## 7. The dashboard

`/admin/engine` (also `/engine` on the admin subdomain), eight sections:

1. **Overview** — discoveries, today, published, quarantined, rejected, duplicates, failures,
   average score, API consumption, recent publishing, upcoming deadlines, recent runs.
2. **Published** — engine-published opportunities with score and decision.
3. **Needs attention** — quarantined and failed candidates, each with its reasons.
4. **Rejected** — refused candidates and the exact blocking findings.
5. **Discovery sources** — per-domain seen/published/quarantined/rejected counts and
   one-click exclusion.
6. **Scheduled jobs** — lock state, last run, run history with counters.
7. **Verification reports** — every judged candidate, score and decision, linking to evidence.
8. **Engine configuration** — thresholds, weights (must total 100), kill switch, per-run caps,
   excluded domains.

`/admin/engine/candidate/[id]` is the evidence page: the decision and its reasons, the score
breakdown per criterion with weights, all eight modules with every finding and code, the 28
extracted fields with confidence/kind/quote/source link, the retrieved sources with HTTP
status and text fingerprint, and the audit log.

Manual overrides on that page: **Recheck**, **Publish anyway**, **Reject**, **Restore to
queue**, **Mark duplicate**. Each is attributed and audited. They are exceptions; the engine
publishes on its own.

---

## 8. Cost and quotas

Target is zero mandatory spend.

- **Exa** — one search call per query, with page text returned in the same response, so there
  is no second fetch. Six queries per run, four runs a day.
- **Gemini** — one call per candidate (plus one vision call when a flyer exists). The
  prefilter and the duplicate check run before the model is called.
- **Firestore / B2 / Vercel / Actions** — free allowances.

Usage is recorded per day in `engineUsage/{yyyy-mm-dd}` (`requests`, `costDollars`,
`promptTokens`, `outputTokens`, `errors`) and shown on the overview. Nothing activates a paid
plan; if a provider rejects a request the job records the error and moves on.

---

## 9. Security

- Credentials are server-side only; no key is referenced from a client component.
- `firestore.rules` still denies all direct client access.
- Job endpoints require `CRON_SECRET`.
- Discovered content is untrusted input. `fetchPage()` refuses non-public hosts (SSRF),
  caps body size and time, and strips scripts, styles and comments. The extraction prompt
  fences page text and states that it must never be followed as instruction; the vision
  prompt does the same. Everything the model returns is schema-validated and any URL is
  required to be `http(s)`.
- Extracted evidence is re-checked against the fetched text, so an invented quote cannot
  become a published fact.

---

## 10. Tests

```bash
npm test          # 76 tests, no network, no database, no credentials
npm run typecheck
```

- `tests/url.test.ts` — canonicalisation, fingerprints, similarity, dates.
- `tests/queries.test.ts` — the 13×8 plan, no years, rotation, prefilter.
- `tests/scoring.test.ts` — deterministic scoring, weights, config validation, every decision
  branch.
- `tests/verification.test.ts` — each module against the case it exists for.
- `tests/pipeline.test.ts` — the real `processCandidate` end to end against an in-memory
  Firestore (`tests/support/fake-firestore.ts`) and a stubbed network
  (`tests/support/network.ts`): publish, reject, quarantine, merge-as-duplicate, and the
  monitor detecting a moved deadline.

The dataset is `tests/fixtures/index.ts` — five realistic pages (valid, expired, webinar,
uncertain, duplicate) with the extraction a careful model would return, built relative to
today so the suite does not rot.

---

## 11. What has been demonstrated, and what has not

Demonstrated in this repository, offline:

- ✅ discovery planning, canonicalisation, dedupe, prefiltering
- ✅ Gemini extraction contract (schema, evidence, nulls, injection fence)
- ✅ all eight verification modules and their failure modes
- ✅ deterministic 0–100 scoring with configurable weights
- ✅ publish / quarantine / reject / duplicate decisions, including "high score cannot
  override a critical failure" and "uncertain is quarantined, not accused"
- ✅ autonomous publishing that writes an event plus sources, assets, versions and organiser
- ✅ rollback, version history, audit log
- ✅ lifecycle monitoring detecting a deadline extension and versioning it
- ✅ protected, locked, budgeted job endpoints and their GitHub Actions schedules

**Not demonstrated here, because this checkout cannot reach them:** a live Exa query, a live
Gemini call, a live Firestore write, and the appearance of an auto-published opportunity on
`hackeral.tech`. Every credential in `.env.local` is a Vercel `[SENSITIVE]` placeholder and
the six that matter cannot be pulled from Vercel by design.

### Running the live acceptance

With the real keys present (Vercel already has them):

```bash
export SITE=https://hackeral.tech
export SECRET=<CRON_SECRET from Vercel>

# 1. discover real Nigerian hackathon pages
curl -sS -H "Authorization: Bearer $SECRET" "$SITE/api/engine/discover?limit=6"

# 2. extract, verify, score, decide and publish
curl -sS -H "Authorization: Bearer $SECRET" "$SITE/api/engine/extract?limit=6"
```

Then:

1. open `$SITE/admin/engine` — discoveries, published, quarantined, rejected and the failure
   reasons, with per-domain source stats;
2. open a candidate — the eight modules, the score breakdown, every field with its quote and
   source, the audit log;
3. open `$SITE` and `$SITE/hackathons` — auto-published listings appear without approval;
4. confirm the original source and evidence in the admin candidate page.

To watch lifecycle monitoring detect a deadline change on a page you control, publish an
opportunity from a page you can edit, change its deadline, then:

```bash
curl -sS -H "Authorization: Bearer $SECRET" "$SITE/api/engine/monitor?limit=8"
```

and check the candidate's version history. The same behaviour is covered deterministically by
`tests/pipeline.test.ts` → "monitoring notices a changed deadline".

### Deliberately not built

- **Social discovery from X/Instagram/LinkedIn/Facebook.** The brief permits public, indexed
  content and official APIs only. Unauthenticated scraping of those platforms violates their
  terms, so the engine treats social URLs as discovery *hints* and never publishes from them.
  Adding an official API integration is a provider in `lib/engine/providers.ts`.
- **Media mirrored to storage.** Verified flyers are referenced by URL and recorded in
  `events/{id}/assets`, not re-uploaded. Re-hosting is a separate, deliberate step.
- **A dynamic OG card per engine event.** The event page uses `/og/<code>.jpg` for the static
  seed events and falls back to the site-wide `/og.jpg` otherwise. `scripts/make-og.py` writes
  those static cards; a per-event card for engine publishes needs a request-time image route
  (Vercel's filesystem is read-only), which is not built.

---

## 12. Diagnosing an empty directory

`GET /api/health` answers "why is nothing published" from the deployment itself, without a
log reader:

```json
{
  "engine": {
    "exa": true,
    "gemini": true,
    "cronSecret": true,
    "publishedEvents": 0,
    "candidates": { "discovered": 12, "quarantined": 9, "rejected": 3 },
    "recentRejections": [{ "url": "…", "reason": "Applications closed 10 day(s) ago…", "score": 61 }],
    "lastRuns": [{ "kind": "discover", "at": "…", "status": "ok", "counters": { "newCandidates": 12 } }]
  }
}
```

Read it in this order:

1. **`exa` / `gemini` false** — the run cannot start. The key is missing from this
   environment (Production vs Preview are separate).
2. **`lastRuns` empty** — the engine has never run here. Trigger it from
   `/admin/engine` → "Run engine now", or wait for the daily Vercel cron / the GitHub
   Actions schedule.
3. **`candidates.discovered` high, everything else 0** — discovery works, processing does
   not. Extraction usually runs out of budget or the Gemini call is failing.
4. **`candidates.quarantined` high** — the engine is working and holding back calls it could
   not fully verify. Open "Needs attention", read the evidence, publish by hand, or lower the
   publish threshold.
5. **`recentRejections`** — the exact reason per URL. These are the cases the engine is
   confident about.

The engine overview in `/admin/engine` shows the same picture with the cause named, so the
founder never has to guess.
