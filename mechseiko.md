# Hackeral — setup checklist

**Live:** https://hackeral.tech · https://hackeral.vercel.app
**Backend:** Firebase Auth + Firestore · **Images:** Backblaze B2
**Status:** code is ready; the public directory is empty until Firebase is connected and an event is approved.

> This project no longer uses Supabase. If your editor still shows Supabase notes, close and reopen `README.md` — this is the current file.

Already built: email/password + Google + GitHub auth, signup, password reset, Firestore data layer, approval gate, organiser submissions, Exa discovery, Gemini extraction, admin queues, drafts/tracker, B2 presigned upload UI, Security Rules, `hackeral.tech`.

Everything below is **yours to do**, in order.

---

## 1. Create the Firebase project

1. Go to **https://console.firebase.google.com** → **Add project**.
2. Name it `hackeral` (the project ID can be `hackeral-xxxxx`).
3. Google Analytics is optional; turn it off if you want fewer steps.
4. **Create project**.

### 1.1 Add the web app

1. On the project overview, click the **`</>`** (Web) icon.
2. App nickname: `Hackeral web`. Do **not** enable Hosting.
3. **Register app**. Copy the `firebaseConfig` values — you need `apiKey`, `authDomain`, `projectId`, `appId`, `messagingSenderId`.

### 1.2 Enable the three providers

**Build → Authentication → Get started.**

**Email/Password**
- Enable **Email/Password**. Keep “Email link” off unless you want magic links too.
- This powers signup, login, password reset and verification.

**Google**
- Enable **Google**.
- Pick a support email.
- Save.

**GitHub**
- Enable **GitHub**.
- Firebase shows a callback URL like:
  `https://<project-id>.firebaseapp.com/__/auth/handler`
  > GitHub's **Redirect URI** is this Firebase handler, **not** `https://hackeral.tech/auth/callback`.
  > Copy it from Firebase → Authentication → Sign-in method → GitHub.
- Open **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**:
  - Application name: `Hackeral`
  - Homepage URL: `https://hackeral.tech`
  - Authorization callback URL: the Firebase callback above
- Create it, then copy the **Client ID** and generate a **Client Secret**.
- Paste both into Firebase’s GitHub provider and **Save**.

### 1.3 Authorized domains

**Authentication → Settings → Authorized domains.** Add:

- `localhost` (already there)
- `hackeral.tech`
- `www.hackeral.tech`
- `hackeral.vercel.app`

Without these, Google/GitHub popups and email links fail.

### 1.4 Create Firestore

1. **Build → Firestore Database → Create database**.
2. Choose **Production mode** (the repo’s rules will replace the defaults).
3. Location: `eur3` (Europe) is the safest for Nigeria. **This cannot be changed later.**
4. Create.

### 1.5 Service account (server access)

1. **Project settings → Service accounts → Generate new private key**.
2. A JSON file downloads. Keep it out of git.
3. You will paste the whole JSON as **one line** into `FIREBASE_SERVICE_ACCOUNT_KEY`.

### 1.6 Add the Vercel environment variables

**Vercel → project `hackeral` → Settings → Environment Variables.** Add to **Production** and **Preview**:

```
NEXT_PUBLIC_SITE_URL=https://hackeral.tech

NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=

FIREBASE_SERVICE_ACCOUNT_KEY={"type":"service_account","project_id":"...","private_key_id":"...","private_key":"-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n","client_email":"...","client_id":"...","auth_uri":"...","token_uri":"...","auth_provider_x509_cert_url":"...","client_x509_cert_url":"..."}
```

The five `NEXT_PUBLIC_*` values come from `firebaseConfig`. The service-account value is the **entire downloaded JSON** on one line — Vercel handles long values.

Redeploy after adding them.

### Vercel's `NEXT_PUBLIC_` warning

Vercel may warn on `NEXT_PUBLIC_FIREBASE_APP_ID` or `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` because the name ends in `_ID`. The Firebase web config is **public by design**:

- Keep the `NEXT_PUBLIC_` prefix. Removing it breaks the browser SDK.
- Set these to **Config** (not Sensitive): API key, auth domain, project ID, app ID, sender ID, site URL.
- Only `FIREBASE_SERVICE_ACCOUNT_KEY`, `B2_APP_KEY`, `RESEND_API_KEY`, `AI_API_KEY`, `EXA_API_KEY`, and `CRON_SECRET` are Sensitive.
- Restrict the Firebase API key in Google Cloud → APIs & Services → Credentials: HTTP referrers `hackeral.tech`, `www.hackeral.tech`, `hackeral.vercel.app`, `localhost:3000`; API restrictions: Identity Toolkit.
| Variable | Vercel type |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Config |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Config |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Config |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Config |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Config |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | **Secret** |
| `AI_API_KEY`, `EXA_API_KEY`, `RESEND_API_KEY`, `B2_APP_KEY`, `CRON_SECRET` | **Secret** |
| `B2_ENDPOINT`, `B2_REGION`, `B2_BUCKET`, `B2_KEY_ID`, `B2_PUBLIC_URL` | Config |

