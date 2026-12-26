// EC-00: campaign XP / crown simulator. A port of the reference model in Docs/design/sim/ (campaign.py, parse.py,
// report.py). Deterministic expected values, read from web/server/seed.sql and the TS data files; the game does not
// import it. Run from anywhere:
//   node web/scripts/sim/campaign.mjs                  the filed tables, then crowns with caches, walls and bounties
//   node web/scripts/sim/campaign.mjs --reference      campaign tables without the extra crowns table
//   node web/scripts/sim/campaign.mjs --python         the Python model as it is, faults included (with --reference:
//                                                      Docs/design/sim/RESULTS_2026-11-29.md, the results first filed)
//   node web/scripts/sim/campaign.mjs --before <ref>   also run the data at git <ref> and print what changed
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const WEB_ROOT = resolve(HERE, "../..");

// ---- data ------------------------------------------------------------------------------------------------------

/** The rows of one `insert into <name> (...) values ...;` block: strings, numbers, and true/false/null as text. */
function rows(sql, name) {
  const i = sql.indexOf(`insert into ${name} `);
  if (i < 0) throw new Error(`seed.sql has no insert into ${name}`);
  const body = sql.slice(sql.indexOf("values", i) + 6, sql.indexOf(";\n", i));
  const out = [];
  for (const m of body.matchAll(/\(((?:[^()']|'(?:[^']|'')*')*)\)/g)) {
    const row = [];
    for (const c of m[1].matchAll(/'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?)|\b(true|false|null)\b/g)) row.push(c[1] !== undefined ? c[1] : c[2] !== undefined ? Number(c[2]) : c[3]);
    out.push(row);
  }
  return out;
}

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));

/** Everything the model reads, from a `web/` directory. */
export async function loadData(webRoot = WEB_ROOT) {
  const sql = readFileSync(join(webRoot, "server/seed.sql"), "utf8");
  const ts = (f) => import(pathToFileURL(join(webRoot, "src/game/data", f)).href);
  const [q, p, b, ex, mi] = await Promise.all([ts("quests.ts"), ts("progression.ts"), ts("bosses.ts"), ts("explore.ts"), ts("mining.ts")]);
  const cacheZone = Object.fromEntries(rows(sql, "vm_cache_spots").filter((t) => t.length >= 2).map((t) => [t[0], t[1]]));
  return {
    // the caves (data/caves.ts) are optional delves outside every act, so the campaign path leaves their foes out
    // NIGHT-01's slots (nt_ keys) stand only when the night director wakes them near the player after dark (or in the
    // mine); they are optional fights, not the campaign's fixed foes, so the profiles below leave them out
    spawns: rows(sql, "vm_mob_spawns").filter((t) => t.length >= 5 && !String(t[0]).startsWith("nt_") && !t[4].startsWith("cave_")).map((t) => ({ key: t[0], kind: t[1], respawns: t[3] === "true", zone: t[4] })),
    mobXp: Object.fromEntries(rows(sql, "vm_mob_kinds").filter((t) => t.length >= 2).map((t) => [t[0], Math.trunc(t[1])])),
    loot: rows(sql, "vm_loot").filter((t) => t.length >= 4),
    flagMobs: Object.fromEntries(rows(sql, "vm_world_flag_rules").filter((t) => t[1] !== "null").map((t) => [t[0], t[1]])),
    realmCaches: rows(sql, "vm_caches").filter((t) => t[1] === "coin_crown").map((t) => ({ zone: cacheZone[t[0]], crowns: t[2] })),
    quests: byId(Object.values(q.QUESTS)),
    bosses: byId(Object.values(b.BOSSES)),
    LEVEL_XP: p.LEVEL_XP,
    finds: ex.FINDS,
    bounties: ex.BOUNTIES,
    veins: mi.VEINS,
  };
}

// ---- model (campaign.py) ---------------------------------------------------------------------------------------

const ACT_I_ADDITIONS = ["q_first_hearth", "q_stilt_camp", "q_bridge_timber"];
/** mobs added after the 2026-11-29 filing (the Ironclad Orc Warlord, Dec 11): excluded from the original-roster
 *  replay, like ACT_I_ADDITIONS — the filed 2026-11-29 tables had no such mob. */
const POST_2026_11_29_MOBS = ["warlord"];
const ACTS = [
  { act: "I", zones: ["over", "castle"], mains: ["q_bell", "q_cookie", "q_gate"], sides: ["q_wolves", "q_mara", "q_penn", ...ACT_I_ADDITIONS], bosses: ["cookie"] },
  { act: "II", zones: ["kingdom", "hunt", "kennel"], mains: ["q_oath", "q_collar"], sides: ["q_coal", "q_patrol", "q_hounds", "q_stew", "q_hides"], bosses: ["boe"] },
  { act: "III", zones: ["mire", "keep"], mains: ["q_causeway", "q_keep"], sides: ["q_witches"], bosses: ["finlay"] },
  { act: "IV", zones: ["waste", "citadel"], mains: ["q_wasteland"], sides: ["q_last_rites"], bosses: ["grave_king"] },
];
/** main quest -> zones whose spawns are already (partly) cleared before the start check */
const GATE_CHECK = {
  q_collar: ["over", "castle", "kingdom"],
  q_causeway: ["over", "castle", "kingdom", "hunt", "kennel"],
  q_keep: ["over", "castle", "kingdom", "hunt", "kennel", "mire"],
  q_wasteland: ["over", "castle", "kingdom", "hunt", "kennel", "mire", "keep"],
};
const ALL = new Set(ACTS.flatMap((a) => a.sides));
const NORMAL = new Set(["q_wolves", "q_mara", "q_patrol", "q_hounds", "q_hides", "q_witches"]);
/** k = share of each zone's spawns killed once (and of its caches and walls found); reclear = extra share of respawning spawns */
export const PROFILES = [
  { label: "A. Main quests only, 50% of foes", k: 0.5, sides: new Set(), reclear: 0 },
  { label: 'B. Main quests only, 75% of foes ("typical")', k: 0.75, sides: new Set(), reclear: 0 },
  { label: "C. Main quests only, every foe once", k: 1, sides: new Set(), reclear: 0 },
  { label: "D. Normal: every foe once + 6 side quests", k: 1, sides: NORMAL, reclear: 0 },
  { label: "E. Completionist: all side quests + half the respawns again", k: 1, sides: ALL, reclear: 0.5 },
];
/** The withdrawn V4 proposal EC-07, kept because the reference results end with its comparison. */
const EC07_MOB = { skeleton: 58, zombie: 64, ghost: 77, necromancer: 120, undead_knight: 112 };
const EC07_QUEST = { q_wasteland: 3200 };

/**
 * The filed results put right two faults of the Python model. `--python` keeps both, and then the output equals the
 * results first filed.
 *  1. The act midpoint credits the act's first main quest. In Act IV that is `q_wasteland`, whose last step is the
 *     Grave King, so its reward is not paid by the midpoint. Corrected: a quest with a boss step is not credited there.
 *  2. Four foes are counted at the profile's share k, but `vm_world_flag_rules` needs each dead to open the way to its
 *     act's boss: the rocking horse (`nursery`, a step of `q_cookie`), the Kennelmaster (`kennel_gate`), the keep
 *     knight `kk1` (`armoury`, which the `crypt` grate before the throne needs) and the Grave Confessor
 *     (`citadel_gate`). Corrected: each is at least one kill.
 */
const MAIN_PATH_FLAGS = ["nursery", "kennel_gate", "armoury", "citadel_gate"];

/** Python's round(): halves go to the even neighbour. */
function round(x) {
  const f = Math.floor(x);
  const d = x - f;
  return d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1;
}
const num = (n) => (Object.is(n, -0) ? 0 : n).toLocaleString("en-US");
const signed = (n) => (n < 0 ? "-" : "+") + num(Math.abs(n));
const short = (label) => label.split(":")[0].split(",")[0];

// CP-08 made q_keep advise 10 and q_wasteland 14. The filed results measure against 11 and 15 (the gates CP-08
// removed; quest map §5.1 argues from them), and so does this table until the experience curve is rebalanced (EC-07).
const FILED_GATE_LEVEL = { q_keep: 11, q_wasteland: 15 };

export function model(data, mobXp = data.mobXp, questXp = {}, corrected = true) {
  const { spawns, quests: Q, bosses: BOSS, LEVEL_XP } = data;
  const chosenSides = (ids, p) => ids.filter((id) => Q[id] && p.sides.has(id));
  const crownEv = {};
  for (const [kind, item, n, chance] of data.loot) if (item === "coin_crown") crownEv[kind] = n * chance;
  const xpOf = (kind) => mobXp[kind] ?? 0;
  const required = new Set(corrected ? MAIN_PATH_FLAGS.map((f) => data.flagMobs[f]).filter(Boolean) : []);
  /** expected kills of one spawn; a required foe is killed at least once */
  const kills = (s, p) => { const n = p.k + (s.respawns ? p.reclear : 0); return required.has(s.key) ? Math.max(1, n) : n; };
  /** first-pass kills of a kind, against which a quest's kill step is counted */
  const have = (kind, p) => spawns.reduce((a, s) => a + (s.kind !== kind ? 0 : required.has(s.key) ? 1 : p.k), 0);

  function levelOf(xp) {
    let l = 1;
    LEVEL_XP.forEach((t, i) => { if (xp >= t) l = i + 1; });
    return Math.min(l, LEVEL_XP.length);
  }
  /** XP and foe-loot crowns from one zone's spawns */
  function zoneGain(z, p) {
    let xp = 0, cr = 0;
    for (const s of spawns) {
      if (s.zone !== z) continue;
      const n = kills(s, p);
      xp += n * xpOf(s.kind); cr += n * (crownEv[s.kind] ?? 0);
    }
    return { xp, cr };
  }
  /** kills a quest needs beyond k (respawning foes) */
  function extraKills(qid, p) {
    let xp = 0, cr = 0;
    for (const st of Q[qid].steps) {
      if (st.k !== "kill") continue;
      const need = Math.max(0, st.n - have(st.kind, p));
      xp += need * xpOf(st.kind); cr += need * (crownEv[st.kind] ?? 0);
    }
    return { xp, cr };
  }
  const reward = (qid) => questXp[qid] ?? Q[qid].rewards.xp;
  const questGain = (qid, p) => reward(qid) + extraKills(qid, p).xp;

  /** per act: XP at start and end, levels, and crowns (quests, bosses, foe loot) by act end */
  function run(p, acts = ACTS) {
    let xp = 0, cr = 0;
    return acts.map((a) => {
      const start = xp;
      for (const z of a.zones) { const g = zoneGain(z, p); xp += g.xp; cr += g.cr; }
      for (const qid of [...a.mains, ...chosenSides(a.sides, p)]) {
        const g = extraKills(qid, p); xp += g.xp; cr += g.cr;
        xp += reward(qid); cr += Q[qid].rewards.crowns;
      }
      for (const b of a.bosses) { xp += BOSS[b].xp; cr += BOSS[b].crowns; }
      return { act: a.act, start: round(start), end: round(xp), startLevel: levelOf(start), endLevel: levelOf(xp), crowns: round(cr), rawCrowns: cr, rawEnd: xp };
    });
  }
  /** XP available when each main quest with a level gate is offered */
  function gates(p) {
    return Object.entries(GATE_CHECK).map(([gq, before]) => {
      let xp = 0;
      for (const z of before) xp += zoneGain(z, p).xp;
      const prior = ACTS.filter((a) => a.zones.every((z) => before.includes(z)));
      for (const a of prior) {
        for (const qid of [...a.mains, ...chosenSides(a.sides, p)]) xp += questGain(qid, p);
        for (const b of a.bosses) xp += BOSS[b].xp;
      }
      // partial acts: quests whose zones are all already counted (e.g. q_causeway before q_keep)
      for (const a of ACTS) {
        if (prior.includes(a) || !a.mains.includes(gq)) continue;
        for (const qid of a.mains) { if (qid === gq) break; xp += questGain(qid, p); }
      }
      const lvl = FILED_GATE_LEVEL[gq] ?? Q[gq].level;
      const need = LEVEL_XP[lvl - 1];
      return { quest: gq, level: lvl, need, have: round(xp), margin: round(xp - need) };
    });
  }
  /** level after each act's first zone and first main quest */
  function mids(p) {
    let xp = 0;
    return ACTS.map((a) => {
      const first = Q[a.mains[0]];
      const paid = !(corrected && first.steps.some((st) => st.k === "boss"));
      const mid = xp + zoneGain(a.zones[0], p).xp + (paid ? first.rewards.xp : 0);
      for (const z of a.zones) xp += zoneGain(z, p).xp;
      for (const qid of [...a.mains, ...chosenSides(a.sides, p)]) xp += Q[qid].rewards.xp + extraKills(qid, p).xp;
      for (const b of a.bosses) xp += BOSS[b].xp;
      return levelOf(mid);
    });
  }
  /** level and XP when each boss fight starts */
  function bossLevels(p) {
    const A = ACTS;
    const seq = [
      ["zones", A[0].zones], ["q", "q_bell"], ["sides", A[0].sides], ["boss", "cookie"], ["q", "q_cookie"], ["q", "q_gate"],
      ["zones", A[1].zones], ["q", "q_oath"], ["sides", A[1].sides], ["boss", "boe"], ["q", "q_collar"],
      ["zones", A[2].zones], ["q", "q_causeway"], ["sides", A[2].sides], ["boss", "finlay"], ["q", "q_keep"],
      ["zones", A[3].zones], ["sides", A[3].sides], ["boss", "grave_king"], ["q", "q_wasteland"],
    ];
    let xp = 0;
    const out = [];
    for (const [t, v] of seq) {
      if (t === "zones") xp += v.reduce((a, z) => a + zoneGain(z, p).xp, 0);
      else if (t === "q") xp += questGain(v, p);
      else if (t === "sides") xp += chosenSides(v, p).reduce((a, s) => a + questGain(s, p), 0);
      else { out.push({ boss: v, level: levelOf(xp), xp: round(xp) }); xp += BOSS[v].xp; }
    }
    return out;
  }

  /**
   * EC-00 addition: crowns from caches, walls and bounties, per act (not cumulative).
   *  - caches: coin in the solo finds (`FINDS` of kind cache) and in the realm caches (`vm_caches`), times k;
   *  - walls: coin behind the mining walls (`VEINS`), times k; the pick each wall asks for is assumed owned;
   *  - bounties: only profiles that take side quests. Each bounty is paid once, in the first act by whose end the
   *    profile has killed `n` of its foes and is within two levels of it (the board's own rule).
   */
  function extras(p) {
    const base = run(p);
    const paid = new Set();
    return ACTS.map((a, i) => {
      const inAct = (x) => a.zones.includes(x.zone);
      const coin = (list) => list.filter(inAct).reduce((s, f) => s + (f.loot ?? []).reduce((t, [item, n]) => t + (item === "coin_crown" ? n : 0), 0), 0);
      const finds = p.k * coin(data.finds.filter((f) => f.kind === "cache"));
      const realm = p.k * data.realmCaches.filter(inAct).reduce((s, c) => s + c.crowns, 0);
      const walls = p.k * coin(data.veins);
      let bounties = 0;
      if (p.sides.size > 0) {
        const zonesSoFar = ACTS.slice(0, i + 1).flatMap((x) => x.zones);
        for (const b of data.bounties) {
          if (paid.has(b.id) || b.level > base[i].endLevel + 2) continue;
          const done = spawns.reduce((s, sp) => s + (zonesSoFar.includes(sp.zone) && b.kinds.includes(sp.kind) ? kills(sp, p) : 0), 0);
          if (done >= b.n) { paid.add(b.id); bounties += b.crowns; }
        }
      }
      return { act: a.act, caches: finds + realm, walls, bounties };
    });
  }
  return { run, gates, mids, bossLevels, extras };
}

// ---- report (report.py) ----------------------------------------------------------------------------------------

/** The campaign tables, with a replay of the original filed quest roster when requested. */
export function referenceReport(data, corrected = true, originalRoster = false) {
  if (originalRoster) {
    const quests = { ...data.quests };
    for (const id of ACT_I_ADDITIONS) delete quests[id];
    const mobXp = { ...data.mobXp };
    for (const kind of POST_2026_11_29_MOBS) delete mobXp[kind];
    data = {
      ...data,
      quests,
      spawns: data.spawns.filter((s) => !POST_2026_11_29_MOBS.includes(s.kind)),
      mobXp,
      loot: data.loot.filter((row) => !POST_2026_11_29_MOBS.includes(row[0])),
    };
  }
  const m = model(data, data.mobXp, {}, corrected);
  const ec = model(data, { ...data.mobXp, ...EC07_MOB }, EC07_QUEST, corrected);
  const L = [];
  L.push("| Profile | Act I start / mid / end | Act II | Act III | Act IV | XP at campaign end | Crowns (quests, bosses, foe loot) by act end |");
  L.push("| --- | --- | --- | --- | --- | ---: | --- |");
  for (const p of PROFILES) {
    const r = m.run(p), mid = m.mids(p);
    L.push(`| ${p.label} | ${r.map((x, i) => `L${x.startLevel} / L${mid[i]} / L${x.endLevel}`).join(" | ")} | ${num(r.at(-1).end)} | ${r.map((x) => num(x.crowns)).join(" / ")} |`);
  }
  L.push("");
  const g0 = m.gates(PROFILES[0]);
  L.push(`| Profile | ${g0.map((g) => `${g.quest} (L${g.level} = ${num(g.need)})`).join(" | ")} |`);
  L.push("| --- | --- | --- | --- | --- |");
  for (const p of PROFILES) L.push(`| ${short(p.label)} | ${m.gates(p).map((g) => `${num(g.have)} (${signed(g.margin)})`).join(" | ")} |`);
  L.push("");
  L.push("| Profile | Cookie | Boe | Finlay | Grave King |");
  L.push("| --- | --- | --- | --- | --- |");
  for (const p of PROFILES) L.push(`| ${short(p.label)} | ${m.bossLevels(p).map((b) => `L${b.level} (${num(b.xp)} XP)`).join(" | ")} |`);
  L.push("");
  for (const p of PROFILES) {
    const a = m.run(p).at(-1), b = ec.run(p).at(-1);
    L.push(`${p.label.split(":")[0].slice(0, 2)} end L ${a.endLevel} -> ${b.endLevel} xp ${a.end} -> ${b.end} | wasteland gate ${m.gates(p).at(-1).margin} -> ${ec.gates(p).at(-1).margin}`);
  }
  return L.join("\n") + "\n";
}

/** EC-00 addition: crowns by act end with caches, walls and bounties added. */
export function crownsReport(data, corrected = true) {
  const m = model(data, data.mobXp, {}, corrected);
  const L = [];
  L.push("| Profile | Quests, bosses, foe loot | Caches | Walls | Bounties | All crowns by act end |");
  L.push("| --- | --- | --- | --- | --- | --- |");
  for (const p of PROFILES) {
    const base = m.run(p), ex = m.extras(p);
    const cum = (f) => { let t = 0; return ex.map((e) => num(round((t += f(e))))).join(" / "); };
    let extra = 0;
    const total = base.map((b, i) => num(round(b.rawCrowns + (extra += ex[i].caches + ex[i].walls + ex[i].bounties)))).join(" / ");
    L.push(`| ${short(p.label)} | ${base.map((b) => num(b.crowns)).join(" / ")} | ${cum((e) => e.caches)} | ${cum((e) => e.walls)} | ${cum((e) => e.bounties)} | ${total} |`);
  }
  return L.join("\n") + "\n";
}

export const fullReport = (data, corrected = true) => referenceReport(data, corrected) + "\n" + crownsReport(data, corrected);

export function chapterTwoReport(data, corrected = true) {
  const additions = Object.values(data.quests).filter((q) => !q.main && q.chapter === 2).map((q) => q.id);
  if (!additions.length) return "";
  const m = model(data, data.mobXp, {}, corrected);
  const acts = ACTS.map((a) => a.act === "IV" ? { ...a, sides: [...a.sides, ...additions] } : a);
  const profile = PROFILES.at(-1);
  const before = m.run(profile).at(-1);
  const after = m.run({ ...profile, sides: new Set([...profile.sides, ...additions]) }, acts).at(-1);
  return [
    "### Chapter II side missions (EC-00 completionist; original profiles above for comparison)",
    "",
    "| Act IV end | XP | Level | Crowns (quests, bosses, foe loot) |",
    "| --- | ---: | ---: | ---: |",
    `| Without the new missions | ${num(before.end)} | L${before.endLevel} | ${num(before.crowns)} |`,
    `| With all ${additions.length} new missions | ${num(after.end)} | L${after.endLevel} | ${num(after.crowns)} |`,
    "",
  ].join("\n");
}

// ---- command line ----------------------------------------------------------------------------------------------

const MODULE_EXT = /\.(?:[cm]?tsx?|[cm]?jsx?)$/;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const SPEC_EXT = /\.(?:[cm]?[jt]sx?|json)$/;

/** Relative module specifiers (`import` / `export from` / `import()`), type-only included. Comments are skipped. */
function relativeSpecifiers(source) {
  const stripped = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^\\:])\/\/.*$/gm, "$1");
  const specs = [];
  const re = /\b(?:import|export)\s+(?:type\s+)?(?:[^;]*?\sfrom\s+)?["'](\.[^"']+)["']|\bimport\s*\(\s*["'](\.[^"']+)["']\s*\)/g;
  for (const m of stripped.matchAll(re)) {
    const spec = m[1] || m[2];
    if (spec?.startsWith(".")) specs.push(spec);
  }
  return specs;
}

