# Hackeral — build report & architecture brief

**For:** a working call with ChatGPT
**Prepared:** 1 December 2026
**Live (local):** http://localhost:3000
**Domain:** hackeral.tech (not connected to a host yet)
**Repo:** `C:\Users\abdul\OneDrive\Desktop\Dev.Seiko\Hackeral`

---

## 0. Paste this at the top of the call

> Hackeral is the hackathon calendar for Nigeria. The promise on the page is:
> **“Every hackathon in Nigeria.”**
> “Find what’s open, join a team and send one submission link judges can open. All 36 states and the FCT, on one calendar.”
>
> What is built today is the **discovery layer**: a designed one-pager, a filterable directory, per-event pages at short `/event/[6-digit code]` URLs, city and organiser pages, an organiser submission form, event status (open / closing / closed), calendar downloads, per-event OG images, JSON-LD and a sitemap. The data is seeded (5 events, 5 organisers, 5 cities). There is no database, auth, ingestion, submission or judging yet.
>
> The visual system is black, white, one lime accent, glass surfaces, a sun/moon hero, Familjen Grotesk + IBM Plex Mono. Next.js 15 App Router + TypeScript, Tailwind (prefixed) for the new paths, a CSS kit for the base.
>
> I need help pressure-testing the **system architecture** for the next phase: organiser-first ingestion, a Postgres schema, search, auth/saves, and hosting on hackeral.tech with subdomains.

---

## 1. Product position

**One line:** Nigeria’s hackathon calendar.

**Who it is for:** students, self-taught builders, designers and early-career developers in Nigeria; and the organisers who run campus, company and community hackathons.

**The transaction today:** find an open call → open the event → add the deadline to a calendar / copy the link → apply with the organiser.

**What the page promises that is not built yet:**

- “join a team” — no teams, profiles or matching.
- “send one submission link judges can open” — no submissions, judging or organiser console.
- “All 36 states and the FCT” — coverage claim; the seed data has 5 locations (Lagos, Abuja, Kano, Port Harcourt, Remote).

That gap is intentional for this phase, but it is the main product decision for the call: **directory or submission platform?**

**Voice:** plain, short, specific. No slogans. The current hero is the claim and one supporting sentence.

**Visual system:**

- Near-black ground `#0f0f0f`, white type, one lime accent `#dafa9c`.
- Glass surfaces, thin white hairlines, soft lime light, a sun/moon scene in the hero.
- Display: Familjen Grotesk (400). Mono labels: IBM Plex Mono.
- One radius family, one button style, no gradients on text, no stock photos.
- The base is a CSS kit (`app/kit/*`) that owns the grid, type scale, nav, buttons, footer and motion; Tailwind is prefixed `tw-` so its `.grid` cannot collide with the kit’s 12-column `.grid`.

---

## 2. What works now (verified)

### Routes

| Route | What it does | State |
|---|---|---|
| `/` | Marketing one-pager: hero, directory preview, pinned “how it works”, organiser band, FAQ, close | Live |
| `/hackathons` | Full directory, city + track filters, live count, city links | Live |
| `/event/[code]` | 5 event pages with short code URLs, status, calendar, copy link, organiser | Live |
| `/cities/[city]` | Lagos, Abuja, Kano, Port Harcourt, Remote | Live |
| `/organisers/[slug]` | 5 organiser profiles and their calls | Live |
| `/submit` | Organiser form (mailto stand-in) | Live |
| `/og/[code].jpg` | Per-event 1200×630 social cards | Live |
| `/sitemap.xml` | All public URLs | Live |
| `/robots.txt` | Allows all, points at sitemap | Live |

**Codes**

| Event | Short URL |
|---|---|
| Lagos Build Weekend | `/event/402917` |
| Kano Agri Code | `/event/581204` |
| Abuja Health Hack | `/event/736450` |
| Energy Sprint | `/event/629183` |
| Open Source Sprint | `/event/318775` |

