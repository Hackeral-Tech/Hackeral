# Hackeral — setup

The full checklist lives in [../README.md](../README.md). This is the short version.

## Stack

- Next.js 15 App Router on Vercel
- Firebase Auth (email link + Google)
- Firestore (Admin SDK on the server only)
- Backblaze B2 (presigned image uploads)
- Gemini for extraction and query parsing
- Exa / Tavily / Brave / Firecrawl for discovery
- Resend for product email

## 1. Firebase

1. Create a project and a Web app.
2. Enable **Email/Password**, **Google** and **GitHub** (GitHub needs an OAuth App + callback from Firebase).
3. Authorized domains: `localhost`, `hackeral.tech`, `hackeral.vercel.app`.
4. Copy the web config into `NEXT_PUBLIC_FIREBASE_*`.
5. Generate a service account key; put the JSON in `FIREBASE_SERVICE_ACCOUNT_KEY` (one line).
6. Deploy rules:
   ```bash
   firebase use --add
   firebase deploy --only firestore:rules,firestore:indexes
   ```
7. Sign in once, then set `profiles/{uid}.role = "admin"` in Firestore.

`firestore.rules` denies all client reads/writes. The browser never talks to Firestore; the server uses the Admin SDK.

## 2. Backblaze B2

1. Create a public bucket and an application key.
2. Set `B2_*` env (see `.env.example`).
3. Add CORS allowing `PUT` from `https://hackeral.tech`.
4. Upload from `/admin/events` on a draft; `coverUrl` is saved before approval.

## 3. AI and discovery

- `AI_API_KEY` — Gemini.
- One of `EXA_API_KEY`, `TAVILY_API_KEY`, `BRAVE_API_KEY`, `FIRECRAWL_API_KEY`.
- Add `discoveryQueries` docs or run from `/admin/discover`.

## 4. Email

- Inbound: ImprovMX on Vercel DNS, `hello@hackeral.tech` → Gmail.
- Outbound: Resend on `auth.hackeral.tech`; set `RESEND_API_KEY`.
- Firebase Auth sends its own sign-in emails; customize the template in Firebase Console.

## 5. Verify

- `/login` sends a link and completes on `/auth/callback`.
- `/admin` is reachable only as admin.
- A submission is invisible until approved.
- A draft cover uploads to B2 and appears before publish.
- `/hackathons` shows only `status: "published"`.
