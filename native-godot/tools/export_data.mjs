// Writes native-godot/data/*.json from the shipping game's own tables, so the native build keeps the same ids and values.
// Reads web/; never writes there. Nothing in data/ is edited by hand except native_data.json and models.json;
// other tools write some files there too (tools/rules/export_seed.mjs is one). A file is only ever deleted here when this
// tool wrote it before (it is in the committed index.json) and no longer does.
//   node tools/export_data.mjs           write
//   node tools/export_data.mjs --check   fail if any committed file is out of date
// Needs Node 22.15+ and web/node_modules (three, typescript): web/node_modules, or VEYR_WEB_MODULES=<folder>, or the
// main checkout's when this runs in a git worktree.
//
// How it reads: every .ts module is compiled and imported as it is. The hook also hands back each module's
// non-exported top-level constants (__locals), so no value is copied by hand. Numbers written inline inside a
// function are picked out by the patterns in TUNING: a pattern that no longer matches fails the export.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const DATA = join(here, "../data");
export const SRC = join(here, "../../web/src");
const SRC_URL = pathToFileURL(SRC + "/").href;

export function findModules() {
  const tries = [process.env.VEYR_WEB_MODULES, join(here, "../../web/node_modules")];
  try {
    const common = execFileSync("git", ["-C", here, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" }).trim();
    tries.push(join(dirname(common), "web/node_modules"));
  } catch { /* not a checkout */ }
  const hit = tries.find((d) => d && existsSync(join(d, "typescript")) && existsSync(join(d, "three")));
  if (!hit) throw new Error("web/node_modules not found: run npm ci in web/, or set VEYR_WEB_MODULES");
  return hit;
}

// ------------------------------------------------------------------ loading web/src in Node

let ts;

function installHooks(modules) {
  const anchor = pathToFileURL(join(modules, "_.js")).href;
  ts = createRequire(join(modules, "_.js"))("typescript");
  registerHooks({
    resolve(spec, ctx, next) {
      if (!ctx.parentURL?.startsWith(SRC_URL)) return next(spec, ctx);
      if (spec.startsWith(".")) {
        const path = fileURLToPath(new URL(spec.replace(/\?.*$/, ""), ctx.parentURL));
        const found = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find((c) => existsSync(c) && statSync(c).isFile());
        const code = found && /\.(ts|tsx|js|mjs|json)$/.test(found) && !spec.includes("?");
        return { url: pathToFileURL(found ?? path).href + (code ? "" : "?asset"), shortCircuit: true };
      }
      // an asset from a package (a ?url import) is only ever a path to us
      if (spec.includes("?")) return { url: `${SRC_URL}${spec.replace(/\?.*$/, "")}?asset`, shortCircuit: true };
      return next(spec, { ...ctx, parentURL: anchor });
    },
    load(url, ctx, next) {
      if (url.endsWith("?asset")) return { format: "module", source: `export default ${JSON.stringify(url.slice(SRC_URL.length, -6))};`, shortCircuit: true };
      if (!url.startsWith(SRC_URL) || !/\.tsx?$/.test(url)) return next(url, ctx);
      const file = fileURLToPath(url);
      const src = readFileSync(file, "utf8");
      const out = ts.transpileModule(src, { fileName: file, compilerOptions: { module: 99, target: 99, jsx: 4 } }).outputText;
      const names = [];
      for (const s of parse(file, src).statements) {
        if (!ts.isVariableStatement(s) || !(s.declarationList.flags & ts.NodeFlags.Const)) continue;
        if (s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
        for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name)) names.push(d.name.text);
      }
      return { format: "module", source: `${out}\nexport const __locals = () => ({ ${names.join(", ")} });\n`, shortCircuit: true };
    },
  });
}

/** Just enough of a browser for the modules that look for one, and for the overworld builder to run without drawing. */
function installStubs() {
  const noop = () => {};
  const context = (canvas) => new Proxy({}, {
    get(t, k) {
      if (k === "getImageData" || k === "createImageData") return (a, b, w, h) => ({ width: w ?? a, height: h ?? b, data: new Uint8ClampedArray((w ?? a) * (h ?? b) * 4) });
      if (k === "measureText") return () => ({ width: 10 });
      if (k === "createLinearGradient" || k === "createRadialGradient" || k === "createPattern") return () => ({ addColorStop: noop });
      if (k === "canvas") return canvas;
      return k in t ? t[k] : noop;
    },
  });
  const canvas = () => {
    const c = { width: 1, height: 1, style: {}, addEventListener: noop, removeEventListener: noop };
    c.getContext = () => context(c);
    return c;
  };
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set("document", { createElement: canvas, createElementNS: canvas, documentElement: { dataset: {} } });
  set("window", globalThis);
  set("self", globalThis);
  set("localStorage", { getItem: () => null, setItem: noop, removeItem: noop });
  set("location", { search: "", href: "http://localhost/" });
  set("navigator", { userAgent: "node", maxTouchPoints: 0, getGamepads: () => [] });
  set("matchMedia", () => ({ matches: false, addEventListener: noop }));
  set("Image", function () { return { addEventListener: noop, style: {} }; });
}

const parse = (file, src) => ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const source = (file) => readFileSync(join(SRC, file), "utf8");

const loaded = new Map();
/** Imports web/src/<file> and returns its exports and non-exported top-level constants together. */
export async function web(file) {
  if (!loaded.has(file)) {
    if (!ts) {
      installStubs();
      installHooks(findModules());
    }
    const m = await import(SRC_URL + file);
    const { __locals, ...exported } = m;
    loaded.set(file, { ...__locals(), ...exported });
  }
  return loaded.get(file);
}

// ------------------------------------------------------------------ plain values

const SKIP = Symbol("not data");

/** A value as JSON can hold it. Functions inside a table keep their source, so the rule can be ported. */
export function plain(v, inside = false) {
  if (v === null || typeof v === "string" || typeof v === "boolean") return v;
  if (Number.isNaN(v)) throw new Error("a table holds NaN: a rule was called with the wrong argument");
  if (typeof v === "number") return Number.isFinite(v) ? v : v > 0 ? 1e30 : -1e30;
  if (typeof v === "function") return inside && !/^class\b/.test(String(v)) ? { $fn: String(v).replace(/\s+/g, " ") } : SKIP;
  if (typeof v !== "object") return SKIP;
  if (v instanceof Set) return plain([...v], inside);
  if (v instanceof Map) return plain(Object.fromEntries(v), inside);
  if (v.isColor) return `#${v.getHexString()}`;
  if (v.isVector3) return [v.x, v.y, v.z];
  if (v.isVector2) return [v.x, v.y];
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v, (x) => { const p = plain(x, true); return p === SKIP ? null : p; });
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return SKIP;
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    const p = x === undefined ? SKIP : plain(x, true);
    if (p !== SKIP) out[k] = p;
  }
  return out;
}

const isEmpty = (v) => v === null || (typeof v === "object" && Object.keys(v).length === 0);

// ------------------------------------------------------------------ numbers written inline