### Checks run

- `/`, `/hackathons/`, `/event/402917/`, `/event/581204/`, `/og/402917.jpg`, `/sitemap.xml`, `/robots.txt`, `/submit/` → **200**.
- Old `/hackathons/lagos-build-weekend/` → **404** (the short code is canonical).
- Canonical → `https://hackeral.tech/event/402917/`.
- `og:image` → `https://hackeral.tech/og/402917.jpg`.
- JSON-LD parses: `@type: Event`, name, start date, location, organiser.
- Sitemap: 5 event URLs, no old slugs.
- Production static export builds cleanly: `npm run build` → `out/`.

### Features that actually work

- **Filtering** by city and primary track (client-side, instant, count updates).
- **Event status** derived from dates: Applications open / Closing in N days / Happening now / Applications closed / Finished. Shown as a badge on the event page and as tone + label in directory rows.
- **Add to calendar** — generates and downloads a real `.ics` in the browser.
- **Copy link** — copies the short event URL.
- **Per-event OG image** — generated at 1200×630 from the event data.
- **SEO** — canonical, Open Graph, Twitter card, JSON-LD, sitemap, robots.
- **Responsive** — directory and event pages checked at 1440 and 390; mobile nav sheet from the kit.

### What is explicitly not real

- No database. Every event, organiser, prize and date is seeded in `lib/events.ts`.
- No authentication, accounts, saved events or profiles.
- No submissions, judging, scoring or organiser console.
- No ingestion: no scrapers, no review queue, no flyer parsing.
- No external apply links. Event pages say “Applications are handled by the organiser” but there is no destination yet.
- `/submit` opens the visitor’s mail client (`mailto:hello@hackeral.example`); nothing is stored.
- No text search, no pagination, no city beyond the five seeded.
- Status is computed at render. With static export it is **baked at build time**; it will go stale until the database computes it on read.
- Not deployed. The site is running in dev on port 3000.

---

## 3. Stack (as built)

| Layer | Choice | Notes |
|---|---|---|
| Framework | **Next.js 15.5.29 App Router** | React 19, TypeScript 5.7 |
| Rendering | **Static export** (`output: "export"`) | `out/` is deployable to any static host |
| Styling (base) | **CSS kit** in `app/kit/*` | Grid, type scale, nav, buttons, forms, footer, motion |
| Styling (paths) | **Tailwind 3.4.17**, prefix `tw-`, preflight off | New pages are utilities; base stays kit |
| Fonts | **Familjen Grotesk + IBM Plex Mono** via `next/font` | Self-hosted, no external font request |
| Data | `lib/events.ts` | Seed; typed like the future DB rows |
| Images | `public/og/*.jpg` generated by `scripts/make-og.py` | 1200×630, per event |
| Analytics / auth / DB | none yet | |

### Commands

```bash
npm run dev     # http://localhost:3000
npm run build   # static export to out/
```

### File map

```
app/
  layout.tsx                 root html, fonts, CSS imports, global metadata
  page.tsx                   marketing one-pager
  hackathons/page.tsx        directory
  event/[code]/page.tsx      short-code event page
  cities/[city]/page.tsx     city landing pages
  organisers/[slug]/page.tsx organiser profiles
  submit/page.tsx            organiser form
  components/
    SiteHeader.tsx           fixed nav
    SiteFooter.tsx           full (home) + compact (inner pages) footer
    Directory.tsx            client filters
    EventRow.tsx             row recipe + status tone
    AddToCalendar.tsx        client .ics download
    CopyLink.tsx             client clipboard
    StatusBadge.tsx          event state pill
  kit/                       system.css, cards, motion, layout, pinned moment
  page.css                   brand tokens + homepage hero/scene
  tailwind.css               @tailwind base/components/utilities + border reset
  sitemap.ts, robots.ts
lib/events.ts                types, seed data, date + state helpers
scripts/make-og.py           OG card generator
public/og/                   per-event OG images
public/hackeral-logo.png     mark
```

