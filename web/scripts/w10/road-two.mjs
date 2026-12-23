// Two real players on the road from Cookie to Bram together, one at a desk and one on a phone, in one world on the local realm.
//   npm run mp:build && node scripts/w10/road-two.mjs --out <dir> [--tier low|high] [--part road|arches|sap] [--realm-port 8791] [--web-port 4191]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg } from "../lib/harness.mjs";
import { launch, newPlayer, sleep, startStack, until } from "../mp/driver.mjs";
import { PATH_MAIN } from "../../src/game/world/layout.ts";
import { TOYS } from "../../src/game/world/toy-road-line.ts";
import { GATE, GATE_S, along } from "../../src/game/world/warband-line.ts";
import { DOOR, GROVE, WAKE_S, toShrine } from "../../src/game/world/warden-line.ts";

const PULSE = { gap: 22, speed: 9 }; // warden-door.ts, which only a bundler can load

const out = arg("out", "/tmp/w10"), tier = arg("tier", "low"), part = arg("part", "road");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: Number(arg("realm-port", "8791")), webPort: Number(arg("web-port", "4191")) });
const browser = await launch();
/** The driver's browser, with this player's screen and tier, and a note of the pulse as the graphics card is given it. */
const seat = (screen) => ({
  stack, players: [], renderEvery: 8, size: screen.size,
  browser: { newContext: async (o) => {
    const ctx = await browser.newContext({ ...o, ...screen.ctx });
    await ctx.addInitScript((t) => {
      try { localStorage.setItem("veyrmarch.quality", t); } catch {}
      const gl = WebGL2RenderingContext.prototype, where = gl.getUniformLocation, set = gl.uniform1f, run = new WeakSet(), rest = new WeakSet();
      gl.getUniformLocation = function (p, n) { const l = where.call(this, p, n); if (l && n === "uRun") run.add(l); if (l && n === "uRest") rest.add(l); return l; };
      gl.uniform1f = function (l, v) { if (l && run.has(l)) window.__pulse = { v, t: Date.now() }; if (l && rest.has(l)) window.__rest = v; return set.call(this, l, v); };
    }, tier);
    return ctx;
  } },
});
const desk = seat({ size: [1280, 720], ctx: {} }), phone = seat({ size: [390, 844], ctx: { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } });
const both = (f) => Promise.all([A, B].map(f));
const road = (z, side = 0) => { const p = PATH_MAIN.reduce((a, b) => (Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a)); return { x: p[0] + side, z: p[1] }; };
const face = (p, to, pitch = 0.1) => p.state().then((s) => p.V("face", Math.atan2(to.x - s.x, to.z - s.z), pitch));
let A, B;
/** Each sees the other, drawn, and within a metre and a half of where the other says they are. */
const together = async (where) => {
  const r = await until(async () => {
    const [a, b] = await both((p) => p.state()), [oa, ob] = await both((p) => p.online());
    const off = [[oa, "Bel", b], [ob, "Ada", a]].map(([o, name, at]) => { const q = o.peers.find((x) => x.name === name && x.visible && x.live); return q ? Math.hypot(q.x - at.x, q.z - at.z) : 99; });
    return Math.max(...off) < 1.5 && off;
  }, { timeout: 15000 });
  assert.ok(r.ok, "they see each other " + where);
  return r.value.map((d) => d.toFixed(2)).join(" / ");
};
const shot = async (p, who, name) => {
  await p.page.evaluate(() => window.__veyr.renderMin(1));
  await p.frames(3, 90000);
  await p.page.screenshot({ path: join(out, `two-${who}-${tier}-${name}.png`), timeout: 120000 });
  await p.page.evaluate(() => window.__veyr.renderMin(8));
};

