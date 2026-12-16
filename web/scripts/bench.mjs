// BENCH-01: renderer counts by pass and screenshots for the twelve frozen benchmark views (Docs/perf/README.md §3–§8).
//   node scripts/bench.mjs --run cold|warm|traversal|disposal --tier low|medium|high --views 1-12 --viewport 1280x720
//        [--url http://127.0.0.1:4173/] [--out dir] [--gpu] [--seed n] [--check other.json] [--baseline file.json] [--idle seconds]
// Every figure from a headless run is HEADLESS (SwiftShader): valid for counts and screenshots, never for frame time.
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OX, arg, open } from "./lib/harness.mjs";
import { writeSummary } from "./bench/summary.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const SPEC = JSON.parse(readFileSync(join(HERE, "bench", "views.json"), "utf8"));
const byId = (id) => SPEC.views.find((v) => v.id === id);
/** "1-6", "1,3,4" or "1-3,10" */
const ids = (s) => s.split(",").flatMap((p) => { const [a, b = a] = p.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });

const run = arg("run", "cold"), tier = arg("tier", arg("quality", "low")), viewport = arg("viewport", "1280x720");
if (!["cold", "warm", "traversal", "disposal"].includes(run) || !SPEC.tiers.includes(tier)) { console.error("usage: --run cold|warm|traversal|disposal --tier low|medium|high --views 1-12 --viewport WxH"); process.exit(2); }
const [W, H] = viewport.split("x").map(Number);
const gpu = process.argv.includes("--gpu");
const chosen = arg("views", "");
// traversal and disposal follow the frozen route unless --views names another one
const order = chosen ? ids(chosen) : run === "traversal" || run === "disposal" ? SPEC.traversal : SPEC.views.map((v) => v.id);
const commit = (() => { try { return execSync("git rev-parse --short HEAD").toString().trim(); } catch { return "nogit"; } })();
const out = arg("out", join(HERE, "..", "..", "Docs", "perf", "bench", `${new Date().toISOString().slice(0, 10)}-${commit}`));
// read before this run writes: a repeat on the same day and commit lands on the same file
const ref = arg("check", "");
const other = ref ? JSON.parse(readFileSync(ref, "utf8")).reads : null;
const basePath = arg("baseline", "");
const base = basePath ? JSON.parse(readFileSync(basePath, "utf8")) : null;
mkdirSync(join(out, "raw"), { recursive: true });
mkdirSync(join(out, "shots"), { recursive: true });
const url = arg("url", "http://127.0.0.1:4173/"), seed = Number(arg("seed", "1"));
const res = {
  evidence: gpu ? "DESKTOP" : "HEADLESS", renderer: gpu ? "gpu" : "swiftshader", commit, run, tier, viewport: [W, H], seed, views: order,
  method: "README §3: info.autoReset off, one reset per frame, shadow isolated by wrapping shadowMap.render, each composer pass labelled; 30 frames waited, median of frames 31-40",
  reads: [], errors: [],
};

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };
/** Ten consecutive frames read in the page (one per animation frame, each a distinct rendered frame), reduced to medians. */
async function read(h, label) {
  // late model loads change the scene: wait for them, then the thirty frames
  await h.page.waitForFunction(() => window.__veyr.bench().loading <= 0, null, { polling: 250 });
  await h.settle(30);
  const frames = await h.page.evaluate(() => new Promise((done) => {
    const got = []; let last = -1;
    const tick = () => {
      const f = window.__veyr.benchFrame();
      if (f.frame !== last) { last = f.frame; got.push(f); }
      got.length >= 10 ? done(got) : requestAnimationFrame(tick);
    };
    tick();
  }));
  const names = [...new Set(frames.flatMap((f) => Object.keys(f.passes)))];
  const passes = Object.fromEntries(names.map((n) => [n, { calls: median(frames.map((f) => f.passes[n]?.calls ?? 0)), tris: median(frames.map((f) => f.passes[n]?.tris ?? 0)) }]));
  const sum = (k) => Object.values(passes).reduce((a, p) => a + p[k], 0);
  const lastF = frames[frames.length - 1];
  const att = await h.V("attribution", 20);
  return {
    label, tier: lastF.tier, frames: [frames[0].frame, lastF.frame], passes, calls: sum("calls"), tris: sum("tris"),
    perFrame: frames.map((f) => Object.fromEntries(Object.entries(f.passes).map(([k, p]) => [k, [p.calls, p.tris]]))),
    programs: median(frames.map((f) => f.programs)), programKeys: lastF.programKeys, textures: median(frames.map((f) => f.textures)), geometries: median(frames.map((f) => f.geometries)),
    jsHeapUsed: lastF.jsHeapUsed, attribution: att, heavy: await h.V("heavy", 20), programList: await h.V("programs"), resources: await h.V("resources"), geometriesDrawn: await h.V("geometriesDrawn"),
  };
}
async function start() {
  const h = await open({ url, width: W, height: H, quality: tier, gpu, seed, query: `?bench=1&freeze=1&seed=${seed}&tier=${tier}` });
  h.page.setDefaultTimeout(Number(arg("wait", "45")) * 60000); // High at a large viewport on SwiftShader needs more than the harness's ten minutes for 40 frames
  await h.enter("Bench");
  await h.V("god", true);
  await h.page.addStyleTag({ content: ".vm-ui,.vm-hud,.vm-toast,.vm-region,.vm-hint,.vm-touch,.vm-perf,.vm-cluster,.vm-stick,.vm-top,.vm-topright,.vm-banner,.vm-objective{opacity:0!important}" });
  return h;
}
async function go(h, v) {
  // weather is the zone's own (clear everywhere, rain over the Keep): there is nothing to pin
  await h.V("loadZone", v.zone);
  // one script task, so that no frame is drawn half-way there: which geometries the GPU holds depends on every frame drawn
  await h.page.evaluate(([v, x, pitch]) => {
    const g = window.__veyr;
    g.setHour(v.hour);
    g.teleport(x, v.z, v.zone);
    g.face(v.yaw, pitch);
    g.arrive();
    if (v.spawnTest && !g.bench().testMobs) g.spawnTest(...v.spawnTest);
    if (v.fakePeers && !g.bench().peers) g.fakePeers(v.fakePeers);
  }, [v, OX[v.zone] + v.x, v.pitch ?? SPEC.pitch]);
}
async function visit(h, v, label, shot = true) {
  await go(h, v);
  const r = { view: v.id, name: v.name, zone: v.zone, ...(await read(h, label)) };
  if (shot) await h.page.screenshot({ path: join(out, "shots", `${v.name}_${tier}_${viewport}${run === "cold" ? "" : "_" + label.replace(":", "-")}.png`) });
  res.reads.push(r);
  console.error(`${res.evidence} ${run} ${tier} ${viewport} ${label} ${JSON.stringify(Object.entries(r.passes).map(([k, p]) => `${k} ${p.calls}/${p.tris}`))} progs ${r.programs} tex ${r.textures} geo ${r.geometries}`);
  return r;
}

