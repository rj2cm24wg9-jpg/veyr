// E2E-01: a bot that plays the campaign through the real controls (keys for moving, fighting, dodging and interacting; clicks for the
// panels). It reads the game through the `__veyr` test hooks and never uses the ones that change it (teleport, god, give, setLevel…).
//   node scripts/e2e/bot.mjs [--url http://127.0.0.1:4173/] [--out dir] [--act I] [--quality low --w 960 --h 540]
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { arg, open } from "../lib/harness.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** The controls and senses of one player, on top of a harness session (`open()` of ../lib/harness.mjs). */
export function makeBot(h, log = console.log) {
  const { V, page } = h;
  const held = new Set();
  const hold = async (k) => { if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } };
  const lift = async (k) => { if (held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
  const stop = async () => { for (const k of [...held]) await lift(k); };
  const tapKey = async (k, ms = 60) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  const state = () => V("state");
  /** game seconds, which under a software renderer pass several times slower than the clock */
  const gameWait = async (s) => { const t0 = (await state()).time; await page.waitForFunction((t) => window.__veyr.state().time >= t, t0 + s, { timeout: 600000, polling: 100 }); };

  /**
   * Walks to a spot: the camera is turned toward it (the one thing a mouse would do) and W is held. When the way is shut it
   * slides round by trying headings to either side for a moment.
   */
  async function walkTo(x, z, { r = 1.2, timeout = 240, sprint = true, until } = {}) {
    let s = await state();
    const t0 = s.time;
    let last = { x: s.x, z: s.z, t: s.time }, side = 0, sideUntil = 0, flips = 0;
    for (;;) {
      s = await state();
      const d = Math.hypot(x - s.x, z - s.z);
      if (d <= r || (until && (await until(s)))) { await stop(); return true; }
      if (s.time - t0 > timeout || s.mode !== "play") { await stop(); return false; }
      if (s.time - last.t > 1.2) {
        if (Math.hypot(s.x - last.x, s.z - last.z) < 0.6 && s.time > sideUntil) {
          flips++;
          side = (flips % 2 ? 1 : -1) * Math.min(2.4, 0.9 + 0.3 * Math.floor(flips / 2));
          sideUntil = s.time + 1.4 + 0.3 * flips;
        } else if (s.time > sideUntil) { side = 0; if (Math.hypot(s.x - last.x, s.z - last.z) > 2) flips = Math.max(0, flips - 1); }
        last = { x: s.x, z: s.z, t: s.time };
      }
      if (s.time > sideUntil) side = 0;
      await V("face", wrap(Math.atan2(x - s.x, z - s.z) + side));
      await hold("KeyW");
      if (sprint && d > 6) await hold("ShiftLeft"); else await lift("ShiftLeft");
      await page.waitForTimeout(120);
    }
  }
  const count = (s, def) => s.items.filter((i) => i.startsWith(def + ":")).reduce((n, i) => n + +i.split(":")[1], 0);

  /** Gathers `n` of an item from the nearest nodes of a kind that still hold some, with the interact key. */
  async function gather(kind, item, n) {
    const want = count(await state(), item) + n;
    for (let tries = 0; tries < 30; tries++) {
      let s = await state();
      if (count(s, item) >= want) return true;
      const node = (await V("nodes", kind)).filter((q) => q.left > 0).sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z))[0];
      if (!node) return false;
      if (!(await walkTo(node.x, node.z, { r: 1.6 }))) continue;
      const had = count(await state(), item);
      await tapKey("KeyE");
      await page.waitForFunction(([d, c]) => window.__veyr.state().items.filter((i) => i.startsWith(d + ":")).reduce((m, i) => m + +i.split(":")[1], 0) > c, [item, had], { timeout: 60000, polling: 150 }).catch(() => {});
    }
    return false;
  }

  /** Speaks to someone and taps through everything they say. People wander, so the walk is re-aimed until the prompt names them. */
  async function talkTo(npc) {
    for (let tries = 0; tries < 12; tries++) {
      const at = await V("npc", npc);
      if (!at) return false;
      await walkTo(at.x, at.z, { r: 1.8, timeout: 20 });
      const now = await V("npc", npc);
      await V("aim", now.x, now.z);
      if (!(await V("prompt")).startsWith("Talk")) continue;
      await tapKey("KeyE", 150);
      if (!(await page.waitForFunction(() => window.__veyr.state().mode === "talk", null, { timeout: 15000 }).catch(() => null))) continue;
      for (let said = 0; said < 80 && (await state()).mode === "talk"; said++) { await page.click(".vm-talk").catch(() => {}); await page.waitForTimeout(500); }
      return true;
    }
    return false;
  }

  const stats = { deaths: 0, kills: {}, seen: {} };
  /** After a fall: wake (the game's own button) and say so. */
  async function wakeIfDead() {
    if ((await state()).mode !== "dead") return false;
    stats.deaths++;
    await stop();
    await page.waitForTimeout(1500);
    for (let i = 0; i < 40 && (await state()).mode === "dead"; i++) { await V("press", "wake"); await page.waitForTimeout(1000); }
    return true;
  }

  /**
   * The combat routine: close on the foe, face it, strike in the gap after its blow, and roll away when it winds up.
   * `pick` chooses the foe from those alive in the zone; it ends when `pick` returns nothing, on death, or on timeout.
   */
  async function fight(pick, { timeout = 240, reach = 1.9 } = {}) {
    let s = await state();
    const t0 = s.time;
    let key = null, kind = "", lastSt = "", healed = -9;
    for (;;) {
      s = await state();
      if (s.mode === "dead") { await stop(); return "dead"; }
      if (s.mode !== "play") { await stop(); return s.mode; }
      if (s.time - t0 > timeout) { await stop(); return "timeout"; }
      const all = (await V("zoneMobs", s.zone)).filter((m) => m.alive);
      const m = pick(all, s, key);
      if (key && !all.some((q) => q.key === key)) { stats.kills[kind] = (stats.kills[kind] ?? 0) + 1; key = null; }
      if (!m) { await stop(); return "clear"; }
      key = m.key; kind = m.k;
      if (m.st !== lastSt) { stats.seen[m.st] = (stats.seen[m.st] ?? 0) + 1; lastSt = m.st; }
      const d = Math.hypot(m.x - s.x, m.z - s.z);
      await V("aim", m.x, m.z);
      if (s.action !== "dodge" && all.some((q) => /tell|active/.test(q.st) && dist(q, s) < 4.4)) {
        await lift("KeyW"); await hold("KeyS"); await tapKey("Space", 80); await lift("KeyS");
        await page.waitForTimeout(200);
        continue;
      }
      if (d > reach) { await hold("KeyW"); if (d > 8) await hold("ShiftLeft"); else await lift("ShiftLeft"); }
      else { await lift("KeyW"); await lift("ShiftLeft"); if (s.action === "none" || s.action.startsWith("light")) await tapKey("KeyJ", 70); }
      if (s.hp < 45 && s.time - healed > 3) { healed = s.time; await tapKey("KeyH", 60); }
      await page.waitForTimeout(90);
    }
  }

  const PASSIVE = /^(deer|rabbit|hare|boar_piglet|crow|sheep|cow|chicken)$/;
  const dist = (m, s) => Math.hypot(m.x - s.x, m.z - s.z);
  /** whoever is coming for us, nearest first */
  const threat = (all, s, range = 9) => all.filter((m) => !PASSIVE.test(m.k) && (dist(m, s) < 4.5 || (m.st !== "idle" && m.st !== "wander" && m.st !== "return" && dist(m, s) < range))).sort((p, q) => dist(p, s) - dist(q, s))[0];

  /**
   * Travels to a spot the way a player does: walks, and when something comes at it, turns and fights, then carries on.
   * `hunt` (0..1) additionally goes after that share of the foes it passes within `sight`, decided per foe by its key.
   */
  async function travel(x, z, { r = 1.5, timeout = 600, hunt = 0, sight = 18, until } = {}) {
    const t0 = (await state()).time;
    const wanted = (m) => hunt > 0 && !PASSIVE.test(m.k) && share(m.key) < hunt;
    const pick = (all, s) => threat(all, s) ?? all.filter((m) => wanted(m) && dist(m, s) < sight).sort((p, q) => dist(p, s) - dist(q, s))[0];
    for (;;) {
      let found = false;
      const ok = await walkTo(x, z, { r, timeout: 40, until: async (s) => { if (until && (await until(s))) return true; found = !!pick((await V("zoneMobs", s.zone)).filter((m) => m.alive), s); return found; } });
      const s = await state();
      if (s.mode === "dead") return "dead";
      if (found) { if ((await fight(pick)) === "dead") return "dead"; continue; }
      if (ok) return "ok";
      if (s.mode !== "play") return s.mode;
      if (s.time - t0 > timeout) return "timeout";
    }
  }
  /** a stable number in [0,1) per foe, so that a kill share picks the same foes every run */
  function share(key) { let n = 2166136261; for (const c of String(key)) n = Math.imul(n ^ c.charCodeAt(0), 16777619); return ((n >>> 0) % 1000) / 1000; }

  /** The brass weight in Cookie's hall: heave it along its rails (1.6 a heave, 9 in all) until the slab lifts. */
  async function heaveWeight() {
    const a = (await V("anchors")).dun;
    for (let n = 0, tries = 0; tries < 40 && !(await state()).flags.slab; tries++) {
      const wx = a.weightHome.x + Math.min(9, 1.6 * n);
      const r = await travel(wx, a.weightHome.z - 1.9, { r: 0.7, timeout: 60 });
      if (r === "dead") return r;
      await V("aim", wx, a.weightHome.z);
      if (!/Heave/.test(await V("prompt"))) { n = (n + 1) % 7; continue; } // not where we thought: look along the rails
      await tapKey("KeyE", 150);
      n++;
      await gameWait(0.5);
    }
    return (await state()).flags.slab ? "ok" : "stuck";
  }

  /** Goes to a thing in the world and uses it, once its prompt shows. Taps through anything it says. */
  async function use(x, z, label, { r = 1.6, hunt = 0 } = {}) {
    for (let tries = 0; tries < 8; tries++) {
      const t = await travel(x, z, { r, hunt, timeout: 600 });
      if (t === "dead") return t;
      await V("aim", x, z);
      if (!label.test(await V("prompt"))) { r = Math.max(0.6, r - 0.3); continue; }
      await tapKey("KeyE", 150);
      await page.waitForTimeout(600);
      for (let i = 0; i < 40 && (await state()).mode === "talk"; i++) { await page.click(".vm-talk").catch(() => {}); await page.waitForTimeout(400); }
      return "ok";
    }
    return "no prompt";
  }

  /**
   * The boss routine. `plan` says, per boss state, how to answer it: "away" (run clear of a ring round the boss), "back" (the same, opening with a roll), "run" (keep moving: the blow lands where we stand), "side" (step off a line or
   * a charge), anything else is an opening. Summoned foes that close in are dealt with first.
   */
  async function boss(id, plan, { timeout = 900, reach = 2.6 } = {}) {
    let s = await state();
    const t0 = s.time;
    let healed = -9, side = 1, lastSt = "", hpWas = s.hp, rolled = "", was = s, fleeing = false, bias = 0, since = s.time, guard = false, addSt = "", line = null;
    // the guard goes up fresh each time: a block raised just before the blow lands turns it aside
    const raise = async () => { if (!guard) { await lift("KeyW"); await lift("ShiftLeft"); await hold("KeyF"); guard = true; } };
    const lower = async () => { if (guard) { await lift("KeyF"); guard = false; } };
    const seen = {}, hits = [], trace = [];
    for (;;) {
      // one round trip per tick: under a software renderer each call waits on a frame
      const snap = await page.evaluate(([id, toys]) => { const v = window.__veyr, s = v.state(); return { s, b: v.bossState(id), mobs: v.zoneMobs(s.zone), toys: toys ? v.toys() : [] }; }, [id, !!plan.toys]);
      s = snap.s;
      const b = snap.b;
      if (!b || b.st === "dead" || b.st === "dying") { await stop(); return { result: "won", seen, hits }; }
      if (s.mode === "dead") { await stop(); return { result: "dead", seen, hits, hp: b.hp, trace }; }
      if (s.mode !== "play") { await stop(); await page.waitForTimeout(300); if (s.time - t0 > timeout) return { result: s.mode, seen }; continue; }
      if (s.time - t0 > timeout) { await stop(); return { result: "timeout", seen, hits, hp: b.hp }; }
      if (b.st !== lastSt) { seen[b.st] = (seen[b.st] ?? 0) + 1; lastSt = b.st; side = -side; since = s.time; }
      if (s.hp < 50 && s.time - healed > 3) { healed = s.time; await tapKey("KeyH", 60); }
      const all = snap.mobs.filter((m) => m.alive);
      for (const m of snap.toys) all.push({ st: "toy", ...m }); // a boss's summons are not in the zone's list
      const d = dist(b, s), toBoss = Math.atan2(b.x - s.x, b.z - s.z);
      const how = plan[b.st];
      const flee = how === "away" || how === "back" || how === "guard";
      if (how !== "strafe" && how !== "flee") line = null;
      const adds = all.filter((m) => dist(m, s) < (plan.toys ? 12 : 4.4));
      if (!flee) { fleeing = false; bias = 0; }
      if (s.hp < hpWas - 0.5) hits.push({ t: +(s.time - t0).toFixed(1), lost: Math.round(hpWas - s.hp), boss: b.st, d: +d.toFixed(1), me: s.action, adds: all.map((m) => m.k + ":" + m.st + ":" + dist(m, s).toFixed(1)).join(" ") });
      hpWas = s.hp;
      if (plan.trace?.includes(b.st) && trace.length < 400) trace.push([+(s.time - t0).toFixed(2), b.st, +d.toFixed(1), s.action, Math.round(s.stam ?? -1), Math.round(s.hp), [...held].join("+")]);
      const striker = adds.find((m) => m.st === "active" && dist(m, s) < 4.4);
      if (how === "parry" || how === "parried") {
        // stand, face it, and raise the guard as the tell runs out
        await V("face", toBoss);
        if (how === "parried" || s.time - since >= (plan.parryAt ?? 0.42)) await raise();
        else { await lift("KeyW"); await lift("ShiftLeft"); if (d < reach + 0.4 && s.time - since < 0.2) await tapKey("KeyJ", 60); }
      } else if (how === "guard" && d < (plan.guardIn ?? 4.6)) {
        await V("face", toBoss); await raise();
      } else if (striker && !(how === "away" || how === "back" || how === "run" || how === "side" || how === "strafe" || how === "flee")) {
        await V("face", Math.atan2(striker.x - s.x, striker.z - s.z)); await raise();
      } else if (guard) {
        await lower();
      } else if (flee && d < (plan.clear ?? 7)) {
        // against a wall there is no "away": slide along it instead
        if (Math.hypot(s.x - was.x, s.z - was.z) < 0.03 && s.action === "none" && fleeing) bias = side * 1.5;
        if (plan.arena) {
          // in a ring: the nearest heading to "straight away" that still has floor ahead of it
          const A = plan.arena;
          bias = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8].map((o) => o * side).find((o) => { const a = toBoss + Math.PI + o; return Math.hypot(s.x + Math.sin(a) * 5 - A.x, s.z + Math.cos(a) * 5 - A.z) < A.r; }) ?? side * 2.2;
        }
        await V("face", wrap(toBoss + Math.PI + bias)); await hold("KeyW"); await hold("ShiftLeft");
        fleeing = true;
        if (how === "back" && rolled !== b.st + seen[b.st]) { if (s.action === "dodge") rolled = b.st + seen[b.st]; else await tapKey("Space", 60); }
      } else if (how === "strafe" || how === "flee") {
        // one straight sprint, held through the tell and the blow: across the boss's line ("strafe") or away from it ("flee")
        const A = plan.arena, base = how === "flee" ? Math.PI : 1.6;
        const ok = (a) => !A || Math.hypot(s.x + Math.sin(a) * 4 - A.x, s.z + Math.cos(a) * 4 - A.z) < A.r;
        if (!line || !ok(line.a)) {
          const a = [1, -1, 0.6, -0.6, 1.4, -1.4].map((k) => wrap(toBoss + (how === "flee" ? Math.PI + (k === 1 ? 0 : k) : k * base))).find(ok) ?? wrap(Math.atan2((A?.x ?? s.x) - s.x, (A?.z ?? s.z) - s.z));
          line = { a };
        }
        await V("face", line.a); await hold("KeyW"); await hold("ShiftLeft");
        if (plan.roll?.includes(b.st) && rolled !== b.st + seen[b.st]) { if (s.action === "dodge") rolled = b.st + seen[b.st]; else await tapKey("Space", 60); }
      } else if (how === "run") {
        await V("face", wrap(toBoss + side * (d < 9 ? 2.2 : 1.5))); await hold("KeyW"); await hold("ShiftLeft");
      } else if (how === "side" && d < 14) {
        await V("face", wrap(toBoss + side * 1.75)); await hold("KeyW"); await hold("ShiftLeft");
        if (s.action !== "dodge") await tapKey("Space", 60);
      } else if (adds.some((m) => m.st === "tell" && dist(m, s) < 4.4)) {
        // a summoned foe winding up: face it and wait for the blow, to turn it
        const m = adds.find((q) => q.st === "tell" && dist(q, s) < 4.4);
        await lift("KeyW"); await lift("ShiftLeft"); await V("face", Math.atan2(m.x - s.x, m.z - s.z));
      } else if (flee || how === "side") {
        await lift("KeyW"); await lift("ShiftLeft"); await V("aim", b.x, b.z);
      } else {
        const m = adds.sort((p, q) => dist(p, s) - dist(q, s))[0];
        const t = m ?? b, td = dist(t, s), r = m ? 1.9 : reach;
        await V("aim", t.x, t.z);
        if (td > r) { await hold("KeyW"); if (td > 7) await hold("ShiftLeft"); else await lift("ShiftLeft"); }
        else { await lift("KeyW"); await lift("ShiftLeft"); await tapKey("KeyJ", 60); }
      }
      was = s;
      await page.waitForTimeout(60);
    }
  }

  /** Bag → Craft → the recipe's own button. A crafted weapon is put in the hand by the game. */
  async function craft(name) {
    await stop();
    if ((await state()).mode !== "bag") await tapKey("KeyI");
    await page.waitForFunction(() => window.__veyr.state().mode === "bag", null, { timeout: 30000 });
    await h.click("^Craft$");
    await page.waitForSelector(".vm-craft", { timeout: 30000 });
    const ok = await page.evaluate((n) => { const b = [...document.querySelectorAll(".vm-craft")].find((r) => r.innerText.includes(n))?.querySelector("button.primary"); if (!b || b.disabled) return false; b.click(); return true; }, name);
    await page.waitForTimeout(1200);
    await tapKey("Escape");
    await page.waitForFunction(() => window.__veyr.state().mode === "play", null, { timeout: 30000 }).catch(() => {});
    return ok;
  }
  return { V, page, state, hold, lift, stop, tapKey, gameWait, walkTo, gather, talkTo, craft, fight, boss, travel, use, heaveWeight, threat, wakeIfDead, stats, count, log };
}