---

## 4. Information architecture

```
/                         marketing + preview
/hackathons               all open calls
/event/{code}             one call (canonical, shareable, OG)
/cities/{city}            one place
/organisers/{slug}        one organiser
/submit                   post a call
```

**URL rules**

- The short code is the canonical public identity: 6 digits, stable, unique.
- Trailing slash is on (`trailingSlash: true`), so the rendered URL is `/event/402917/`.
- City pages are **paths, not subdomains** (`/cities/lagos`). Better for SEO, one sitemap, no duplicate host.
- Subdomains should be reserved for `app.` (signed-in dashboard) and `admin.` (ops), not content.

**Navigation**

- Hackathons → `/hackathons`
- How it works → `/#how`
- Organisers → `/#organisers`
- Questions → `/#questions`
- Main action “Find a hackathon” → `/hackathons`
- Secondary “Host a hackathon” → `/submit`

---

## 5. Data model

### Current TypeScript shape

```ts
type Organizer = { slug; name; city; bio };

type Hackathon = {
  slug; code; title; summary; description: string[];
  city; citySlug; state;
  format: "In person" | "Remote" | "Hybrid";
  venue; start; end; deadline;      // ISO dates
  prize; teamSize; tracks: string[]; eligibility;
  organizer: Organizer;
  schedule: { label; detail }[];
};
```

### Intended Postgres schema (proposal)

```sql
organizers (
  id uuid pk, slug text unique, name text, city text,
  website text, logo_url text, verified_at timestamptz,
  created_by uuid, created_at timestamptz
)

events (
  id uuid pk,
  code char(6) unique,              -- public short URL
  slug text unique,                 -- internal / future readable URL
  title text, summary text, description text,
  organizer_id uuid fk,
  city text, state text, venue text,
  format text check (in person|remote|hybrid),
  start_at timestamptz, end_at timestamptz,
  deadline_at timestamptz,          -- the sort key
  timezone text default 'Africa/Lagos',
  prize_pool numeric, prize_currency char(3),
  team_size_min int, team_size_max int,
  eligibility text,
  apply_url text,
  status text check (draft|published|closed|archived),
  source text, source_url text, source_id text,
  verified_at timestamptz,
  published_at timestamptz,
  search tsvector generated always as (...) stored
)

event_tracks (event_id, track text, primary key(event_id, track))
saved_events (user_id, event_id, created_at)
ingestion_items (
  id, source, raw jsonb, parsed jsonb,
  status text check (new|approved|rejected|duplicate),
  reviewer_id, created_at
)
profiles (id uuid pk references auth.users, name, city, links)
```

**Rules**

- `code` is immutable after publish; a 6-digit number from 100000–999999, checked unique.
- `deadline_at` is the one field that drives ordering and state.
- `status` is editorial (`draft/published/archived`); open/closed is **derived** from dates, not stored.
- `source` + `source_id` make ingestion idempotent and duplicate detection possible.
- `verified_at` on the organiser, not a badge invented in the UI.

---

## 6. Logic (current + intended)

### 6.1 Event state

Current implementation in `lib/events.ts`:

```ts
function eventState(event, now = new Date()) {
  const deadline = endOfDay(event.deadline, +01:00);
  const start = startOfDay(event.start, +01:00);
  const end = endOfDay(event.end, +01:00);

  if (now > end) return "finished";
  if (now >= start) return "live";          // happening now
  if (now > deadline) return "closed";      // deadline passed, event not started
  if (daysTo(deadline) <= 14) return "closing";
  return "open";
}
```

Display:

- `open` → “Applications open” (lime)
- `closing` → “Closing in N days” (amber)
- `live` → “Happening now”
- `closed` → “Applications closed”
- `finished` → “Finished”

Intended:

- Compute on read in Postgres (`deadline_at > now()`), not in the client.
- A nightly job flips `published` to `closed` for expired calls, removes them from the default directory and sitemap, and keeps the event page as an archive.
- The directory count is **open calls only**.

