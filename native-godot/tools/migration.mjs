// The map of the move from the web game: migration.jsonl beside this folder, one row a line. MIGRATION.md says how it is used.
//   node native-godot/tools/migration.mjs find weather rain     rows with all these words
//   node native-godot/tools/migration.mjs lane 4 missing        a lane's rows, by state if one is named
//   node native-godot/tools/migration.mjs show land-loader      everything known about a row (or several)
//   node native-godot/tools/migration.mjs differs 2             where Godot is not the web game, with both places (all lanes: no number)
//   node native-godot/tools/migration.mjs counts                how far it is
//   node native-godot/tools/migration.mjs table out.md          the whole map as tables to read
//   node native-godot/tools/migration.mjs --check               fails when the map is not true (see CHECK)
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const GAME = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = join(GAME, "..");
const SRC = join(REPO, "web/src");
const FILE = join(GAME, "migration.jsonl");
export const STATES = {
  works: "in the running game, and tested",
  partial: "some of it is here; or it is here, but the running game does not use it or no test proves it",
  "half-only": "written on a branch that is not joined yet",
  missing: "nowhere in Godot",
  "not-needed": "a browser matter, or the engine does it",
};
const ROUTES = {
  reuse: "use the file or table as it is", tool: "convert by tool", adapt: "port by hand, keep the rules",
  engine: "a Godot feature does it", rewrite: "make anew", drop: "leave behind",
};
const LANES = ["nobody", "core, world, speed", "characters, combat, bosses", "mining, building, crafting, survival", "story, quests, people", "graphics, sound", "Xbox, controller, co-op, saves, screens"];

const lines = readFileSync(FILE, "utf8").split("\n").filter(Boolean);
const rows = [];
const wrong = [];
for (const [i, line] of lines.entries()) {
  try { rows.push(JSON.parse(line)); } catch (e) { wrong.push(`line ${i + 1} is not JSON: ${e.message}`); }
}

const where = (g) => `${g.tree === "trunk" ? "" : g.tree + " "}${g.file.replace("native-godot/", "")}${g.symbol ? ` (${g.symbol})` : ""}`;
function brief(r) {
  const at = (r.godot ?? []).slice(0, 3).map(where).join(", ");
  return `${r.id}  [${r.state}, lane ${r.lane}, ${r.route}, ${r.size ?? "-"}]\n  ${r.what}` + (r.gap ? `\n  missing: ${r.gap}` : "") + (at ? `\n  here: ${at}` : "") + `\n  ${r.web ? `web: ${r.web.slice(0, 4).join(", ")}${r.web.length > 4 ? ", ..." : ""}` : `from: ${r.from}`}`;
}

function counts() {
  const n = (key, of = rows) => of.reduce((a, r) => ((a[r[key]] = (a[r[key]] ?? 0) + 1), a), {});
  console.log(`${rows.length} rows`);
  for (const [s, says] of Object.entries(STATES)) console.log(`  ${String(n("state")[s] ?? 0).padStart(4)} ${s}: ${says}`);
  for (const [l, says] of LANES.entries()) {
    const mine = rows.filter((r) => r.lane === l && r.state !== "not-needed");
    const s = n("state", mine);
    if (mine.length) console.log(`  lane ${l} (${says}): ${s.works ?? 0} works, ${s.partial ?? 0} partial, ${s["half-only"] ?? 0} not joined, ${s.missing ?? 0} missing`);
  }
}

function webFiles(dir = SRC) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return d.name === "__tests__" ? [] : webFiles(p);
    return /\.tsx?$/.test(d.name) && !/\.(test|spec)\.tsx?$|\.d\.ts$/.test(d.name) ? [relative(SRC, p).replaceAll("\\", "/")] : [];
  });
}

const text = new Map();
function has(file, symbol) {
  const p = join(REPO, file);
  if (!text.has(p)) text.set(p, existsSync(p) ? readFileSync(p, "utf8") : null);
  return text.get(p) !== null && (!symbol || text.get(p).includes(symbol));
}

/** CHECK. Every row can be read; every source file of the web game is in one; and what is said to work is really there: a file
 *  and symbol that exist, who calls it, and the test that proves it. A moved reference in another row is only mentioned. */