/** The main road, in order. Each has a route file in routes/. */
export const ACTS = { I: ["q_bell", "q_cookie", "q_gate"], II: ["q_oath", "q_collar"], III: ["q_causeway", "q_keep"], IV: ["q_wasteland"] };
export const loadRoute = (quest) => JSON.parse(readFileSync(join(HERE, "routes", quest + ".json"), "utf8"));

/** Counts, inside the page, what cannot be read off one state: health lost and foes that fell. Reads only. */
const SAMPLER = () => {
  if (window.__bot) return;
  const b = (window.__bot = { damage: 0, kills: {}, hp: null, alive: new Map() });
  setInterval(() => {
    const v = window.__veyr;
    if (!v) return;
    const s = v.state();
    if (s.mode === "title" || s.mode === "loading") return;
    if (b.hp !== null && s.hp < b.hp) b.damage += b.hp - s.hp;
    b.hp = s.hp;
    for (const m of v.zoneMobs(s.zone)) {
      const id = s.zone + ":" + m.key;
      if (m.alive) b.alive.set(id, m.k);
      else if (b.alive.has(id)) { b.kills[m.k] = (b.kills[m.k] ?? 0) + 1; b.alive.delete(id); }
    }
  }, 100);
};

/** What a checkpoint records, read from the HUD and the hooks. */
async function measure(bot) {
  const { V, page } = bot;
  const s = await bot.state();
  const o = await V("objective");
  const hud = await page.evaluate(() => ({ xp: document.querySelector(".vm-xp")?.getAttribute("title") ?? "", crowns: document.querySelector(".vm-crowns")?.textContent ?? "", bot: { damage: window.__bot?.damage ?? 0, kills: { ...(window.__bot?.kills ?? {}) } } }));
  const t = await V("talents");
  const p = await V("progress");
  const xp = /(\d+)\s*\/\s*(\d+)/.exec(hud.xp);
  return {
    gameTime: +s.time.toFixed(1), level: o.level, xpInLevel: xp ? +xp[1] : null, xpToNext: xp ? +xp[2] : null,
    xp: p.xp, crowns: +hud.crowns.replace(/\D/g, "") || 0, hp: Math.round(s.hp), maxHp: t.maxHp, talentPoints: t.free,
    marks: Object.fromEntries(p.marks.filter((m) => m.rank > 0).map((m) => [m.id, m.rank])),
    items: s.items, flags: Object.keys(s.flags).filter((f) => s.flags[f]), seals: s.seals, zone: s.zone, at: [+s.x.toFixed(1), +s.z.toFixed(1)],
    deaths: p.deaths, damageTaken: Math.round(hud.bot.damage), kills: hud.bot.kills, quests: o.quests,
  };
}

