// Writes summary.md for a benchmark report directory from its raw/*.json (Docs/perf/README.md §8).
// A cell that was not measured is written "not measured", never left blank.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const SPEC = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "views.json"), "utf8"));
const NM = "not measured";
const n = (x) => (x === undefined || x === null ? NM : x.toLocaleString("en-GB"));
const post = (p) => Object.entries(p).filter(([k]) => k.startsWith("post:")).reduce((a, [, v]) => ({ calls: a.calls + v.calls, tris: a.tris + v.tris }), { calls: 0, tris: 0 });
const pct = (x) => (x * 100).toFixed(1) + "%";

export function load(dir) {
  const raw = join(dir, "raw");
  return existsSync(raw) ? readdirSync(raw).filter((f) => f.endsWith(".json")).sort().map((f) => ({ file: f, ...JSON.parse(readFileSync(join(raw, f), "utf8")) })) : [];
}

/** cold reads keyed `view|tier|viewport`; a later file replaces an earlier one for the same cell */
export function coldCells(runs) {
  const cells = new Map();
  for (const r of runs) if (r.run === "cold") for (const x of r.reads) cells.set(`${x.view}|${r.tier}|${r.viewport.join("x")}`, { ...x, evidence: r.evidence, commit: r.commit });
  return cells;
}

export function missing(cells) {
  const out = [];
  for (const t of SPEC.tiers) for (const vp of SPEC.viewports) for (const v of SPEC.views) if (!cells.has(`${v.id}|${t}|${vp}`)) out.push(`${v.id} ${v.name} / ${t} / ${vp}`);
  return out;
}

export function coldTables(cells) {
  const L = [];
  for (const t of SPEC.tiers) for (const vp of SPEC.viewports) {
    L.push(`### Cold — ${t} — ${vp}`, "", "| # | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Post tris | Programs | Textures | Geometries | Attributed calls | Attributed tris |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const v of SPEC.views) {
      const c = cells.get(`${v.id}|${t}|${vp}`);
      if (!c) { L.push(`| ${v.id} | \`${v.name}\` | ${Array(12).fill(NM).join(" | ")} |`); continue; }
      const po = post(c.passes);
      L.push(`| ${v.id} | \`${v.name}\` | ${c.evidence} | ${n(c.passes.main.calls)} | ${n(c.passes.main.tris)} | ${n(c.passes.shadow.calls)} | ${n(c.passes.shadow.tris)} | ${n(po.calls)} | ${n(po.tris)} | ${n(c.programs)} | ${n(c.textures)} | ${n(c.geometries)} | ${pct(c.attribution.attributedCalls)} | ${pct(c.attribution.attributedTris)} |`);
    }
    L.push("");
  }
  return L;
}

export function sequenceTables(runs) {
  const L = [];
  for (const r of runs) if (r.run !== "cold") {
    L.push(`### ${r.run[0].toUpperCase() + r.run.slice(1)} — ${r.tier} — ${r.viewport.join("x")} (\`raw/${r.file}\`)`, "", "| Step | View | Label | Main calls | Main tris | Shadow calls | Shadow tris | Post calls | Programs | Textures | Geometries | JS heap (MB) |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const x of r.reads) L.push(`| ${x.label} | \`${x.name}\` | ${r.evidence} | ${n(x.passes.main.calls)} | ${n(x.passes.main.tris)} | ${n(x.passes.shadow.calls)} | ${n(x.passes.shadow.tris)} | ${n(post(x.passes).calls)} | ${n(x.programs)} | ${n(x.textures)} | ${n(x.geometries)} | ${x.jsHeapUsed === null ? NM : (x.jsHeapUsed / 1048576).toFixed(0)} |`);
    L.push("");
    if (r.run === "disposal") {
      const d = r.reads[r.reads.length - 1];
      L.push(`Resources by owner after the idle, standing in \`${d.resources.zone}\` (zones loaded: ${d.resources.loaded.join(", ") || "none"}):`, "", "| Owner | Geometries | Textures |", "| --- | --- | --- |");
      for (const w of [...new Set([...Object.keys(d.resources.geometries), ...Object.keys(d.resources.textures)])].sort()) L.push(`| ${w} | ${d.resources.geometries[w] ?? 0} | ${d.resources.textures[w] ?? 0} |`);
      L.push("");
    }
  }
  return L;
}

export function writeSummary(dir) {
  const runs = load(dir);
  const cells = coldCells(runs);
  const miss = missing(cells);
  const labels = [...new Set(runs.map((r) => r.evidence))].join(", ") || "none";
  const L = [
    `# Benchmark report ${dir.split(/[\\/]/).pop()}`, "",
    `Evidence label: **${labels}**. HEADLESS figures come from headless Chromium on SwiftShader: counts and screenshots are valid; frame time, GPU memory and thermal behaviour are not measured here and no figure below is a device performance claim.`, "",
    `Commits: ${[...new Set(runs.map((r) => r.commit))].join(", ")}. Method: per-pass counting as in \`Docs/perf/README.md\` §3 (30 frames waited after arriving, then the median of frames 31–40). Raw files: \`raw/\`. Screenshots: \`shots/<view>_<tier>_<viewport>.png\`.`, "",
    "## Cold runs (a new browser context per view)", "", ...coldTables(cells),
    "## Warm, traversal and disposal runs", "", ...(runs.some((r) => r.run !== "cold") ? sequenceTables(runs) : [NM, ""]),
    "## Missing measurements", "",
    `Cold matrix: ${cells.size} of ${SPEC.views.length * SPEC.tiers.length * SPEC.viewports.length} cells measured.`, "",
    ...(miss.length ? miss.map((m) => `- ${NM}: ${m}`) : ["- none"]), "",
    ...["warm", "traversal", "disposal"].filter((k) => !runs.some((r) => r.run === k)).map((k) => `- ${NM}: ${k} run`), "",
    "- not measured: frame time, GPU memory, thermal behaviour (need DEVICE or DESKTOP evidence, README §6)", "",
  ];
  writeFileSync(join(dir, "summary.md"), L.join("\n"));
  return { cells: cells.size, missing: miss };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(writeSummary(process.argv[2])));
