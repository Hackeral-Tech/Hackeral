/**
 * Builds lib/nigeria.ts: the projected Nigeria outline and the city nodes the
 * landing map draws. The dot field itself is a clipped SVG pattern, so the
 * outline is the only geometry that ships.
 *
 * GeoJSON: geoBoundaries gbOpen NGA ADM0 (simplified). It is downloaded into
 * .taste-skill/geo/ the first time and reused after that. Re-run:
 *   node scripts/build-map-data.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const INPUT = path.join(ROOT, ".taste-skill", "geo", "nga-adm0.geojson");
const OUTPUT = path.join(ROOT, "lib", "nigeria.ts");
const SOURCE =
  "https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/NGA/ADM0/geoBoundaries-NGA-ADM0_simplified.geojson";

const W = 1000;
const H = 800;
const PAD = 34;
const TOLERANCE = 1.2;

if (!fs.existsSync(INPUT)) {
  fs.mkdirSync(path.dirname(INPUT), { recursive: true });
  const response = await fetch(SOURCE);
  if (!response.ok) throw new Error(`boundary download failed: ${response.status}`);
  fs.writeFileSync(INPUT, await response.text(), "utf8");
  console.log(`downloaded ${path.relative(ROOT, INPUT)}`);
}

const raw = JSON.parse(fs.readFileSync(INPUT, "utf8"));
const feature = raw.features[0];
const geometry = feature.geometry;

const rings =
  geometry.type === "Polygon"
    ? [geometry.coordinates[0]]
    : geometry.coordinates.map((polygon) => polygon[0]);

/* the mainland is the largest ring; the creeks and islands are left out on purpose */
const ring = rings.sort((a, b) => b.length - a.length)[0];

const mercX = (lon) => (lon * Math.PI) / 180;
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

const projected = ring.map(([lon, lat]) => [mercX(lon), mercY(lat)]);
const xs = projected.map((p) => p[0]);
const ys = projected.map((p) => p[1]);
const minX = Math.min(...xs);
const maxX = Math.max(...xs);
const minY = Math.min(...ys);
const maxY = Math.max(...ys);

const scale = Math.min((W - PAD * 2) / (maxX - minX), (H - PAD * 2) / (maxY - minY));
const padX = (W - (maxX - minX) * scale) / 2;
const padY = (H - (maxY - minY) * scale) / 2;

const toPoint = ([lon, lat]) => [
  (mercX(lon) - minX) * scale + padX,
  (maxY - mercY(lat)) * scale + padY,
];

const screenRing = ring.map(toPoint);
const round = (n) => Math.round(n * 10) / 10;

/* ---- Ramer-Douglas-Peucker, so the inline path stays a few KB ------------- */
const distanceToSegment = ([px, py], [ax, ay], [bx, by]) => {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  if (!length) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / length;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

const rdp = (points, epsilon) => {
  if (points.length < 3) return points;
  let farthest = 0;
  let index = -1;
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = distanceToSegment(points[i], points[0], points[points.length - 1]);
    if (d > farthest) {
      farthest = d;
      index = i;
    }
  }
  if (farthest <= epsilon) return [points[0], points[points.length - 1]];
  return [
    ...rdp(points.slice(0, index + 1), epsilon).slice(0, -1),
    ...rdp(points.slice(index), epsilon),
  ];
};

const simplified = rdp(screenRing, TOLERANCE);
const outline =
  simplified.map(([x, y], i) => `${i === 0 ? "M" : "L"}${round(x)} ${round(y)}`).join("") + "Z";

