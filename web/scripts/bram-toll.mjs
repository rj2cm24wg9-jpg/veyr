// Bram's bell slam in his own glade on Low: the ring follows, then lies still; stand in it and it strikes, walk out past the gap from its
// middle at the second stroke and it does not. Shoots each part, with the draws as it does.
// --charge, --maul: his charge and his blows the same way. --punish: run back and strike him while he is winded.
// --onward: beat him, see the way on light up, and walk it from his side to the miners' sign. --counts: only the draws, from set places all round the glade.
//   npx vite preview --host 127.0.0.1 --port 5191 --strictPort &   node scripts/bram-toll.mjs --url http://127.0.0.1:5191/ --out <dir> [--profile mobile | landscape]
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { PATH_EAST, PATH_MAIN } from "../src/game/world/layout.ts";
import { DOOR, TRAIL, WAKE_S, toShrine } from "../src/game/world/warden-line.ts";

const out = arg("out", "/tmp/bram-toll"), name = arg("profile", "desktop"), wide = name === "landscape", mobile = name === "mobile" || wide;
mkdirSync(out, { recursive: true });
if (process.argv.includes("--road")) {
  const { clean, log, run, until } = await import("./warden-trail/rig.mjs");
  await run(out, async ({ stack, p, shot, has }) => {
    const { page } = p, V = (...a) => p.V(...a), pic = async (s) => { await shot(`${name}-${s}`, 13, 2); }, dist = (a, x, z) => Math.hypot(a.x - x, a.z - z);
    const toward = async (x, z, pitch = 0.22) => { const q = await p.state(); await V("face", Math.atan2(x - q.x, z - q.z), pitch, Math.atan2(x - q.x, z - q.z)); };
    const kept = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("veyrmarch.bramRoad.")).map((k) => localStorage.getItem(k)).join());
    const lights = async () => (await V("heavy", 5000)).some((m) => m.name === "bram-road-light");
    await page.setViewportSize(wide ? { width: 844, height: 390 } : mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 });
    await page.evaluate((t) => { localStorage.setItem("veyrmarch.quality", t); addEventListener("beforeunload", () => 0); }, arg("tier", "low"));
    const world = (await p.net()).world;
    for (const flag of ["cookie", "gate", "bram"]) await stack.dev("flag", { world, flag });
    await page.reload(); await p.enter(); await V("god", true);
    await V("renderMin", 30);
    const main = PATH_MAIN.filter(([, z]) => z >= 3 && z <= 106).reverse(), east = PATH_EAST.filter(([x]) => x < 98), road = [...main, ...east, [98, 0]];
    const near = (x, z) => road.reduce((b, q, i) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(road[b][0] - x, road[b][1] - z) ? i : b), 0);
    /** On foot along the road from one place on it to another; stuck is a failure. */
    const walk = async (from, to) => {
      await page.keyboard.down("KeyW");
      for (let i = from; i <= to; i += i + 2 > to && i < to ? 1 : 2) {
        const [x, z] = road[i];
        assert.ok(await until(async () => { const q = await p.state(); if (dist(q, x, z) < 2.2) return true; await toward(x, z); return false; }, { timeout: 25000, every: 60 }), `stuck on the way to ${x}, ${z}: ${JSON.stringify(await p.state()).slice(0, 60)}`);
      }
      await page.keyboard.up("KeyW");
    };
    const look = async (s, i, ahead = 5) => { const [x, z] = road[Math.min(road.length - 1, i + ahead)]; await toward(x, z); await pic(s); };
    // a new character is not shown a way they have not earned
    await p.teleport("over", ...road[near(0, 60)]); await page.waitForTimeout(800); await V("renderMin", 1); await page.waitForTimeout(800);
    assert.ok(!(await lights()), "nothing before the glade");
    await p.teleport("over", TRAIL.x - 1.6, TRAIL.z - 1.6);
    await has("the glade is remembered")(async () => (await kept()) === "led");
    await page.waitForTimeout(1500); await p.teleport("over", 17, 108.6); await page.waitForTimeout(800); await toward(5, 101, 0.12); await pic("r0-from-the-sign");
    assert.ok(await lights(), "lit from the sign on");
    await p.teleport("over", ...road[0]);
    const a = near(-5.5, 76), b = near(1, 56), c = near(4.5, 2.5), d = near(34, 0), e = near(74, 0);
    await walk(0, a); await look("r1-forest", a); await walk(a, b); log("walked to the creek");
    await page.reload(); await p.enter(); await V("god", true); await V("renderMin", 30);
    await p.teleport("over", ...road[b]); await page.waitForTimeout(2500); await look("r2-reloaded", b); assert.ok(await lights(), "lit again after a reload");
    await walk(b, c - 4); await look("r3-hearthfen", c - 4); await walk(c - 4, d); await look("r4-east", d);
    await walk(d, e); await look("r5-the-bridge", e, 8); await walk(e, road.length - 1);
    await has("told at the gate")(() => page.evaluate(() => /signs end at the Green Gate/i.test(document.body.innerText)));
    await toward(112, 0); await pic("r6-the-gate");
    assert.equal(await kept(), "there");
    await page.reload(); await p.enter(); await p.teleport("over", ...road[d]); await V("renderMin", 1); await page.waitForTimeout(2500);
    assert.ok(!(await lights()), "done once the gate is reached");
    assert.deepEqual(clean(p), []);
  });
}
const h = await open({
  url: arg("url", "http://127.0.0.1:5191/"), width: wide ? 844 : mobile ? 390 : 1280, height: wide ? 390 : mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, serviceWorkers: "block",
  query: `?bench=1&tier=${arg("tier", "low")}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h, boss = () => V("bossState", "bram"), me = () => V("state");
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(1e6); clearInterval(t); } }, 30); });
const shot = async (s) => {
  await V("renderMin", 1); await V("step", 1); await V("renderMin", 1e6);
  await page.screenshot({ path: join(out, `${name}-${s}.png`), timeout: 120000 });
  const i = await V("perf");
  console.log(name, s, JSON.stringify({ calls: i.calls, tris: i.tris }));
};
const look = async (away, pitch = 0.42) => { const b = await boss(), p = await me(); await V("face", Math.atan2(b.x - p.x, b.z - p.z) + (away ? Math.PI : 0), pitch); };
/** six metres off on the line that keeps furthest from the altar and both rings of stones: they stop his charge */
const stones = [{ x: 40, z: 114, r: 1.2 }, ...[[6, 4.5, 0.5], [8, 9.5, 0]].flatMap(([n, r, turn]) => Array.from({ length: n }, (_, i) => ({ x: 40 + Math.cos((i / n) * 2 * Math.PI - turn) * r, z: 114 + Math.sin((i / n) * 2 * Math.PI - turn) * r, r: 0.55 })))];
const roomOn = (b, yaw) => {
  let room = 9;
  for (let t = 0.5; t <= 7; t += 0.5) for (const q of stones) room = Math.min(room, Math.hypot(b.x + Math.sin(yaw) * t - q.x, b.z + Math.cos(yaw) * t - q.z) - q.r);
  return room;
};
const clearOf = (b) => Array.from({ length: 32 }, (_, i) => {
  const yaw = (i * Math.PI) / 16, x = b.x + Math.sin(yaw) * 6, z = b.z + Math.cos(yaw) * 6;
  const eye = Math.hypot(b.x + Math.sin(yaw) * 10 - 40, b.z + Math.cos(yaw) * 10 - 114); // the camera stands behind you: not in the bushes
  return { x, z, room: Math.min(0.9, roomOn(b, yaw)) * 100 - Math.max(0, eye - 8) };
}).sort((p, q) => q.room - p.room)[0];
/** of these headings, the one with the longest clear walk (to six metres) by the game's own collision, the whole width of you; toward the open glade when several serve */
const openWay = async (from, ways) => {
  const free = await page.evaluate(([x, z, ways]) => ways.map((a) => {
    for (let t = 0.5; t <= 6; t += 0.25) for (const o of [-0.35, 0, 0.35]) if (window.__veyr.solid(x + Math.sin(a) * t + Math.cos(a) * o, z + Math.cos(a) * t - Math.sin(a) * o)) return t;
    return 6;
  }), [from.x, from.z, ways]);
  const off = (a) => Math.hypot(from.x + Math.sin(a) * 5 - 40, from.z + Math.cos(a) * 5 - 114);
  const best = ways.map((a, i) => ({ a, free: free[i] })).sort((p, q) => q.free - p.free || off(p.a) - off(q.a))[0];
  console.log(name, "way out clear for", best.free, "m");
  return best.a;
};
/** plays on until he winds up for the slam, kept at the range he leaps from */
const slam = async (tell = "leaptell") => {
  for (let i = 0, was = ""; i < 800; i++) {
    const b = await boss(), p = await me();
    if (b.st === tell && (tell !== "chargetell" || (was !== tell && roomOn(b, Math.atan2(p.x - b.x, p.z - b.z)) > 0.75))) return;
    was = b.st;
    if (b.st === "stalk") {
      // for the charge a place is kept while it serves, so that he has turned to you before he winds up
      const far = Math.hypot(p.x - b.x, p.z - b.z), kept = tell === "chargetell" && far > 5.2 && far < 7.5 && roomOn(b, Math.atan2(p.x - b.x, p.z - b.z)) > 0.9;
      const to = kept ? p : tell === "chargetell" ? clearOf(b) : { x: b.x + (b.x > 40 ? -6 : 6), z: 117 };
      if (!kept) await V("teleport", to.x, to.z, "over");
      await look();
    }
    await V("step", 3);
  }
  throw new Error("he never leapt: " + JSON.stringify([await boss(), (await me()).hp]));
};
const until = async (st, max = 120) => { for (let i = 0; i < max; i++) { if ((await boss()).st === st) return; await V("step", 1); } throw new Error(`no ${st}`); };

try {
  await h.enter("Bell Check");
  await V("setHour", 13); await V("setWeather", "clear");
  await V("teleport", 40, 111, "over"); await V("step", 10);
  assert.ok(await V("rematch", "bram"));
  await V("step", 240); // his body and his bell load as he wakes
  await page.waitForTimeout(1500);
  await V("god", true);
  await until("stalk", 700); // the slower slam he opens with is over (scripts/w10/bram-loop.mjs has that one)
  const b = await boss();
  if (!process.argv.includes("--charge") && !process.argv.includes("--maul") && !process.argv.includes("--punish")) await V("strike", "bram", Math.ceil(b.hp * 0.51)); // the charge is his from the first, before his wolves come
  if (process.argv.includes("--counts")) {
    // the same places and headings each time, across the glade from its rim and its middle: the heaviest first, and what is in it
    const seen = [];
    for (const [x, z] of [[46, 117], [34, 117], [40, 107], [40, 121]]) for (let k = 0; k < 8; k++) {
      const yaw = (k * Math.PI) / 4;
      await V("teleport", x, z, "over"); await V("face", yaw, 0.42); await V("step", 4);
      await V("teleport", x, z, "over"); await V("face", yaw, 0.42); await V("renderMin", 1); await V("step", 1); await V("renderMin", 1e6);
      seen.push({ x, z, k, ...(await V("attribution", 45)) });
    }
    seen.sort((a, b) => b.tris - a.tris);
    for (const s of seen.slice(0, 10)) console.log(name, s.x, s.z, s.k, `${s.calls}/${s.tris}`);
    writeFileSync(join(out, `${name}-counts.json`), JSON.stringify(seen));
    process.exit(0);
  }
  if (process.argv.includes("--onward")) {
    const words = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, " ")), told = [];
    const hear = async () => { const t = await words(); for (const w of [/The roots let go[^.]*\. [^.]*\./i, /A miners' lamp\. [^.]*\./i]) { const m = t.match(w); if (m && !told.includes(m[0])) told.push(m[0]); } };
    for (let i = 0; i < 80 && !["dying", "dead"].includes((await boss()).st); i++) { await V("strike", "bram", 200); await V("step", 6); }
    await until("dead", 400);
    const b1 = await boss(), beside = { x: b1.x - 2.2, z: b1.z - 1 }, toward = async (at, pitch = 0.3) => { const p = await me(); await V("face", Math.atan2(at.x - p.x, at.z - p.z), pitch); };
    await V("teleport", beside.x, beside.z, "over"); await toward(DOOR);
    for (let i = 0; i < 14; i++) { await V("step", 20); await hear(); if (i === 5) { await toward(DOOR); await shot("w1-running-out"); } }
    await toward(DOOR); await shot("w2-lit");
    await toward(b1); await shot("w3-by-him");
    // on foot, along the paint: nothing in the way of it
    const stops = [...Array.from({ length: 12 }, (_, i) => toShrine(WAKE_S + 6 - i * 1)), TRAIL].map((p) => ({ x: p.x, z: p.z }));
    await page.keyboard.down("KeyW");
    let frames = 0;
    for (const [i, q] of stops.entries()) {
      for (let n = 0; ; n++) {
        const p = await me();
        if (Math.hypot(p.x - q.x, p.z - q.z) < (i === stops.length - 1 ? 1.4 : 0.9)) break;
        assert.ok(n < 80, `stuck on the way to ${JSON.stringify(q)} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        await toward(q); await V("step", 4); frames += 4;
      }
      if (i === 8) { await page.keyboard.up("KeyW"); await toward(TRAIL); await shot("w4-from-the-door"); await page.keyboard.down("KeyW"); }
      await hear();
    }
    await page.keyboard.up("KeyW"); await V("step", 10); await hear(); await shot("w5-at-the-sign");
    console.log(name, "onward:", JSON.stringify({ walked: +(frames / 60).toFixed(1), told }));
    assert.equal(told.length, 2, "told that the lift is free, and where the mine is");
    assert.deepEqual(h.errors, []);
    process.exit(0);
  }
  if (process.argv.includes("--maul")) {
    // close by, on open ground: what he paints before a blow is what it reaches, his step included
    const near = async () => {
      for (let i = 0, was = ""; i < 600; i++) {
        const b = await boss();
        if (b.st === "tell" && was === "stalk") return;
        was = b.st;
        if (b.st === "stalk") {
          const to = Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8).map((a) => ({ x: b.x + Math.sin(a) * 2.6, z: b.z + Math.cos(a) * 2.6, room: roomOn(b, a) })).sort((p, q) => q.room - p.room)[0];
          await V("teleport", to.x, to.z, "over"); await look(false, 0.5);
        }
        await V("step", 2);
      }
      throw new Error("no blow");
    };
    await near(); await V("step", 12); await look(false, 0.5); await shot("m1-turning"); await V("step", 24); await look(false, 0.5); await shot("m2-fixed");
    for (const go of [false, true]) {
      await V("god", true); for (let i = 0; i < 200 && (await boss()).st !== "stalk"; i++) await V("step", 1);
      await near(); await V("heal"); await V("god", false); await look(false, 0.42);
      if (go) await page.keyboard.down("KeyS");
      const hp = (await me()).hp; let took = 0; // the most lost at one stroke: his is 18, a wolf's 11
      for (let i = 0; i < 90 && ["tell", "swing"].includes((await boss()).st); i++) { const was = (await me()).hp; await V("step", 1); took = Math.max(took, was - (await me()).hp); if ((await boss()).st === "swing" && i > 60) break; }
      const p = await me(), b = await boss(); if (go) await page.keyboard.up("KeyS"); await V("god", true);
      console.log(name, "maul:", go ? "steps back" : "stays", JSON.stringify({ took: Math.round(took), lost: Math.round(hp - p.hp), away: +Math.hypot(p.x - b.x, p.z - b.z).toFixed(2) }));
      if (go) assert.ok(took < 14, "past the paint: not his"); else assert.ok(took > 14, "in the paint: struck");
    }
    assert.deepEqual(h.errors, []);
    process.exit(0);
  }
  if (process.argv.includes("--punish")) {
    // roll out of his charge, then a fifth of a second to see it, run back and strike him while he is winded: on a phone all with two thumbs
    const cdp = mobile && await page.context().newCDPSession(page), on = new Map(), vp = page.viewportSize(), base = { x: Math.round(vp.width * 0.2), y: Math.round(vp.height * 0.75) };
    const send = (type) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [...on].map(([id, q]) => ({ id, ...q })) });
    const middle = async (label) => { const b = await page.locator(`[aria-label="${label}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const at = mobile && { roll: await middle("Dodge"), hit: await middle("Attack") }, held = new Set();
    /** go this way over the ground, at a run; `null` lets go */
    const go = async (yaw) => {
      const cam = (await V("lock")).camYaw, a = yaw === null ? 0 : yaw - cam, x = -Math.sin(a), y = Math.cos(a); // right and forward, as the camera has them
      if (mobile) {
        if (yaw === null) { if (on.delete(1)) await send("touchEnd"); return; }
        if (!on.has(1)) { on.set(1, base); await send("touchStart"); }
        on.set(1, { x: base.x + x * 60, y: base.y - y * 60 }); await send("touchMove");
        return;
      }
      const want = new Set(yaw === null ? [] : ["ShiftLeft", ...(y > 0.38 ? ["KeyW"] : y < -0.38 ? ["KeyS"] : []), ...(x > 0.38 ? ["KeyD"] : x < -0.38 ? ["KeyA"] : [])]);
      for (const k of held) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
      for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
    };
    const press = async (what) => {
      if (!mobile) return page.keyboard.press(what === "roll" ? "KeyK" : "KeyJ");
      on.set(2, at[what]); await send("touchStart"); on.delete(2); await send(on.size ? "touchMove" : "touchEnd"); // a finger left out of a move is lifted
    };
    let clean = 0, won = 0;
    for (let n = 0; n < 9 && clean < 4; n++) {
      await V("god", true); await V("step", 30); await slam("chargetell"); await V("heal"); await until("charge"); await look(); await V("god", false);
      const b0 = await boss(), side = await openWay(await me(), [1, -1].map((k) => b0.yaw + (k * Math.PI) / 2));
      let rolled = false, wait = 12, down = 0, from = 0, bitten = false, struck = 0, ended = "";
      for (let i = 0; i < 200; i++) {
        const p = await me(), b = await boss(), d = Math.hypot(b.x - p.x, b.z - p.z);
        if (b.st === "charge") { if (!rolled && d < 4) { await go(side); await press("roll"); rolled = true; } }
        else if (b.st === "recover") {
          if (!down++) { from = d; await go(null); }
          if (wait-- <= 0) { if (d > 1.7) await go(Math.atan2(b.x - p.x, b.z - p.z)); else await go(null); if (d < 2.3 && p.action === "none") await press("hit"); }
        } else { ended = b.st; break; }
        await V("step", 1);
        const p1 = await me(), b1 = await boss();
        if (p1.hp < p.hp - 0.5) bitten = true;
        if (!struck && b.st === "recover" && b1.hp < b.hp && p1.action.startsWith("light")) { struck = down; if (!won) await shot("u1-struck"); }
      }
      await go(null); await V("god", true);
      const ran = Math.hypot((await boss()).x - b0.x, (await boss()).z - b0.z);
      console.log(name, "punish:", JSON.stringify({ ran: +ran.toFixed(1), from: +from.toFixed(1), winded: +(down / 60).toFixed(2), struck: struck ? +(struck / 60).toFixed(2) : null, bitten, then: ended }));
      if (bitten) continue; // his wolves had a hand in it
      clean++; if (struck) won++;
    }
    console.log(name, `punish: ${won} of ${clean} clean tries`);
    assert.ok(clean >= 3 && won === clean, "a punish hit in every clean try");
    assert.deepEqual(h.errors, []);
    process.exit(0);
  }
  if (process.argv.includes("--charge")) {
    await slam("chargetell"); await look(false, 0.5); await V("step", 14); await shot("c1-turning");
    await V("step", 30); await look(false, 0.5); await shot("c2-fixed");
    await until("charge"); await V("step", 6); await shot("c3-running");
    await until("recover"); await V("step", 8); await look(false, 0.42); await V("step", 6); await shot("c4-spent");
    for (const go of [false, true]) for (let tries = 1; ; tries++) {
      await V("god", true);
      for (let i = 0; i < 120 && ["chargetell", "charge"].includes((await boss()).st); i++) await V("step", 1); // the last one is over
      await slam("chargetell"); await V("heal"); await V("god", false);
      await V("step", 40); // a breath after the lane has stopped turning
      const p0 = await me(), b0 = await boss(); let took = 0, bitten = p0.action === "hurt";
      assert.equal(b0.st, "chargetell", "still winding up");
      const asideOf = (q) => +((q.x - b0.x) * Math.cos(b0.yaw) - (q.z - b0.z) * Math.sin(b0.yaw)).toFixed(2); // metres off the middle of his lane
      const way = [], side = go && await openWay(p0, [1, -1].map((k) => b0.yaw + (k * Math.PI) / 2));
      const key = Math.cos(side - b0.yaw - Math.PI / 2) > 0 ? "KeyD" : "KeyA"; // facing him and stepping aside: the camera keeps to him, so "forward" would bend along the lane
      if (go) { await look(); await page.keyboard.down(key); }
      for (let i = 0; i < 90 && ["chargetell", "charge"].includes((await boss()).st); i++) { const at = await me(), was = at.hp; if (i % 6 === 0) way.push(asideOf(at)); await V("step", 1); if ((await boss()).st !== "chargetell") took = Math.max(took, was - (await me()).hp); else bitten ||= (await me()).hp < was - 0.5; }
      if (go) await page.keyboard.up(key);
      await V("god", true);
      const p1 = await me();
      console.log(name, "charge:", go ? "walks aside" : "stays", JSON.stringify({ took: Math.round(took), moved: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2), bitten, ran: +Math.hypot((await boss()).x - b0.x, (await boss()).z - b0.z).toFixed(1), way }));
      const b1 = await boss();
      if (!go && took < 20 && Math.hypot(b1.x - b0.x, b1.z - b0.z) < Math.hypot(p0.x - b0.x, p0.z - b0.z) - 1.7 && tries < 5) { console.log(name, "a stone stopped him short of you: again"); await V("step", 40); continue; }
      if (go && took >= 20 && bitten && tries < 5) { console.log(name, "bitten on the way: again"); await V("step", 40); continue; }
      if (go) assert.ok(took < 20, "beside the lane: not his"); else assert.ok(took > 20, "in the lane: struck");
      await V("step", 40);
      break;
    }
    // the roll, still in the lane, on the thumb's own button on a phone, as he comes within so many metres: with the stick held aside, and with none
    const pad = mobile && await page.locator('[aria-label="Dodge"]').boundingBox();
    if (mobile) assert.ok(pad && pad.width >= 44 && pad.height >= 44, "a thumb's width");
    const roll = () => mobile ? page.touchscreen.tap(pad.x + pad.width / 2, pad.y + pad.height / 2) : page.keyboard.press("KeyK");
    for (const stick of [true, false]) for (const near of [5.5, 4, 2.5]) for (let tries = 1; ; tries++) {
      await V("god", true); for (let i = 0; i < 120 && ["chargetell", "charge"].includes((await boss()).st); i++) await V("step", 1);
      await slam("chargetell"); await V("heal"); await until("charge"); await V("god", false); await look();
      const b0 = await boss(), key = Math.cos(await openWay(await me(), [1, -1].map((k) => b0.yaw + (k * Math.PI) / 2)) - b0.yaw - Math.PI / 2) > 0 ? "KeyD" : "KeyA";
      let took = 0, rolled = 0, bitten = false;
      for (let i = 0; i < 60 && (await boss()).st === "charge"; i++) {
        const p = await me(), b = await boss();
        if (!rolled && Math.hypot(p.x - b.x, p.z - b.z) <= near) { if (stick) await page.keyboard.down(key); await roll(); rolled = i + 1; }
        await V("step", 1);
        const lost = p.hp - (await me()).hp; if (lost >= 20) took = lost; else if (lost > 0.5) bitten = true;
      }
      if (stick) await page.keyboard.up(key); await V("god", true);
      console.log(name, "charge: rolls", stick ? "aside" : "with no stick", `at ${near} m`, JSON.stringify({ took: Math.round(took), rolled, bitten }));
      await V("step", 40);
      if ((took && bitten || !rolled) && tries < 5) continue; // bitten out of the roll, or he never came so near
      assert.ok(rolled, "he came near enough to roll");
      if (stick) assert.equal(took, 0, "rolled through it");
      break;
    }
    assert.deepEqual(h.errors, []);
    process.exit(0);
  }
  await slam();
  await look(); await V("step", 20); await shot("1-following");
  await V("step", 26); await look(); await shot("2-fixed");
  await until("leap"); await V("step", 10); await shot("3-in-the-air");
  await until("slam"); await shot("4-lands");
  if (process.argv.includes("--look")) process.exit(0);
  for (const go of [false, true]) for (let tries = 1; ; tries++) {
    await V("god", true); await slam(); await V("heal"); await V("god", false);
    await V("step", 38); // a breath after the second stroke
    const p0 = await me(), way = []; let hp = p0.hp, took = 0;
    // out by the way with no stone in it, on the real key, from the very middle; what the goblin or the roots do is not the slam's
    if (go) { const to = await openWay(p0, Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8)); await V("face", to, 0.42); await page.keyboard.down("KeyW"); }
    for (let i = 0; i < 90 && (await boss()).st !== "slam"; i++) {
      hp = (await me()).hp; await V("step", 1);
      const p = await me(); if (i % 10 === 0) way.push(+Math.hypot(p.x - p0.x, p.z - p0.z).toFixed(2));
    }
    if (go) await page.keyboard.up("KeyW");
    const p1 = await me(); await V("god", true); took = Math.round(hp - p1.hp);
    console.log(name, go ? "walks out" : "stays", JSON.stringify({ took, moved: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2), way }));
    // a wolf's bite staggers you for a third of a second: that walk says nothing of the ring, so walk again (and fail if none is clean)
    if (go && took && tries < 5 && (hp < p0.hp - 0.5 || p0.action === "hurt")) { console.log(name, "bitten on the way: again"); await V("step", 60); continue; }
    if (go) assert.equal(took, 0, "past the gap: unhurt"); else assert.ok(took > 20, "in the ring: struck");
    if (go) await shot("5-walked-out");
    await V("step", 60);
    break;
  }
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