Do not toggle a variable back and forth. Set the type once, save, then redeploy.

### 1.7 Deploy the Security Rules

From this folder:

```bash
npm i -g firebase-tools
firebase login
firebase use --add        # choose the project, alias it "default"
firebase deploy --only firestore:rules,firestore:indexes
```

`firestore.rules` denies all direct browser access. The Next.js server uses the Admin SDK; the browser only uses Firebase Auth.

### 1.8 First account + admin

1. Open `https://hackeral.tech/signup`.
2. Create an account with email/password, Google, or GitHub.
3. Open **Firebase Console → Firestore → `profiles` → your document** and set:

```
role: "admin"
email: "mechseiko@gmail.com"
fullName: "Abdulqoyum Amuda"
```

4. Reload `https://hackeral.tech/admin`. You should see Moderation.

### 1.9 Test auth

- [ ] Email/password signup → verification email arrives.
- [ ] Sign out → email/password login.
- [ ] Forgot password → reset email → new password.
- [ ] Google popup.
- [ ] GitHub popup.
- [ ] `profiles/{uid}` exists with `role: "builder"` for a normal user.

Firebase Auth sends verification and reset emails from its own domain. Customize the wording under **Authentication → Templates**.

---

## 2. Backblaze B2 (images and flyers)

1. Create an account at **https://www.backblaze.com/cloud-storage**.
2. **B2 Cloud Storage → Buckets → Create a Bucket**:
   - Name: `hackeral-images`
   - Files: **Public** if your card can take the $1 verification (credited), or **Private** to avoid paying — private images are served through `/api/images/...`.
   - Encryption: optional
3. **Application Keys → Add a New Application Key**:
   - Name: `hackeral-vercel`
   - Access: only `hackeral-images`
   - Permissions: **Read and Write**
   - Copy the `keyID` and `applicationKey` once.
4. **Bucket → CORS Rules** (or the equivalent S3 CORS setting). Use:

```json
[
  {
    "corsRuleName": "hackeral-web",
    "allowedOrigins": [
      "https://hackeral.tech",
      "https://www.hackeral.tech",
      "https://hackeral.vercel.app",
      "http://localhost:3000"
    ],
    "allowedOperations": ["s3_put"],
    "allowedHeaders": ["*"],
    "maxAgeSeconds": 3600
  }
]
```

5. Copy the bucket’s **Friendly URL**, e.g.
   `https://f004.backblazeb2.com/file/hackeral-images`
   (or set up `images.hackeral.tech` as a CNAME to `f004.backblazeb2.com` and use
   `https://images.hackeral.tech/file/hackeral-images`).
6. Add to Vercel:

```
B2_ENDPOINT=https://s3.us-west-004.backblazeb2.com
B2_REGION=us-west-004
B2_BUCKET=hackeral-images
B2_KEY_ID=
B2_APP_KEY=
B2_PUBLIC_URL=https://f004.backblazeb2.com/file/hackeral-images
B2_PRIVATE=false        # true for a private bucket with signed image URLs
```

The endpoint region must match the bucket (`us-west-004`, `eu-central-003`, etc. — see bucket details). `B2_PUBLIC_URL` must include `/file/<bucket>`.

7. Redeploy. In `/admin/events`, open a draft → **Upload** a cover → it goes browser → B2 via a presigned PUT. The app key never reaches the browser.
8. Approve the event. The image is only public once the event is published.

> If uploads fail: check the bucket is public, CORS allows `PUT` from `https://hackeral.tech`, and `B2_PUBLIC_URL` includes `/file/<bucket>`.

---

## 3. Gemini + Exa

1. **Gemini:** https://aistudio.google.com/apikey → create key → `AI_API_KEY`.
   Keep `AI_PROVIDER=gemini`, `AI_MODEL=gemini-2.0-flash`.
2. **Exa:** https://dashboard.exa.ai → API key → `EXA_API_KEY`.
3. Optional fallbacks: `TAVILY_API_KEY`, `BRAVE_API_KEY`, `FIRECRAWL_API_KEY` (Firecrawl also fetches JS-heavy pages).
4. Add saved queries for the daily cron in Firestore → `discoveryQueries`:

```json
{ "query": "Nigeria hackathon 2027 applications open", "enabled": true }
```

5. Or run one live query in `/admin/discover` → **Queue** → approve in `/admin`.

---

## 4. Email

Your DNS is at **Vercel** (the domain was bought there). Cloudflare Email Routing only works if you move nameservers to Cloudflare; don’t do that just for forwarding.

### 4.1 Inbound — `hello@hackeral.tech`

1. Create a free **ImprovMX** account → add `hackeral.tech`.
2. It gives you MX and TXT records. Add them in **Vercel → Domains → hackeral.tech → DNS Records**.
3. Create the alias `hello@hackeral.tech` → your Gmail; verify the destination.

### 4.2 Outbound product email — Resend