/** One instruction of a route. Returns "ok", or why not. */
async function act(bot, op, ctx) {
  const { V, page } = bot;
  const anchors = await V("anchors");
  const spot = (o) => { if (o.anchor) { const a = o.anchor.split(".").reduce((p, k) => p?.[k], anchors); return { x: a.x + (o.dx ?? 0), z: a.z + (o.dz ?? 0) }; } return { x: o.x, z: o.z }; };
  const hunt = op.hunt ?? ctx.hunt;
  if (op.when?.zone && (await bot.state()).zone !== op.when.zone) return "ok";
  switch (op.op) {
    case "talk": return (await bot.talkTo(op.npc)) ? "ok" : "could not speak to " + op.npc;
    case "gather": return (await bot.gather(op.kind, op.item, op.n)) ? "ok" : "could not gather " + op.item;
    case "craft": return (await bot.craft(op.name)) ? "ok" : "could not craft " + op.name;
    case "go": { const p = spot(op); return bot.travel(p.x, p.z, { r: op.r ?? 2, hunt, timeout: op.timeout ?? 900 }); }
    case "use": {
      const p = spot(op);
      const r = await bot.use(p.x, p.z, new RegExp(op.label), { r: op.r ?? 1.6, hunt });
      if (r === "ok" && op.zone) await page.waitForFunction((z) => window.__veyr.state().zone === z && window.__veyr.state().mode === "play", op.zone, { timeout: 120000 }).catch(() => {});
      return r;
    }
    case "portal": {
      // an edge portal takes whoever walks into its ring; stop just inside it so we do not walk on in the next zone's coordinates
      const p = spot(op);
      for (let i = 0; i < 4 && (await bot.state()).zone !== op.zone; i++) {
        const r = await bot.travel(p.x, p.z, { r: (op.r ?? 6) - i * 1.5, hunt, timeout: op.timeout ?? 900 });
        if (r === "dead") return r;
        await page.waitForFunction((z) => window.__veyr.state().zone === z && window.__veyr.state().mode === "play", op.zone, { timeout: 30000 }).catch(() => {});
      }
      return (await bot.state()).zone === op.zone ? "ok" : "the way to " + op.zone + " did not open";
    }
    case "heave": return bot.heaveWeight();
    case "kill": { const r = await bot.fight((all, s) => bot.threat(all, s) ?? all.find((m) => m.key === op.key), { timeout: op.timeout ?? 300 }); return r === "clear" ? "ok" : r; }
    case "clear": { const r = await bot.fight((all, s) => bot.threat(all, s, op.range ?? 20), { timeout: op.timeout ?? 300 }); return r === "clear" ? "ok" : r; }
    case "boss": { const plan = { ...(op.plan ?? {}) }; if (plan.arena) plan.arena = { ...spot(plan.arena), r: plan.arena.r }; const r = await bot.boss(op.id, plan, { timeout: op.timeout ?? 600, reach: op.reach ?? 2.6 }); ctx.bossRuns.push({ id: op.id, ...r }); return r.result === "won" ? "ok" : r.result; }
    case "wait": await bot.gameWait(op.s ?? 1); return "ok";
    case "rest": {
      // stand until health comes back on its own; give up waiting if something starts hitting
      await bot.stop();
      let was = (await bot.state()).hp;
      const max = (await bot.V("talents")).maxHp;
      for (let i = 0; i < (op.s ?? 120); i++) {
        const s = await bot.state();
        if (s.mode !== "play") return s.mode === "dead" ? "dead" : "ok";
        if (s.hp >= max * (op.hp ?? 0.9) || s.hp < was - 0.5) break;
        was = s.hp;
        await bot.gameWait(1);
      }
      return "ok";
    }
    default: return "unknown op " + op.op;
  }
}

