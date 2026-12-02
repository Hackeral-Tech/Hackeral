import { getApps, initializeApp, cert, applicationDefault, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getAuth, type Auth } from "firebase-admin/auth";

/** Vercel stores the service account as one string; a pasted JSON file can
 *  contain literal newlines inside private_key, which is invalid JSON. Escape
 *  newlines only inside quoted strings, then parse. */
function escapeNewlinesInStrings(json: string) {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const char of json) {
    if (escaped) {
      out += char;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      out += char;
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      out += char;
      continue;
    }
    if (inString && (char === "\n" || char === "\r")) {
      out += "\\n";
      continue;
    }
    out += char;
  }
  return out;
}

function parseServiceAccount(raw: string) {
  let value = raw.trim().replace(/^\uFEFF/, "");
  if (value.startsWith("FIREBASE_SERVICE_ACCOUNT_KEY=")) {
    value = value.slice("FIREBASE_SERVICE_ACCOUNT_KEY=".length).trim();
  }

  // A JSON string containing JSON (double-encoded), or a quoted paste.
  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      const inner = JSON.parse(value);
      if (typeof inner === "string") value = inner.trim();
    } catch {
      /* keep original */
    }
  }

  // Escaped quotes from a shell/JSON paste.
  if (value.includes('\\"type\\"') && !value.includes('"type"')) {
    value = value.replace(/\\"/g, '"');
  }

  const candidates = [value, value.replace(/\\n/g, "\n"), escapeNewlinesInStrings(value)];
  for (const candidate of candidates) {
    try {
      let parsed = JSON.parse(candidate) as unknown;
      if (typeof parsed === "string") parsed = JSON.parse(parsed);
      const object = parsed as { private_key?: string; client_email?: string; project_id?: string };
      if (object.private_key && object.client_email) return object;
    } catch {
      /* try next */
    }
  }

  try {
    const decoded = Buffer.from(value, "base64").toString("utf8");
    const parsed = JSON.parse(decoded) as { private_key?: string; client_email?: string; project_id?: string };
    if (parsed.private_key && parsed.client_email) return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

function getAdminApp(): App | null {
  if (getApps().length) return getApps()[0];

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (raw) {
    const creds = parseServiceAccount(raw.trim());
    if (!creds) {
      console.error("Firebase Admin: FIREBASE_SERVICE_ACCOUNT_KEY is not valid JSON.", {
        length: raw.length,
        first: raw.slice(0, 1),
        last: raw.slice(-1),
        hasPrivateKey: raw.includes("private_key"),
        hasBeginKey: raw.includes("BEGIN PRIVATE KEY"),
        hasType: raw.includes('"type"'),
        masked: raw.includes("[SENSITIVE]"),
      });
      return null;
    }
    try {
      return initializeApp({
        credential: cert({
          projectId: creds.project_id,
          clientEmail: creds.client_email,
          privateKey: creds.private_key,
        }),
        projectId: creds.project_id,
      });
    } catch (error) {
      console.error("Firebase Admin: initializeApp failed.", error);
      return null;
    }
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    try {
      return initializeApp({ credential: applicationDefault() });
    } catch {
      return null;
    }
  }

  return null;
}

export function firebaseAdminConfigured() {
  return Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS);
}

export function adminDb(): Firestore | null {
  const app = getAdminApp();
  return app ? getFirestore(app) : null;
}

export function adminAuth(): Auth | null {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}