/** [name, file, pattern]. One capture gives a number (or a string), several give a list. */
export const TUNING = {
  movement: [
    ["body_radius", "game/Game.ts", /env\.col\.resolve\(P\.x, P\.z, ([\d.]+), P\.y\)/],
    ["zone_edge_pad_indoor_outdoor", "game/Game.ts", /const pad = zd\.indoor \? ([\d.]+) : ([\d.]+);/],
    ["walk_stick_scale", "game/Game.ts", /SPEEDS\.walk \* Math\.min\(1, mag \* ([\d.]+)\)\)/],
    ["stick_sprint_threshold", "game/Game.ts", /sprintWant = \(mag > ([\d.]+) && !lockOn\)/],
    ["stick_move_deadzone", "game/Game.ts", /canMove && mag > ([\d.]+)\)/],
    ["block_speed", "game/Game.ts", /if \(P\.blocking\) target = Math\.min\(target, ([\d.]+)\);/],
    ["wading_depth_and_scale", "game/Game.ts", /if \(wet > ([\d.]+)\) target \*= ([\d.]+);/],
    ["overload_scale", "game/Game.ts", /packLoad\(items\) > LOAD_LIMIT\) target \*= ([\d.]+);/],
    ["accel_and_brake_rate", "game/Game.ts", /Math\.exp\(-dt \* \(target > 0 \? (\d+) : (\d+)\)\)/],
    ["knockback_decay", "game/Game.ts", /P\.kx \*= Math\.exp\(-dt \* (\d+)\);/],
    ["turn_rate", "game/Game.ts", /dt \* \(riding \? STEED_TURN : (\d+)\)\)/],
    ["attack_charge_hold", "game/Game.ts", /if \(P\.holdT > ([\d.]+) && P\.action === "none" && playing\) startAction\("charge"/],
    ["speed_scale_charge", "game/Game.ts", /P\.action === "charge"\) \{\s*speedMul = ([\d.]+);/],
    ["speed_scale_gather_cast_hurt", "game/Game.ts", /canMove = P\.action === "cast";\s*speedMul = ([\d.]+);/],
    ["swing_move_after_and_scale", "game/Game.ts", /canMove = k > ([\d.]+);\s*speedMul = ([\d.]+);/],
    ["swing_lunge_heavy_light", "game/Game.ts", /P\.action === "heavy" \? ([\d.]+) : ([\d.]+);\s*P\.kx \+=/],
    ["light_combo_window", "game/Game.ts", /if \(wasLight\) P\.comboT = ([\d.]+);/],
    ["light_queue_from", "game/Game.ts", /P\.at > P\.dur \* ([\d.]+)\) P\.queued = true;/],
  ],
  stamina: [
    ["start", "game/Game.ts", /stam: (\d+), maxStam: (\d+), mana: 0/],
    ["sprint_min_in_combat", "game/Game.ts", /P\.sprint = !riding && sprintWant && \(!inCombat \|\| P\.stam > (\d+)\)/],
    ["sprint_per_second", "game/Game.ts", /P\.stam - (\d+) \* \(1 - marks\.sprint\) \* dt/],
    ["sprint_regen_delay", "game/Game.ts", /\(1 - marks\.sprint\) \* dt\);\s*P\.stamT = ([\d.]+);/],
    ["dodge_min", "game/Game.ts", /if \(P\.stam < (\d+)\) \{\s*say\("Out of breath"\);/],
    ["dodge_cost", "game/Game.ts", /P\.stam - (\d+) \* \(qstep \? QUICKSTEP\.staminaMul : 1\)/],
    ["dodge_regen_delay", "game/Game.ts", /tm\.rollCost \* \(1 - marks\.roll\)\);\s*P\.stamT = ([\d.]+);\s*P\.holding = false;/],
    ["attack_cost_heavy_light_flat", "game/Game.ts", /heavy \? w\.stamHeavy \* ([\d.]+) : w\.stamLight \* ([\d.]+)\) \+ (\d+)\)/],
    ["attack_min_fraction", "game/Game.ts", /if \(P\.stam < cost \* ([\d.]+)\) \{/],
    ["attack_regen_delay", "game/Game.ts", /P\.stam = Math\.max\(0, P\.stam - spend\);\s*P\.stamT = ([\d.]+);/],
    ["block_regen_delay", "game/Game.ts", /tm\.blockCost;\s*P\.stamT = ([\d.]+);/],
    ["regen_blocking_idle", "game/Game.ts", /\(P\.blocking \? (\d+) : (\d+)\) \* dt \* \(setWorn\("hound"\)/],
    ["hound_set_regen", "game/Game.ts", /\(setWorn\("hound"\) \? ([\d.]+) : 1\) \* regenMod/],
  ],
  health_and_breath: [
    ["start_hp", "game/Game.ts", /hp: (\d+), maxHp: (\d+), iframe: 0, blocking: false/],
    ["regen_hp_per_second", "game/Game.ts", /P\.hp \+ (\d+) \* fed\.hpRegen \* dt/],
    ["regen_delay_after_hurt", "game/Game.ts", /combatT = 4;\s*P\.regenT = (\d+);/],
    ["combat_lasts", "game/Game.ts", /combatT = (\d+);\s*P\.regenT = 6;/],
    ["breath_per_second_combat_calm", "game/Game.ts", /P\.mana \+ \(inCombat \? ([\d.]+) : ([\d.]+)\) \* dt/],
    ["ember_bolt_speed_and_life", "game/Game.ts", /vx: fx \* (\d+), vz: fz \* \d+, life: ([\d.]+), zone: P\.zone, dmg: emberDamage/],
    ["ember_cast_seconds", "game/Game.ts", /startAction\("cast", ([\d.]+), hitWindow\("cast"\)\.at\);/],
    ["ember_soft_lock_range", "game/Game.ts", /softLock\((\d+)\);\s*startAction\("cast"/],
  ],
  defence: [
    ["block_facing_half_angle", "game/Game.ts", /const facing = Math\.abs\(Math\.atan2\(Math\.sin\(ang - P\.yaw\), Math\.cos\(ang - P\.yaw\)\)\) < ([\d.]+);/],
    ["parry_window", "game/Game.ts", /P\.blockT < ([\d.]+) \+ marks\.parry/],
    ["parry_stagger", "game/Game.ts", /o\.source\.stagger\(([\d.]+)\);/],
    ["finlay_riposte_window", "game/Game.ts", /tm\.riposte > 0\) riposte = (\d+);/],
    ["shield_block_damage_and_stamina", "game/Game.ts", /d = Math\.round\(d \* \(P\.shield \? ([\d.]+) :[\s\S]*?P\.stam -= dmg \* \(P\.shield \? ([\d.]+) :/],
    ["bk_set_block_cost", "game/Game.ts", /\(setWorn\("bk"\) \? ([\d.]+) : 1\) \* tm\.blockCost/],
    ["knockback_speed", "game/Game.ts", /P\.kx \+= \(dx \/ l\) \* k \* (\d+);/],
  ],
  attacks: [
    ["dodge_speed_and_falloff", "game/Game.ts", /const sp = (\d+) \* \(1 - k \* ([\d.]+)\) \* rollMul;/],
    ["dodge_seconds", "game/Game.ts", /load \? load\.dur : ([\d.]+), 9\);/],
    ["dodge_iframes", "game/Game.ts", /load \? load\.iframe : ([\d.]+);/],
    ["combo_third_light_damage", "game/Game.ts", /P\.action === "light3" \? ([\d.]+) : 1;/],
    ["damage_roll_min_and_spread", "game/Game.ts", /dmgBase \* chain \* \(([\d.]+) \+ rng\(\) \* ([\d.]+)\)/],
    ["reach_add_heavy_light", "game/Game.ts", /msDef \? msDef\.reach : heavy \? ([\d.]+) : ([\d.]+)\)/],
    ["arc_axe_heavy_spear_other", "game/Game.ts", /w\.family === "axe" \? ([\d.]+) : ([\d.]+)\) : w\.family === "spear" \? ([\d.]+) : ([\d.]+)\)\)/],
    ["bk_set_damage", "game/Game.ts", /\(setWorn\("bk"\) \? ([\d.]+) : 1\) \* ripo/],
    ["opening_damage", "game/Game.ts", /dgDef \? openingMul\(w\.family, openWord\) : ([\d.]+)\)/],
    ["light_seconds_third_other", "game/Game.ts", /\(P\.combo === 3 \? ([\d.]+) : ([\d.]+)\) \* swingScale\(w\)/],
    ["heavy_seconds", "game/Game.ts", /msDef \? attackDuration\(w\.family, "heavy"\) : ([\d.]+) \* swingScale\(w\)/],
    ["backstab_behind_dot", "game/Game.ts", /Math\.cos\(m\.yaw\)\) \/ l < (-[\d.]+);/],
    ["ember_base_damage", "game/Game.ts", /const fireDmg = b\.dmg \?\? Math\.round\((\d+) \* tm\.ember\);/],
    ["soft_lock_range", "game/Game.ts", /function softLock\(range = ([\d.]+)\)/],
    ["lock_drop_extra_and_next_range", "game/Game.ts", /> LOCK_RANGE \+ (\d+)\) \{[\s\S]*?Math\.hypot\(q\.x - P\.x, q\.z - P\.z\) < (\d+); \}\);/],
    ["lock_cone_half_angle_and_near", "game/Game.ts", /if \(ang > ([\d.]+) && d > (\d+)\) return;/],
  ],
  camera: [
    ["near_first_third", "game/Game.ts", /const near = first \? ([\d.]+) : ([\d.]+);/],
    ["fov_portrait_landscape", "game/Game.ts", /const goal = first \? view\.fov : camera\.aspect < 1 \? (\d+) : (\d+);/],
    ["boom_start", "game/Game.ts", /let camDist = ([\d.]+);/],
    ["pitch_start", "game/Game.ts", /let camPitch = ([\d.]+);/],
    ["boom_portrait_boss_indoor_outdoor", "game/Game.ts", /const camGoal = portrait \? ([\d.]+) : bossOn \? ([\d.]+) : ZONES\[P\.zone\]\.indoor \? ([\d.]+) : ([\d.]+);/],
    ["boom_ease_rate", "game/Game.ts", /camDist \+= \(camGoal - camDist\) \* \(FREEZE \? 1 : Math\.min\(1, rdt \* (\d+)\)\)/],
    ["auto_follow_delay_speed_rate", "game/Game.ts", /const moving = Math\.hypot\(P\.vx, P\.vz\) > ([\d.]+);\s*if \(lookT > ([\d.]+) && moving/],
    ["pitch_recentre_delay_below_target", "game/Game.ts", /else if \(lookT > ([\d.]+) && camPitch < ([\d.]+)\) camPitch \+= \(([\d.]+) - camPitch\)/],
    ["target_height", "game/Game.ts", /camTgt\.set\(P\.x, P\.y \+ ([\d.]+), P\.z\);/],
    ["shoulder", "game/Game.ts", /const shoulder = portrait \? 0 : ([\d.]+);/],
    ["ground_clearance", "game/Game.ts", /const g = groundAt\(x, z\) \+ ([\d.]+);/],
    ["follow_rate", "game/Game.ts", /const k = returning \? 1 : 1 - Math\.exp\(-rdt \* (\d+)\);/],
    ["lock_yaw_rate", "game/Game.ts", /camYaw \+= diff \* Math\.min\(1, rdt \* (\d+)\);\s*const aim = view\.first/],
  ],
  pad_feel: [
    ["look_yaw_pitch_per_second", "input/padPlay.ts", /api\.turn\(ease\(f\.rx\) \* ([\d.]+) \* rate[\s\S]*?ease\(f\.ry\) \* ([\d.]+) \* rate/],
    ["look_ease_flat_and_curve", "input/padPlay.ts", /v \* \(([\d.]+) \+ ([\d.]+) \* Math\.abs\(v\)\)/],
    ["target_flick", "input/padPlay.ts", /Math\.abs\(f\.rx\) > ([\d.]+) \? Math\.sign/],
    ["sprint_ends_under_lean", "input/padPlay.ts", /this\.sprint && lean < ([\d.]+)\)/],
    ["held_work_repeat", "input/padPlay.ts", /this\.workT = ([\d.]+);/],
    ["menu_first_repeat", "input/spatial.ts", /this\.t = -(0\.36);/],
    ["menu_repeat", "input/spatial.ts", /this\.t = -(0\.1);/],
  ],
  people: [
    ["run_beyond_going_home_and_else", "game/play/npc-movement.ts", /goHome \? (\d+) : (\d+)\)/],
    ["walk_speed", "game/play/npc-movement.ts", /def\.speed \?\? ([\d.]+);/],
    ["skip_ahead_player_and_distance", "game/play/npc-movement.ts", /toPlayer > (\d+) && distance > ([\d.]+);/],
  ],
  world: [
    ["night_from_and_until_hour", "game/systems/encounters.ts", /hour >= ([\d.]+) \|\| hour < ([\d.]+);/],
    ["dropped_item_reach", "game/play/terrain-pickups.ts", /Math\.hypot\(drop\.x - x, drop\.z - z\) <= ([\d.]+)\)/],
  ],
  landed_blow: [
    ["finisher_stop_and_shake", "game/systems/combat/cues.ts", /hitStop: (0\.12), shake: (0\.26) \}/],
    ["stop_heavy_light", "game/systems/combat/cues.ts", /hitStop: heavy \? ([\d.]+) : ([\d.]+),/],
    ["shake_heavy_light", "game/systems/combat/cues.ts", /shake: heavy \? ([\d.]+) : ([\d.]+),/],
  ],
  death: [
    ["cold_open_wake_iframes", "game/Game.ts", /P\.hp = 1;\s*P\.iframe = (\d+);/],
  ],
};