try {
  A = await newPlayer(desk, "Ada");
  B = await newPlayer(phone, "Bel", { code: A.code });
  await both((p) => p.V("god", true));
  await both((p) => p.V("setHour", 16.5));

  if (part === "sap") {
    // they beat Bram together, each with their own blade: the sap goes out for both, and is out for a friend who comes later
    const rest = (p) => p.page.evaluate(() => window.__rest ?? 0), bram = (p) => p.V("bossState", "bram");
    for (const p of [A, B]) await stack.dev("give", { char: p.char, def: "wpn_grave_blade", n: 1, equip: true });
    await both((p, i) => { const s = toShrine(WAKE_S - 6, i ? 1 : -1); return p.teleport("over", s.x, s.z); });
    await both((p) => p.frames(3)); assert.deepEqual(await both(rest), [0, 0], "awake for both on the way in");
    await both((p, i) => p.teleport("over", GROVE.x + (i ? 3 : -3), GROVE.z - 2));
    assert.ok((await until(async () => (await both(bram)).every((b) => b.st !== "dormant" && b.st !== "intro"), { timeout: 40000 })).ok, "he wakes for both");
    const fought = await until(async () => {
      assert.deepEqual(await both(rest), [0, 0], "the sap runs all through the fight");
      await both((p) => p.V("strike", "bram", 50));
      return (await both(bram)).some((b) => b.st === "dying" || b.st === "dead");
    }, { timeout: 90000, every: 280 });
    assert.ok(fought.ok, "beaten: " + JSON.stringify(await both(bram)));
    assert.ok([A, B].every((p) => p.bossHits.some((h) => h.dealt > 0)), "by blows from both of them");
    const saw = [[], []], t0 = Date.now(), done = [0, 0];
    const out2 = await until(async () => {
      await both((p) => p.clearModals());
      (await both(rest)).forEach((v, i) => { saw[i].push(v); if (v === 1) done[i] ||= Date.now() - t0; });
      return done.every(Boolean);
    }, { timeout: 60000, every: 200 });
    assert.ok(out2.ok, "it goes out for both: " + JSON.stringify(saw.map((l) => l.at(-1))));
    for (const l of saw) assert.ok(l.every((v, i) => v >= (l[i - 1] ?? 0)), "and never comes back: " + l);
    console.log("beaten by both; out for them", done.map((t) => (t / 1000).toFixed(1) + " s").join(" / "), "after he fell, seen part way", saw.map((l) => l.filter((v) => v > 0 && v < 1).length).join(" / "), "times");
    await until(async () => { await both((p) => p.clearModals()); return (await both((p) => p.state())).every((s) => s.mode === "play"); });
    await sleep(6000); // his titles go by
    for (const [name, a, b, look] of [["sap-door", toShrine(WAKE_S - 9), toShrine(WAKE_S - 6, 1.2), GROVE], ["sap-road", road(149, -0.5), road(145, 0.6), road(136, 3)]]) {
      for (const [p, q, who] of [[A, B, "desktop"], [B, A, "mobile"]]) {
        await p.teleport("over", a.x, a.z); await q.teleport("over", b.x, b.z);
        await both((o) => o.clearModals()); await face(p, look); await together("at the " + name); await face(p, look);
        await shot(p, who, name);
      }
    }
    const C = await newPlayer(seat({ size: [320, 180], ctx: {} }), "Cal", { code: A.code });
    await C.teleport("over", road(149).x, road(149).z); await C.frames(4, 90000);
    assert.ok((await until(async () => (await rest(C)) === 1, { timeout: 15000 })).ok, "out for a friend who joins afterwards");
    assert.deepEqual(C.errors, []);
    console.log("out for a friend who joined afterwards");
  } else if (part === "arches") {
    // through the root door and through the Warband's gate, abreast; neither has a homestead near it in a shared realm
    for (const [name, at, way, len] of [["gate", GATE, along, GATE_S], ["door", DOOR, toShrine, WAKE_S - 3]]) {
      await both((p, i) => { const s = way(len - 5, i ? 1 : -1); return p.teleport("over", s.x, s.z); });
      const back = way(len - 9), near = way(len - 6, 1.2);
      for (const [p, q, who] of [[A, B, "desktop"], [B, A, "mobile"]]) {
        await p.teleport("over", back.x, back.z); await q.teleport("over", near.x, near.z);
        await face(p, at); await together("before the " + name); await face(p, at);
        await shot(p, who, name + "-arch");
      }
      await both((p, i) => { const s = way(len - 4, i ? 1 : -1); return p.teleport("over", s.x, s.z); });
      const went = await both((p, i) => { const s = way(len + 1.6, i ? 1 : -1); return p.walkTo(s.x, s.z, { near: 0.8, timeout: 30000 }); });
      assert.ok(went.every((w) => w.ok), `both through the ${name}: ${JSON.stringify(went)}`);
      console.log("abreast through the", name + ", each sees the other within", await together("past the " + name), "m");
    }
  } else {
  await both((p, i) => p.teleport("over", road(158).x + (i ? 1 : -1), 158));
  console.log("at Cookie's step, each sees the other within", await together("at the step"), "m");

  // down the road side by side, each on their own keys
  for (const [i, to] of [road(148), road(138), road(128), road(118), road(109), toShrine(4), toShrine(12), toShrine(20)].entries()) {
    const went = await both((p, n) => p.walkTo(to.x + (n ? 0.9 : -0.9), to.z, { near: 1.6, timeout: 45000 }));
    assert.ok(went.every((w) => w.ok), `stopped on the way to leg ${i}: ${JSON.stringify(went)}`);
    console.log("leg", i, "apart from where they are:", await together("on leg " + i), "m");
  }

  // the same pulse at the same moment on both screens
  await both((p, i) => p.teleport("over", road(148).x + (i ? 1 : -1), 148));
  await both((p) => face(p, road(136, 4)));
  await sleep(1500);
  const pulses = await both((p) => p.page.evaluate(() => window.__pulse));
  const at = (ms) => ((ms / 1000) * PULSE.speed) % PULSE.gap;
  const off = pulses.map((q) => { assert.ok(q, "the road is drawn"); const d = Math.abs(q.v - at(q.t)); return Math.min(d, PULSE.gap - d); });
  assert.ok(off.every((d) => d < 1), "both pulses keep the one clock: " + off);
  console.log("pulse, metres off the shared clock:", off.map((d) => d.toFixed(2)).join(" / "));

  // the same toy stops both of them
  const toy = TOYS[1];
  await both((p) => p.teleport("over", toy.x - 3, toy.z));
  for (const p of [A, B]) {
    const w = await p.walkTo(toy.x, toy.z, { near: 0.5, timeout: 5000 });
    assert.ok(!w.ok && Math.hypot(w.x - toy.x, w.z - toy.z) > toy.r, `${p.name} walks into the wagon, not through it`);
  }
  console.log("the wagon is solid to both");

  // pictures: each with the other in view
  for (const [name, a, b, look] of [["wagon", road(149, -0.5), road(145, 0.6), road(136, 3)], ["fork", road(118, 0), road(114.5, 0.8), { x: 14, z: 112 }], ["door", toShrine(8), toShrine(12, 1), toShrine(24)]]) {
    await A.teleport("over", a.x, a.z); await B.teleport("over", b.x, b.z);
    await face(A, look); await face(B, look); await together("at the " + name); await face(A, look);
    await shot(A, "desktop", name);
    await B.teleport("over", a.x, a.z); await A.teleport("over", b.x, b.z);
    await face(B, look); await together("at the " + name); await face(B, look);
    await shot(B, "mobile", name);
  }

  // Bram: asleep for both on the road, awake for both once one of them is in
  const bram = () => both(async (p) => (await p.encounter("bram")).local);
  assert.ok((await bram()).every((b) => b.st === "dormant"), "he sleeps while they walk");
  const inside = toShrine(WAKE_S + 4), outside = toShrine(WAKE_S - 6);
  await B.teleport("over", outside.x, outside.z); await A.teleport("over", inside.x, inside.z);
  const woke = await until(async () => (await bram()).every((b) => b.st !== "dormant"), { timeout: 30000 });
  assert.ok(woke.ok, "he wakes for both");
  console.log("Bram slept through the walk and woke for both");
  }
  for (const p of [A, B]) { assert.deepEqual(p.errors, [], p.name); assert.deepEqual(p.rpcFails, [], p.name); }
  console.log("ok:", tier, "no page errors, no refused calls");
} finally {
  await browser.close();
  stack.stop();
}
