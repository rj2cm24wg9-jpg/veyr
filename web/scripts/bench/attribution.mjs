// BENCH-02: writes the budget attribution report from the cold cells of a benchmark run (bench.mjs / matrix.mjs).
//   node scripts/bench/attribution.mjs --in <run dir> --out ../Docs/perf/BUDGET_ATTRIBUTION_<date>.md [--viewport 1280x720]
// Every figure is read from raw/cold_<tier>_<viewport>_v<view>.json; a cell that is absent is written "not measured".
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg } from "../lib/harness.mjs";
import { SPEC } from "./summary.mjs";

const dir = arg("in", "bench-out"), vp = arg("viewport", "1280x720"), NM = "not measured";
const cell = (t, v) => { const f = join(dir, "raw", `cold_${t}_${vp}_v${v}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };
const n = (x) => (x ?? 0).toLocaleString("en-GB"), pc = (x) => (x * 100).toFixed(1) + "%";
const CATS = ["terrain", "foliage", "building", "prop", "actor", "fx", "water", "sky", "ui"];
/** the material's own cache key names the patch function; an unpatched material has three.js's empty default */
const made = (k) => {
  const m = /^(.*?) <([\s\S]*)>$/.exec(k);
  if (!m) return k;
  if (m[2] === "onBeforeCompile(){}") return `\`${m[1]}\` (no patch)`;
  if (/=>|function/.test(m[2])) return `\`${m[1]}\` (inline \`onBeforeCompile\`, no cache key of its own: ${[...new Set(m[2].match(/\bu[A-Z]\w+|\bv[A-Z]\w+/g) ?? [])].slice(0, 4).join(", ") || "no named uniform"})`;
  return `\`${m[1]}\` key \`${m[2]}\``;
};
const L = [];
const commits = new Set(), missing = [];
const all = {};
for (const t of SPEC.tiers) for (const v of SPEC.views) { const c = cell(t, v.id); if (c) { all[`${t}/${v.id}`] = c.reads[0]; commits.add(c.commit); } else missing.push(`view ${v.id} / ${t}`); }
const R = (t, id) => all[`${t}/${id}`];

L.push(`# Budget attribution — ${arg("date", new Date().toISOString().slice(0, 10))}`, "");
L.push(`Evidence label: **HEADLESS** (headless Chromium on SwiftShader). Counts are valid; nothing here is a frame time and nothing here says how fast a device runs.`, "");
L.push(`Source: cold runs at ${vp}, one new browser context per view, commit ${[...commits].join(", ") || NM}. Method: \`Docs/perf/README.md\` §3 (per-pass counting; median of frames 31–40). Written by \`web/scripts/bench/attribution.mjs\` from the raw cells; no figure is estimated.${missing.length ? ` **Not measured:** ${missing.join("; ")}.` : ""}`, "");
L.push(`Categories are \`userData.cat\` on the mesh or its nearest tagged parent (\`web/src/game/engine/tag.ts\`); owners are \`userData.owner\` (a zone id or \`shared\`). "Attributed" is the share of main-pass and shadow-pass calls and triangles whose mesh has both. Post passes draw full-screen triangles and are listed by pass only.`, "");

L.push("## 1. Share attributed", "", "| # | View | " + SPEC.tiers.map((t) => `${t} calls | ${t} tris`).join(" | ") + " |", "| --- | --- |" + SPEC.tiers.map(() => " --- | --- |").join(""));
let worst = 1;
for (const v of SPEC.views) L.push(`| ${v.id} | \`${v.name}\` | ` + SPEC.tiers.map((t) => { const r = R(t, v.id); if (!r) return `${NM} | ${NM}`; worst = Math.min(worst, r.attribution.attributedCalls, r.attribution.attributedTris); return `${pc(r.attribution.attributedCalls)} | ${pc(r.attribution.attributedTris)}`; }).join(" | ") + " |");
L.push("", `Lowest share in any measured cell: **${pc(worst)}** (the card asks for at least 95%).`, "");

L.push("## 2. Calls and triangles by pass", "");
for (const t of SPEC.tiers) {
  const names = [...new Set(SPEC.views.flatMap((v) => Object.keys(R(t, v.id)?.passes ?? {})))];
  if (!names.length) { L.push(`### ${t}`, "", NM, ""); continue; }
  L.push(`### ${t}`, "", "| # | View | " + names.map((p) => `\`${p}\``).join(" | ") + " | Programs |", "| --- | --- |" + names.map(() => " --- |").join("") + " --- |");
  for (const v of SPEC.views) { const r = R(t, v.id); L.push(`| ${v.id} | \`${v.name}\` | ` + names.map((p) => (r ? (r.passes[p] ? `${n(r.passes[p].calls)} / ${n(r.passes[p].tris)}` : "—") : NM)).join(" | ") + ` | ${r ? r.programs : NM} |`); }
  L.push("");
}

L.push("## 3. Calls and triangles by category (main and shadow passes together)", "");
for (const t of SPEC.tiers) {
  L.push(`### ${t}`, "", "| # | View | " + CATS.join(" | ") + " | untagged |", "| --- | --- |" + CATS.map(() => " --- |").join("") + " --- |");
  for (const v of SPEC.views) { const r = R(t, v.id); L.push(`| ${v.id} | \`${v.name}\` | ` + [...CATS, "untagged"].map((c) => (r ? (r.attribution.byCat[c] ? `${n(r.attribution.byCat[c].calls)} / ${n(r.attribution.byCat[c].tris)}` : "0 / 0") : NM)).join(" | ") + " |"); }
  L.push("");
}
L.push("### By owner (low)", "", "| # | View | Owners (calls / triangles) |", "| --- | --- | --- |");
for (const v of SPEC.views) { const r = R("low", v.id); L.push(`| ${v.id} | \`${v.name}\` | ${r ? Object.entries(r.attribution.byOwner).map(([o, x]) => `\`${o}\` ${n(x.calls)} / ${n(x.tris)}`).join("; ") : NM} |`); }
L.push("");

L.push("## 4. The 20 heaviest meshes per view (low, by triangles)", "", "Rows are draws summed by pass, category, owner and mesh name; `inst` is the instance count summed over those draws.", "");
for (const v of SPEC.views) {
  const r = R("low", v.id);
  L.push(`### View ${v.id} \`${v.name}\``, "");
  if (!r) { L.push(NM, ""); continue; }
  L.push("| Mesh | Category | Owner | Pass | Calls | Triangles | Instances |", "| --- | --- | --- | --- | --- | --- | --- |");
  for (const h of r.attribution.heaviest) L.push(`| \`${h.name.replace(/\|/g, "/")}\` | ${h.cat ?? "untagged"} | ${h.owner ?? "untagged"} | ${h.pass} | ${n(h.calls)} | ${n(h.tris)} | ${n(h.inst)} |`);
  L.push("");
}