function gitOut(repo, args) {
  const r = spawnSync("git", args, { cwd: repo, encoding: "utf8", maxBuffer: 1 << 24, stdio: ["ignore", "pipe", "ignore"] });
  return r.status === 0 ? r.stdout : null;
}

function isFollowedModule(path) {
  const name = posix.basename(path);
  return MODULE_EXT.test(name) && !TEST_FILE.test(name);
}

function resolveAgainst(files, from, spec) {
  const base = posix.normalize(posix.join(posix.dirname(from), spec));
  if (!base || base.startsWith("..") || base.startsWith("/")) return null;
  const candidates = SPEC_EXT.test(spec)
    ? [base]
    : [base, ...[".ts", ".tsx", ".mts", ".js", ".mjs", ".json"].flatMap((ext) => [base + ext, posix.join(base, `index${ext}`)])];
  for (const candidate of candidates) if (files.has(candidate)) return candidate;
  return null;
}

/** Blob contents at `ref` for `paths`, in order. One `git cat-file` for the whole list. */
function readBlobs(repo, ref, paths) {
  const out = new Map();
  if (!paths.length) return out;
  const r = spawnSync("git", ["cat-file", "--batch"], {
    cwd: repo,
    input: paths.map((p) => `${ref}:${p}\n`).join(""),
    maxBuffer: 1 << 26,
  });
  if (r.status !== 0 || !r.stdout) return out;
  const buf = r.stdout;
  let i = 0;
  for (const path of paths) {
    const nl = buf.indexOf(0x0a, i);
    if (nl < 0) break;
    const header = buf.toString("utf8", i, nl);
    i = nl + 1;
    if (header.endsWith(" missing")) {
      out.set(path, null);
      continue;
    }
    const size = Number(header.split(" ").at(-1));
    if (!Number.isFinite(size) || size < 0 || i + size > buf.length) break;
    out.set(path, buf.toString("utf8", i, i + size));
    i += size;
    if (buf[i] === 0x0a) i += 1;
  }
  return out;
}