/** Numbers and tables written as constants inside functions: every `const UPPER_CASE = <literal>` at any depth. */
function innerConsts(file) {
  const out = {};
  const literal = (n) => {
    if (ts.isNumericLiteral(n)) return Number(n.text);
    if (ts.isStringLiteralLike(n)) return n.text;
    if (n.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (n.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (ts.isAsExpression(n) || ts.isParenthesizedExpression(n)) return literal(n.expression);
    if (ts.isPrefixUnaryExpression(n) && n.operator === ts.SyntaxKind.MinusToken) { const v = literal(n.operand); return typeof v === "number" ? -v : SKIP; }
    if (ts.isArrayLiteralExpression(n)) { const a = n.elements.map(literal); return a.includes(SKIP) ? SKIP : a; }
    if (ts.isObjectLiteralExpression(n)) {
      const o = {};
      for (const p of n.properties) {
        const v = ts.isPropertyAssignment(p) ? literal(p.initializer) : SKIP;
        if (v === SKIP) return SKIP;
        o[p.name.getText().replace(/^["']|["']$/g, "")] = v;
      }
      return o;
    }
    if (ts.isNewExpression(n) && n.expression.getText() === "Set" && n.arguments?.length === 1) return literal(n.arguments[0]);
    return SKIP;
  };
  const walk = (node, depth) => {
    if (ts.isVariableDeclaration(node) && depth > 0 && /^[A-Z][A-Z0-9_]+$/.test(node.name.getText()) && node.initializer) {
      const v = literal(node.initializer);
      if (v !== SKIP) out[node.name.getText()] = v;
    }
    ts.forEachChild(node, (c) => walk(c, depth + (ts.isFunctionLike(node) || ts.isClassLike(node) ? 1 : 0)));
  };
  walk(parse(file, source(file)), 0);
  return out;
}

// ------------------------------------------------------------------ the words the player reads

/** Judged as written and with every {expression} read as 0. A capital and a trailing space is the front half of a line ("Revive " + name). */
const TEXTISH = /[A-Za-z]\S*(?: +[^\sA-Za-z]+)* +\S*[A-Za-z]|^[A-Z][a-z’']+[.!?]$|^\s*[A-Z][a-z]+ [^a-z]*$|^ [·×a-z ]*[a-z]{3,}\.?$/;
const CODEISH = /gl_|uniform |varying |#include|vec[234]\(|^\.|rgba?\(|px |^\d+(\.\d+)?%? \d|^[a-z0-9_-]*[0-9_-][a-z0-9_-]*( [a-z0-9_-]+)*$|^[a-z]+( [a-z]+)* [a-z]*[0-9_-][a-z0-9_-]*$|^vm-|[{};]\s*$|^M[\d ]|https?:/;

/** Every written line in a file, by the function or constant it sits in. `${...}` in a template is kept as {expression}. */
function stringsOf(file) {
  const out = {};
  const add = (node, text, bare = text) => {
    if (![text, bare].some((t) => TEXTISH.test(t) && !CODEISH.test(t))) return;
    let where = "";
    for (let p = node.parent; p; p = p.parent) {
      if ((ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p) || ts.isClassDeclaration(p)) && p.name) { where = p.name.getText() + (where ? "." + where : ""); }
      else if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) && p.parent?.parent?.parent && ts.isSourceFile(p.parent.parent.parent)) where = p.name.text + (where ? "." + where : "");
    }
    const list = (out[where || "module"] ??= []);
    if (!list.includes(text)) list.push(text);
  };
  const walk = (node) => {
    if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
    if (ts.isStringLiteralLike(node)) add(node, node.text);
    else if (ts.isTemplateExpression(node)) add(node, node.head.text + node.templateSpans.map((s) => `{${s.expression.getText().replace(/\s+/g, " ")}}${s.literal.text}`).join(""),
      node.head.text + node.templateSpans.map((s) => "0" + s.literal.text).join(""));
    ts.forEachChild(node, walk);
  };
  walk(parse(file, source(file)));
  return out;
}

// ------------------------------------------------------------------ the tables

export function sourceFiles(dir) {
  return readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sourceFiles(`${dir}/${e.name}`) : /\.(test|d)\.tsx?$/.test(e.name) ? [] : [`${dir}/${e.name}`]).sort();
}

export async function build() {
  const tables = {};
  /** file -> tables it feeds */
  const fed = new Map();
  const note = (file, table) => (fed.get(file) ?? fed.set(file, new Set()).get(file)).add(table);

  /** Adds a table. `files` are the sources; `x` says how its x positions are written. */
  async function table(name, files, make, extra = {}) {
    const mods = [];
    for (const f of files) {
      note(f, name);
      mods.push(/\.tsx?$/.test(f) ? await web(f) : null);
    }
    const data = plain(await make(...mods));
    const rows = extra.rows?.(data) ?? Object.keys(data).length;
    delete extra.rows;
    tables[name] = { source: files.map((f) => "web/src/" + f), rows, data, ...extra };
  }
  const data = (name, file, key, extra) => table(name, [file], (m) => {
    if (m[key] === undefined) throw new Error(`${file} has no ${key}`);
    return m[key];
  }, extra);

  /** A bag of one area's constants: {module: {NAME: value}}. `want` is "*" (every data constant) or a list of names. */
  async function bag(name, spec, more = async () => ({})) {
    const files = Object.keys(spec);
    const gave = new Set();
    await table(name, files, async (...mods) => {
      const out = {};
      files.forEach((f, i) => {
        const key = f.replace(/\.tsx?$/, "").split("/").pop().replace(/[^A-Za-z0-9]+/g, "_");
        const all = spec[f] === "*";
        const group = {};
        for (const n of all ? Object.keys(mods[i]).sort() : spec[f]) {
          if (mods[i][n] === undefined) throw new Error(`${f} has no ${n}`);
          const v = plain(mods[i][n]);
          if (v !== SKIP && !(all && isEmpty(v))) group[n] = v;
        }
        if (Object.keys(group).length) gave.add(f);
        if (Object.keys(group).length) out[out[key] ? f.replace(/\.tsx?$/, "").replace(/[^A-Za-z0-9]+/g, "_") : key] = group;
      });
      return { ...out, ...(await more(...mods)) };
    }, { rows: (d) => Object.values(d).reduce((n, g) => n + (g && typeof g === "object" ? Object.keys(g).length : 1), 0) });
    // a file whose constants all turned out to be code gives the table nothing: the account must say so
    if (gave.size) for (const f of files) if (!gave.has(f)) {
      fed.get(f).delete(name);
      tables[name].source = tables[name].source.filter((x) => x !== "web/src/" + f);
    }
  }

  const D = "game/data/", S = "game/systems/", P = "game/play/", W = "game/world/", C = "game/systems/combat/";
  const items = (await web(D + "items.ts"));
  const byId = (list) => Object.fromEntries(list.map((r) => [r.id, r]));

  // ---- items, craft and trade
  await data("items", "game/content.ts", "ITEMS");
  await data("item_descriptions", D + "items.ts", "DESCRIPTIONS");
  await data("rarity_color", D + "items.ts", "RARITY_COLOR");
  await data("set_bonus", D + "items.ts", "SET_BONUS");
  await data("modifiers", D + "items.ts", "MODIFIERS");
  await data("recipes", D + "items.ts", "RECIPES");
  await data("base_recipes", D + "items.ts", "BASE_RECIPES");
  await data("shops", D + "shops.ts", "SHOPS");
  await data("trades", "game/content.ts", "TRADES");
  await data("stations", D + "zones.ts", "STATIONS", { x: "local" });
  await bag("station_rules", { [D + "zones.ts"]: ["STATION_NAMES", "STATION_SLACK"], [D + "base-stations.ts"]: "*", [S + "base-craft.ts"]: "*", [D + "shops.ts"]: ["SELL_RATE"] });

  // ---- places
  const zones = await web(D + "zones.ts"), caves = await web(D + "caves.ts");
  await table("zones", [D + "zones.ts", D + "caves.ts"], () => zones.ZONES);
  await table("zone_spans", [D + "zones.ts", D + "caves.ts"], () => {
    // zoneAt's own thresholds, read off the function: where each zone begins on the one number line
    const out = [{ from: -1e30, zone: zones.zoneAt(-1000) }];
    const end = caves.caveOx(caves.CAVES.length) + 1000;
    for (let x = -999; x <= end; x++) if (zones.zoneAt(x) !== out.at(-1).zone) out.push({ from: x, zone: zones.zoneAt(x) });
    return out;
  });
  await table("portals", [D + "zones.ts", W + "burgerPlaces.ts"], () => {
    const out = [];
    for (const [list, where] of [[zones.PORTALS, "solo"], [zones.REALM_PORTALS, "realm"]])
      for (const p of list) {
        const had = out.find((o) => o.id === p.id && JSON.stringify({ ...o, where: undefined }) === JSON.stringify({ ...p, where: undefined }));
        if (had) had.where.push(where);
        else out.push({ ...p, where: [where] });
      }
    return out;
  }, { x: "local" });
  await data("shrines", D + "zones.ts", "SHRINES", { x: "local" });
  await data("home", D + "home.ts", "HOME", { x: "local" });
  await bag("layout", { [W + "layout.ts"]: "*", [W + "burgerPlaces.ts"]: "*" });
  await bag("map_marks", { [D + "chart.ts"]: "*", [W + "loop-mark-spot.ts"]: ["WAYMARKS", "FITTINGS"], [D + "discovery.ts"]: "*" });

  // ---- what stands in the world
  await table("mob_spawns", [D + "world.ts"], (m) => m.MOB_SPAWNS.map(([key, kind, x, z, zone]) => ({ key, kind, x, z, zone })), { x: "local" });
  await data("night_spawns", D + "night.ts", "NIGHT_SLOTS", { x: "local" });
  await bag("night", { [D + "night.ts"]: ["REALM_KNOWS_NIGHT"], [S + "night/director.ts"]: "*", [S + "first-dawn.ts"]: "*" });
  await data("encounters", D + "encounters.ts", "ENCOUNTERS");
  await data("mob_loot", D + "world.ts", "MOB_LOOT");
  await data("caches", D + "world.ts", "CACHE_DEFS", { x: "local" });
  await bag("explore", { [D + "explore.ts"]: "*" });
  await data("world_flags", D + "world.ts", "WORLD_FLAGS");
  await bag("world_rules", { [D + "world.ts"]: ["RESPAWN_SECONDS"], [D + "mining.ts"]: ["SEAM_RESPAWN_SECONDS", "SEAM_REACH"] });

  // ---- gathering and mining. Hearthfen's node places live in the overworld builder, so it is run.
  const THREE = await import(pathToFileURL(join(findModules(), "three/build/three.module.js")).href);
  const overworld = await web(W + "overworld.ts");
  const built = overworld.buildOverworld(new Proxy({}, { get: () => new THREE.MeshStandardMaterial() }), { gate: () => false });
  await table("gather_nodes", [D + "world.ts", W + "overworld.ts"], (m) => m.NODE_DEFS.map((d) => {
    if (d.x !== undefined) return d;
    const at = built.nodes.find((n) => n.id === d.id);
    if (!at) throw new Error("the overworld places no node " + d.id);
    return { ...d, x: at.x, z: at.z };
  }), { x: "local" });
  await table("hearthfen_anchors", [W + "overworld.ts"], () => ({
    anchors: built.anchors, lamps: built.lamps, fires: built.fires, smoke: built.smoke,
  }), { x: "local", rows: (d) => Object.keys(d.anchors).length });
  await data("ores", D + "mining.ts", "ORES");
  await data("seams", D + "mining.ts", "SEAMS", { x: "local" });
  await data("veins", D + "mining.ts", "VEINS", { x: "local" });
  const mining = await web(D + "mining.ts");
  await table("mining_rules", [D + "mining.ts"], (m) => ({
    mine_entrance: m.MINE_ENTRANCE,
    pick_for_tier: Object.fromEntries([...Array(8).keys()].map((t) => [t, m.pickFor(t)])),
    zone_band: Object.fromEntries(Object.keys(zones.ZONES).map((z) => [z, m.zoneBand(z)])),
    // the mine only: the best ore tier within 10 m, for each metre of depth (index = local z)
    mine_tier_by_z: [...Array(88).keys()].map((z) => m.mineTierAt(z)),
    ore_glows: Object.fromEntries(Object.keys(mining.ORES).map((o) => [o, m.oreGlows(o)])),
  }));
  await bag("digging", { [W + "excavation.ts"]: "*", [W + "excavationProtection.ts"]: "*", [S + "earthworks.ts"]: "*", [D + "caves.ts"]: ["ORE_ROCK", "WALKER", "oreTierForLayout"] });
  await bag("timber", { [S + "timber.ts"]: "*", "game/woodcutting.ts": "*" });
  await bag("plants", { "game/herbs.ts": "*", "game/fibre.ts": "*", "game/windfall.ts": "*" });

  // ---- the mine and the caves: the walkable ground as the web samples it, one bit a cell, row by row from min_z
  const noise = await web("game/engine/noise.ts");
  const mask = (bounds, step, inside) => {
    const w = Math.ceil((bounds.maxX - bounds.minX) / step) + 1, h = Math.ceil((bounds.maxZ - bounds.minZ) / step) + 1;
    const bits = new Uint8Array(Math.ceil((w * h) / 8));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (inside(bounds.minX + i * step, bounds.minZ + j * step)) bits[(j * w + i) >> 3] |= 1 << ((j * w + i) & 7);
    return { step, min_x: bounds.minX, min_z: bounds.minZ, w, h, bits: Buffer.from(bits).toString("base64") };
  };
  /** floor, roof and water on a 2 m grid: what a port of the formulas must reproduce */
  const samples = (bounds, inside, floor, headroom, water) => {
    const out = [];
    const r = (v) => Math.round(v * 10000) / 10000;
    for (let z = bounds.minZ; z <= bounds.maxZ; z += 2) for (let x = bounds.minX; x <= bounds.maxX; x += 2)
      if (inside(x, z)) out.push([x, z, r(floor(x, z)), r(headroom(x, z)), r(water(x, z))]);
    return out;
  };
  await table("caves", [D + "caves.ts"], () => byId(caves.CAVES), { x: "local to the host zone" });
  await bag("cave_rules", { [D + "caves.ts"]: ["CAVE_TIERS", "ROOM_NAMES", "CAVE_OX0", "CAVE_DAYLIGHT_Z", "SIZES", "BIG_ROLES", "GRID", "CAVE_IDS"] });
  await table("cave_layouts", [D + "caves.ts", "game/engine/noise.ts"], () => Object.fromEntries(caves.CAVES.map((def) => {
    const L = caves.caveLayout(def);
    return [def.id, {
      rooms: L.rooms.map((o) => {
        const r = noise.rng(def.seed * 31 + o.i);
        return { ...o, wall_phase: [r() * 6.28, r() * 6.28, r() * 6.28] };
      }),
      tunnels: L.tunnels, bounds: L.bounds, lake_level: L.lakeLevel,
      walkable: mask(L.bounds, caves.GRID, L.inside), samples: samples(L.bounds, L.inside, L.floor, L.headroom, L.water),
      ways: caves.caveWays(def), seams: caves.caveSeams(def), spawns: caves.caveSpawns(def), finds: caves.caveFinds(def),
    }];
  })), { x: "local to the cave" });
  await bag("cave_props", { [D + "caveSketch.ts"]: "*", [W + "cut-lamps.ts"]: "*", [W + "cut-ride.ts"]: "*" });
  await table("mine_layout", [W + "mineLayout.ts", D + "mining.ts"], (m) => {
    const b = zones.ZONES.mine.bounds;
    return {
      chambers: m.CHAMBERS, lake: m.LAKE, hollow: m.HOLLOW, lake_pass: m.LAKE_PASS, crawl: m.CRAWL, lake_level: m.LAKE_LEVEL,
      walkable: mask(b, 0.25, m.mineInside), samples: samples(b, m.mineInside, m.mineFloor, m.mineHeadroom, m.mineWater),
      centre_by_z: [...Array(88).keys()].map((z) => mining.mineCenter(z)), width_by_z: [...Array(88).keys()].map((z) => mining.mineWidth(z)),
    };
  }, { x: "local" });
  await bag("seam_work", Object.fromEntries(["seam-line", "seam-low", "seam-memory", "seam-prospect", "seam-ride", "seam-state", "seam-tub", "seam-wound", "seam-sound", "camp-moving"].map((f) => [`${W}${f}.ts`, "*"])));
  await bag("protected", { [W + "protectedVolumes.ts"]: "*", [W + "protectedRoads.ts"]: "*", [W + "protectedAnchors.ts"]: "*" });

  // ---- people
  const npcFiles = [P + "npcs.ts", W + "zones/kingdom_npcs.ts", W + "zones/mire_npcs.ts", W + "zones/waste_npcs.ts"];
  const npcLists = async () => {
    const [a, k, m, w] = [await web(npcFiles[0]), await web(npcFiles[1]), await web(npcFiles[2]), await web(npcFiles[3])];
    return [...a.NPCS, ...a.VOSS_NPCS, ...k.KINGDOM_NPCS, ...m.MIRE_NPCS, ...w.WASTE_NPCS];
  };
  await table("npcs", npcFiles, async () => {
    const out = {};
    for (const n of await npcLists()) {
      if (out[n.id]) throw new Error("two NPCs share the id " + n.id);
      out[n.id] = { ...n, zone: n.zone ?? "over" };
    }
    return out;
  }, { x: "world (kingdom, mire and waste stops carry their zone's ox; split with Zones.split)" });
  const plan = await web(P + "npcplan.ts");
  await table("npc_plans", [P + "npcplan.ts", ...npcFiles], async () => Object.fromEntries((await npcLists()).map((n) => [n.id, plan.planNpc(n)])));
  await bag("npc_look_rules", { [P + "npcplan.ts"]: "*", [P + "npc-movement.ts"]: "*", [P + "npcs.ts"]: ["npcQuality"] });
  await table("village_life", [P + "village-life.ts"], (m) => byId(m.HEARTHFEN_LIFE), { x: "local" });
  await bag("village_day", { [P + "village-dusk.ts"]: "*", [P + "village-noon.ts"]: "*", [P + "village-life.ts"]: ["CLOTH", "TROUSERS", "SKINS", "HAIRS", "HAILS", "HAIL_REST"] });
  await bag("crowd", { [P + "crowd.ts"]: "*" });
  await bag("yard", { [P + "yard.ts"]: "*", [W + "yard-props.ts"]: "*" });
  await data("dialogues", D + "dialogues.ts", "DIALOGUES");
  await bag("npc_reactions", { [D + "npc-reactions.ts"]: "*", [P + "npc-dialogue.ts"]: "*", "game/content.ts": ["LINES", "MORE_LINES"] });

  // ---- quests and the story
  await table("quests", [D + "quests.ts"], (m) => byId(m.QUESTS), { x: "local" });
  await table("quest_order", [D + "quests.ts"], (m) => m.QUESTS.map((q) => q.id));
  await bag("quest_rules", { [D + "quests.ts"]: ["EDGE_ITEMS"], [S + "quests.ts"]: "*" });
  await bag("loops", Object.fromEntries(["bramble-loop", "cap-loop", "castle-loop", "copper-loop", "first-loop", "first-ten", "ford-lead",
    "lost-path", "meal-loop", "penn-loop", "pick-lead", "shelter-lead", "starter", "sword-loop", "toy-lead", "wolf-loop", "recipe-book", "settlement"]
    .map((f) => [`${S}${f}.ts`, "*"])));
  await table("second_bell", [D + "second-bell.ts", W + "overworld.ts"], async (m) => {
    // a lead is told until it has been followed: by which beat, or by Cookie's fall
    const lead = (id, ...lived) => m.storyView([id, ...lived], false).find((e) => e.id === id).lead;
    const leads = Object.fromEntries(m.BEATS.filter((id) => lead(id)).map((id) => [id, { text: lead(id), until: m.BEATS.find((b) => !lead(id, b)) ?? "cookie" }]));
    // where the overworld builder lays its things, as high as they stand over the ground there: x, height, z. The numbers of
    // its play are in world_places
    const over = (p, of = p) => [p.x, p.y - built.groundAt(of.x, of.z), p.z];
    const { stool, bowl, print, face } = built.secondBell, bell = over(built.bell.position);
    const [sx, sz] = new (await web(W + "second-bell.ts")).SecondBell({ root: { add() {} }, bell: built.bell, at: built.secondBell, ground: built.groundAt, solid() {} }).stone;
    const solid = [...new Set([...built.col.grid.values()].flatMap((c) => [...c.c, ...c.b]))];
    const posts = solid.filter((c) => c.r && Math.hypot(c.x - bell[0], c.z - bell[2]) < 1.5), tables = solid.filter((b) => b.hx && Math.hypot(b.x - bowl.x, b.z - bowl.z) < 1);
    if (posts.length !== 2 || tables.length !== 1) throw new Error("the bell stands on two posts and she lays one table: they are not found any more");
    return {
      beats: m.BEATS, words: m.WORDS, entries: m.storyView(m.BEATS, true).reverse(), wife: m.wifeLines([], false), digging: m.DIGGING, lid: m.LID,
      wifeAt: m.WIFE, firstToll: m.FIRST_TOLL, tolls: m.TOLLS, quiet: m.QUIET, hush: m.HUSH, nursery_hand: m.NURSERY_HAND, light: m.LIGHT,
      heard: m.heard, copper: m.COPPER, laid_for: m.LAID_FOR, leads,
      wife_says: { first: m.wifeLines([], false), bowl: m.wifeLines(["bowl"], false), knocks: m.wifeLines(["knocks"], false), lunch: m.wifeLines(["lunch"], false),
        home: m.wifeLines(["home"], false), print: m.wifeLines([], true), hand: m.wifeLines(["hand"], true) },
      set: { bell, stool: over(stool, m.WIFE), bowl: over(bowl, m.WIFE), print: over(print), face, door: over(built.anchors.minerDoor), stone: [sx, sz],
        posts: posts.map((c) => [c.x, c.z, c.r]), table: tables.map((b) => [b.x, b.z, b.hx * 2, b.hz * 2, Math.atan2(b.s, b.c)])[0] },
    };
  }, { x: "local" });
  await bag("warden", { [S + "wardenTrail.ts"]: "*", [S + "wardenEpilogue.ts"]: "*", [W + "warden-trail.ts"]: "*" });
  await bag("shift_story", { [P + "bosses/shift-story.ts"]: "*", [P + "bosses/shift-below.register.ts"]: "*", [P + "bosses/shift-kit.ts"]: "*" });

  // ---- bosses
  await data("bosses", D + "bosses.ts", "BOSSES", { x: "local" });
  const bosses = await web(D + "bosses.ts"), tune = await web(D + "bosstune.ts"), renown = await web(D + "renown.ts");
  await table("boss_scaling", [D + "bosses.ts", D + "bosstune.ts", D + "renown.ts"], () => Object.fromEntries(Object.values(bosses.BOSSES).map((b) => [b.id, {
    hp_by_party: [1, 2, 3, 4].map((n) => bosses.bossHp(b, n)),
    tune_by_party: [1, 2, 3, 4].map((n) => tune.bossTune(b.id, n)),
    // [phase - 1][party - 1]: the pressure attack grows with the phase for some bosses
    tune_by_phase: [1, 2, 3].map((phase) => [1, 2, 3, 4].map((n) => tune.bossTune(b.id, n, phase))),
    rematch_crowns: renown.rematchCrowns(b.crowns),
  }])));
  await bag("boss_rules", { [D + "bosstune.ts"]: ["PRESS_MIN_TELL", "BOSS_POISE", "BASE"], [D + "renown.ts"]: ["REMATCH"] });
  await bag("boss_fights", {
    [D + "cookieFight.ts"]: "*", [P + "boss.ts"]: "*", [P + "bosses/boe.ts"]: "*", [P + "bosses/bram.ts"]: "*", [P + "bosses/finlay.ts"]: "*",
    [P + "bosses/graveking.ts"]: "*", [P + "bosses/shift-below.ts"]: "*", [P + "bosses/stevie.ts"]: "*",
  });

  // ---- foes and wildlife
  const mobs = await web(P + "mobs.ts"), ai = await web(P + "mobai.ts"), poise = await web(C + "poise.ts"), struck = await web(C + "struck.ts");
  const progression = await web(D + "progression.ts"), finisher = await web(C + "finisher.ts");
  await table("foes", [P + "mobs.ts", P + "mobai.ts", D + "progression.ts", C + "poise.ts", C + "struck.ts", C + "finisher.ts"], () =>
    Object.fromEntries(Object.entries(mobs.MOBS).map(([kind, cfg]) => [kind, {
      ...cfg,
      xp_kind: cfg.xp,
      xp: progression.MOB_XP[cfg.xp],
      profile: ai.profileOf(kind),
      matter: struck.matterOf(kind),
      poise: poise.POISE[kind] ?? null,
      humanoid: finisher.isHumanoid(kind),
      quad: mobs.QUADS.has(kind),
      coward: mobs.COWARDS.has(kind),
      lurker: mobs.LURKERS.has(kind),
    }])));
  // an attack's shape is a number (engine/fx.ts)
  await bag("foe_rules", {
    [P + "mobs.ts"]: ["MOB_STATES", "NOTICE_T", "BROOD_MAX", "HOWL_RANGE", "FRENZY_T", "CRY_GAP", "COWARDS", "LURKERS", "QUADS", "MODEL_HEIGHT", "CLIP_ALIAS", "summoner"],
    [P + "mobai.ts"]: "*",
  }, async () => ({ attack_shapes: ["ring", "cone", "line"] }));
  // which model each kind wears, with its tint, scale and the clip each state and attack plays
  await data("foe_models", P + "mobs.ts", "MODELS");
  await bag("tumble", { [S + "tumble.ts"]: "*" });
  await data("wildlife_species", S + "wildlife/species.ts", "PROFILES");
  await bag("wildlife", { [S + "wildlife/species.ts"]: "*", [S + "wildlife/brain.ts"]: "*", [S + "wildlife/habitat.ts"]: "*", [S + "wildlife/harvest.ts"]: "*" });

  // ---- the hero
  await table("levels", [D + "progression.ts", D + "talents.ts", D + "disciplines.ts"], async () => {
    const t = await web(D + "talents.ts"), d = await web(D + "disciplines.ts");
    return progression.LEVEL_XP.map((xp, i) => ({
      level: i + 1, xp, ...progression.statsFor(i + 1), talent_points: t.talentPoints(i + 1), focus_slots: d.focusSlots(i + 1),
    }));
  });
  await bag("progression", { [D + "progression.ts"]: ["LEVEL_CAP", "TOTAL_XP", "MOB_XP"] });
  await table("talents", [D + "talents.ts"], (m) => byId(m.TALENTS));
  await bag("talent_rules", { [D + "talents.ts"]: ["TREES", "TALENT_LEVEL_CAP", "BASE_CRIT", "CRIT_MUL"] }, async () => {
    const t = await web(D + "talents.ts");
    return { mods: { none: t.talentMods({}), full: t.talentMods(Object.fromEntries(t.TALENTS.map((x) => [x.id, x.max]))) } };
  });
  await table("techniques", [D + "disciplines.ts"], (m) => byId(m.TECHNIQUES));
  await bag("disciplines", { [D + "disciplines.ts"]: ["DISCIPLINES", "DISCIPLINE_ORDER", "TECH", "FOCUS_LEVELS"], [S + "techniques.ts"]: "*" });
  await table("marks", [D + "marks.ts"], (m) => byId(m.MARKS));
  await bag("mark_rules", { [D + "marks.ts"]: "*" });
  await bag("renown", { [D + "renown.ts"]: "*" });
  await bag("codex", { [D + "codex.ts"]: ["BEASTS", "DEEDS", "TIPS", "UNDEAD"] }, async () => ({ fresh: (await web(D + "codex.ts")).freshCodex() }));
  await bag("naming", { [D + "naming.ts"]: "*" });
  await bag("hunger", { [S + "hunger.ts"]: "*" }, async () => {
    const h = await web(S + "hunger.ts");
    return { by_state: Object.fromEntries(h.HUNGER_STATES.map((s) => [s.id, h.hungerEffects(s.from)])) };
  });
  await bag("companion", { [D + "companion.ts"]: "*", [P + "companion.ts"]: "*" });
  await bag("steed", { [D + "steed.ts"]: "*", [P + "steed.ts"]: "*" });
  await bag("archery", { [D + "archery.ts"]: ["ARCHER_PATH"], [C + "bow.ts"]: "*" }, async () => {
    const a = await web(D + "archery.ts");
    return { ladder: Object.fromEntries(a.ARCHER_PATH.map((id) => [id, { rank: a.bowRank(id), next: a.nextBow(id), recipe: a.bowRecipe(id) }])) };
  });
  await bag("death", { [D + "death.ts"]: "*", [D + "home.ts"]: "*" });
  await bag("combat", Object.fromEntries(["axe", "charged-run", "coach", "crit-backstab", "cues", "dagger", "equip-load", "feel", "finisher", "greatsword",
    "impact", "lock", "movesets", "poise", "react", "riposte", "staff", "struck", "sweep", "types", "uniques", "weapon-swap"].map((f) => [`${C}${f}.ts`, "*"])));
  await bag("guard", { "game/combat/blocking.ts": "*", "game/combat/stagger.ts": "*", "game/combat/parry-cue.ts": "*", "game/combat/hero-guard.ts": "*" });
  await bag("hotbar", { [S + "hotbar.ts"]: "*" });
  await bag("rules", { "game/rules.ts": "*", "game/content.ts": ["SPEEDS", "BOE_HP", "COOKIE_REWARDS", "WORLD_CODE_ALPHABET"] });
  await bag("creation", { "game/look.ts": "*" });
  await bag("trinkets", { [P + "worn-effect.ts"]: "*", [P + "trinket-ward.ts"]: "*", [P + "worn-trinket.ts"]: "*", [P + "cookie-gifts.ts"]: "*" });
  await bag("gear_looks", { [P + "gear.ts"]: "*", [P + "weapons.ts"]: "*", [P + "tier-tools.ts"]: "*", [P + "doing.ts"]: "*" });

  // ---- homestead
  await table("homestead_pieces", [S + "homestead.ts", D + "base-stations.ts"], (m) =>
    Object.fromEntries(Object.entries(m.BUILD).map(([id, p]) => [id, { ...p, tier: m.pieceTier({ kind: id }), wall: m.isWall(id) }])));
  await bag("homestead", { [S + "homestead.ts"]: ["PLOT", "BUILD_LIMIT", "GRID_Z", "WORLD_BOUNDS", "MAX_GROUND_VARIATION", "WOOD_DECK_TOP", "WOOD_DECK_BOTTOM",
    "TERRAIN_SAMPLE_COUNT", "TERRAIN_HEIGHT_MIN", "TERRAIN_HEIGHT_MAX", "STONE_PIECES"], [S + "build-site.ts"]: "*" });
  // what each kind of settlement wants: a need's `counts` is the kind of piece, or "food"
  await table("settlement", [S + "settlement.ts"], (m) => ({
    unsettled: m.settlementLedger({ pieces: [], chests: {}, bed: null }).name,
    tiers: m.TIERS.map((t) => ({ tier: t.tier, name: t.name, rise: m.tierRiseLine(t.tier - 1, t.tier),
      needs: t.needs({ piece: (kind) => kind, food: "food" }).map((n) => ({ label: n.label, counts: n.have, need: n.need })) })),
  }));
  // each piece as the web game draws it: corners and the way they face, three numbers each, and [colour, how many corners], in triangles
  await table("homestead_shapes", ["game/world/homestead-view.ts", S + "homestead.ts"], (view, m) => {
    const col = { drop() {}, scoped: () => ({ box() {} }) };
    const round = (list, by) => Array.from(list, (n) => Math.round(n * by) / by + 0);
    const screen = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); // three keeps colours in linear light
    return Object.fromEntries(m.pieceKinds().map((kind) => {
      const drawn = view.createHomesteadView(col, () => 0);
      drawn.refresh({ pieces: [m.snapPiece(kind, 0, 0, 0)], chests: {}, bed: null }, true);
      const made = drawn.root.children.find((c) => c.isInstancedMesh && c.count).geometry;
      const geo = made.index ? made.toNonIndexed() : made;
      const paint = [];
      const { array } = geo.getAttribute("color");
      for (let i = 0; i < array.length; i += 3) {
        const c = "#" + [0, 1, 2].map((k) => Math.round(255 * screen(array[i + k])).toString(16).padStart(2, "0")).join("");
        if (paint.at(-1)?.[0] === c) paint.at(-1)[1]++;
        else paint.push([c, 1]);
      }
      return [kind, { at: round(geo.getAttribute("position").array, 1000), facing: round(geo.getAttribute("normal").array, 100), paint }];
    }));
  });

  // ---- sky and weather
  await data("climate", S + "weather.ts", "CLIMATE");
  await table("weather", [S + "weather.ts"], (m) => ({
    clear: m.CLEAR,
    // fixtures for a port of weatherAt: world seed text, then hour by hour over three days
    samples: { seed_text: "veyrmarch", seed: m.weatherSeed("veyrmarch"), over_hourly: [...Array(72).keys()].map((h) => m.weatherAt(m.weatherSeed("veyrmarch"), h, m.CLIMATE.over)) },
  }));
  await data("day_keys", "game/Game.ts", "TIME_KEYS");

  // ---- pad, keys and screens
  const pad = await web("input/pad.ts");
  await table("pad_actions", ["input/pad.ts"], () => Object.fromEntries(Object.entries(pad.PAD_ACTIONS).map(([id, [group, label, code]]) =>
    [id, { group, label, code, glyph: pad.padLabel(code) }])));
  await bag("pad", { "input/pad.ts": ["PAD_DEFAULTS", "PAD_RANGES", "PAD_NAMES", "LB", "SHIFT"], "ui/PadGlyph.tsx": ["FACE", "ARROWS"], "input/padMenu.ts": "*", "input/padPlay.ts": "*", "input/spatial.ts": "*" });
  await bag("keys", { "game/bindings.ts": "*" });
  await bag("view", { "game/perspective.ts": "*" }, async () => ({ defaults: (await web("game/perspective.ts")).readView() }));
  await bag("platform", { "input/platform.ts": "*", "input/xboxProfile.ts": "*" });

  // ---- inline numbers, flags, audio, screen text rules
  await table("tuning", [...new Set(Object.values(TUNING).flat().map((r) => r[1]))], () => Object.fromEntries(Object.entries(TUNING).map(([group, list]) =>
    [group, Object.fromEntries(list.map(([name, file, pattern]) => {
      const hit = source(file).match(pattern);
      if (!hit) throw new Error(`TUNING ${group}.${name}: ${pattern} no longer matches ${file}; update the pattern`);
      const values = hit.slice(1).map((v) => (/^-?[\d.]+$/.test(v) ? Number(v) : v));
      return [name, values.length === 1 ? values[0] : values];
    }))])), { rows: (d) => Object.values(d).reduce((n, g) => n + Object.keys(g).length, 0) });
  await table("inner_constants", ["game/Game.ts"], () => innerConsts("game/Game.ts"));
  await bag("game_screens", { "game/Game.ts": ["MENU_MODES", "OBJ_RANGE", "REWARD_TEXT"] });
  await bag("flags", { "ui/flags.ts": ["NAMES", "ACCEPTED"] });
  await bag("ui_rules", Object.fromEntries(["bagCategory", "bossFinishing", "capacityState", "chestFull", "compassNear", "craftCategory", "dodgeBreath", "emberSpent",
    "guardFill", "healthLow", "homesteadGlyphs", "hudText", "materialHint", "mealStep", "salvageEmpty", "settlementNeed", "staminaWinded", "toyDistLabel", "useFold", "zoneArt"]
    .map((f) => [`ui/${f}.ts`, "*"])));
  // what each thing that can be made is sorted under in the crafting page
  await table("craft_kinds", ["ui/craftCategory.ts", D + "items.ts"], (m, d) =>
    Object.fromEntries([...d.RECIPES, ...d.BASE_RECIPES].map((r) => [r.out, m.craftCategory(r.out)])));
  await bag("audio", { "audio/manifest.ts": "*", "audio/samples.ts": "*" });
  await bag("net_rules", { [S + "net/events.ts"]: "*", [S + "net/engage.ts"]: "*", [S + "net/runner.ts"]: "*" });

  // ---- whatever else in the world and play code is a named constant: arenas, decks, traps, camps, market and yard.
  // Some of it only places or colours things; a port of that place wants those numbers too.
  const spare = [...sourceFiles("game/world"), ...sourceFiles("game/play")]
    .filter((f) => f.endsWith(".ts") && !fed.has(f) && !/\.data\.ts$|-meshes?\.ts$|-mesh\.ts$/.test(f));
  const named = {};
  for (const f of spare) {
    const m = await web(f);
    const names = Object.keys(m).sort().filter((n) => {
      if (!/^[A-Z][A-Z0-9_]*$/.test(n) || /^(VERT|FRAG|TMP|COL)$/.test(n) || /_URL$/.test(n)) return false;
      if (n === "DAY" && f.endsWith("/hearthfen-stock.ts")) return false; // today's date: the table would be out of date at midnight
      const v = plain(m[n]);
      return v !== SKIP && !isEmpty(v) && !(typeof v === "string" && v.length > 200);
    });
    if (names.length) named[f] = names;
  }
  await bag("world_places", Object.fromEntries(Object.entries(named).filter(([f]) => f.startsWith("game/world/"))));
  await bag("play_places", Object.fromEntries(Object.entries(named).filter(([f]) => f.startsWith("game/play/"))));

  // ---- the written lines, for every file that decides what is said
  const worded = ["game/Game.ts", "game/rules.ts", "game/content.ts", ...sourceFiles("game/data"), ...sourceFiles("game/systems"),
    ...sourceFiles("game/play"), ...sourceFiles("game/world"), ...sourceFiles("input")].filter((f) => f.endsWith(".ts") && !/\.data\.ts$|-meshes?\.ts$/.test(f));
  const lines = {};
  for (const f of new Set(worded)) {
    const found = stringsOf(f);
    if (Object.keys(found).length) lines[f] = found;
  }
  await table("strings", Object.keys(lines).filter((f) => /\.tsx?$/.test(f)), () => lines,
    { rows: (d) => Object.values(d).reduce((n, g) => n + Object.values(g).reduce((a, l) => a + l.length, 0), 0) });

  return { tables, fed };
}

// ------------------------------------------------------------------ what has no table, and why

const DRAWING = "drawing only";
const LOGIC = "logic only";
/** Every file in game/{data,systems,play,world} and input that feeds no table but `strings`. A new file must be listed. */
const NO_TABLE = {
  [LOGIC]: [
    "game/data/chart.ts", "game/data/death.ts", "game/play/worn-effect.ts",
    "game/play/bossapi.ts", "game/play/bosses/index.ts", "game/play/tool-upgrade.ts", "game/play/terrain-pickups.ts",
    "game/systems/dialogue/dialogue.ts", "game/systems/encounters.ts", "game/systems/recipe-book.ts", "game/systems/techniques.ts", "game/systems/combat/cues.ts",
    "game/systems/combat/types.ts", "game/systems/wildlife/harvest.ts", "game/world/camp-moving.ts",
    "game/systems/net/index.ts", "game/systems/w10-placement.ts",
    "game/world/collide.ts", "game/world/caveField.ts", "game/world/caveOre.ts", "game/world/caveView.ts", "game/world/noticeboard-sight.ts",
    "game/world/hearthfen-memory.ts", "game/world/pine.ts", "game/world/zone.ts", "game/world/zones/index.ts",
    "game/input/", "input/usePad.ts",
  ],
  [DRAWING]: [
    "game/play/boss-arms.ts", "game/play/env.ts", "game/play/gobkit.ts", "game/play/heartwood-hatchet.ts", "game/play/held-look.ts",
    "game/play/home-arms.ts", "game/play/king-arms.ts", "game/play/npc-plates.css", "game/play/npc-plates.ts", "game/play/procedural-animals.ts",
    "game/play/rabbit.ts", "game/play/remote.ts", "game/play/smacko.ts", "game/play/thorn-maul-low.ts", "game/play/thorn-maul.ts",
    "game/play/tier-tools.data.ts", "game/play/trinket-shapes.ts", "game/play/wildlife.ts", "game/play/yardView.ts",
    "game/world/",
  ],
};

/** The account asked for: every source file, and the table it went to or why it has none. */
export function coverage(fed) {
  const files = ["game/data", "game/systems", "game/play", "game/world", "input"].flatMap(sourceFiles);
  const out = {};
  const missing = [];
  for (const f of files) {
    const tables = [...(fed.get(f) ?? [])].sort();
    const own = tables.filter((t) => t !== "strings");
    const kind = [LOGIC, DRAWING].find((k) => NO_TABLE[k].includes(f)) ?? [LOGIC, DRAWING].find((k) => NO_TABLE[k].some((p) => p.endsWith("/") && f.startsWith(p)));
    if (own.length) out[f] = { tables };
    else if (kind) out[f] = tables.length ? { account: kind, tables } : { account: kind };
    else missing.push(f);
  }
  if (missing.length) throw new Error(`unaccounted for in coverage (add a table or list it in NO_TABLE):\n  ${missing.join("\n  ")}`);
  return out;
}

// ------------------------------------------------------------------ writing

/** One top-level entry a line, so a change to one row is one line of the diff. */
function text(v) {
  if (Array.isArray(v)) return `[\n${v.map((x) => JSON.stringify(x)).join(",\n")}\n]\n`;
  return `{\n${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}:${JSON.stringify(x)}`).join(",\n")}\n}\n`;
}

async function main() {
  const { tables, fed } = await build();
  const account = coverage(fed);
  const files = new Map();
  const index = {};
  for (const [name, t] of Object.entries(tables).sort(([a], [b]) => a.localeCompare(b))) {
    files.set(`${name}.json`, text(t.data));
    const { data: _, ...meta } = t;
    index[name] = meta;
  }
  files.set("index.json", text(index));
  files.set("coverage.json", text(account));

  const mine = existsSync(join(DATA, "index.json")) ? Object.keys(JSON.parse(readFileSync(join(DATA, "index.json"), "utf8"))) : [];
  const stale = mine.map((name) => `${name}.json`).filter((f) => !files.has(f) && existsSync(join(DATA, f)));
  if (process.argv.includes("--check")) {
    const old = [...files].filter(([f, body]) => !existsSync(join(DATA, f)) || readFileSync(join(DATA, f), "utf8") !== body).map(([f]) => f).concat(stale);
    console.log(old.length ? `out of date: ${old.join(", ")}\nrun: node native-godot/tools/export_data.mjs` : `${files.size} files in ${relative(process.cwd(), DATA) || "."} match web/src`);
    process.exit(old.length ? 1 : 0);
  }
  for (const [f, body] of files) writeFileSync(join(DATA, f), body);
  for (const f of stale) unlinkSync(join(DATA, f));
  const bytes = [...files.values()].reduce((n, b) => n + Buffer.byteLength(b), 0);
  console.log(`wrote ${Object.keys(tables).length} tables (${Object.values(tables).reduce((n, t) => n + t.rows, 0)} rows, ${(bytes / 1024).toFixed(0)} KiB), ${Object.keys(account).length} files accounted for`);
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
