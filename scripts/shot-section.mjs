/*
  A single-element screenshot over CDP, for checking one section at a time.

    node scripts/shot-section.mjs --url http://127.0.0.1:3000/ --selector "#map" \
      --out shots/map-section.png [--w 1440] [--h 900] [--pad 0] [--wait 1200]

  Uses the local Chrome (CHROME_PATH to override), headless, its own profile under
  .taste-skill/chrome-section. No dependencies: Node's WebSocket talks CDP.
*/
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};

const url = arg("url", "http://127.0.0.1:3000/");
const selector = arg("selector", "#map");
const out = arg("out", "shots/section.png");
const width = Number(arg("w", 1440));
const height = Number(arg("h", 900));
const pad = Number(arg("pad", 0));
const wait = Number(arg("wait", 1200));
const scale = Number(arg("scale", 1));

const findChrome = () => {
  const local = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "Google/Chrome/Application/chrome.exe")
    : null;
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    local,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ];
  return candidates.find((p) => p && fs.existsSync(p));
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const chrome = findChrome();
if (!chrome) throw new Error("no Chrome found (set CHROME_PATH)");

const profile = path.join(process.cwd(), ".taste-skill", "chrome-section");
fs.mkdirSync(profile, { recursive: true });
fs.rmSync(path.join(profile, "DevToolsActivePort"), { force: true });

const child = spawn(
  chrome,
  [
    "--headless=new",
    `--user-data-dir=${profile}`,
    "--remote-debugging-port=0",
    "--no-first-run",
    "--no-default-browser-check",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    `--window-size=${width},${height}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);

let port = 0;
for (let i = 0; i < 100 && !port; i += 1) {
  await sleep(100);
  try {
    const lines = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n");
    port = Number(lines[0]);
  } catch {
    /* Chrome is still starting */
  }
}
if (!port) throw new Error("Chrome did not open its debugging port");

const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((item) => item.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

let nextId = 0;
const pending = new Map();
ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = (nextId += 1);
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: scale,
    mobile: false,
  });
  if (argv.includes("--reduced")) {
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
  }
  await send("Page.navigate", { url });
  await sleep(1800);
  await send("Runtime.evaluate", {
    expression: "document.fonts ? document.fonts.ready.then(() => true) : true",
    awaitPromise: true,
  });
  await sleep(wait);

  const rect = await send("Runtime.evaluate", {
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: "start" });
      const r = el.getBoundingClientRect();
      const probe = {};
      for (const sel of ["#map", ".map .wrap", ".map__head", ".map__body", ".map__index", ".nga", ".nga__svg"]) {
        const node = document.querySelector(sel);
        if (!node) continue;
        const b = node.getBoundingClientRect();
        const s = getComputedStyle(node);
        probe[sel] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height),
                       display: s.display, aspect: s.aspectRatio, overflow: s.overflow, position: s.position };
      }
      return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height,
               docH: document.documentElement.scrollHeight,
               overflowX: document.documentElement.scrollWidth - window.innerWidth, probe };
    })()`,
    returnByValue: true,
  });
  const box = rect.result.value;
  if (!box) throw new Error(`no element for ${selector}`);
  console.log(JSON.stringify(box.probe, null, 1));
  await sleep(wait);

  const hover = arg("hover", "");
  if (hover) {
    const target = await send("Runtime.evaluate", {
      expression: `(() => {
        const el = document.querySelector(${JSON.stringify(hover)});
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`,
      returnByValue: true,
    });
    const point = target.result.value;
    if (!point) throw new Error(`no hover target for ${hover}`);
    await send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: point.x,
      y: point.y,
      button: "none",
      pointerType: "mouse",
    });
    await sleep(500);
  }

  const shot = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    clip: {
      x: Math.max(0, box.x - pad),
      y: Math.max(0, box.y - pad),
      width: box.w + pad * 2,
      height: box.h + pad * 2,
      scale: 1,
    },
  });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(shot.data, "base64"));
  console.log(`${out} ${Math.round(box.w)}x${Math.round(box.h)} at y=${Math.round(box.y)} (doc ${box.docH}, overflowX ${box.overflowX})`);
} finally {
  try {
    await send("Browser.close");
  } catch {
    /* already gone */
  }
  ws.close();
  child.kill();
}