/**
 * Repo paths outside `web/src/game/data` that the non-test data modules at `ref` import, transitively.
 * Null when this ref has no seed.sql or no data files (nothing to compare).
 * Test files ship inside the data directory but are not roots: the simulator never loads them.
 */
export function dataImportClosure(repo, ref) {
  const listed = gitOut(repo, ["ls-tree", "-r", "--name-only", ref, "web"]);
  if (listed == null) return null;
  const files = new Set(listed.split("\n").filter(Boolean));
  if (!files.has("web/server/seed.sql")) return null;
  const seen = new Set();
  const extra = [];
  let pending = [];
  for (const path of files) {
    if (!path.startsWith("web/src/game/data/") || !isFollowedModule(path) || seen.has(path)) continue;
    seen.add(path);
    pending.push(path);
  }
  if (!pending.length) return null;
  while (pending.length) {
    const texts = readBlobs(repo, ref, pending);
    const next = [];
    for (const path of pending) {
      const text = texts.get(path);
      if (!text) continue;
      for (const spec of relativeSpecifiers(text)) {
        const resolved = resolveAgainst(files, path, spec);
        if (!resolved || seen.has(resolved)) continue;
        seen.add(resolved);
        if (!resolved.startsWith("web/src/game/data/")) extra.push(resolved);
        if (isFollowedModule(resolved)) next.push(resolved);
      }
    }
    pending = next;
  }
  extra.sort();
  return extra;
}