1. **Resend → Domains → Add Domain** → `auth.hackeral.tech`.
2. Add the MX, SPF and DKIM records it prints in Vercel DNS.
3. Verify in Resend.
4. Add `RESEND_API_KEY` to Vercel.
5. Product emails (submission received, approved) send from this domain.

### 4.3 Firebase Auth email

Firebase sends verification/reset emails itself, from `noreply@<project>.firebaseapp.com`. Customize the template under **Authentication → Templates**. Resend is not used for Firebase Auth emails.

One SPF record per domain — merge, never duplicate. Optional DMARC:

```
v=DMARC1; p=none; rua=mailto:hello@hackeral.tech
```

---

## 5. Domain, subdomains and email addresses

### Subdomains

| Host | Use | Status |
|---|---|---|
| `hackeral.tech` | The product | **Live** |
| `www.hackeral.tech` | 301 redirect to apex | **Add in Vercel** |
| `images.hackeral.tech` | Public B2 bucket for covers/flyers | Optional, recommended |
| `auth.hackeral.tech` | Resend sending domain only — no website | DNS only |
| `app.hackeral.tech` | Not used. Dashboard stays at `/dashboard`; one origin keeps auth cookies simple | Skip |
| `admin.hackeral.tech` | Not used. Admin stays at `/admin` | Skip |
| `api.hackeral.tech` | Not used. API routes are same-origin under `/api` | Skip |

Keep city and organiser pages as paths (`/cities/lagos`, `/organisers/…`) for SEO. Do not split them onto subdomains.

**To add `www`:** Vercel → Domains → Add `www.hackeral.tech` → set **Redirect to `hackeral.tech`** (301). Vercel issues SSL automatically.

### Email addresses

| Address | Purpose | Provider |
|---|---|---|
| `hello@hackeral.tech` | Public contact, forwarded to Gmail | ImprovMX |
| `support@hackeral.tech` | Optional alias to the same inbox | ImprovMX |
| `no-reply@auth.hackeral.tech` | Product email (submission/approval) | Resend |
| Firebase default sender | Verification/reset | Firebase Auth |
| `mechseiko@gmail.com` | Your admin login / inbox | Google |

Do not create `admin@` or `noreply@hackeral.tech` until you actually need them; every address is another DNS record.

---

## 6. Real listings before launch

There is **no seed data**. The directory stays empty until you approve calls.

- [ ] Add 5–10 real Nigerian hackathons through `/submit`.
- [ ] Or run `/admin/discover` with Exa, Queue, then approve.
- [ ] For each: working apply link, real dates, city/state, organiser, tracks, prize.
- [ ] Approve in `/admin`; confirm `/hackathons` and `/event/[code]`.
- [ ] Archive anything unverified.

---

## 7. Launch checks

- [ ] `/signup`, `/login`, `/dashboard` work on `hackeral.tech`.
- [ ] Google and GitHub popups complete and set a session.
- [ ] `/admin` is admin-only; drafts never appear publicly.
- [ ] A B2 cover uploads and appears in draft review before publish.
- [ ] A submission → approval → email → live page.
- [ ] A discovered URL → queue → approve → original link preserved.
- [ ] 390px and 1440px.
- [ ] Rate limiting on `/submit`, `/api/uploads/presign`, AI routes.
- [ ] Privacy and Terms pages, or remove the links.
- [ ] Sentry + PostHog free tiers.
- [ ] Firestore export/backup.

## 8. What is left for me (the agent)

Only verification that needs your credentials:

- The four auth flows (email/password, Google, GitHub, reset).
- First admin promotion.
- First B2 upload.
- End-to-end submit → approve.

The code is done; these cannot be tested until the Firebase/B2 env exists. Ping me with the deployment after adding env and I’ll run them.

---

## Commands

```bash
npm run dev
npm run build
vercel --prod
firebase deploy --only firestore:rules,firestore:indexes
```

## Environment reference

```
NEXT_PUBLIC_SITE_URL
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_APP_ID
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
FIREBASE_SERVICE_ACCOUNT_KEY
AI_API_KEY
AI_PROVIDER
AI_MODEL
EXA_API_KEY
TAVILY_API_KEY
FIRECRAWL_API_KEY
BRAVE_API_KEY
RESEND_API_KEY
B2_ENDPOINT
B2_REGION
B2_BUCKET
B2_KEY_ID
B2_APP_KEY
B2_PUBLIC_URL
CRON_SECRET
```

## Ecosystem roadmap

Already live: public listings, deadlines and prizes, organiser pages, admin moderation, discovery and submission queues.

Still to build, in rough order:

- [ ] Organizer dashboard — manage a competition, applicants and updates.
- [ ] Payment infrastructure for paid competitions or featured listings.
- [ ] Competition submission API/SDK so organisers can publish from their own site.
- [ ] Browser extension for submitting competitions while browsing.
- [ ] Community contribution tools (suggest an edit, report a dead link).
- [ ] Public read API with documented rate limits and integration examples.