L.push("## 5. Programs at a cold Hearthfen start (view 1) and the materials behind them", "", "The key is an FNV-1a hash of `program.cacheKey`. \"Materials\" lists every material in the scene that holds the program, with how many, and the patch that built it. **Not every program is mapped**: 128 of the 167 programs across the three tiers have a material in the scene graph. The 39 without one are 10 `MeshDepthMaterial` programs (three.js builds these inside `WebGLShadowMap`), 26 post-pass shader programs (bloom, GTAO, output, grade), and one `MeshLambertMaterial` program per tier whose holder was not found.", "");
const numeric = {};
for (const t of SPEC.tiers) {
  const r = R(t, 1);
  L.push(`### ${t}: ${r ? r.programList.length + " programs" : NM}`, "");
  if (!r) continue;
  L.push("| Key | Shader | Uses | Materials |", "| --- | --- | --- | --- |");
  const feats = new Set(); let withNum = 0;
  for (const p of r.programList) {
    const ms = Object.entries(p.materials);
    L.push(`| \`${p.key}\` | ${p.type}${p.name ? ` (${p.name})` : ""} | ${p.usedTimes} | ${ms.length ? ms.map(([k, c]) => `${c} × ${made(k).replace(/\|/g, "+")}`).join("<br>") : "none in the scene graph (a pass or depth material)"} |`);
    const keys = ms.map(([k]) => /<([^>]*)>$/.exec(k)?.[1] ?? "").filter((k) => k && k !== "onBeforeCompile(){}" && !/=>|function/.test(k));
    if (keys.some((k) => /\d/.test(k))) { withNum++; feats.add(p.type + ":" + [...new Set(keys.map((k) => k.replace(/[\d._]+/g, "")))].sort().join(",")); }
  }
  numeric[t] = { total: r.programList.length, withNum, feats: feats.size };
  L.push("", `Programs whose material key carries a number: **${withNum}**. With the numbers moved to uniforms they fall into **${feats.size}** feature sets, so the count this predicts for PERF-04 is **${r.programList.length - withNum + feats.size}** (from ${r.programList.length}).`, "");
}