/** The report for the data files as they are at a git ref. */
function reportAt(ref, flags) {
  const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: HERE, encoding: "utf8" }).trim();
  const dir = mkdtempSync(join(tmpdir(), "veyr-sim-"));
  try {
    execFileSync("git", ["rev-parse", "--verify", "--quiet", `${ref}^{tree}`], { cwd: repo });
    // data/*.ts imports modules outside that directory (engine/noise.ts, world/burgerPlaces.ts,
    // world/layout.ts, combat/hero-guard.ts, systems/dialogue/dialogue.ts). Archive the closure
    // or the comparison child cannot load the ref. A ref from before the data files existed has
    // nothing to compare with.
    const extra = dataImportClosure(repo, ref);
    if (extra === null) return null;
    let tar;
    try { tar = execFileSync("git", ["archive", ref, "web/server/seed.sql", "web/src/game/data", ...extra], { cwd: repo, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); }
    catch { return null; }
    execFileSync("tar", ["-x", "-C", dir], { input: tar });
    // a child process: the same module paths would otherwise resolve to the copies already imported
    const r = spawnSync(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), "--root", join(dir, "web"), ...flags], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`simulator failed on ${ref}:\n${r.stderr}`);
    return r.stdout;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main(argv) {
  const arg = (name) => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
  if (!process.features.typescript) {
    // Node before 22.18 needs the flag to import the .ts data files
    const r = spawnSync(process.execPath, ["--experimental-strip-types", fileURLToPath(import.meta.url), ...argv], { stdio: "inherit" });
    process.exit(r.status ?? 1);
  }
  const data = await loadData(arg("--root") ? resolve(arg("--root")) : WEB_ROOT);
  const corrected = !argv.includes("--python");
  const extended = chapterTwoReport(data, corrected);
  const after = argv.includes("--reference") ? referenceReport(data, corrected, !corrected) : fullReport(data, corrected) + (extended ? "\n" + extended : "");
  const ref = arg("--before");
  if (!ref) return void process.stdout.write(after);
  const before = reportAt(ref, argv.filter((a) => a === "--python" || a === "--reference"));
  if (before === null) return void console.log(`## Campaign simulator (${ref} has no data files to compare with)\n\n${after}`);
  console.log(`## Campaign simulator: before (${ref})\n\n${before}`);
  console.log(`## Campaign simulator: after (working tree)\n\n${after}`);
  const a = before.split("\n"), b = after.split("\n");
  const changed = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) changed.push(`- ${a[i] ?? ""}\n+ ${b[i] ?? ""}`);
  console.log(changed.length ? `## Changed rows (${changed.length})\n\n${changed.join("\n")}` : "## No change: the data files give the same tables before and after.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
