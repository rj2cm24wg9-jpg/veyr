// Before/after stills of the same scenes, angles and moments, for a change to how the game looks or how foes move.
//   node scripts/look.mjs --url http://127.0.0.1:4173/ --out /tmp/look --tag before --set world|hud|mob|boss [--quality low] [--w 1280 --h 720] [--touch] [--views a,b]
// The game runs on its fixed, held clock (?fixed=1&hold=1&seed=1), so the same frame number is the same moment in both builds.
import { mkdirSync, writeFileSync } from "node:fs";
import { OX, arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/look"), tag = arg("tag", "now"), set = arg("set", "world"), quality = arg("quality", "low"), only = arg("views", "");
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: +arg("w", 1280), height: +arg("h", 720), quality, touch: process.argv.includes("--touch"), query: "?fixed=1&seed=1&hold=1", seed: 1 });
const { page, V } = h;
const log = { set, quality, stats: {}, errors: h.errors };
/** run n frames; only the last is drawn when the clock is held, so a second of play costs one picture */
const step = async (n) => {
  await V("renderMin", 100000);
  if (n > 1) await V("step", n - 1);
  await V("renderMin", 1);
  await V("step", 1);
};
const shot = async (name) => { await page.screenshot({ path: `${out}/${tag}-${quality}-${name}.png` }); log.stats[name] = 1; };
const want = (n) => !only || only.split(",").includes(n);
const quiet = ".vm-toast,.vm-region,.vm-place,.vm-hint{opacity:0!important}";
// [name, zone, x, z, yaw, hour, camera distance]
const WORLD = [
  ["village", "over", 1.5, -16, 3.3, 10], ["street-gold", "over", -6, -2, 0.6, 17.6], ["forest", "over", -4, 72, 0.1, 13], ["character", "over", -2, -12, 2.4, 16.5, 2.6],
  ["night", "over", -2, -4, 2.2, 22.5], ["kingdom", "kingdom", 0, 0, 0.5, 15], ["mire", "mire", 0, 0, 0.4, 14], ["waste", "waste", 0, 0, 0.3, 13],
];
try {
  // the clock is held from the first frame, so it has to be fed while the menus lead into the world
  const feed = setInterval(() => page.evaluate(() => window.__veyr?.step?.(2)).catch(() => {}), 60);
  await h.enter("Look");
  // the solo world's own heartbeat sets the hour: hold the one asked for
  await page.evaluate(() => { window.__hour = 12; setInterval(() => window.__veyr.setHour(window.__hour), 8); });
  await page.waitForTimeout(4000); // out of the wake-up fade
  clearInterval(feed);
  await page.waitForTimeout(500);
  await V("setWeather", "zone");
  await V("god", true);
  await V("setLevel", 12);
  if (set !== "hud") await page.addStyleTag({ content: quiet });
  const go = async (zone, x, z, yaw, hour) => {
    await page.evaluate((h) => { window.__hour = h; }, hour); await V("loadZone", zone); await V("teleport", OX[zone] + x, z, zone); await V("face", yaw); await step(200);
  };
  if (set === "world" || set === "hud") {
    for (const [name, zone, x, z, yaw, hour, cam] of set === "hud" ? [["hud", "over", 1.5, -16, 3.3, 10]] : WORLD) {
      if (!want(name)) continue;
      await go(zone, x, z, yaw, hour);
      await V("camDistance", cam ?? null);
      if (set === "hud") { await V("wield", "wpn_iron_longsword").catch(() => {}); await V("takeBlow", 30); }
      await step(20);
      await shot(name);
    }
  }
  if (set === "mob") {
    const kind = arg("kind", "wolf"), zone = arg("zone", "over");
    await V("loadZone", zone);
    await page.evaluate(() => { window.__hour = 15; });
    await step(5);
    const list = (await V("zoneMobs", zone)).filter((m) => m.k === kind && m.alive);
    const m0 = list[+arg("nth", 0)];
    if (!m0) throw new Error(`no ${kind} in ${zone}: ${[...new Set((await V("zoneMobs", zone)).map((m) => m.k))]}`);
    const mob = async () => (await V("zoneMobs", zone)).find((m) => m.key === m0.key);
    await V("teleport", m0.x + 3.2, m0.z - 1, zone);
    await V("camDistance", 6.5);
    let m = await mob(), st = m.st, tells = 0;
    log.trace = [];
    // wake it: one light blow, then stand and let it come
    for (let k = 0; k < 6 && (await mob()).hp === m0.hp; k++) {
      m = await mob();
      await V("teleport", m.x + 1.2, m.z, zone);
      await V("aim", m.x, m.z);
      await V("swing", false);
      await V("renderMin", 100000);
      await V("step", 30);
    }
    for (let i = 0; i < 900; i++) {
      await V("aim", m.x, m.z);
      await V("heal");
      await V("renderMin", 100000);
      await V("step", 2);
      m = await mob();
      if (m.st !== st) {
        log.trace.push([i * 2, st, m.st, +m.x.toFixed(2), +m.z.toFixed(2)]);
        if (m.st === "tell" && ++tells === 1) { await V("face", Math.atan2(m.x - (await V("state")).x, m.z - (await V("state")).z), 0.62); await step(+arg("into", 18)); await shot("mob-tell"); }
        else if (m.st === "active" && tells >= 1) { await V("renderMin", 1); await V("step", 2); await shot("mob-strike"); await step(80); await shot("mob-ground"); st = m.st; break; }
        st = (await mob()).st;
      }
    }
    // a heavy blow: where the foe is, and how it carries itself, over the next half second
    m = await mob();
    const p = await V("state");
    await V("teleport", m.x + (p.x - m.x > 0 ? 1.4 : -1.4), m.z, zone);
    await V("aim", m.x, m.z);
    await V("swing", true);
    log.knock = [[0, m.x, m.z, m.st, m.hp]];
    let hit = -1;
    for (let i = 1; i < 70; i++) {
      await V("renderMin", 100000);
      await V("step", 1);
      const n = await mob();
      log.knock.push([i, +n.x.toFixed(3), +n.z.toFixed(3), n.st, n.hp]);
      if (hit < 0 && n.hp < m.hp) hit = i;
      if (hit > 0 && i === hit + 7) { await V("renderMin", 1); await V("step", 1); await shot("mob-hit"); }
      if (hit > 0 && i > hit + 40) break;
    }
    log.travel = hit < 0 ? null : Math.hypot(log.knock.at(-1)[1] - log.knock[hit - 1][1], log.knock.at(-1)[2] - log.knock[hit - 1][2]);
  }
  if (set === "boss") {
    const id = arg("id", "boe"), zone = arg("zone", "kennel"), [x, z] = arg("at", "0,107").split(",").map(Number);
    await go(zone, x, z, 0, 12);
    await V("camDistance", 9);
    await V("soloPlace"); // the solo server only starts a fight for someone it knows is there
    await step(60);
    let b = await V("bossState", id), st = b.st, shots = 0;
    log.trace = [];
    // draw first blood
    for (let k = 0; k < 40 && (await V("bossState", id)).hp >= b.max; k++) {
      const n = await V("bossState", id);
      if (n.st !== "dormant" && n.st !== "intro") { await V("teleport", n.x, n.z - 1.6, zone); await V("aim", n.x, n.z); await V("swing", false); }
      await V("renderMin", 100000);
      await V("step", 30);
      await page.waitForTimeout(150);
    }
    b = await V("bossState", id);
    log.awake = b;
    await V("teleport", b.x, b.z - 6, zone);
    for (let i = 0; i < 1500 && shots < 3; i++) {
      await V("aim", b.x, b.z);
      await V("heal");
      await V("renderMin", 100000);
      await V("step", 2);
      b = await V("bossState", id);
      if (b.st !== st) {
        log.trace.push([i * 2, st, b.st, +b.x.toFixed(2), +b.z.toFixed(2)]);
        if (/tell/.test(b.st) && shots === 0) { const s = await V("state"); await V("face", Math.atan2(b.x - s.x, b.z - s.z), 0.62); await step(24); await shot("boss-tell"); shots = 1; log.tell = b.st; }
        else if (shots === 1 && !/tell/.test(b.st)) { await V("renderMin", 1); await V("step", 3); await shot("boss-strike"); await step(75); await shot("boss-ground"); shots = 2; log.strike = b.st; }
        st = (await V("bossState", id)).st;
      }
      if (shots === 2) {
        await step(40);
        b = await V("bossState", id);
        await V("teleport", b.x, b.z - 2, zone);
        await V("aim", b.x, b.z);
        await V("swing", true);
        const from = b;
        log.knock = [];
        for (let k = 0; k < 70; k++) {
          await V("renderMin", 100000);
          await V("step", 1);
          const n = await V("bossState", id);
          log.knock.push([k, +n.x.toFixed(3), +n.z.toFixed(3), n.st, n.hp]);
          if (n.hp < from.hp) { await V("renderMin", 1); await V("step", 5); await shot("boss-hit"); break; }
        }
        shots = 3;
      }
    }
  }
} catch (e) { log.errors.push("look: " + e.message); }
writeFileSync(`${out}/${tag}-${quality}-${set}${set === "mob" || set === "boss" ? "-" + arg("kind", arg("id", "x")) : ""}.json`, JSON.stringify(log, null, 1));
console.log(JSON.stringify({ stats: log.stats, travel: log.travel, trace: log.trace?.slice(-6), errors: log.errors.slice(0, 5) }));
await h.browser.close();