let h = null;
try {
  if (run === "cold") {
    // a new browser, so a new context and an empty cache, for every view
    for (const id of order) {
      h = await start();
      await visit(h, byId(id), `${id}`);
      res.errors.push(...h.errors);
      await h.browser.close(); h = null;
    }
  } else if (run === "warm") {
    h = await start();
    for (const id of order) {
      const v = byId(id);
      await visit(h, v, `${id}:first`, false);
      await go(h, { ...byId(1), ...{ zone: v.neighbour, x: 0, z: 0, yaw: 0, spawnTest: null, fakePeers: 0 } });
      await h.page.waitForTimeout(10000);
      await visit(h, v, `${id}:warm`);
    }
  } else {
    h = await start();
    for (const [i, id] of order.entries()) await visit(h, byId(id), `${i + 1}:${id}`);
    if (run === "disposal") {
      const v = byId(1);
      if (order[order.length - 1] !== 1) await go(h, v);
      await h.page.waitForTimeout(Number(arg("idle", "130")) * 1000);
      await visit(h, v, "disposal:1");
    }
  }
} catch (e) { res.errors.push("harness: " + e.message); }
if (h) { res.errors.push(...h.errors); await h.browser.close(); }
const file = join(out, "raw", `${run}_${tier}_${viewport}${chosen ? "_v" + chosen : ""}.json`);
writeFileSync(file, JSON.stringify(res, null, 1));
writeSummary(out);
console.log(JSON.stringify(Object.fromEntries(res.reads.map((r) => [r.label + " " + r.name, [r.calls, r.tris, r.programs, r.textures, r.geometries]]))));
console.log(file);

let bad = res.errors.some((e) => e.startsWith("harness:")) ? 1 : 0;
// the tier the view was really drawn at: bench mode pins it, so any difference is a defect
for (const r of res.reads) if (r.tier !== tier) { console.error(`WRONG TIER ${r.label}: asked ${tier}, drawn at ${r.tier}`); bad = 1; }
if (other) {
  // two runs of one commit must agree exactly: every pass, the program set, textures and geometries
  const pick = (r) => JSON.stringify([r.passes, r.programs, r.programKeys, r.textures, r.geometries]);
  for (const r of res.reads) {
    const o = other.find((x) => x.label === r.label);
    if (!o) { console.error(`UNMATCHED ${r.label}`); bad = 1; }
    else if (pick(o) !== pick(r)) { console.error(`DIFFERENT ${r.label} ${r.name}:\n  ${pick(o).slice(0, 400)}\n  ${pick(r).slice(0, 400)}`); bad = 1; }
  }
  if (!bad) console.error(`EXACT: ${res.reads.length} reads agree with ${ref}`);
}
if (base) {
  // an older whole-frame baseline: calls and triangles of the scene (main + shadow) within its stated tolerance
  for (const r of res.reads) {
    const b = base.views[r.name];
    if (!b) continue;
    const got = { calls: r.passes.main.calls + r.passes.shadow.calls, tris: r.passes.main.tris + r.passes.shadow.tris };
    for (const k of ["calls", "tris"]) {
      const d = (got[k] - b[k]) / b[k];
      const ok = Math.abs(d) <= base.tolerance;
      console.error(`${ok ? "WITHIN" : "OUTSIDE"} ${r.name}.${k}: ${got[k]} vs ${b[k]} (${(d * 100).toFixed(2)}%)`);
      if (!ok) bad = 1;
    }
  }
}
process.exit(bad);
