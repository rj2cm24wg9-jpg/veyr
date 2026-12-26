// The map of the move from the web game: migration.jsonl beside this folder, one row a line. MIGRATION.md says how it is used.
//   node native-godot/tools/migration.mjs find weather rain     rows with all these words
//   node native-godot/tools/migration.mjs lane mining missing   a lane's rows, by state if one is named
//   node native-godot/tools/migration.mjs show land-loader      everything known about a row (or several)
//   node native-godot/tools/migration.mjs differs mining        where Godot is not the web game, with both places (all lanes: no name)
//   node native-godot/tools/migration.mjs plan                  what each ticket of the roadmap still needs, in the order of work
//   node native-godot/tools/migration.mjs plan 10               one ticket as a checklist; a lane's name: all it has left to do
//   node native-godot/tools/migration.mjs waits                 the Godot branches that are not in main yet, and what each brings
//   node native-godot/tools/migration.mjs unmerged chest        web work that never went into main (all of it: no word; or a lane)
//   node native-godot/tools/migration.mjs counts                how far it is
//   node native-godot/tools/migration.mjs table out.md          the whole map as tables to read
//   node native-godot/tools/migration.mjs --check               fails when the map is not true (see CHECK)
//   node native-godot/tools/migration.mjs join                  a merge stopped at migration.jsonl: takes both sides' changes
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const GAME = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = join(GAME, "..");
const SRC = join(REPO, "web/src");
const FILE = join(GAME, "migration.jsonl");
const PLAN = join(GAME, "migration_plan.jsonl");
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

