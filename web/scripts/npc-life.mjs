// NPC-LIFE: what Hearthfen's people look like and do, at fixed views, for before/after comparison and as a check.
//   node scripts/npc-life.mjs --url http://127.0.0.1:4173/ --out /tmp/npc --tag after --quality low --phone [--only square,smith]
//   --work: each of the first six at each of their jobs, close up, with the player come over to them
// Software WebGL: pictures and counts only, never a frame rate.
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";
import { HEARTHFEN_LIFE } from "../src/game/play/village-life.ts";

const out = arg("out", "/tmp/npc"), tag = arg("tag", "now"), quality = arg("quality", "low");
const phone = process.argv.includes("--phone");
const only = arg("only", "").split(",").filter(Boolean);
mkdirSync(out, { recursive: true });
// [name, player x, player z, looking at x, z]
const VIEWS = [
  ["square", -4.5, 13.5, -3, 2],
  ["smith", 5.2, 9.6, 9.4, 7.4],
  ["market", 0.5, -3.5, 4.8, -5.4],
  ["well", -11.5, 1.5, -16.5, 4.6],
  ["gate", 1.5, -20.5, 4.6, -13.4],
  ["bed", -10.6, -17.4, -14.5, -21],
];
// where to stand to see each job done, and what to look at, where the nearest open ground has something in the way
const STAND = {
  draw: [-7, -3.3, -6.2, -6.4], feed: [-9.8, -1.4, -9.8, -5], hammer: [3.2, -18.4, 6.6, -16.6], weave: [1.8, -6.3, 2.6, -9.6], "well-carrier stow": [6.2, 6.3, 6.2, 9.7],
};
const size = phone ? { width: 844, height: 390, dpr: 2, touch: true } : { width: 1280, height: 720 };
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), ...size, quality, seed: 7 });
const { page } = h;
/** The harness presses Play every 1.5 s; on a slow phone page that keeps restarting the join. Press each button once. */
async function enterOnce(name) {
  await page.goto(arg("url", "http://127.0.0.1:4173/"));
  await page.waitForSelector(".vm-title");
  await tap(page, /^Single Player/);
  const did = new Set();
  for (let i = 0; i < 300; i++) {
    await page.waitForTimeout(600);
    const [mode, labels] = await page.evaluate(() => [window.__veyr.state().mode, [...document.querySelectorAll("button")].map((b) => b.textContent.trim())]);
    if (mode === "play") return h.settle(4);
    const press = async (key, re) => { if (!did.has(key)) { did.add(key); await tap(page, re); } };
    if (await page.$(".vm-creator:not(.vm-select) input")) {
      if (!did.has("made")) await page.fill(".vm-creator:not(.vm-select) input", name);
      await press("made", /^(Create|Wake in Hearthfen)$/);
    } else if (labels.includes("Create")) await press("world", /^Create$/);
    else if (labels.includes("Continue")) await press("continue", /^Continue$/);
    else if (labels.includes("New World")) await press("newworld", /^New World$/);
    else if (labels.includes("Play")) await press("play", /^Play$/);
    else if (labels.includes("New Character")) await press("newchar", /^New Character$/);
  }
  throw new Error("never reached play");
}
try {
  await enterOnce("Watcher");
  const s0 = await h.V("state");
  console.log("spawn", s0.x.toFixed(1), s0.z.toFixed(1), s0.zone);
  await h.page.waitForTimeout(4000);
  const where = `${out}/${tag}-${phone ? "phone" : "desk"}-${quality}`;
  if (!only.length || only.includes("spawn")) await h.page.screenshot({ path: `${where}-spawn.png` });
  if (process.argv.includes("--routes")) {
    // every stop and every straight walk between stops, against the real village's walls and posts
    const legs = HEARTHFEN_LIFE.map((j) => ({ id: j.id, stops: j.stops.map((p) => [p.x, p.z]) }));
    const bad = await page.evaluate((all) => all.flatMap(({ id, stops }) => stops.flatMap((a, i) => {
      const b = stops[(i + 1) % stops.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]), out = [];
      for (let s = 0; s <= d; s += 0.25) {
        const x = a[0] + ((b[0] - a[0]) * s) / (d || 1), z = a[1] + ((b[1] - a[1]) * s) / (d || 1);
        if (window.__veyr.solid(x, z)) out.push(`${id} leg ${i} at ${x.toFixed(1)},${z.toFixed(1)}`);
      }
      return out;
    })), legs);
    console.log("blocked", bad.length ? bad : "none");
  }
  if (process.argv.includes("--work")) {
    // a new character is put by their bedroll a moment after they enter: wait until that is over
    for (let i = 0; i < 8; i++) await h.view("over", 2, -20, 0, 10, { settleFrames: 3 });
    // a whole morning from their own front doors: everybody on this tier gets to every one of their stops
    const missed = await page.evaluate(async (all) => {
      const V = window.__veyr, seen = {};
      let hour = 5;
      V.setHour(hour);
      while (hour < 11.8) {
        V.setHour(hour);
        V.villagePass(1);
        hour = V.weather().hour;
        for (const v of V.villagers()) for (const [i, s] of (all[v.id] ?? []).entries()) if (v.day === "out" && Math.hypot(v.x - s.x, v.z - s.z) < 0.6 && s.wait > 0) (seen[v.id] ??= new Set()).add(i);
      }
      return V.villagers().flatMap((v) => (all[v.id] ?? []).flatMap((s, i) => (s.wait > 0 && !seen[v.id]?.has(i) ? [`${v.id} stop ${i}`] : [])));
    }, Object.fromEntries(HEARTHFEN_LIFE.map((j) => [j.id, j.stops])));
    console.log(missed.length ? "FAIL" : "ok  ", "everybody reaches all their work in a morning", missed.join(", "));
    if (missed.length) process.exitCode = 1;
    const jobs = HEARTHFEN_LIFE.slice(0, 6).flatMap((j) => j.stops.map((s, at) => ({ id: j.id, at, ...s }))).filter((s) => ["draw", "feed", "hammer", "weave", "stow"].includes(s.clip) && (!only.length || only.includes(s.clip)));
    let bad = 0;
    for (const s of jobs) {
      // the far side of the work from the villager's back, on open ground, a few steps off
      const own = STAND[`${s.id} ${s.clip}`] ?? STAND[s.clip];
      const [px, pz] = own ?? await page.evaluate(({ x, z, face }) => {
        for (const k of [1, -1, 0.7, -0.7, 1.4, -1.4, 2, -2]) for (const r of [2.8, 3.3]) {
          const at = (d) => [x + Math.sin(face + k) * d, z + Math.cos(face + k) * d];
          if ([r, r + 1.5, r + 3, r + 4.5].every((d) => !window.__veyr.solid(...at(d)))) return at(r);
        }
        return [x + 3, z];
      }, s);
      const d = Math.hypot(s.x - px, s.z - pz);
      const [ax, az] = own ? own.slice(2) : [s.x + ((s.z - pz) / d) * 1.3, s.z - ((s.x - px) / d) * 1.3];
      await h.view("over", px, pz, Math.atan2(ax - px, az - pz), 10, { settleFrames: 4 });
      const me = await h.V("state");
      if (Math.hypot(me.x - px, me.z - pz) > 1) throw new Error(`the player is at ${me.x}, ${me.z} and not beside ${s.id}`);
      const got = await page.evaluate(async ({ id, at, clip }) => {
        const V = window.__veyr, said = new Set();
        let fresh = false;
        for (let i = 0; i < 2400; i++) {
          V.setHour(10);
          V.villagePass(0.1);
          const v = V.villagers().find((q) => q.id === id);
          // from the start of it, not the last second of a turn already under way
          const on = v.at === at && v.clip === clip;
          fresh ||= v.at !== at;
          if (on && fresh) {
            for (let k = 0; k < 30; k++) { V.villagePass(0.1); if (k % 5 === 0) await new Promise((ok) => requestAnimationFrame(ok)); for (const e of document.querySelectorAll(".vm-npc p")) if (e.textContent) said.add(e.textContent); }
            const w = V.villagers().find((q) => q.id === id);
            return { after: i / 10, x: w.x, z: w.z, clip: w.clip, said: [...said] };
          }
        }
        return null;
      }, s);
      const ok = !!got && got.clip === s.clip && Math.hypot(got.x - s.x, got.z - s.z) < 0.5;
      if (!ok) bad++;
      await page.addStyleTag({ content: ".vm-tip{visibility:hidden}" });
      await page.screenshot({ path: `${where}-${s.clip}-${s.id}-${s.at}.png` });
      console.log(ok ? "ok  " : "FAIL", s.id, s.clip, JSON.stringify(got));
    }
    if (bad || h.errors.length) process.exitCode = 1;
  } else for (const [name, x, z, lx, lz] of VIEWS) {
    if (only.length && !only.includes(name)) continue;
    await h.view("over", x, z, Math.atan2(lx - x, lz - z), 11, { settleFrames: 14 });
    await h.page.screenshot({ path: `${where}-${name}.png` });
    const near = (await h.V("villagers").catch(() => [])).filter((v) => v.show && Math.hypot(v.x - x, v.z - z) < 25);
    console.log("shot", name, near.map((v) => `${v.id}:${v.clip}`).join(" "));
  }
} finally {
  console.log("errors", h.errors.length ? h.errors.slice(0, 5) : "none");
  await h.browser.close();
}