/* ---- the cities the map indexes ------------------------------------------ */
/* side = where the name sits relative to the dot: r, l, t, b */
const CITIES = [
  { id: "lagos", name: "Lagos", lon: 3.3792, lat: 6.5244, side: "r", hub: true },
  { id: "ibadan", name: "Ibadan", lon: 3.947, lat: 7.3775, side: "r" },
  { id: "abuja", name: "Abuja", lon: 7.3986, lat: 9.0765, side: "l", hub: true },
  { id: "kano", name: "Kano", lon: 8.592, lat: 12.0022, side: "r" },
  { id: "kaduna", name: "Kaduna", lon: 7.4388, lat: 10.5267, side: "l" },
  { id: "jos", name: "Jos", lon: 8.8583, lat: 9.8965, side: "r" },
  { id: "maiduguri", name: "Maiduguri", lon: 13.1571, lat: 11.8311, side: "l" },
  { id: "sokoto", name: "Sokoto", lon: 5.2476, lat: 13.0059, side: "r" },
  { id: "port-harcourt", name: "Port Harcourt", lon: 7.0498, lat: 4.8156, side: "r" },
  { id: "enugu", name: "Enugu", lon: 7.5105, lat: 6.4584, side: "r" },
  { id: "benin-city", name: "Benin City", lon: 5.6037, lat: 6.335, side: "l" },
  { id: "uyo", name: "Uyo", lon: 7.921, lat: 5.0378, side: "l" },
];

const cities = CITIES.map((city) => {
  const [x, y] = toPoint([city.lon, city.lat]).map(round);
  return { id: city.id, name: city.name, x, y, side: city.side, hub: city.hub };
});

const byId = Object.fromEntries(cities.map((c) => [c.id, c]));

/* ---- routes: the long arcs that carry the call traffic -------------------- */
/* bow is a share of the chord; alternating signs keep the arcs from stacking */
const ROUTES = [
  { from: "lagos", to: "abuja", bow: 0.2 },
  { from: "lagos", to: "enugu", bow: -0.18 },
  { from: "abuja", to: "kano", bow: 0.16 },
  { from: "abuja", to: "port-harcourt", bow: 0.22 },
  { from: "port-harcourt", to: "uyo", bow: -0.24 },
  { from: "kano", to: "maiduguri", bow: 0.18 },
  { from: "abuja", to: "jos", bow: -0.3 },
  { from: "lagos", to: "ibadan", bow: 0.34 },
];

const routes = ROUTES.map((route) => {
  const a = byId[route.from];
  const b = byId[route.to];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const cx = (a.x + b.x) / 2 + (-dy / len) * len * route.bow;
  const cy = (a.y + b.y) / 2 + (dx / len) * len * route.bow;
  return {
    from: route.from,
    to: route.to,
    d: `M${a.x} ${a.y}Q${round(cx)} ${round(cy)} ${b.x} ${b.y}`,
  };
});

/* a call can come from anywhere, so one node sits off the country's east edge */
const remote = (() => {
  const x = 936;
  const y = 612;
  const abuja = byId.abuja;
  const dx = x - abuja.x;
  const dy = y - abuja.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = -0.16;
  const cx = (abuja.x + x) / 2 + (-dy / len) * len * bow;
  const cy = (abuja.y + y) / 2 + (dx / len) * len * bow;
  return { x, y, d: `M${abuja.x} ${abuja.y}Q${round(cx)} ${round(cy)} ${x} ${y}` };
})();

const output = `/* Generated by scripts/build-map-data.mjs. Do not edit by hand.
   Outline: geoBoundaries NGA ADM0 (simplified), Web Mercator, ${W}x${H},
   Ramer-Douglas-Peucker at ${TOLERANCE}. */

export const MAP_W = ${W};
export const MAP_H = ${H};

export const NIGERIA_PATH =
  "${outline}";

export type MapCity = {
  id: string;
  name: string;
  x: number;
  y: number;
  side: "r" | "l" | "t" | "b";
  hub?: boolean;
};

export const MAP_CITIES: MapCity[] = ${JSON.stringify(cities, null, 2)};

export const MAP_ROUTES = ${JSON.stringify(routes, null, 2)};

export const MAP_REMOTE = ${JSON.stringify(remote)};
`;

fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(OUTPUT, output, "utf8");

console.log(
  `outline ${ring.length} -> ${simplified.length} points, ${cities.length} cities, ${routes.length} routes`,
);
console.log(`wrote ${path.relative(ROOT, OUTPUT)} (${(output.length / 1024).toFixed(1)} KB)`);
