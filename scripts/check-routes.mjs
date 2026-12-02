/* Every internal path in the app, checked against the routes that actually exist.
 *
 * Run with `node scripts/check-routes.mjs`. It reads the App Router directory for pages and
 * route handlers, then scans every source file for `href`, `redirect()` and `router.push()`
 * targets and reports the ones that would 404. Anchors are checked against the ids that
 * exist in the page they point at.
 *
 * This exists because "check all paths work" is otherwise a manual walk through twenty
 * pages, most of which are behind auth. */

import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = process.cwd();

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

const appFiles = walk(join(root, "app"));
const libFiles = existsSync(join(root, "lib")) ? walk(join(root, "lib")) : [];

/** `/admin/engine/candidate/[id]` -> `^/admin/engine/candidate/[^/]+$` */
function toRegex(route) {
  const segments = route.split("/").filter(Boolean);
  const pattern = segments
    .map((segment) => {
      if (/^\[\[\.\.\..+\]\]$/.test(segment)) return "(?:.*)?";
      if (/^\[\.\.\..+\]$/.test(segment)) return ".*";
      if (/^\[.+\]$/.test(segment)) return "[^/]+";
      if (/^\(.+\)$/.test(segment)) return null; // route group: no URL segment
      return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .filter((part) => part !== null)
    .join("/");
  return new RegExp(`^/${pattern}$`);
}

/** `app/admin/engine/candidate/[id]/page.tsx` -> `/admin/engine/candidate/[id]` */
function routeFromFile(file, fileName) {
  const parts = relative(join(root, "app"), file).split(sep);
  if (parts[parts.length - 1] === fileName) parts.pop();
  return parts.length ? `/${parts.join("/")}` : "/";
}

const pages = appFiles
  .filter((file) => file.endsWith(`${sep}page.tsx`))
  .map((file) => routeFromFile(file, "page.tsx"))
  .sort();

/** Next's file-convention routes that are not page.tsx. */
const conventions = [
  ["app/robots.ts", "/robots.txt"],
  ["app/sitemap.ts", "/sitemap.xml"],
  ["app/icon.png", "/icon.png"],
]
  .filter(([file]) => existsSync(join(root, file)))
  .map(([, route]) => route);

const apiRoutes = appFiles
  .filter((file) => file.endsWith(`${sep}route.ts`))
  .map((file) => routeFromFile(file, "route.ts"))
  .sort();

const allRoutes = [...pages, ...conventions, ...apiRoutes];
const matchers = allRoutes.map((route) => ({ route, regex: toRegex(route) }));

/** Ids present on each page, for anchor checks. */
const pageIds = new Map();
for (const file of appFiles.filter((candidate) => candidate.endsWith(`${sep}page.tsx`) || candidate.endsWith(`${sep}layout.tsx`))) {
  const route = file.endsWith(`${sep}page.tsx`) ? routeFromFile(file, "page.tsx") : "/";
  const source = readFileSync(file, "utf8");
  const ids = new Set([...source.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]));
  const key = route ? `/${route}` : "/";
  pageIds.set(key, new Set([...(pageIds.get(key) ?? []), ...ids]));
}

const sources = [...appFiles, ...libFiles].filter((file) => /\.(tsx?|mdx?)$/.test(file));
const targets = [];

for (const file of sources) {
  const source = readFileSync(file, "utf8");
  const relativePath = relative(root, file);

  const patterns = [
    /\bhref=["'](\/[^"'`]*)["']/g,
    /href=\{`(\/[^`]*)`\}/g,
    /\bredirect\(`?["']?(\/[^"'`)]*)/g,
    /\brouter\.push\(`?["']?(\/[^"'`)]*)/g,
    /\brevalidatePath\(`?["']?(\/[^"'`)]*)/g,
    /\bfetch\(\s*["'](\/api\/[^"'`]*)/g,
    /\bfetch\(\s*`(\/api\/[^`]*)/g,
  ];

  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      targets.push({ file: relativePath, raw: match[1] });
    }
  }
}

let problems = 0;
const checked = new Set();

for (const { file, raw } of targets) {
  const target = raw.replace(/\$\{[^}]*\}/g, "x").trim();
  if (!target.startsWith("/")) continue;
  if (checked.has(target)) continue;
  checked.add(target);

  const [pathname, hash] = target.split("#");
  const clean = pathname.split("?")[0].replace(/\/$/, "") || "/";

  const match = matchers.find((candidate) => candidate.regex.test(clean) || candidate.regex.test(`${clean}/`));
  if (!match) {
    console.log(`MISSING ROUTE  ${target.padEnd(42)} (in ${file})`);
    problems += 1;
    continue;
  }

  if (hash) {
    const page = match.route.includes("__") ? null : match.route;
    const ids = pageIds.get(page ?? "");
    if (ids && !ids.has(hash) && !hash.startsWith("top")) {
      console.log(`MISSING ANCHOR ${target.padEnd(42)} (in ${file}) — no id="${hash}" on ${page}`);
      problems += 1;
    }
  }
}

/* Public assets referenced with a leading slash. */
const assetPattern = /\b(?:src|content)=["'](\/[^"'`]+\.(?:svg|png|jpg|jpeg|webp|ico|css|js))["']/g;
for (const file of sources) {
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(assetPattern)) {
    const asset = match[1].split("?")[0];
    if (!existsSync(join(root, "public", asset))) {
      console.log(`MISSING ASSET  ${asset.padEnd(42)} (in ${relative(root, file)})`);
      problems += 1;
    }
  }
}

console.log(
  `\n${pages.length} pages · ${apiRoutes.length} route handlers · ${checked.size} internal targets checked · ${problems} problem(s)`,
);

if (problems > 0) process.exitCode = 1;
