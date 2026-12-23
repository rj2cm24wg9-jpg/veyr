// NPC-LIFE: what Hearthfen's people look like and do, at fixed views, for before/after comparison and as a check.
//   node scripts/npc-life.mjs --url http://127.0.0.1:4173/ --out /tmp/npc --tag after --quality low --phone [--only square,smith]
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
  for (const [name, x, z, lx, lz] of VIEWS) {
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