/** Closes whatever the game has put up that is not play (a reward, an ending card, a talk box left open). */
async function dismiss(bot) {
  for (let i = 0; i < 30; i++) {
    const m = (await bot.state()).mode;
    if (m === "play" || m === "dead") return m;
    if (m === "talk") await bot.page.click(".vm-talk").catch(() => {});
    else if (m === "reward") await bot.V("press", "rewardClose");
    else if (m === "end") await bot.V("press", "endClose");
    else await bot.tapKey("Escape");
    await bot.page.waitForTimeout(700);
  }
  return (await bot.state()).mode;
}

/**
 * Plays the given quests in order from wherever the character stands, checkpointing after each main-quest step.
 * Returns the report. `hunt` is the share of the foes it passes that it goes after (those that attack are always fought).
 */
export async function playQuests(h, quests, { out, hunt = 1, retries = 8, saves = null, saveAfter = [], name = h.name ?? "Bot", log = console.log } = {}) {
  const bot = makeBot(h, log);
  const { V, page } = bot;
  await page.evaluate(SAMPLER);
  const wall0 = Date.now();
  const report = { quests, hunt, checkpoints: [], bossRuns: [], failures: [], completed: [] };
  const ctx = { hunt, bossRuns: report.bossRuns };
  const done = async (quest, step) => { const q = (await V("objective")).quests[quest]; return !!q && (q.done || q.s > step); };
  const checkpoint = async (name, text) => {
    await bot.stop();
    await dismiss(bot);
    const m = await measure(bot);
    const shot = name + ".png";
    if (out) await page.screenshot({ path: join(out, shot) });
    const prev = report.checkpoints.at(-1);
    report.checkpoints.push({ name, text, wallSeconds: Math.round((Date.now() - wall0) / 1000), stepWallSeconds: Math.round((Date.now() - wall0) / 1000) - (prev?.wallSeconds ?? 0), ...m, errors: h.errors.length, screenshot: shot });
    log(`checkpoint ${name}: L${m.level} ${m.xp} xp, ${m.crowns} crowns, ${m.deaths} deaths, ${report.checkpoints.at(-1).wallSeconds}s`);
    if (out) writeReport(out, report, h);
  };
  await checkpoint("00-start", "Awake in Hearthfen");
  let n = 0;
  quests: for (const quest of quests) {
    const route = loadRoute(quest);
    const already = !!(await V("objective")).quests[quest]?.done;
    for (const step of route.steps) {
      n++;
      const name = String(n).padStart(2, "0") + "-" + quest + "-step" + step.step;
      let why = "";
      for (let attempt = 0; attempt <= retries && !(await done(quest, step.step)); attempt++) {
        why = "";
        if ((await dismiss(bot)) === "dead") { await bot.wakeIfDead(); await page.waitForTimeout(2500); }
        const ops = [...((await bot.state()).zone !== (step.zone ?? "over") ? step.entry ?? [] : []), ...step.do];
        for (const op of ops) {
          if (await done(quest, step.step)) break;
          const r = await act(bot, op, ctx);
          await bot.stop();
          if (op.op === "boss" && out) writeReport(out, report, h);
          if (r !== "ok") { why = `${op.op}: ${r}`; log(`  ${name} attempt ${attempt + 1}: ${why}`); break; }
          if ((await dismiss(bot)) === "dead") { why = "fell after " + op.op; break; }
        }
        // the game marks a step a moment after the deed
        for (let i = 0; i < 60 && !(await done(quest, step.step)); i++) await page.waitForTimeout(500);
      }
      if (!(await done(quest, step.step))) {
        report.failures.push({ quest, step: step.step, text: step.text, why: why || "the step did not complete" });
        await checkpoint(name + "-FAILED", step.text);
        // where it stopped, as a file: `--load` starts the next run from here instead of from the title screen
        if (saves) await saveToFile(h, bot, join(saves, `stopped-${quest}-step${step.step}.veyrsave`), { name, stopped: quest + " step " + step.step }).catch((e) => log("  save failed: " + e.message));
        break quests;
      }
      await checkpoint(name, step.text);
    }
    report.completed.push(quest);
    // a run resumed past this quest did not finish it now, and where it stands is not "after" it
    if (saves && saveAfter.includes(quest) && !already) {
      const file = join(saves, `${String(report.completed.length + 1).padStart(2, "0")}-after-${quest}.veyrsave`);
      await saveToFile(h, bot, file, { name, after: quest });
      report.saves = [...(report.saves ?? []), file];
    }
  }
  report.wallSeconds = Math.round((Date.now() - wall0) / 1000);
  report.errors = h.errors.slice();
  if (out) writeReport(out, report, h);
  return report;
}

