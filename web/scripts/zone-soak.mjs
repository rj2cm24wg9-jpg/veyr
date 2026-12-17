// Zone soak (GX-A03): load every zone along the benchmark route, return to Hearthfen, repeat; reports
// GPU-resident programs, textures and geometries at each stop, and which code created the textures still alive.
//   node scripts/zone-soak.mjs --laps 3 --tier low --url http://127.0.0.1:4173/ [--out dir] [--budget-textures 1.2]
//   [--load-timeout 300] seconds a zone build may take before the soak stops and names the step it hung on
// HEADLESS under SwiftShader: counts are valid, timings are not.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { open, arg, OX } from "./lib/harness.mjs";
import { withDeadline } from "./lib/deadline.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SPEC = JSON.parse(readFileSync(join(HERE, "bench", "views.json"), "utf8"));
const byId = (id) => SPEC.views.find((v) => v.id === id);
const laps = Number(arg("laps", "3")), tier = arg("tier", "low"), url = arg("url", "http://127.0.0.1:4173/");
const [W, H] = arg("viewport", "1280x720").split("x").map(Number);
const out = arg("out", "soak-out");
const idle = Number(arg("idle", "0"));
const compareDir = arg("compare", "");
const census = process.argv.includes("--census");
const unload = process.argv.includes("--unload");
mkdirSync(join(out, "shots"), { recursive: true });

const h = await open({
  url, width: W, height: H, quality: tier, seed: 1,
  storage: unload ? { "veyrmarch.ff.zoneUnload": "1" } : {},
  query: `?bench=1&freeze=1&seed=1&tier=${tier}`,
});
if (census) {
  // every live GL texture with the first game frame on the stack that created it
  await h.ctx.addInitScript(() => {
    const live = new Map(), size = new Map();
    for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
      const mk = C.prototype.createTexture, rm = C.prototype.deleteTexture;
      C.prototype.createTexture = function () {
        const t = mk.call(this);
        const st = (new Error().stack || "").split("\n").slice(2).map((l) => l.trim()).filter((l) => !/three|node_modules|chunk-|deps\//.test(l)).slice(0, 3).join(" < ");
        live.set(t, st || "three.js internal");
        return t;
      };
      C.prototype.deleteTexture = function (t) { live.delete(t); size.delete(t); return rm.call(this, t); };
      const bind = C.prototype.bindTexture;
      C.prototype.bindTexture = function (k, t) { this.__cur = t; return bind.call(this, k, t); };
      for (const f of ["texImage2D", "texStorage2D", "compressedTexImage2D", "texImage3D", "texStorage3D"]) {
        const o = C.prototype[f];
        if (!o) continue;
        C.prototype[f] = function (...a) {
          const t = this.__cur;
          if (t && !size.has(t)) {
            const img = a.find((x) => x && typeof x === "object" && "width" in x);
            const dims = img ? `${img.width}x${img.height}` : f.startsWith("texStorage") ? `${a[2]}x${a[3]}` : `${a[3]}x${a[4]}`;
            size.set(t, `${f} ${dims} ${img ? img.constructor.name : "raw"}`);
          }
          return o.apply(this, a);
        };
      }
    }
    window.__glTex = () => { const by = {}; for (const t of live.keys()) { const k = size.get(t) || "unsized"; by[k] = (by[k] || 0) + 1; } return { n: live.size, by }; };
  });
}
h.page.setDefaultTimeout(30 * 60000);
await h.enter("Soak");
await h.V("god", true);

const stops = [];
const screenshots = new Map();
// S6: a zone build that never settles used to surface as Playwright's "Resulting promise was garbage collected"
// (or a closed page) with no clue where it stuck. Race it against a deadline and name the pending step instead.
const loadTimeout = Number(arg("load-timeout", "300")) * 1000;
let crashed = false;
h.page.on("crash", () => { crashed = true; console.error("HEADLESS page crashed (renderer process died)"); });
const loadState = async () => crashed ? "page crashed"
  : `zoneLoads ${JSON.stringify(await h.V("zoneLoads"))} loading ${(await h.V("bench")).loading}`;
