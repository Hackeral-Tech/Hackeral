# Hackeral — architecture

## Shape

- **Next.js 15 App Router** on Vercel. Public pages are server-rendered; mutations are server actions.
- **Firebase Auth** for identity. The browser signs in with an email link or Google, exchanges the ID token for a `__session` cookie via `/api/auth/session`, and the server verifies that cookie with the Firebase Admin SDK.
- **Firestore** for all product data. The browser never reads Firestore directly; `firestore.rules` denies client access and every query runs through the Admin SDK.
- **Backblaze B2** for images. `/api/uploads/presign` (admin only) signs a PUT; the browser uploads directly; `coverUrl` is stored on the event.
- **Gemini** extracts events from pages and parses natural-language search. If absent, extraction/search fall back to deterministic behaviour.
- **Exa / Tavily / Brave / Firecrawl** discover candidate URLs. Firecrawl also fetches JS-heavy pages.

## Approval gate

```
organiser form ─┐
discovery ──────┼─> submissions / ingestionItems / draft events
web extraction ─┘                 │
                                  ▼
                         /admin or /admin/events
                                  │  approve
                                  ▼
                         events { status: published }
                                  │
                                  ▼
                    public directory / event page / sitemap
```

Nothing is public until an admin approves it. Discovery and extraction never write a published event.

## Collections

| Collection | Purpose |
|---|---|
| `events` | published + draft listings; `status` controls visibility |
| `profiles` | role (`builder` / `organizer` / `admin`) |
| `savedEvents` | `${uid}_${eventId}` with stage and notes |
| `prepTasks` | per-user checklist items |
| `drafts` | submission drafts |
| `submissions` | organiser form queue |
| `ingestionItems` | extracted web pages awaiting review |
| `discoveryCandidates` | raw URLs from providers |
| `discoveryQueries` | saved searches run by cron |
| `ingestionSources` | optional URLs fetched by cron |

## Routes

- Public: `/`, `/hackathons`, `/event/[code]`, `/cities/[city]`, `/organisers/[slug]`, `/search`, `/submit`
- Auth: `/login`, `/auth/callback`, `/api/auth/session`, `/auth/signout`
- User: `/dashboard`, `/dashboard/drafts/*`
- Admin: `/admin`, `/admin/events`, `/admin/discover`
- Machine: `/api/search`, `/api/cron/discover`, `/api/cron/ingest`, `/api/uploads/presign`, `/sitemap.xml`