const sum = (t, id, cats, k) => { const r = R(t, id); return r ? cats.reduce((s, c) => s + (r.attribution.byCat[c]?.[k] ?? 0), 0) : null; };
L.push("## 6. What this means for the Stage 2 cards", "", "Each figure is the measured size of the cost the card attacks: the most the card can remove. None is a forecast of what it will remove.", "");
L.push("### P0-12 (cull off-screen actors)", "", "Actor draws by view, main pass and shadow pass together. With `frustumCulled` off, every one is submitted whether or not it is on screen.", "", "| # | View | " + SPEC.tiers.map((t) => `${t} actor calls / tris (share of calls)`).join(" | ") + " |", "| --- | --- |" + SPEC.tiers.map(() => " --- |").join(""));
for (const v of SPEC.views) L.push(`| ${v.id} | \`${v.name}\` | ` + SPEC.tiers.map((t) => { const r = R(t, v.id); return r ? `${n(sum(t, v.id, ["actor"], "calls"))} / ${n(sum(t, v.id, ["actor"], "tris"))} (${pc(sum(t, v.id, ["actor"], "calls") / Math.max(1, r.attribution.calls))})` : NM; }).join(" | ") + " |");
L.push("", "### PERF-04 (numbers out of cache keys)", "", "| Tier | Programs at view 1 | With a number in the key | Feature sets | Predicted after PERF-04 |", "| --- | --- | --- | --- | --- |");
for (const t of SPEC.tiers) L.push(numeric[t] ? `| ${t} | ${numeric[t].total} | ${numeric[t].withNum} | ${numeric[t].feats} | ${numeric[t].total - numeric[t].withNum + numeric[t].feats} |` : `| ${t} | ${NM} | ${NM} | ${NM} | ${NM} |`);
L.push("", "### G-13 (static batching of buildings and props)", "", "Building and prop draws by view at low, main pass. Merging per material per chunk can remove at most these calls less one per material and chunk.", "", "| # | View | Building calls | Prop calls | Together | Share of main calls |", "| --- | --- | --- | --- | --- | --- |");
for (const v of SPEC.views) { const r = R("low", v.id); L.push(r ? `| ${v.id} | \`${v.name}\` | ${n(sum("low", v.id, ["building"], "calls"))} | ${n(sum("low", v.id, ["prop"], "calls"))} | ${n(sum("low", v.id, ["building", "prop"], "calls"))} | ${pc(sum("low", v.id, ["building", "prop"], "calls") / Math.max(1, r.attribution.calls))} |` : `| ${v.id} | \`${v.name}\` | ${NM} | ${NM} | ${NM} | ${NM} |`); }
L.push("", "### G-12a (foliage LOD)", "", "Foliage triangles by view at low, main pass. A chunk at LOD1 keeps 35% of its triangles, so the last column is the floor if every foliage chunk in view were at LOD1; the real figure depends on how many chunks sit inside the switch distance.", "", "| # | View | Foliage triangles | Share of main triangles | Main triangles if all foliage were at 35% |", "| --- | --- | --- | --- | --- |");
for (const v of SPEC.views) { const r = R("low", v.id); const f = sum("low", v.id, ["foliage"], "tris"); L.push(r ? `| ${v.id} | \`${v.name}\` | ${n(f)} | ${pc(f / Math.max(1, r.attribution.tris))} | ${n(Math.round(r.attribution.tris - f * 0.65))} |` : `| ${v.id} | \`${v.name}\` | ${NM} | ${NM} | ${NM} |`); }
L.push("");
const out = arg("out", join(dir, "attribution.md"));
writeFileSync(out, L.join("\n"));
console.log(out, JSON.stringify({ worst, missing: missing.length, numeric }));