function check() {
  const seen = new Set();
  const moved = [];
  for (const r of rows) {
    if (seen.has(r.id)) wrong.push(`${r.id}: two rows with this id`);
    seen.add(r.id);
    if (!STATES[r.state]) wrong.push(`${r.id}: no such state: ${r.state}`);
    if (!ROUTES[r.route]) wrong.push(`${r.id}: no such route: ${r.route}`);
    if (!LANES[r.lane]) wrong.push(`${r.id}: no such lane: ${r.lane}`);
    if (!r.what || !(r.web?.length || r.from)) wrong.push(`${r.id}: what it is, or where it comes from, is not said`);
    for (const d of r.diff ?? []) if (!d.web || !d.godot) wrong.push(`${r.id}: a difference needs both sides`);
    for (const d of r.diff ?? []) if (d.by !== undefined && !d.by) wrong.push(`${r.id}: "by" must say who decided it`);
    const here = (r.godot ?? []).filter((g) => g.tree === "trunk");
    const lost = here.filter((g) => !has(g.file, g.symbol));
    if (r.state === "works") {
      if (!here.length) wrong.push(`${r.id}: said to work, but names nothing in the game`);
      for (const g of lost) wrong.push(`${r.id}: said to work, but ${where(g)} is not there any more`);
      if (!r.wired) wrong.push(`${r.id}: said to work, but not who calls it in the running game (wired)`);
      if (!r.test) wrong.push(`${r.id}: said to work, but not what proves it (test)`);
    } else moved.push(...lost.map((g) => `${r.id}: ${where(g)}`));
    if (["missing", "partial", "half-only"].includes(r.state) && !r.gap) wrong.push(`${r.id}: ${r.state}, but not what is missing (gap)`);
  }
  if (existsSync(SRC)) {
    const told = new Set(rows.flatMap((r) => r.web ?? []));
    for (const f of webFiles()) if (!told.has(f)) wrong.push(`web/src/${f} is in no row`);
  }
  if (moved.length) console.log(`${moved.length} references have moved, worth a look when you touch the row:\n  ${moved.slice(0, 20).join("\n  ")}`);
}

/** What is not the same, in the order of what to do about it. "notes" on a difference is what the design notes say of it; "by" is
 *  who wanted it so. What nobody asked the notes about counts as drift: the web game's value stands until somebody decides otherwise. */
function differs(lane) {
  const all = rows.filter((r) => r.diff && (!lane || String(r.lane) === lane)).flatMap((r) => r.diff.map((d) => ({ r, ...d })));
  const say = (d) => `  ${d.r.id} (lane ${d.r.lane})\n    web:   ${d.web}\n    Godot: ${d.godot}${d.by ? `\n    kept:  ${d.by}` : `\n    notes: ${d.notes ?? "not asked yet"}`}`;
  const third = (d) => d.notes && !/^(silent|as web)/.test(d.notes);
  const parts = [
    ["to put right: make it the web's", all.filter((d) => !d.by && !third(d))],
    ["where the notes want something of their own: the last line says what to do", all.filter((d) => !d.by && third(d))],
    ["kept as Godot has it, for Charlie to confirm: leave them", all.filter((d) => /to confirm/.test(d.by))],
    ["meant to differ", all.filter((d) => d.by && !/to confirm/.test(d.by))],
  ];
  console.log(parts.filter(([, of]) => of.length).map(([head, of]) => `${of.length} ${head}\n${of.map(say).join("\n")}`).join("\n\n") || "nothing differs");
}

function table(file) {
  const cell = (s) => String(s ?? "").replaceAll("|", "/").replaceAll("\n", " ");
  const out = ["# The web game in Godot, system by system", ""];
  for (const [l, says] of LANES.entries()) {
    const mine = rows.filter((r) => r.lane === l);
    if (!mine.length) continue;
    out.push(`## Lane ${l}: ${says}`, "", "| Row | State | What the player gets | Still missing | Way over |", "| --- | --- | --- | --- | --- |");
    for (const s of Object.keys(STATES)) for (const r of mine.filter((x) => x.state === s)) out.push(`| ${cell(r.id)} | ${s} | ${cell(r.what)} | ${cell(r.gap || r.why)} | ${r.route} |`);
    out.push("");
  }
  writeFileSync(file, out.join("\n"));
}

const [verb, ...args] = process.argv.slice(2);
if (verb === "find") {
  const words = args.map((w) => w.toLowerCase());
  const hits = rows.filter((r) => { const t = [r.id, r.what, r.gap, ...(r.web ?? []), ...(r.godot ?? []).map((g) => g.file)].join(" ").toLowerCase(); return words.every((w) => t.includes(w)); });
  console.log(hits.map(brief).join("\n\n") || "no row says all of that; try fewer words");
} else if (verb === "lane") {
  console.log(rows.filter((r) => String(r.lane) === args[0] && (!args[1] || r.state === args[1])).map(brief).join("\n\n"));
} else if (verb === "show") {
  for (const id of args) console.log(JSON.stringify(rows.find((r) => r.id === id) ?? `no row ${id}`, null, 1));
} else if (verb === "differs") differs(args[0]);
else if (verb === "counts") counts();
else if (verb === "table" && args[0]) table(args[0]);
else if (verb === "--check") {
  check();
  counts();
  for (const w of wrong) console.error(w);
  if (wrong.length) console.error(`${wrong.length} things in migration.jsonl are not true`);
  process.exit(wrong.length ? 1 : 0);
} else console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).join("\n"));
