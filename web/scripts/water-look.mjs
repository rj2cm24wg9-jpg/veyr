// WATER-01: stills and draw counts of Hearthfen's creek and river, on the game's held clock so two builds show the same moment.
//   node scripts/water-look.mjs --url http://127.0.0.1:4173/ --out /tmp/water --tag before [--quality low] [--phone] [--views creek,river]
import { mkdirSync, writeFileSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/water"), tag = arg("tag", "now"), quality = arg("quality", "low"), only = arg("views", "");
const phone = process.argv.includes("--phone");
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width: phone ? 844 : +arg("w", 1280), height: phone ? 390 : +arg("h", 720), dpr: +arg("dpr", 1),
  quality, touch: phone, query: "?fixed=1&seed=1&hold=1", seed: 1,
});
const { page, V } = h;
const log = { quality, phone, stats: {}, errors: h.errors };
const step = async (n) => {
  await V("renderMin", 100000);
  if (n > 1) await V("step", n - 1);
  await V("renderMin", 1);
  await V("step", 1);
};
// [name, x, z, yaw (0 faces +z), pitch, hour, camera distance]
const VIEWS = [
  ["creek", 9, 40, 0.75, 0.3, 17.2, 4.5], ["bridge", 3, 36, 0.15, 0.42, 10, 5], ["river", 71, 16, 0.9, 0.3, 17.2, 5],
  ["span", 82, 0, 0.1, 0.35, 11, 5], ["wade", 24, 48.4, 1.4, 0.45, 12, 4.5], ["night", 9, 40, 0.75, 0.3, 22.5, 4.5],
  ["leap", 24, 45, 0.15, 0.42, 12, 2.5], ["ford", -18.5, 37.4, 0.55, 0.34, 17.2, 3.6], ["cross", -14.4, 37.2, 0, 0.5, 12, 3.6],
  ["reeds", 0, 0, 0, 0.3, 17.2, 4], ["flush", 0, 0, 0, 0.32, 10, 4.5], ["shoal", 0, 0, 0, 0.62, 12, 4], ["rise", 0, 0, 0, 0.62, 12, 4], ["dart", 0, 0, 0, 0.62, 12, 4], ["heron", 0, 0, 0, 0.2, 17.2, 4], ["stab", 0, 0, 0, 0.2, 10, 4], ["heronup", 0, 0, 0, 0.12, 10, 4], ["settled", 0, 0, 0, 0.04, 12, 4], ["scatter", 0, 0, 0, 0.04, 12, 4], ["resettled", 0, 0, 0, 0.04, 12, 4], ["skim", 0, 0, 0, 0.16, 17.2, 4], ["arrive", 0, 0, 0, 0.2, 17.2, 4], ["pool", 0, 0, 0, 0.62, 12, 4], ["night2", 24, 54, 3.14, 0.45, 22.5, 4], ["rain", 24, 48.4, 1.4, 0.45, 12, 4.5],
];
let feeding = true;
try {
  // the clock is held, so somebody has to turn it while the menus are clicked through: one step at a time, none queued
  const feed = (async () => { while (feeding) { await page.evaluate(() => { window.__veyr?.step?.(2); }).catch(() => {}); await page.waitForTimeout(80).catch(() => {}); } })();
  await h.enter("Look");
  console.error("in play", Math.round(performance.now() / 1000) + "s");
  await page.evaluate(() => { window.__hour = 12; setInterval(() => window.__veyr.setHour(window.__hour), 8); });
  await page.waitForTimeout(2000);
  feeding = false;
  await feed;
  await page.waitForTimeout(500);
  await V("setWeather", arg("weather", "zone"));
  await V("god", true);
  if (process.argv.includes("--first")) await V("setView", { first: true }).catch(() => page.keyboard.press("KeyV"));
  await page.addStyleTag({ content: ".vm-toast,.vm-region,.vm-place,.vm-hint,.vm-tutor,.vm-tip{opacity:0!important}" });
  for (const [name, x, z, yaw, pitch, hour, cam] of VIEWS) {
    if (only && !only.split(",").includes(name)) continue;
    await page.evaluate((v) => { window.__hour = v; }, hour);
    if (name === "rain") await V("setWeather", "rain");
    await V("teleport", x, z, "over");
    await V("face", yaw, pitch);
    await V("camDistance", cam);
    await step(+arg("frames", 60));
    await page.evaluate(() => { for (const e of document.querySelectorAll("div,span,b")) if (e.childElementCount === 0 && /^hint$/i.test(e.textContent.trim())) e.parentElement.style.opacity = "0"; });
    // the solo world may put a fresh character back at its bedroll once: go again
    for (let k = 0; k < 3; k++) {
      const s = await V("state");
      if (Math.hypot(s.x - x, s.z - z) < 2) break;
      await V("teleport", x, z, "over");
      await V("face", yaw, pitch);
      await step(60);
    }
    // stand on the bank by a trout's lie and wait for it to be out of the water (a build without them just takes the still)
    if (name === "leap") {
      const by = (await V("river").catch(() => null))?.at.find((f) => !f.fly);
      if (by) {
        await V("teleport", by.x - 2.6, by.z - 4.4, "over");
        for (let k = 0; k < 400; k++) {
          await V("renderMin", 100000);
          await V("step", 6);
          if ((await V("river")).at.some((f) => f.up && Math.hypot(f.x - by.x, f.z - by.z) < 3)) break;
        }
        await step(8);
      }
    }
    // from the bank to the nearest reed bed of --at (x,z), through it, and on toward its moorhen (an older build has neither)
    if (name === "reeds" || name === "flush") {
      const [ax, az] = arg("at", "30,44").split(",").map(Number);
      await V("teleport", ax, az, "over");
      await step(40);
      const by = await V("river").catch(() => null);
      const near = (l) => (l ?? []).slice().sort((p, q) => Math.hypot(p.x - ax, p.z - az) - Math.hypot(q.x - ax, q.z - az))[0];
      const bed = near(by?.beds) ?? { x: ax, z: az, side: az < 47 ? -1 : 1 };
      // a moorhen is walked up to from the bank it keeps to
      const hen = name === "flush" && near(by?.hens);
      if (hen) Object.assign(bed, { x: hen.x, z: hen.z, side: near(by.beds.slice().sort((p, q) => Math.hypot(p.x - hen.x, p.z - hen.z) - Math.hypot(q.x - hen.x, q.z - hen.z)).slice(0, 1)).side });
      const back = bed.side * (name === "reeds" ? 2.6 : 7);
      await V("teleport", bed.x + (name === "reeds" ? -0.8 : 0), bed.z + back, "over");
      await V("face", bed.side > 0 ? Math.PI : 0, pitch);
      await step(40);
      await page.screenshot({ path: `${out}/${tag}-${phone ? "phone-" : ""}${quality}-${name}-0.png` });
      log[name] = [bed];
      let up = 0;
      await page.keyboard.down("KeyW");
      for (let k = 0; k < (name === "reeds" ? 9 : 24); k++) {
        await V("renderMin", 100000);
        await V("step", 6);
        const r = await V("river").catch(() => null), s = await V("state");
        log[name].push({ x: +s.x.toFixed(2), z: +s.z.toFixed(2), pressed: r?.pressed, hens: r?.hens?.map((h) => [+h.x.toFixed(1), +h.y.toFixed(2), +h.z.toFixed(1), +h.wing.toFixed(1)]) });
        if (r?.hens?.some((h) => h.wing > 0.9) && ++up > 2) break;
      }
      await page.keyboard.up("KeyW");
      await step(1);
    }
    // from the bank, looking down on the shoal nearest --pool (x,z): at ease, with one just risen, and as a wader comes at it
    if (name === "shoal" || name === "rise" || name === "dart") {
      const [ax, az] = arg("pool", "36,47").split(",").map(Number);
      await V("teleport", ax, az + 9, "over");
      await step(40);
      const find = async () => ((await V("river").catch(() => null))?.shoals ?? []).slice().sort((p, q) => Math.hypot(p.x - ax, p.z - az) - Math.hypot(q.x - ax, q.z - az))[0];
      const by = (await find()) ?? { x: ax, z: az };
      await V("teleport", by.x, by.z + 5.2, "over");
      await V("face", Math.PI, pitch);
      await step(300); // and let it settle again
      log[name] = [by];
      if (name === "rise") {
        const top = (s) => Math.max(...s.fish.map((f) => f.y)) - s.fish.reduce((a, f) => a + f.y, 0) / s.fish.length;
        for (let k = 0, up = 0; k < 260; k++) {
          await V("renderMin", 100000);
          await V("step", 4);
          const s = await find();
          if (!s) break;
          if (top(s) > 0.2) up = 1; else if (up) break;
        }
        await step(6);
      }
      if (name === "dart") {
        await page.keyboard.down("KeyW");
        for (let k = 0; k < 24; k++) {
          await V("renderMin", 100000);
          await V("step", 3);
          const s = await find(), me = await V("state");
          log[name].push(s && { x: +s.x.toFixed(2), z: +s.z.toFixed(2), haste: +s.haste.toFixed(2), me: [+me.x.toFixed(1), +me.z.toFixed(1)] });
          if (s?.haste > 0.6) break;
        }
        await step(5);
        await page.keyboard.up("KeyW");
      }
    }
    // from the bank at --at, turned --yaw: the offer, then a stone on its way, and what the thrower is told
    if (name === "skim") {
      // (nobody is offered a stone with a wolf after them: the first quiet place of --at x,z;x,z)
      for (const at of arg("at", "36,44.5;44,44.4;50,44.6;30,44.4").split(";")) {
        const [ax, az] = at.split(",").map(Number);
        await V("teleport", ax, az, "over");
        await V("face", +arg("yaw", 1.3), pitch);
        let quiet = false;
        await V("renderMin", 100000);
        for (let k = 0; k < 8 && !quiet; k++) { await V("step", 40); quiet = (await V("prompt")) === "Skim a stone"; }
        if (quiet) break;
      }
      await step(1);
      log.skim = [{ prompt: await V("prompt").catch(() => null), me: await V("state") }];
      const shot = (k) => page.screenshot({ path: `${out}/${tag}-${phone ? "phone-" : ""}${quality}-skim-${k}.png` });
      await shot(0);
      await V("press", "interact");
      for (let k = 0, touch = 0; k < 90; k++) {
        await V("renderMin", 100000); // drawn only where a still is taken
        await V("step", 2);
        const f = (await V("river")).hurls?.[0];
        if (f && !log.skim[1]) log.skim.push(f);
        const n = f ? f.touches.filter((q) => q.t < f.t - 0.03).length : 0;
        if (n > touch && ++touch === 3) { await step(1); await shot(1); }
        if (f && f.t > f.touches.at(-1).t + 0.1) break;
      }
      await step(4);
    }
    // the heron nearest --pool, from as near as it allows; with its bill in the water; and put up (an older build shows the same bank)
    if (name === "heron" || name === "stab" || name === "heronup") {
      const [ax, az] = arg("pool", "36,47").split(",").map(Number);
      await V("teleport", ax, az + 16, "over");
      await step(40);
      const find = async () => ((await V("river").catch(() => null))?.herons ?? []).slice().sort((p, q) => Math.hypot(p.x - ax, p.z - az) - Math.hypot(q.x - ax, q.z - az))[0];
      const by = (await find()) ?? { x: ax, z: az, yaw: 0 };
      // from downstream a little, on its own bank or over the water, whichever the bird is not looking away from
      const off = name === "heronup" ? 9.4 : +arg("off", 8.2), s = +arg("side", 1);
      await V("teleport", by.x + 4 * s, by.z + Math.sqrt(off * off - 16) * +arg("bank", 1), "over");
      const me = await V("state");
      await V("face", Math.atan2(by.x - me.x, by.z - me.z) + 0.22, pitch);
      await step(30);
      log[name] = [by, [me.x, me.z]];
      if (name === "heronup") await page.keyboard.down("KeyW");
      if (name !== "heron") for (let k = 0; k < 420; k++) {
        await V("renderMin", 100000);
        await V("step", 3);
        const h = await find();
        if (!h || (name === "stab" ? h.stab > 0.95 : h.y - by.y > 1.6)) break;
      }
      await page.keyboard.up("KeyW");
      const h = await find(), at = await V("state");
      log[name].push(h);
      if (name === "heronup" && h) await V("face", Math.atan2(h.x - at.x, h.z - at.z), pitch);
      await step(name === "stab" ? 1 : 3);
    }
    // the dragonfly nearest --at that has a perch: settled on it, sent off by a wader, and settled again when they have gone
    // (an older build has none, and shows the same water)
    if (name === "settled" || name === "scatter" || name === "resettled") {
      const [ax, az] = arg("at", "30,44").split(",").map(Number);
      const all = async () => (await V("river").catch(() => null))?.darters ?? [];
      const until = async (f, most) => { for (let k = 0; k < most; k++) { await V("renderMin", 100000); await V("step", 4); const d = (await all()).find((q) => log.fly && q.hx === log.fly.hx && q.hz === log.fly.hz); if (d) log[name].push([+d.x.toFixed(2), +d.y.toFixed(2), +d.z.toFixed(2), +d.still.toFixed(2)]); if (d && f(d)) return d; } };
      log[name] = [];
      if (name === "settled" || !log.fly) {
        await V("teleport", ax, az, "over");
        await step(40);
        log.fly = (await all()).filter((d) => d.perches).sort((p, q) => Math.hypot(p.hx - ax, p.hz - az) - Math.hypot(q.hx - ax, q.hz - az))[0] ?? { hx: ax, hz: az + 3 };
        await V("teleport", log.fly.hx + 1, log.fly.hz + 7.5 * +arg("bank", 1), "over");
        const d = await until((q) => q.still > 0.95, 420);
        log.perch = d ?? { x: log.fly.hx, z: log.fly.hz };
      }
      const p = log.perch, k = +arg("bank", 1);
      const stand = async (off) => { await V("teleport", p.x + 0.6, p.z + off * k, "over"); await V("face", Math.atan2(-0.6, -off * k) + 0.1, pitch); };
      await stand(+arg("off", 3.6));
      await step(6);
      await until((q) => q.still > 0.95, 500);
      if (name === "scatter") {
        await stand(2.4);
        await step(30);
        const d = (await all()).find((q) => q.hx === log.fly.hx && q.hz === log.fly.hz), me = await V("state");
        if (d) await V("face", Math.atan2(d.x - me.x, d.z - me.z), pitch);
        await step(2);
      } else await step(2);
    }
    // hold W over the creek by the hunters' ford and write down how it went; the still is taken in midstream
    // the pool by the ford by real input: met from the bank, walked in on, and stood still beside
    if (name === "pool") {
      const a = { x: -14.28, z: 37.86 }, b = { x: -15.51, z: 44.71 }, yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const shot = async (k) => { await step(1); await page.screenshot({ path: `${out}/${tag}-${phone ? "phone-" : ""}${quality}-pool-${k}.png` }); };
      const read = async (k) => { const r = await V("river"), f = r.shoals.find((q) => q.ford), s = await V("state"); (log.pool ??= []).push({ k, x: +s.x.toFixed(2), z: +s.z.toFixed(2), haste: +(f?.haste ?? -1).toFixed(2), gathered: f?.gathered, near: f && +Math.min(...f.fish.map((q) => Math.hypot(q.x - s.x, q.z - s.z))).toFixed(2), heard: { ...r.heard }, tris: r.tris }); return f; };
      await V("teleport", a.x - 0.3, a.z - 0.6, "over");
      await V("face", yaw + 0.55, pitch);
      await V("renderMin", 100000);
      await V("step", 90);
      await read("near"); await shot("near");
      // over the stones, looking down into the pool: forward and a little to the left of where one looks
      const cdp = phone && (await page.context().newCDPSession(page)), thumb = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
      await V("face", yaw, pitch);
      if (phone) { await thumb("touchStart", 96, 294); for (const y of [280, 262, 244]) await thumb("touchMove", 96, y); } else await page.keyboard.down("KeyW");
      let most = 0;
      for (let k = 0; k < 120; k++) {
        await V("renderMin", 100000);
        await V("step", 3);
        const s = await V("state"), f = (await V("river")).shoals.find((q) => q.ford);
        if (f && f.haste > most) most = f.haste;
        if (s.z > 40.9) break;
      }
      if (phone) await thumb("touchEnd"); else await page.keyboard.up("KeyW");
      await V("face", yaw + 1.35, pitch);
      await read("scatter"); log.pool.push({ most }); await shot("scatter");
      await V("renderMin", 100000);
      for (let k = 0; k < 24; k++) await V("step", 40);
      await read("still"); await shot("still");
    }
    // the whole way over the ford by real input: coming up to it, midstream, and as the far lamp catches
    if (name === "arrive") {
      const [a, b] = [{ x: -14.28, z: 37.86 }, { x: -15.51, z: 44.71 }], yaw = Math.atan2(b.x - a.x, b.z - a.z);
      await V("teleport", a.x - Math.sin(yaw) * 5, a.z - Math.cos(yaw) * 5, "over");
      await V("face", yaw, pitch);
      await step(40);
      const shot = async (k) => { await step(1); await page.screenshot({ path: `${out}/${tag}-${phone ? "phone-" : ""}${quality}-arrive-${k}.png` }); };
      await shot("near");
      const cdp = phone && (await page.context().newCDPSession(page)), thumb = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 96, y, id: 1 }] });
      if (phone) { await thumb("touchStart", 294); for (const y of [280, 262, 244]) await thumb("touchMove", y); } else await page.keyboard.down("KeyW");
      log.arrive = [];
      for (let k = 0, mid = false; k < 160; k++) {
        await V("renderMin", 100000);
        await V("step", 4);
        const s = await V("state"), c = (await V("river")).crossing;
        log.arrive.push([+s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2), c?.crossed]);
        if (!mid && s.z > 40.6) { mid = true; await shot("mid"); }
        if (c?.crossed || s.z > 47) break;
      }
      if (phone) await thumb("touchEnd"); else await page.keyboard.up("KeyW");
      await step(50);
      log.arrive.push((await V("river")).crossing, (await V("river")).heard);
    }
    if (name === "cross") {
      const walk = (log.cross = []);
      // (an older build has no stones: the same line is waded)
      const [a, b] = [{ x: -14.28, z: 37.86 }, { x: -15.51, z: 44.71 }];
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      await V("teleport", a.x - Math.sin(yaw), a.z - Math.cos(yaw), "over");
      await V("face", yaw, pitch);
      await page.keyboard.down("KeyW");
      for (let k = 0, shot = false; k < 90; k++) {
        await V("renderMin", 100000);
        await V("step", 6);
        const s = await V("state");
        walk.push([+s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2)]);
        if (!shot && s.z > 41) { shot = true; await step(1); await page.screenshot({ path: `${out}/${tag}-${phone ? "phone-" : ""}${quality}-midstream.png` }); log.midstream = await V("river").catch(() => null); }
        if (s.z > 46) break;
      }
      await page.keyboard.up("KeyW");
      // and look back over the stones just trodden, from halfway up the bank
      await V("teleport", b.x + 2.6, b.z + 0.6, "over");
      await V("face", yaw + Math.PI + 0.75, 0.5);
      await step(20);
    }
    const p = `${out}/${tag}-${phone ? "phone-" : ""}${quality}-${name}.png`;
    await page.screenshot({ path: p });
    log.stats[name] = { ...(await V("perf")), drawn: await V("breakdown"), life: await V("river").catch(() => null) };
    console.error(name, Math.round(performance.now() / 1000) + "s");
  }
} catch (e) { console.error(e.message); log.errors.push("look: " + e.message); }
feeding = false;
writeFileSync(`${out}/${tag}-${phone ? "phone-" : ""}${quality}.json`, JSON.stringify(log, null, 1));
console.log(JSON.stringify(log));
await h.browser.close();
process.exit(log.errors.length ? 1 : 0);
