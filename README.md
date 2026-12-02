<p align="center">
  <img src="./docs/hero.png" alt="Hackeral — Every hackathon in Nigeria" width="100%" />
</p>

<h1 align="center">Hackeral</h1>

<p align="center">
  <strong>Nigeria’s hackathon calendar.</strong><br />
  Find open calls, track deadlines, prepare a submission and publish a verified listing.
</p>

<p align="center">
  <a href="https://hackeral.tech"><img alt="Live site" src="https://img.shields.io/badge/live-hackeral.tech-dafa9c?style=flat-square" /></a>
  <a href="https://status.hackeral.tech"><img alt="Status" src="https://img.shields.io/badge/status-operational-dafa9c?style=flat-square" /></a>
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-15-000?style=flat-square&logo=nextdotjs&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Firebase" src="https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=black" />
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-dafa9c?style=flat-square" />
</p>

---

## What is Hackeral?

Nigerian hackathons are announced across WhatsApp groups, campus flyers, X threads and Google Forms that close at midnight. Builders miss calls they would have entered; organisers chase submissions across DMs and spreadsheets.

**Hackeral puts every call in one place.** Builders can find what is open, track the ones they care about, keep a preparation checklist and draft their submission. Organisers get a verified listing instead of another flyer lost in a group chat.

Live at **[hackeral.tech](https://hackeral.tech)**. Discovery runs on a schedule: the engine extracts each page, checks the city (or Remote), dates, deadline and duplicates, then publishes what passes — no manual verification per listing.

## What you can do

- **Browse the directory** — filter by city, track, format, year and status, sorted by the nearest deadline.
- **See the map** — the landing page plots open calls by Nigerian city, with remote calls in their own lane, and a “Latest open calls” section with each location.
- **Open an event** — dates, eligibility, prize, venue, tracks, the organiser's apply link and a calendar file.
- **Track a call** — save it, move it through Interested → Preparing → Submitted → Shortlisted → Won/Lost.
- **Prepare** — a checklist per event, plus submission drafts with an AI outline.
- **Have a profile** — a public GitHub-style page at `/u/handle` with avatar, bio, links and public submissions, plus `/dashboard/settings` for your handle, photo, sessions and “sign out of all devices”.
- **Submit a call** — organisers send the details; open calls with real dates publish immediately.
- **Discover** — search the open web with Exa/Tavily/Brave/Firecrawl, extract the page with Gemini, verify and publish through the engine.
- **Run the engine** — `/admin/engine` shows runs, candidates, scores, discovery sources, verification reports and the configuration dials; the moderation queue only holds calls the engine could not verify.

## How publishing works

```
organiser form ─┐
web discovery ──┼─> extraction ─> engine checks
AI extraction ──┘                  │  city / Remote · dates · deadline
                                   │  duplicate · confidence
                                   ▼
                        event { status: "published" }
                                   │
                                   ▼
              directory · event page · sitemap · profile
```

Anything that fails a check stays in the admin queue with the reason; nothing manual is required for the happy path. Firestore Security Rules deny direct browser access; the Next.js server uses the Firebase Admin SDK for every read and write.

The engine itself is staged and deterministic: discover → fetch → extract with quoted evidence → seven verifiers (authenticity, relevance, application, deadline, location, prize, image, duplicate) → a 100-point weighted score → a decision. Publishing, retries, monitoring and lifecycle are separate jobs with locks and run logs; `/api/engine/run` is the daily cron, and `/admin/engine` is the console. Details in [docs/engine.md](docs/engine.md).

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 3 + a custom CSS kit |
| Auth | Firebase Auth — email/password, Google, GitHub |
| Database | Firestore (Admin SDK on the server) |
| Images | Backblaze B2 with presigned uploads |
| AI | Gemini for extraction and natural-language search |
| Discovery | Exa, Tavily, Brave, Firecrawl |
| Email | Resend |
| Hosting | Vercel + `hackeral.tech` |

## Run locally

```bash
git clone https://github.com/Hackeral-Tech/Hackeral.git
cd Hackeral
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

You need Firebase and Backblaze B2 credentials for auth, writes and uploads. Without them the public pages render, sign-in says it is not configured, and the directory stays empty. See [.env.example](.env.example).

Deploy the Firestore rules and indexes:

```bash
firebase use --add
firebase deploy --only firestore:rules,firestore:indexes
```

Useful commands:

```bash
npm run dev        # development
npm run build      # production build
npm test           # engine suite (76 tests)
npx tsc --noEmit   # type-check
vercel --prod      # deploy
```

## Project structure

```
app/
  page.tsx                 marketing home + Nigeria map + latest calls
  hackathons/              public directory
  event/[code]/            event page + tracker actions
  cities/[city]/           city pages
  organisers/[slug]/       organiser pages
  search/                  search UI
  u/[handle]/              public profile
  dashboard/               saved events, checklists, drafts, settings
  admin/                   moderation, engine console, drafts, discovery
  submit/                  organiser form
  api/                     auth session, search, engine jobs, cron, uploads, health
  auth/callback/            Firebase email link handler
components/                header, footer, auth, directory, map, avatar, motion
lib/
  firebase/                admin + browser SDK setup
  db.ts                    Firestore reads
  auth.ts                  session + roles
  profile.ts               handles, public profiles, sessions
  discovery.ts             provider adapters
  ingest.ts                manual fetch + Gemini extraction
  engine/                  discovery, verification, scoring, publishing, jobs
  nigeria.ts               generated map geometry and city nodes
  storage.ts               B2 presigned uploads
tests/                     engine suite (Vitest)
firestore.rules            deny direct client access
firestore.indexes.json
docs/hero.png              README hero
docs/engine.md             engine architecture
```

## Roadmap

Already live: public listings, deadlines and prizes, organiser pages, the auto-publishing engine with verification and monitoring, public profiles, account settings and sessions, and the landing map.

Next:

- Organizer dashboard — manage a competition, applicants and updates.
- Payment infrastructure for paid or featured competitions.
- Competition submission API/SDK so organisers can publish from their own site.
- Browser extension for submitting competitions while browsing.
- Community contribution tools — suggest an edit, report a dead link.
- Public read API with documented rate limits and integration examples.

## Contributing

Issues and pull requests are welcome. Keep changes focused, run `npx tsc --noEmit` and `npm run build` before opening a PR, and never commit service-account JSON or `.env` files.

## License

MIT © 2026 Hackeral. See [LICENSE](LICENSE).