### 6.2 Directory

Current:

- Client filters on `city` and one of five curated tracks.
- Shows all seeded events, sorted by start date (seed order).
- No pagination.

Intended query:

```sql
select * from events
where status = 'published' and deadline_at > now()
  and (city = $1 or $1 is null)
  and ($2 is null or exists (select 1 from event_tracks t where t.event_id = events.id and t.track = $2))
order by deadline_at asc
limit 24 offset $3;
```

- Sort by **deadline**, not start date.
- Filters live in the URL (`?city=lagos&track=fintech`) so a filtered view is shareable.
- Cursor or offset pagination once there are more than ~50 listings.
- City and track pages become the programmatic SEO surface; only generate them when there are ≥5 published events.

### 6.3 Short code

- 6 digits, generated once, unique, no leading-zero dependence.
- Public URL `/event/{code}`; the code is printed in the breadcrumb and under the aside card.
- The OG image and canonical both use this code.
- Slugs stay in the data for future readable URLs and internal references, but the code is canonical today.

### 6.4 OG images

Current:

- `scripts/make-og.py` renders 1200×630 from the same fields as the page.
- Output `public/og/{code}.jpg`, referenced in `openGraph.images` and `twitter.images`.
- Design: dark ground, lime halo, lockup, event title, city · dates, status chip, path, closing date.

Intended:

- Generate on publish (worker/queue) and store in Supabase Storage or the repo.
- Because the site is a static export, dynamic OG at request time is not available; either keep build-time generation or move the app to a server runtime (Vercel functions) for an `/og/[code]` route.

### 6.5 Add to calendar

- Client component builds an ICS (`VEVENT`, all-day start/end, location, description, URL) and downloads it.
- No backend.
- Intended: same, plus an optional “remind me” email when auth exists.

### 6.6 Submit a call

Current:

- `/submit` form posts via `mailto:hello@hackeral.example`; nothing is stored.

Intended:

1. Form submits to a server action / API route.
2. Writes an `ingestion_items` row with `status = new`.
3. Admin review queue (approve / edit / reject / mark duplicate).
4. Approved rows become `events` with `status = published`, `code` generated, OG image generated, revalidation triggered.
5. Organiser gets a confirmation email (Resend).
6. Organiser can later claim the listing and edit it.

### 6.7 SEO

Current:

- Per-event canonical, OG/Twitter, Event JSON-LD, sitemap, robots.
- Static HTML, good for crawlers.

Intended:

- `JobPosting`-style freshness: `lastModified` on listings, revalidate on publish.
- City and track pages with unique copy, not templated filler.
- Maybe an `Event` `offers` node once prices/free status are known.

### 6.8 Search

Current: filters only, no text search.

Intended:

- v1: Postgres full-text (`tsvector`: title A, tracks B, summary C) + `pg_trgm` for fuzzy names + `unaccent`.
- v2: `pgvector` embeddings + an LLM that converts “free AI hackathons in Lagos this weekend” into filters, then runs the deterministic query. Cache the parse.
- No Algolia/Typesense until the listing volume and query load justify it.

---

## 7. Intended architecture (my recommendation)

```
Browser
  │
  ▼
Next.js (App Router) on Vercel
  │  server components + server actions
  ▼
Supabase
  ├── Postgres (events, organizers, ingestion, saves, profiles)
  ├── Auth (email magic link + Google)
  ├── Storage (logos, flyers, OG images)
  └── RLS (public read of published events; owner writes)
  ▲
  │ service role
Ingestion worker
  ├── GitHub Actions cron: 2–3 source scrapers
  ├── Flyer inbox: WhatsApp/email → vision model → parsed JSON
  └── writes ingestion_items → human review → events
```

### Stack decisions