/**
 * Writes the single-player world to `file` with the game's own "Save to file" (title screen, Single Player), then goes back in.
 * Alongside it, `<file>.json` records what the file should hold, for the fixtures test.
 */
export async function saveToFile(h, bot, file, note = {}) {
  const { page, V } = bot;
  const s = await bot.state();
  const keep = await page.evaluate(() => ({ damage: window.__bot?.damage ?? 0, kills: window.__bot?.kills ?? {} }));
  const want = { commit: execSync("git rev-parse --short HEAD").toString().trim(), ...note, level: (await V("progress")).level, xp: (await V("progress")).xp, zone: s.zone, quests: Object.fromEntries(Object.entries((await V("objective")).quests).map(([k, q]) => [k, { s: q.s, done: q.done }])), bag: s.items };
  // the place is written by the game's own heartbeat; stand still through one
  await bot.gameWait(7);
  await page.reload();
  await page.waitForSelector(".vm-title");
  await h.click("^Single Player");
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Save to file"), null, { timeout: 120000 });
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), h.click("^Save to file$")]);
  await dl.saveAs(file);
  writeFileSync(file.replace(/\.veyrsave$/, ".json"), JSON.stringify(want, null, 1) + "\n");
  for (let i = 0; i < 80 && (await V("state").catch(() => ({}))).mode !== "play"; i++) {
    await h.click("^(Continue|Play)$").catch(() => {});
    await page.waitForTimeout(1500);
  }
  await page.evaluate(SAMPLER);
  await page.evaluate((k) => Object.assign(window.__bot, k), keep);
  bot.log?.(`saved ${file}`);
}

