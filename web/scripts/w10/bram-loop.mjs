// From Cookie's step to Bram and home again, on the local realm with a real save: his bell answers from the forest, he pulls at his
// roots, tears loose and opens with the slow ring (stood in, then walked out of), falls, and leaves his bell over the road and his roots
// in flower. Then the page is loaded again: the maul is still in the bag, and the bell and the flowers are still there.
//   npm run mp:build && node scripts/w10/bram-loop.mjs --out <dir> [--profile mobile] [--tier low]
import assert from "node:assert/strict";
import { arg } from "../lib/harness.mjs";
import { DOOR, GROVE, WAKE_S, toShrine } from "../../src/game/world/warden-line.ts";
import { clean, count, log, run, until } from "../warden-trail/rig.mjs";

const mobile = arg("profile", "desktop") === "mobile", name = mobile ? "mobile" : "desktop";
await run(arg("out", "/tmp/bram-loop"), async ({ stack, p, shot, has, fightBram }) => {
  const { page } = p, V = (...a) => p.V(...a), pic = (s) => shot(`${name}-${s}`, 16, 2);
  const toward = async (x, z, pitch = 0.12) => { const q = await p.state(); await V("face", Math.atan2(x - q.x, z - q.z), pitch, Math.atan2(x - q.x, z - q.z)); };
  const listen = () => page.evaluate(() => { window.__told = []; setInterval(() => { for (const m of document.body.innerText.match(/(Cookie's music|The music kept|You stopped the|Bram's bell)[^\n]*/gi) ?? []) if (!window.__told.includes(m)) window.__told.push(m); }, 60); });
  const told = (re) => () => page.evaluate((r) => window.__told.some((t) => new RegExp(r, "i").test(t)), re.source);
  const drawn = async (n) => (await V("heavy", 5000)).some((m) => m.name === n);
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 });
  await page.evaluate((t) => { localStorage.setItem("veyrmarch.quality", t); addEventListener("beforeunload", () => 0); }, arg("tier", "low"));
  const world = (await p.net()).world;
  for (const flag of ["cookie", "gate"]) await stack.dev("flag", { world, flag });
  await page.reload(); await p.enter(); await listen(); await V("god", true); await V("renderMin", 30);

  await p.teleport("over", 0.3, 156); await toward(2, 140);
  await has("told at the castle's step")(told(/Cookie's music has stopped/));
  await pic("1-the-step");
  const post = toShrine(WAKE_S - 11);
  await p.teleport("over", post.x, post.z); await toward(GROVE.x, GROVE.z + 1);
  await has("told by the watch-post")(told(/The music kept the Warden/));
  await pic("2-in-his-roots");
  assert.equal((await V("bossState", "bram")).st, "dormant");

  // his first move, twice: stood in, and walked out of on the real key
  const inside = toShrine(WAKE_S + 0.6);
  for (const go of [false, true]) {
    await V("god", true); await V("heal");
    await p.teleport("over", inside.x, inside.z); await toward(GROVE.x, GROVE.z + 2);
    await has("he wakes")(async () => (await V("bossState", "bram")).st === "intro");
    if (!go) await has("and says why")(told(/You stopped the music/));
    await has("and opens with the bell")(async () => { const s = (await V("bossState", "bram")).st; assert.ok(["intro", "leaptell"].includes(s), s); return s === "leaptell"; });
    const p0 = await p.state(), b0 = await V("bossState", "bram"); await V("heal"); await V("god", false);
    if (go) { await toward(2 * p0.x - b0.x, 2 * p0.z - b0.z); await page.waitForTimeout(400); await page.keyboard.down("KeyW"); }
    let low = 1e9, bites = 0, was = (await p.state()).hp;
    await until(async () => { const hp = (await p.state()).hp; if (hp < was - 13) bites = Math.max(bites, was - hp); was = hp; low = Math.min(low, hp); return (await V("bossState", "bram")).st === "recover"; }, { timeout: 30000, every: 30 });
    if (go) await page.keyboard.up("KeyW");
    const p1 = await p.state(); await V("god", true);
    log(go ? "walks out" : "stays", JSON.stringify({ blow: Math.round(bites), moved: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1) }));
    if (go) assert.equal(Math.round(bites), 0, "out of the ring"); else { assert.ok(bites >= 14 && bites <= 24, "in the ring: " + bites); await p.teleport("over", 0.3, 140); await has("he goes back to his roots", 40000)(async () => (await V("bossState", "bram")).st === "dormant" || (await page.evaluate(() => 0))); }
  }

  await fightBram();
  await has("he lies still", 60000)(async () => (await V("bossState", "bram")).st === "dead");
  await has("the reward is shown", 30000)(async () => /Bram falls/i.test(await page.evaluate(() => document.body.innerText)));
  await pic("3-reward");
  await until(async () => { if ((await p.state()).mode === "play") return true; await p.clearModals(); return false; }, { timeout: 20000, every: 300 });
  await has("the maul is in the bag")(async () => count(await p.character(), "wpn_bram_maul") === 1);
  const look = async (when) => {
    const b = await V("bossState", "bram");
    await p.teleport("over", b.x - 4.6, b.z - 2.4); await page.waitForTimeout(5000); await toward(b.x, b.z, 0.3);
    await V("renderMin", 1); await page.waitForTimeout(800); assert.ok(await drawn("bram-bonds"), "in flower, " + when); await pic(`4-flowers-${when}`);
    const out = toShrine(WAKE_S - 9.5); await p.teleport("over", out.x, out.z); await toward(DOOR.x, DOOR.z, -0.06); await V("renderMin", 1); await page.waitForTimeout(1200);
    assert.ok(await drawn("bram-toll-bell"), "his bell over the road, " + when); await pic(`5-bell-${when}`);
  };
  await look("won");
  await page.reload(); await p.enter(); await listen(); await V("god", true);
  await look("reloaded");
  assert.equal(count(await p.character(), "wpn_bram_maul"), 1, "and the maul with it");
  await p.teleport("over", DOOR.x, DOOR.z); await has("told of the bell on a later visit", 45000)(told(/Bram's bell/));
  assert.deepEqual(clean(p), []);
});