| Decision | Recommendation | Why | When |
|---|---|---|---|
| Hosting | **Vercel** | Best Next.js support, previews, ISR | Now |
| DNS / domain | **Cloudflare DNS** (registrar: Porkbun or Cloudflare if .tech is offered) | Free wildcard DNS, one place for subdomains | Now |
| Database / auth | **Supabase** | Postgres + auth + storage + RLS, one dashboard | Phase 2 |
| Ingestion | **GitHub Actions + a small worker** | Playwright does not belong in serverless; cron is free | Phase 2 |
| Email | **Resend** | Transactional + weekly digest | Phase 2 |
| Search | **Postgres FTS** first | No extra service; filters cover v1 | Phase 2 |
| AI | Gemini/DeepSeek Flash for flyer parsing + query parsing | Cheap, server-side, cached | Phase 3 |
| Analytics | PostHog + Sentry | Funnel + errors before launch | Phase 2 |
| Subdomains | `app.` and `admin.` only | Content stays on paths for SEO | Phase 3 |

### Hosting & subdomains — the direct answer

Subdomains are DNS, not hosting. Any registrar lets you create `app.hackeral.tech`.

- Apex `hackeral.tech` → Vercel.
- `www` → redirect to apex.
- `app` → same Next app or a separate deployment, behind auth.
- `admin` → same app with middleware + IP allowlist.
- **Do not** put cities on subdomains. Use `/cities/lagos`.
- Vercel Hobby is for non-commercial projects. Budget **Vercel Pro (~$20/mo)** at launch. Supabase Free is enough until backups/PITR matter (~$25/mo). Realistic run rate: **$25–45/mo**.
- If the budget is zero: Cloudflare Pages + Workers is the commercial-friendly free route, but Next SSR is more friction. Static export (`out/`) actually fits Cloudflare Pages well today.

### Ingestion (the hard part)

The product’s bottleneck is **supply and freshness**, not search.

Order of attack:

1. **Organiser submission form** + admin review. This is the primary source.
2. **Flyer ingestion**: organisers forward a flyer to a WhatsApp/email inbox; a vision model extracts title, dates, city, deadline, prize, link; a draft lands in the review queue. This is the differentiator for the Nigerian market, where announcements are flyers.
3. **Scrapers** for 2–3 sources (GDG chapters, Luma, Eventbrite, university clubs), run on cron, written to `ingestion_items`, never straight to `events`.
4. **Community**: the existing WhatsApp group is a supply channel — pin a submission link, ask for forwarded flyers, reward the first organisers who post.

Do not start with Devpost/MLH/Devfolio. Global platforms, low Nigeria yield, fragile terms.

### Auth and saves

- Browse anonymously. Never gate the directory.
- Auth only for: save an event, claim an organiser, submit/manage a call.
- Supabase Auth: magic link + Google.
- RLS: public `select` on published events; users write only their own `saved_events` and `profiles`; organisers write their own events after claiming.

### Search and AI

- v1: filters + Postgres FTS.
- v2: natural language → structured filters (city, track, deadline, remote, free) → the same SQL. Show the parsed filters to the user so it is debuggable.
- v3: vector search over descriptions for “something like X”.
- Do not lead the product with “AI-powered”. Trust and freshness win.

### Phases

**Phase 1 — now (done):** design system, one-pager, paths, directory, event/city/organiser pages, submission form UI, OG, SEO.

**Phase 2 — 2 to 4 weeks:** Supabase schema + RLS; move `lib/events.ts` to the DB; admin review queue; organiser submit → publish; auth + saved events; deadline reminders; analytics.

**Phase 3 — 1 to 2 months:** ingestion worker (scrapers), flyer inbox, city/track SEO pages with real volume, organiser claims, weekly digest.

**Phase 4 — only if organisers ask:** submissions and judging (a different product), team formation, profiles.

### Non-goals for v1

- No team matching, no chat, no profiles feed.
- No judging/scoring.
- No native app.
- No Algolia, no vector DB, no recommendation engine.
- No city subdomains.
- No payments.

---

## 8. Decisions for the call