export function writeReport(out, report, h) {
  report.errors = h.errors.slice();
  writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 1) + "\n");
  const rows = report.checkpoints.map((c) => `| ${c.name} | ${c.text} | ${c.wallSeconds} | ${c.gameTime} | ${c.level} | ${c.xp} | ${c.crowns} | ${c.deaths} | ${c.damageTaken} | ${Object.entries(c.marks).map(([k, v]) => k + " " + v).join(", ") || "-"} | ${Object.entries(c.kills).map(([k, v]) => k + " " + v).join(", ") || "-"} | ${c.items.join(", ")} | ${c.flags.join(", ") || "-"} | ${c.errors} | [png](${c.screenshot}) |`);
  const md = [
    "# Campaign bot report", "",
    `Quests asked for: ${report.quests.join(", ")}. Completed: ${report.completed.join(", ") || "none"}. Kill share: ${report.hunt}.`,
    report.wallSeconds ? `Run time: ${report.wallSeconds} s on the clock.` : "Run in progress.",
    report.failures.length ? "\n**Stopped:** " + report.failures.map((f) => `${f.quest} step ${f.step} (${f.text}): ${f.why}`).join("; ") : "", "",
    "| Checkpoint | Step | Clock s | Game s | Level | XP | Crowns | Deaths | Damage taken | Marks (rank) | Kills so far | Items | Flags | Errors | Shot |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows, "",
    "## Boss fights", "",
    ...(report.bossRuns.length ? report.bossRuns.map((b, i) => `${i + 1}. ${b.id}: ${b.result}${b.hp !== undefined ? ` (boss left on ${b.hp})` : ""}; hits taken ${b.hits?.length ?? 0}`) : ["None."]), "",
    "## Console and page errors", "",
    ...(report.errors.length ? report.errors.map((e) => "- " + String(e).slice(0, 300)) : ["None."]), "",
  ].join("\n");
  writeFileSync(join(out, "report.md"), md);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = arg("out", "e2e-out");
  mkdirSync(out, { recursive: true });
  const acts = arg("act", "I").split(",");
  const quests = arg("quests", "") ? arg("quests", "").split(",") : acts.flatMap((a) => ACTS[a]);
  const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: +arg("w", 960), height: +arg("h", 540), quality: arg("quality", "low"), seed: arg("seed", "") === "" ? undefined : +arg("seed", "") });
  let report;
  try {
    h.name = arg("name", "Bot");
    let name = h.name ?? "Bot";
    if (arg("load", "")) {
      // the character in the file keeps its own name; the note beside the file has it
      const file = arg("load", "");
      const note = file.endsWith(".veyrsave") ? file.replace(/\.veyrsave$/, ".json") : "";
      name = note && existsSync(note) ? JSON.parse(readFileSync(note, "utf8")).name : undefined;
      // not a run from the title screen: carry on from a file an earlier run wrote, through the game's own "Load from file"
      await h.page.goto(arg("url", "http://127.0.0.1:4173/"));
      await h.page.waitForSelector(".vm-title");
      await h.click("^Single Player");
      await h.page.waitForSelector("input[type=file]", { state: "attached", timeout: 120000 });
      await h.page.setInputFiles("input[type=file]", arg("load", ""));
      await h.click("^Replace my save$");
      await h.page.waitForTimeout(8000);
      await h.page.waitForSelector(".vm-title", { timeout: 120000 });
      await h.click("^Single Player");
      for (let i = 0; i < 80 && (await h.V("state").catch(() => ({}))).mode !== "play"; i++) { await h.click("^(Continue|Play)$").catch(() => {}); await h.page.waitForTimeout(1500); }
    } else await h.enter(h.name);
    // a new character's night on the bridge ends by itself; the campaign begins when they wake at home
    await h.page.waitForFunction(() => window.__veyr.state().region !== "bridge" && window.__veyr.state().mode === "play", null, { timeout: 900000, polling: 500 });
    report = await playQuests(h, quests, { out, hunt: +arg("kill-share", 1), retries: +arg("retries", 8), saves: arg("saves", "") || null, saveAfter: arg("save-after", "q_cookie,q_gate").split(","), name });
  } finally {
    await h.browser.close();
  }
  console.log(`completed ${report.completed.join(", ") || "nothing"} in ${report.wallSeconds}s; ${report.failures.length} failure(s); report in ${out}`);
  process.exit(report.failures.length ? 1 : 0);
}