const plan = existsSync(PLAN) ? readFileSync(PLAN, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const tickets = plan.filter((p) => p.ticket !== undefined);
const owners = plan.find((p) => p.lanes)?.lanes ?? {};
const place = new Map(tickets.flatMap((t) => Object.entries(t.rows).flatMap(([lane, ids]) => ids.map((id) => [id, { t, lane }]))));
const no = (t) => (t.ticket ? String(t.ticket).padStart(2, "0") : "none");
const goesWith = new Map(Object.entries(tickets.find((t) => !t.ticket)?.with ?? {}).flatMap(([t, ids]) => ids.map((id) => [id, t])));
function owner(r) {
  const p = place.get(r.id);
  return p ? `lane ${p.lane}, ${p.t.ticket ? `ticket ${no(p.t)}` : `no ticket yet (${goesWith.get(r.id)})`}` : `lane ${r.lane}`;
}
const inLane = (r, lane) => String(r.lane) === lane || place.get(r.id)?.lane === lane;
const shapes = new Map(plan.filter((p) => p.shape).map((p) => [p.shape, p]));
const BY = { model: "a finished model", blender: "Blender", code: "in code" };
const waiting = plan.filter((p) => p.waits);
/** The branches that have more of a row than this tree. */
const elsewhere = (r) => waiting.filter((w) => w.rows[r.id]).map((w) => {
  const [state, left] = w.rows[r.id];
  return `on ${w.waits} (${w.at}): ${state === r.state ? `further than here, still ${state}` : state}${left ? `; missing there: ${left}` : ""}`;
});
const besides = plan.filter((p) => p.unmerged);
/** What is to become of web work that never went into `main`, in the order it is listed. */
const SAY = {
  chosen: "asked for by its ticket already", recommended: "worth bringing, once Charlie has said yes", ask: "Charlie has to choose",
  "in hand": "its lane is on it", later: "after what the live game has", hold: "held until Charlie clears it", leave: "not to be brought",
};
const todo = (u) => `${u.say}${u.for ? `, ticket ${String(u.for).padStart(2, "0")}` : ""}${u.do ? `: ${u.do}` : ""}`;
/** What only some rows have: a branch that has more of it, which way its 3D is made, and web work for it that never went into `main`. */
function more(r, indent) {
  const s = shapes.get(r.id);
  const says = elsewhere(r);
  if (s) says.push(`3D: ${BY[s.by]}${s.with?.length ? ` (${s.with.join(", ")})` : ""}${s.then ? `, then ${s.then}` : ""}${s.why ? `. ${s.why}` : ""}${s.gap ? `. No model yet: ${s.gap}` : ""}`);
  const never = besides.filter((u) => u.rows?.includes(r.id));
  for (const u of never.slice(0, 3)) says.push(`web work that never went into main: ${u.unmerged} (${u.of} ${u.at}). ${todo(u)}`);
  if (never.length > 3) says.push(`and ${never.length - 3} more of that kind: migration.mjs unmerged ${r.id}`);
  return says.map((t) => `\n${indent}${t}`).join("");
}

const tally = (list) => Object.entries({ works: "work", partial: "partly", "half-only": "on a branch", missing: "missing" })
  .map(([s, says]) => [list.filter((r) => r.state === s).length, says]).filter(([n]) => n).map(([n, says]) => `${n} ${says}`).join(", ") || "no rows";

const where = (g) => `${g.tree === "trunk" ? "" : g.tree + " "}${g.file.replace("native-godot/", "")}${g.symbol ? ` (${g.symbol})` : ""}`;
function brief(r) {
  const at = (r.godot ?? []).slice(0, 3).map(where).join(", ");
  return `${r.id}  [${r.state}, ${owner(r)}, ${r.route}, ${r.size ?? "-"}]\n  ${r.what}` + (r.gap ? `\n  missing: ${r.gap}` : "") + (at ? `\n  here: ${at}` : "") + more(r, "  ") + `\n  ${r.web ? `web: ${r.web.slice(0, 4).join(", ")}${r.web.length > 4 ? ", ..." : ""}` : `from: ${r.from}`}`;
}

function counts() {
  const n = (key, of = rows) => of.reduce((a, r) => ((a[r[key]] = (a[r[key]] ?? 0) + 1), a), {});
  console.log(`${rows.length} rows`);
  for (const [s, says] of Object.entries(STATES)) console.log(`  ${String(n("state")[s] ?? 0).padStart(4)} ${s}: ${says}`);
  for (const [l, says] of plan.length ? Object.entries(owners) : LANES.entries()) {
    const mine = rows.filter((r) => inLane(r, String(l)) && r.state !== "not-needed");
    if (mine.length) console.log(`  lane ${l} (${says}): ${tally(mine)}`);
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
    if (new Set(r.diff?.map((d) => d.web)).size !== (r.diff ?? []).length) wrong.push(`${r.id}: two differences say the same of the web; make them one (join tells them apart by it)`);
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
  const open = plan.length ? rows.filter((r) => r.state !== "not-needed" && !place.has(r.id)).map((r) => r.id) : [];
  const gone = [...place.keys(), ...shapes.keys(), ...waiting.flatMap((w) => Object.keys(w.rows)), ...besides.flatMap((u) => u.rows ?? [])].filter((id) => !seen.has(id));
  for (const u of besides) if (!u.of || !u.at || !u.gives || !SAY[u.say] || !["finished", "unfinished", "proposal"].includes(u.state) || !owners[u.lane]) wrong.push(`migration_plan.jsonl, "${u.unmerged}": branch, commit, what it gives, how far it is, whose it is and what is to become of it must all be said`);
  if (gone.length) console.log(`migration_plan.jsonl names rows that are not in the map any more: ${[...new Set(gone)].join(", ")}`);
  if (open.length) console.log(`${open.length} rows have no ticket and no lane in migration_plan.jsonl yet: ${open.join(", ")}`);
  if (moved.length) console.log(`${moved.length} references have moved, worth a look when you touch the row:\n  ${moved.slice(0, 20).join("\n  ")}`);
}

/** PLAN. migration_plan.jsonl lays the rows over the tickets of the roadmap (GB-GODOT-nn in Notion): one line a ticket, in the order
 *  they are picked up. Ticket 0 holds what no ticket asks for, and says which ticket ("with") each goes best with. */
function showPlan(what) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const its = (t, lane) => Object.entries(t.rows).filter(([l]) => !lane || l === lane).flatMap(([, ids]) => ids.map((id) => byId.get(id)).filter(Boolean));
  const loose = (t) => [...goesWith].filter(([, w]) => t.ticket && w === String(t.ticket)).map(([id]) => byId.get(id)).filter(Boolean);
  const head = (t) => `${no(t)}  ${t.name}${t.when ? ` (${t.when}${t.needs.length ? `; after ${t.needs.map((n) => String(n).padStart(2, "0")).join(", ")}` : ""})` : ""}`;
  const line = (r) => `  [${r.state === "works" ? "x" : " "}] ${r.id} (${r.state}, ${r.size ?? "-"}, ${place.get(r.id).lane}): ${r.what}${r.gap ? `\n        missing: ${r.gap}` : ""}${more(r, "        ")}`;
  if (what === undefined) {
    for (const t of tickets) {
      const lanes = Object.entries(t.rows).map(([l, ids]) => `${l} ${ids.length}`).join(", ");
      console.log(`${head(t)}\n      ${tally(its(t))}${lanes && `; ${lanes}`}${loose(t).length ? `; and ${loose(t).length} the ticket does not name` : ""}`);
    }
  } else if (/^\d+$/.test(what)) {
    const t = tickets.find((x) => x.ticket === Number(what));
    if (!t) return console.log(`no ticket ${what}`);
    console.log(`${head(t)}\n      ${tally(its(t))}`);
    if (t.with) for (const [w, ids] of Object.entries(t.with)) console.log([`goes with ${/^\d+$/.test(w) ? `ticket ${w.padStart(2, "0")}` : w}`, ...ids.map((id) => byId.get(id)).filter(Boolean).map(line)].join("\n"));
    else console.log(its(t).map(line).join("\n"));
    if (loose(t).length) console.log(["not named in the ticket, but in the web game and best done with it", ...loose(t).map(line)].join("\n"));
    if (t.also) console.log(`brings a part of: ${t.also.join(", ")}`);
  } else if (owners[what]) {
    for (const t of tickets) {
      const left = its(t, what).filter((r) => r.state !== "works");
      if (left.length) console.log([head(t), ...left.map(line)].join("\n"));
    }
  } else console.log(`no lane ${what}; the lanes are ${Object.keys(owners).join(", ")}`);
}

/** WAITS. What stands on a branch and is not in `main` yet. `at` is the commit that was read: a branch moves on, so this says so.
 *  When a branch has gone in, put its rows right in migration.jsonl and take its line out of migration_plan.jsonl. */
function waits() {
  const git = (...args) => { try { return execFileSync("git", args, { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const w of waiting) {
    const now = git("rev-parse", `--short=${w.at.length}`, `refs/remotes/origin/${w.waits}`);
    const news = git("merge-base", "--is-ancestor", w.at, "origin/main") !== null ? "; IN MAIN NOW: put its rows right" : now && now !== w.at ? `; the branch is at ${now} by now` : "";
    console.log([`${w.waits}  (read at ${w.at}${news})`, `  ${w.brings}`,
      ...Object.entries(w.rows).map(([id, [state, left]]) => `  ${id}: ${byId.get(id)?.state} -> ${state}${left ? `; missing there: ${left}` : ""}`)].join("\n") + "\n");
  }
}

/** UNMERGED. Work on the web game that lies on a branch and never went into its `main`: nobody who plays the live game knows it, so no
 *  row of the map holds it. `say` is what is to become of it (SAY); the live game comes first, and nothing marked "recommended" or "ask"
 *  is built before Charlie has said so. `at` is the commit to read it in: `git show <at>:<file>`. */
function unmerged(words) {
  const lane = words.length === 1 && owners[words[0]];
  const hits = besides.filter((u) => lane ? u.lane === words[0] : words.every((w) => [u.unmerged, u.of, u.say, u.gives, u.do, ...u.rows ?? [], ...u.files ?? [], ...u.also ?? []].join(" ").toLowerCase().includes(w)));
  if (!hits.length) return console.log("nothing says all of that; try fewer words");
  for (const [say, means] of Object.entries(SAY)) {
    const list = hits.filter((u) => u.say === say).sort((a, b) => (a.for ?? 999) - (b.for ?? 999));
    if (list.length) console.log(`\n${say.toUpperCase()}, ${means}: ${list.length}\n`);
    for (const u of list) {
      console.log([`${u.unmerged}  [${u.state}, lane ${u.lane}${u.for ? `, ticket ${String(u.for).padStart(2, "0")}` : ""}]`, `  gives: ${u.gives}`, ...(u.do ? [`  to do: ${u.do}`] : []),
        ...(u.make ? [`  its 3D: ${u.make}`] : []),
        `  ${u.godot ? `Godot has ${u.godot}; ` : ""}rows: ${u.rows?.join(", ") ?? "none yet"}`,
        `  read it in ${u.at} (${u.of})${u.files?.length ? `: ${u.files.join(", ")}` : ""}${u.also?.length ? `\n  also on ${u.also.slice(0, 6).join(", ")}${u.also.length > 6 ? ` and ${u.also.length - 6} more` : ""}` : ""}`].join("\n") + "\n");
    }
  }
}

/** What is not the same, in the order of what to do about it. "notes" on a difference is what the design notes say of it; "by" is
 *  who wanted it so. What nobody asked the notes about counts as drift: the web game's value stands until somebody decides otherwise. */
function differs(lane) {
  const all = rows.filter((r) => r.diff && (!lane || inLane(r, lane))).flatMap((r) => r.diff.map((d) => ({ r, ...d })));
  const say = (d) => `  ${d.r.id} (${owner(d.r)})\n    web:   ${d.web}\n    Godot: ${d.godot}${d.by ? `\n    kept:  ${d.by}` : `\n    notes: ${d.notes ?? "not asked yet"}`}${elsewhere(d.r).map((t) => `\n    ${t}`).join("")}`;
  const third = (d) => d.notes && !/^(silent|as web)/.test(d.notes);
  const parts = [
    ["to put right: make it the web's", all.filter((d) => !d.by && !third(d))],
    ["where the notes want something of their own: the last line says what to do", all.filter((d) => !d.by && third(d))],
    ["kept as Godot has it, for Charlie to confirm: leave them", all.filter((d) => /to confirm/.test(d.by))],
    ["meant to differ", all.filter((d) => d.by && !/to confirm/.test(d.by))],
  ];
  console.log(parts.filter(([, of]) => of.length).map(([head, of]) => `${of.length} ${head}\n${of.map(say).join("\n")}`).join("\n\n") || "nothing differs");
}

/** JOIN. A merge that stops at migration.jsonl nearly always has two lanes in different rows that stand next to each other. This takes
 *  each side's own changes, row by row, field by field, and in `diff` one difference at a time: one that a side took out was put right
 *  there. What both sides changed differently stays as it is here, and is listed. */
function joinMaps() {
  const side = (n) => {
    const text = execFileSync("git", ["show", `:${n}:${relative(REPO, FILE)}`], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 27 });
    return new Map(text.split("\n").filter(Boolean).map((l) => { const r = JSON.parse(l); return [r.id, r]; }));
  };
  const [base, here, there] = [side(1), side(2), side(3)];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const both = [];
  const fields = (at, b, h, t) => {
    const out = {};
    for (const k of new Set([...Object.keys(h), ...Object.keys(t)])) {
      const v = settle(`${at}, ${k}`, b?.[k], h[k], t[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  };
  const settle = (at, b, h, t) => {
    if (same(h, t) || same(t, b)) return h;
    if (same(h, b)) return t;
    if (at.endsWith(", diff")) {
      const like = (list, d) => list?.find((x) => x.web === d.web);
      const left = (h ?? []).filter((d) => like(t, d) || !like(b, d)).map((d) => (like(t, d) ? fields(at, like(b, d), d, like(t, d)) : d));
      const all = [...left, ...(t ?? []).filter((d) => !like(h, d) && !like(b, d))];
      return all.length ? all : undefined;
    }
    both.push(`${at}:\n    here  ${JSON.stringify(h)}\n    there ${JSON.stringify(t)}`);
    return h;
  };
  const out = [];
  for (const [id, h] of here) {
    const [b, t] = [base.get(id), there.get(id)];
    if (b && !t) { if (same(h, b)) continue; both.push(`${id}: changed here, taken out there`); }
    out.push(t ? fields(id, b, h, t) : h);
  }
  let before = -1; // a row that is new there goes behind the one it stood behind
  for (const [id, t] of there) {
    const at = out.findIndex((r) => r.id === id);
    if (at >= 0) before = at;
    else if (!base.has(id)) out.splice(++before, 0, t);
    else if (!same(t, base.get(id))) both.push(`${id}: changed there, taken out here`);
  }
  writeFileSync(FILE, out.map((r) => JSON.stringify(r) + "\n").join(""));
  console.log(`${out.length} rows. Then: git add ${relative(REPO, FILE)}`);
  if (both.length) { console.error(`${both.length} settled as it is here; look at each:\n  ${both.join("\n  ")}`); process.exit(1); }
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
  const never = besides.filter((u) => words.every((w) => `${u.unmerged} ${u.gives}`.toLowerCase().includes(w)) && !hits.some((r) => u.rows?.includes(r.id)));
  if (never.length) console.log(`\nweb work that never went into main, see migration.mjs unmerged: ${never.map((u) => u.unmerged).join("; ")}`);
} else if (verb === "lane") {
  console.log(rows.filter((r) => inLane(r, args[0]) && (!args[1] || r.state === args[1])).map(brief).join("\n\n"));
} else if (verb === "show") {
  for (const id of args) console.log(JSON.stringify(rows.find((r) => r.id === id) ?? `no row ${id}`, null, 1));
} else if (verb === "differs") differs(args[0]);
else if (verb === "counts") counts();
else if (verb === "plan") showPlan(args[0]);
else if (verb === "waits") waits();
else if (verb === "unmerged") unmerged(args.map((w) => w.toLowerCase()));
else if (verb === "table" && args[0]) table(args[0]);
else if (verb === "join") joinMaps();
else if (verb === "--check") {
  check();
  counts();
  for (const w of wrong) console.error(w);
  if (wrong.length) console.error(`${wrong.length} things in migration.jsonl are not true`);
  process.exit(wrong.length ? 1 : 0);
} else console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).join("\n"));
