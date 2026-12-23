// The caves in the real game: every mouth stands on open ground and says where it leads, gated caves stay shut
// until their boss falls, every cave loads, holds its creatures, and lets you climb back out.
//   node --experimental-strip-types scripts/caves-check.mjs --url http://127.0.0.1:4173/ --out /tmp/caves
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { CAVES, CAVE_TIERS, caveOx } from "../src/game/data/caves.ts";
import { PORTALS, toWorld } from "../src/game/data/zones.ts";
import { BOSSES } from "../src/game/data/bosses.ts";

const out = arg("out", "/tmp/caves");
mkdirSync(out, { recursive: true });
const only = arg("only", "");
const doors = arg("doors", "fernhollow,smugglers").split(",");
const from = arg("from", "");
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: +arg("w", 1280), height: +arg("h", 720), quality: "low" });
let failed = 0;
const T0 = Date.now();
const stamp = () => `${String(Math.round((Date.now() - T0) / 1000)).padStart(5)}s `;
const step = (what) => { if (process.env.TRACE) console.log(stamp() + "     " + what); };
const check = (ok, what) => { console.log(stamp() + (ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
// the solo realm may put a long first move back; writing the place and moving again makes it stick
const go = async (x, z, zone) => { for (let k = 0; k < 2; k++) { await h.V("teleport", x, z, zone); await h.V("soloPlace"); await h.settle(3); } };
/** Opens a boss-gated cave the only way the realm allows: the boss falls (the realm refuses a boss flag set by hand). */
const beat = async (id) => {
  const b = BOSSES[id];
  const w = toWorld(b.zone, b.x, b.z - 6);
  await h.V("loadZone", b.zone);
  await go(w.x, w.z, b.zone);
  await waitZone(b.zone);
  // a fighter fit for the road's bosses: the realm sets each blow by level and weapon, and allows one per 250 ms
  await h.V("soloXp", 25);
  await h.page.evaluate((id) => {
    const g = window.__veyr;
    window.__beat = setInterval(() => { g.heal(); const b = g.bossState(id); if (b && b.hp > 0 && !["intro", "dormant"].includes(b.st)) g.strike(id, 100); }, 300);
  }, id);
  const t0 = Date.now();
  let s = null;
  while (Date.now() - t0 < 240_000) {
    s = await h.V("bossState", id);
    if (s && (s.hp <= 0 || s.st === "dead" || s.st === "dying")) break;
    await h.page.waitForTimeout(1000);
  }
  await h.page.evaluate(() => clearInterval(window.__beat));
  if (!s || (s.hp > 0 && s.st !== "dying" && s.st !== "dead")) {
    const p = await h.V("state");
    console.log(stamp() + `     ${id} still stands: player ${p.mode} in ${p.zone} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}, hp ${p.hp}`);
    await h.page.screenshot({ path: `${out}/${id}-stands.png` });
    return s;
  }
  // the fall reaches the realm, and the realm's answer comes back as the world's flag
  await h.page.waitForFunction((f) => !!window.__veyr.net()?.flags?.[f], b.flag, { timeout: 120_000 }).catch(() => {});
  return s;
};
/** Reads a dialog to its end, as a player tapping through it would. */
const closeTalk = async () => { for (let i = 0; i < 20 && (await h.V("state")).mode === "talk"; i++) { await h.V("press", "talk"); await h.page.waitForTimeout(300); } };
const waitZone = (z) => h.page.waitForFunction((z) => window.__veyr.state().zone === z && window.__veyr.state().mode === "play", z, { timeout: 600_000 });
try {
  await h.enter("Delver");
  const s0 = await h.V("state");
  // the plain village wool every character wears (hidden from the bag, App.tsx) is the only thing a new one has
  const kit = s0.items.filter((i) => !i.startsWith("arm_cloth:"));
  check(kit.length === 0, `a new character starts with nothing but the clothes they wear (${kit.join(", ") || "empty bag"})`);
  await h.V("god", true);
  for (const c of CAVES.slice(Math.max(0, CAVES.findIndex((v) => v.id === "cave_" + from)))) {
    if (only && !c.id.includes(only)) continue;
    const t = CAVE_TIERS[c.tier];
    const inP = PORTALS.find((p) => p.id === `${c.host}_${c.id}`);
    const outP = PORTALS.find((p) => p.id === `${c.id}_${c.host}`);
    // stand where you arrive when you climb out, which is just outside the mouth
    const w = toWorld(c.host, outP.tx, outP.tz);
    // a land must be built before you can stand in it
    await h.V("loadZone", c.host);
    await go(w.x, w.z, c.host);
    await waitZone(c.host);
    // the clock runs on through a long check; midday keeps every mouth picture readable
    await h.V("setHour", 12);
    await h.settle(6);
    const g = await h.V("ground", w.x, w.z);
    check(Number.isFinite(g.y) && !g.blocked, `${c.id}: the ground before the mouth is open (y ${g.y.toFixed(2)})`);
    const m = toWorld(c.host, c.x, c.z);
    const gm = await h.V("ground", m.x, m.z);
    check(!gm.blocked, `${c.id}: the mouth itself is not inside a wall or building`);
    const shut = [];
    for (let d = 2; d <= 10; d++) if ((await h.V("ground", m.x - Math.sin(c.yaw) * d, m.z - Math.cos(c.yaw) * d)).blocked) shut.push(d);
    check(!shut.length, `${c.id}: the last ten metres up to the mouth are clear${shut.length ? ` (blocked ${shut.join(", ")} m out)` : ""}`);
    await go(m.x - Math.sin(c.yaw) * 1.5, m.z - Math.cos(c.yaw) * 1.5, c.host);
    await h.settle(4);
    const prompt = await h.V("prompt");
    if (!c.flag && !c.vein) check(String(prompt).includes(c.name) && String(prompt).includes(t.name), `${c.id}: the prompt names it and its danger ("${prompt}")`);
    const cut = await h.page.evaluate(() => { const s = document.querySelector(".vm-prompt span"); if (!s) return null; const a = s.getBoundingClientRect(), b = s.parentElement.getBoundingClientRect(); return s.scrollWidth > s.clientWidth + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1 || b.left < 0 || b.right > innerWidth; });
    check(cut === false, `${c.id}: the whole prompt can be read on screen`);
    // the picture is taken from where you stand when you climb out, looking at the mouth
    step("to the viewpoint");
    await go(w.x - Math.sin(c.yaw) * 3, w.z - Math.cos(c.yaw) * 3, c.host);
    step("face");
    await h.V("face", c.yaw, 0.15);
    step("settle");
    await h.settle(12);
    step("screenshot");
    await h.page.screenshot({ path: `${out}/${c.id}-mouth.png` });
    if (c.flag || c.vein) {
      const r = await h.V("travel", inP.id);
      check(r && r.open === false, `${c.id}: shut before ${c.flag ?? c.vein} (${r?.shut})`);
      await h.settle(4);
      await closeTalk();
      check((await h.V("state")).mode === "play", `${c.id}: the shut notice closes and play goes on`);
      if (c.flag) {
        const s = await beat(c.flag);
        check(s && (s.hp <= 0 || s.st === "dead" || s.st === "dying"), `${c.id}: ${BOSSES[c.flag].name} falls (${s?.st}, hp ${s?.hp})`);
        // back to the mouth, to go in through it
        await h.V("loadZone", c.host);
        await go(w.x, w.z, c.host);
        await waitZone(c.host);
        await h.settle(4);
      }
    }
    // two caves go through the real door both ways (one open, one boss-gated); the rest are entered directly,
    // because a door trip under software rendering takes many minutes
    const viaDoor = doors.includes(c.id.slice(5));
    if (c.vein) {
      check(true, `${c.id}: stays shut until its ore wall is broken (tested in mining; no hook breaks a wall here)`);
      await h.V("loadZone", c.id);
      await go(caveOx(CAVES.indexOf(c)), 3, c.id);
    } else if (viaDoor) {
      const r = await h.V("travel", inP.id);
      check(r && r.open, `${c.id}: the way in is open`);
      await waitZone(c.id);
      await h.settle(20);
    } else {
      await h.V("loadZone", c.id);
      await go(caveOx(CAVES.indexOf(c)), 3, c.id);
    }
    const s = await h.V("state");
    const g2 = await h.V("ground", s.x, s.z);
    check(Number.isFinite(s.y) && !g2.blocked, `${c.id}: you arrive on the cave floor (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`);
    const mobs = await h.V("mobs");
    const want = c.mobs.reduce((n, [, k]) => n + k, 0);
    check(mobs.length === want, `${c.id}: ${mobs.length} of ${want} creatures (${[...new Set(mobs.map((x) => x.k))].join(", ") || "peaceful"})`);
    // the travel fade is slow to clear under software rendering, so the picture is taken a few metres in, after a settle
    await go(caveOx(CAVES.indexOf(c)), 7, c.id);
    await h.V("face", 0, 0.29);
    await h.settle(12);
    await h.page.screenshot({ path: `${out}/${c.id}-inside.png` });
    if (viaDoor) {
      const back = await h.V("travel", outP.id);
      check(back && back.open, `${c.id}: the way out is open`);
      await waitZone(c.host);
    } else {
      await go(caveOx(CAVES.indexOf(c)), 1, c.id);
      const say = String(await h.V("prompt"));
      await h.V("interact");
      const outside = await waitZone(c.host).then(() => true, () => false);
      check(/^Climb out/.test(say) && outside, `${c.id}: "${say}" leads back to ${c.host}`);
    }
  }
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally {
  await h.browser.close();
}
console.log(failed ? `${failed} failed` : "all ok");
process.exit(failed ? 1 : 0);