async function stop(v, label) {
  await withDeadline(h.V("loadZone", v.zone), loadTimeout, `zone load ${v.zone} at ${label}`, loadState);
  await h.page.evaluate(([v, x, p]) => { const g = window.__veyr; g.setHour(v.hour); g.teleport(x, v.z, v.zone); g.face(v.yaw, p); g.arrive(); }, [v, OX[v.zone] + v.x, v.pitch ?? SPEC.pitch]);
  await h.page.waitForFunction(() => window.__veyr.bench().loading <= 0, null, { polling: 250 });
  await h.settle(30);
  const f = await h.V("benchFrame");
  const r = await h.V("resources");
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const s = { label, view: v.id, zone: v.zone, programs: f.programs, textures: f.textures, geometries: f.geometries, loaded: r.loaded,
    sceneTextures: sum(r.textures), sceneGeometries: sum(r.geometries), sceneTexByOwner: r.textures, calls: Object.values(f.passes).reduce((a, p) => a + p.calls, 0),
    glTextures: census ? await h.page.evaluate(() => window.__glTex()) : undefined,
    glBoneTextures: census ? 0 : undefined,
    skeletons: r.skeletons,
    unloadWhy: label.includes(":idle") ? await h.V("unloadWhy") : undefined };
  if (census) {
    const key = "texStorage2D 34836x16 raw";
    s.glBoneTextures = Object.entries(s.glTextures.by).filter(([name]) => name === key).reduce((a, [, n]) => a + n, 0);
  }
  stops.push(s);
  const screenshot = await h.page.screenshot({ path: join(out, "shots", shotName(label)) });
  screenshots.set(label, screenshot.toString("base64"));
  console.error(`HEADLESS ${label} ${v.zone} programs ${s.programs} textures ${s.textures} (scene ${s.sceneTextures}) geometries ${s.geometries} (scene ${s.sceneGeometries}) calls ${s.calls} loaded ${r.loaded.join(",")}${census ? ` gl ${s.glTextures.n} bone-textures ${s.glBoneTextures}` : ""} skeletons ${r.skeletons?.total ?? "n/a"} max-per-actor ${r.skeletons?.maxPerActor ?? "n/a"}`);
  if (s.unloadWhy) console.error(`HEADLESS unloadWhy ${label} ${JSON.stringify(s.unloadWhy)}`);
}
const shotName = (label) => `${label.replace(/[:/]/g, "-")}.png`;
const route = SPEC.traversal.slice(0, -1);
const t0 = (await h.V("bench")).simNow;
await h.page.waitForTimeout(100);
const t1 = (await h.V("bench")).simNow;
if (!(t1 > t0)) throw new Error(`simNow did not advance under ?bench=1&freeze=1 (${t0} -> ${t1})`);
console.error(`HEADLESS simNow advances under ?bench=1&freeze=1 ${t0} -> ${t1}`);
await stop(byId(1), "cold");
for (let lap = 1; lap <= laps; lap++) {
  for (const id of route.slice(1)) await stop(byId(id), `lap${lap}:${id}`);
  await stop(byId(1), `lap${lap}:return`);
  if (idle) { await h.page.waitForTimeout(idle * 1000); await stop(byId(1), `lap${lap}:idle${idle}`); }
}
const cold = stops[0], last = stops[stops.length - 1];
async function pixelDiff(a, b) {
  return h.page.evaluate(async ([a, b]) => {
    const decode = (src) => new Promise((resolve, reject) => {
      const image = new Image();
      const bytes = Uint8Array.from(atob(src), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
      image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
      image.onerror = (error) => { URL.revokeObjectURL(url); reject(error); };
      image.src = url;
    });
    const [ia, ib] = await Promise.all([decode(a), decode(b)]);
    if (ia.width !== ib.width || ia.height !== ib.height) throw new Error("screenshot dimensions differ");
    const canvas = document.createElement("canvas");
    canvas.width = ia.width;
    canvas.height = ia.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("cannot create screenshot comparison canvas");
    ctx.drawImage(ia, 0, 0);
    const da = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(ib, 0, 0);
    const db = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let differingPixels = 0, over16Pixels = 0, maxChannelDelta = 0, sumAbsDelta = 0;
    for (let i = 0; i < da.length; i += 4) {
      let different = false, pixelMaxDelta = 0;
      for (let c = 0; c < 4; c++) {
        const delta = Math.abs(da[i + c] - db[i + c]);
        if (delta) different = true;
        if (delta > maxChannelDelta) maxChannelDelta = delta;
        if (delta > pixelMaxDelta) pixelMaxDelta = delta;
        sumAbsDelta += delta;
      }
      if (different) differingPixels++;
      if (pixelMaxDelta > 16) over16Pixels++;
    }
    const totalPixels = canvas.width * canvas.height;
    return {
      differingPixels, totalPixels, percentDiffering: differingPixels / totalPixels * 100,
      over16Pixels, percentOver16: over16Pixels / totalPixels * 100,
      meanAbsDelta: sumAbsDelta / (totalPixels * 4), maxChannelDelta,
    };
  }, [a, b]);
}
const pixelDiffs = { lap1VsLap2: {}, coldVsReturnView1: null, compare: null };
if (laps >= 2) {
  for (const id of route.slice(1)) {
    pixelDiffs.lap1VsLap2[id] = await pixelDiff(screenshots.get(`lap1:${id}`), screenshots.get(`lap2:${id}`));
  }
  pixelDiffs.lap1VsLap2[1] = await pixelDiff(screenshots.get("lap1:return"), screenshots.get("lap2:return"));
}
pixelDiffs.coldVsReturnView1 = await pixelDiff(screenshots.get("cold"), screenshots.get(`lap${laps}:return`));
if (compareDir) {
  const readShot = (label) => readFileSync(join(compareDir, "shots", shotName(label))).toString("base64");
  const lastLap = `lap${laps}`;
  const comparison = { directory: compareDir, routes: {}, returnView1: await pixelDiff(screenshots.get(`${lastLap}:return`), readShot("lap1:return")) };
  for (const id of route.slice(1)) {
    comparison.routes[id] = await pixelDiff(screenshots.get(`${lastLap}:${id}`), readShot(`lap1:${id}`));
  }
  pixelDiffs.compare = comparison;
}
const printDiff = (label, diff) => console.error(
  `HEADLESS PIXEL ${label} ${diff.percentDiffering.toFixed(4)}% differing percentOver16 ${diff.percentOver16.toFixed(4)}% meanAbsDelta ${diff.meanAbsDelta.toFixed(4)} max-channel-delta ${diff.maxChannelDelta}`,
);
for (const [id, diff] of Object.entries(pixelDiffs.lap1VsLap2)) {
  printDiff(`lap1-vs-lap2 view ${id}`, diff);
}
printDiff(!unload && laps === 1 ? "noise before-flag cold-vs-lap1-return view 1" : `cold-vs-lap${laps}-return view 1`, pixelDiffs.coldVsReturnView1);
if (pixelDiffs.compare) {
  printDiff(`lap${laps}-vs-${compareDir} return view 1`, pixelDiffs.compare.returnView1);
  for (const [id, diff] of Object.entries(pixelDiffs.compare.routes)) printDiff(`lap${laps}-vs-${compareDir} route view ${id}`, diff);
}
const res = { evidence: "HEADLESS", renderer: "swiftshader", tier, viewport: [W, H], laps, route: SPEC.traversal, unload, cold, last, pixelDiffs,
  texturesRatio: last.textures / cold.textures, stops, errors: h.errors };
writeFileSync(join(out, `zone-soak-${tier}.json`), JSON.stringify(res, null, 1));
console.error(`HEADLESS textures ${cold.textures} -> ${last.textures} (x${res.texturesRatio.toFixed(2)}), programs ${cold.programs} -> ${last.programs}, geometries ${cold.geometries} -> ${last.geometries}`);
await h.browser.close();
const limit = Number(arg("budget-textures", "0"));
if (limit && res.texturesRatio > limit) { console.error(`FAIL textures above cold x ${limit}`); process.exit(1); }