1. **Directory or submission platform?** The hero promises submission links and teams. Building those triples the schema and the surface. My recommendation: v1 is a directory + organiser publishing; earn the right to own submissions.
2. **Is the 6-digit code the canonical URL forever?** It is today. Readable slugs (`/event/lagos-build-weekend`) are better for humans and SEO, but the code is better for sharing. Options: keep code canonical; or slug canonical + code as a short link that redirects. Redirects need a server or a static alias.
3. **Budget:** $0 (Cloudflare + static) vs $25–45/mo (Vercel + Supabase). This decides hosting.
4. **Ingestion:** organiser-first (my recommendation) vs scraper-first. Who reviews listings, and how fast?
5. **WhatsApp:** link-only community vs a flyer inbox/bot. The latter is a moat but adds Meta API costs and ops.
6. **Coverage claim:** is “All 36 states and the FCT” real at launch, or should the copy say “across Nigeria” until coverage exists?
7. **Design:** keep the CSS kit + prefixed Tailwind hybrid, or migrate fully to Tailwind/shadcn later? The kit gives the page its character; shadcn would flatten it.

## 9. What I would ask ChatGPT

- Sanity-check the Postgres schema for an events directory with ingestion and claims.
- Critique the short-code vs slug canonical decision.
- Design the organiser review queue (states, roles, duplicate detection).
- Propose the ingestion pipeline for flyers (vision model, schema, confidence, human review).
- Propose the FTS query + ranking for Nigerian city/track search, including `unaccent` and synonyms.
- Pressure-test the hosting choice and the subdomain plan.
- Estimate the phase-2 build in days, not vibes.

---

## 10. Appendix — seed data

| Code | Event | City | Dates | Deadline | Prize (seed) | Tracks |
|---|---|---|---|---|---|---|
| 402917 | Lagos Build Weekend | Lagos | 12–14 Feb 2027 | 22 Jan 2027 | ₦2,500,000 | Fintech, Payments, Identity |
| 581204 | Kano Agri Code | Kano | 20–21 Feb 2027 | 29 Jan 2027 | ₦1,800,000 | Agriculture, Data, Logistics |
| 736450 | Abuja Health Hack | Abuja | 26–28 Feb 2027 | 05 Feb 2027 | ₦3,000,000 | Health, Access, Records |
| 629183 | Energy Sprint | Port Harcourt | 05–07 Mar 2027 | 12 Feb 2027 | ₦2,000,000 | Energy, Grid, Metering |
| 318775 | Open Source Sprint | Remote | 12–19 Mar 2027 | 26 Feb 2027 | ₦1,000,000 | Open source, Tooling, Docs |

All seed values (organisers, prizes, schedules, eligibility) are placeholders to be replaced by real listings.

### Copy deck (exact strings on the page)

- **H1:** Every hackathon in Nigeria
- **Lead:** Find what’s open, join a team and send one submission link judges can open. All 36 states and the FCT, on one calendar.
- **Pill:** 2027 season · See what’s open
- **Primary CTA:** Find a hackathon
- **Secondary CTA:** Host a hackathon
- **Directory H1:** Open hackathons
- **Directory lead:** Every open call in Nigeria, sorted by deadline. Filter by city or track.
- **Close H2:** Find your next hackathon
- **Close line:** All 36 states and the FCT, one calendar.
- **Footer lede:** Nigeria’s hackathon calendar, from open call to results.
- **Organiser H1:** Host a hackathon
- **Organiser lead:** Post the call. We review it, publish it and put it in the calendar.

### Verified commands

```bash
npm run dev      # localhost:3000
npm run build    # out/
python scripts/make-og.py   # regenerate /og/*.jpg
```

### Current environment

- Node 26, npm 11
- Next 15.5.29, React 19.1, TypeScript 5.7
- Tailwind 3.4.17 (`prefix: "tw-"`, `preflight: false`)
- Dev server on port 3000, running in the background
