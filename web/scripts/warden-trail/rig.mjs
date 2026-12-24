// One player on the local realm with a real client, and the few things both Warden playthroughs do with them.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until as untilRaw } from "../mp/driver.mjs";

const t0 = Date.now();
export const log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a);
export const until = async (fn, o) => { const r = await untilRaw(fn, o); return r.ok ? r.value : false; };
export const count = (c, def) => c.items.filter((i) => i.def === def).reduce((a, i) => a + (i.count ?? i.n ?? 1), 0);
export const clean = (p) => p.errors.filter((e) => !/favicon|Failed to load resource/.test(e));

/** Runs `play` with the helpers below, writes the counts beside the pictures and always closes what it opened. */
export async function run(out, play) {
  mkdirSync(out, { recursive: true });
  const n = Number(process.env.PORT_OFFSET ?? 0);
  const stack = await startStack({ realmPort: 8787 + n, webPort: 4174 + n });
  stack.url += "&bench=1"; // labels every pass, so a count is a whole frame
  const browser = await launch();
  const counts = {};
  let failed = false;
  try {
    const session = { browser, stack, players: [], renderEvery: 30, size: process.env.PHONE ? [844, 390] : [1280, 720] };
    const p = await newPlayer(session, "Warden");
    const h = helpers(p, out, counts);
    await play({ stack, session, p, ...h });
    log("the trail's own triangles", JSON.stringify(h.own));
    log("PASS");
  } catch (e) {
    failed = true;
    console.error(e);
  } finally {
    writeFileSync(join(out, "counts.json"), JSON.stringify(counts, null, 1));
    await browser.close();
    await stack.stop();
  }
  process.exit(failed ? 1 : 0);
}

export function helpers(p, out, counts) {
  const quests = async () => (await p.character()).quests;
  const has = (what, ms = 25000) => async (test) => assert.ok(await until(test, { timeout: ms, every: 250 }), what);
  const own = {}; // what the trail itself draws in each view
  const shot = async (name, hour = 11, frames = 4) => {
    await p.V("renderMin", 1);
    await p.V("setHour", hour);
    const f = (await p.state()).frameN;
    await until(async () => { await p.V("setHour", hour); return (await p.state()).frameN > f + frames; }, { timeout: 60000, every: 200 }); // the realm keeps putting its own hour back
    await p.page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
    const s = await p.V("perfSample");
    counts[name] = s.passes?.main ?? { calls: s.calls, tris: s.tris };
    for (const h of await p.V("heavy", 5000)) if (/^warden-/.test(h.name)) own[h.name] = Math.max(own[h.name] ?? 0, h.tris);
    log("shot", name, JSON.stringify(counts[name]));
    await p.V("renderMin", 30);
  };
  const objective = async (re, what) => {
    let o;
    assert.ok(await until(async () => { o = await p.V("objective"); return re.test(o.text); }, { timeout: 30000, every: 250 }), `${what}: "${o?.text}", wanted ${re}`);
    log(what, "→", o.text);
    return o;
  };
  const CASTLE = 1200; // the castle stands this far east; the driver takes places from a zone's own origin
  const stand = async (zone, x, z, tx, tz, side = 0) => { await p.teleport(zone, zone === "castle" ? x - CASTLE : x, z); const s = await p.state(); await p.V("face", Math.atan2(tx - x, tz - z) + side, 0.1, Math.atan2(tx - x, tz - z)); return s; };
  const talkOut = () => until(async () => { if ((await p.state()).mode !== "talk") return true; await p.V("press", "talk"); return false; }, { timeout: 30000, every: 150 });
  const sera = async () => {
    const s = await p.V("npc", "sera");
    await p.teleport("over", s.x + 1.3, s.z + 0.8);
    await has("Sera talks")(async () => { const a = await p.V("npc", "sera"); await p.V("aim", a.x, a.z); await p.V("interact"); return (await p.state()).mode === "talk"; });
  };
  const typed = () => p.page.waitForTimeout(3500);
  /** Bram, by the player's own swings. */
  const fightBram = async () => {
    await p.teleport("over", 37, 109);
    await has("Bram wakes", 40000)(async () => { const b = await p.V("bossState", "bram"); return b && !["dormant", "intro"].includes(b.st); });
    let blows = 0, pictured = false;
    const from = (await p.V("bossState", "bram")).hp;
    await has("Bram falls to the player's own blows", 240000)(async () => {
      const b = await p.V("bossState", "bram");
      if (b.st === "dying" || b.st === "dead") return true;
      const s = await p.state();
      if (Math.hypot(b.x - s.x, b.z - s.z) > 2.4) await p.V("teleport", b.x - Math.sin(b.yaw) * -1.7, b.z + Math.cos(b.yaw) * 1.7, "over");
      await p.V("aim", b.x, b.z);
      if (!pictured && b.hp < from * 0.8) { pictured = true; await p.V("face", Math.atan2(b.x - s.x, b.z - s.z) + 0.5, 0.12); await shot("7-bram-fight"); }
      await p.V("heal");
      await p.V("swing", true);
      blows++;
      return false;
    });
    log(`Bram fell after ${blows} swings`);
  };
  return { quests, has, own, shot, objective, stand, talkOut, sera, typed, fightBram };
}
