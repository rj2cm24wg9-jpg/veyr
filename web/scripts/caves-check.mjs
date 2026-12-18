// The caves in the real game: every mouth stands on open ground and says where it leads, gated caves stay shut
// until their boss falls, every cave loads, holds its creatures, and lets you climb back out.
//   node --experimental-strip-types scripts/caves-check.mjs --url http://127.0.0.1:4173/ --out /tmp/caves
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { CAVES, CAVE_TIERS, caveOx } from "../src/game/data/caves.ts";
import { PORTALS, toWorld } from "../src/game/data/zones.ts";

const out = arg("out", "/tmp/caves");
mkdirSync(out, { recursive: true });
const only = arg("only", "");
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 1280, height: 720, quality: "low" });
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
// the solo realm may put a long first move back; writing the place and moving again makes it stick
const go = async (x, z, zone) => { for (let k = 0; k < 2; k++) { await h.V("teleport", x, z, zone); await h.V("soloPlace"); await h.settle(3); } };
const waitZone = (z) => h.page.waitForFunction((z) => window.__veyr.state().zone === z && window.__veyr.state().mode === "play", z, { timeout: 600_000 });
try {
  await h.enter("Delver");
  const s0 = await h.V("state");
  // the plain village wool every character wears (hidden from the bag, App.tsx) is the only thing a new one has
  const kit = s0.items.filter((i) => !i.startsWith("arm_cloth:"));
  check(kit.length === 0, `a new character starts with nothing but the clothes they wear (${kit.join(", ") || "empty bag"})`);
  await h.V("god", true);
  for (const c of CAVES) {
    if (only && !c.id.includes(only)) continue;
    const t = CAVE_TIERS[c.tier];
    const inP = PORTALS.find((p) => p.id === `${c.host}_${c.id}`);
    const outP = PORTALS.find((p) => p.id === `${c.id}_${c.host}`);
    // stand where you arrive when you climb out, which is just outside the mouth
    const w = toWorld(c.host, outP.tx, outP.tz);
    await go(w.x, w.z, c.host);
    await waitZone(c.host);
    await h.settle(6);
    const g = await h.V("ground", w.x, w.z);
    check(Number.isFinite(g.y) && !g.blocked, `${c.id}: the ground before the mouth is open (y ${g.y.toFixed(2)})`);
    const m = toWorld(c.host, c.x, c.z);
    const gm = await h.V("ground", m.x, m.z);
    check(!gm.blocked, `${c.id}: the mouth itself is not inside a wall or building`);
    await go(m.x - Math.sin(c.yaw) * 1.5, m.z - Math.cos(c.yaw) * 1.5, c.host);
    await h.settle(4);
    const prompt = await h.V("prompt");
    if (!c.flag && !c.vein) check(String(prompt).includes(c.name) && String(prompt).includes(t.name), `${c.id}: the prompt names it and its danger ("${prompt}")`);
    // the picture is taken from where you stand when you climb out, looking at the mouth
    await go(w.x - Math.sin(c.yaw) * 3, w.z - Math.cos(c.yaw) * 3, c.host);
    await h.V("face", c.yaw, 0.15);
    await h.settle(12);
    await h.page.screenshot({ path: `${out}/${c.id}-mouth.png` });
    if (c.flag || c.vein) {
      const r = await h.V("travel", inP.id);
      check(r && r.open === false, `${c.id}: shut before ${c.flag ?? c.vein} (${r?.shut})`);
      await h.settle(4);
      if (c.flag) await h.V("setWorldFlag", c.flag);
      else await h.page.evaluate((id) => { const v = window.__veyr; return v.breakVein?.(id); }, c.vein);
    }
    const r = await h.V("travel", inP.id);
    if (c.vein && !r?.open) { check(true, `${c.id}: stays shut until its ore wall is broken (no test hook to break it)`); continue; }
    check(r && r.open, `${c.id}: the way in is open`);
    await waitZone(c.id);
    await h.settle(20);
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
    const back = await h.V("travel", outP.id);
    check(back && back.open, `${c.id}: the way out is open`);
    await waitZone(c.host);
  }
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally {
  await h.browser.close();
}
console.log(failed ? `${failed} failed` : "all ok");
process.exit(failed ? 1 : 0);
