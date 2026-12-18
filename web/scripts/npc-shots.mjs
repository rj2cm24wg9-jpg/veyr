// Fixed-view screenshots of named NPCs at normal gameplay distance, for before/after comparison.
//   node scripts/npc-shots.mjs --url http://127.0.0.1:4173/ --out ./npc-shots --tag after [--quality medium] [--gobkit] [--only name,name]
// NPCs start at the first stop of their route, so each view stands the player a few metres from that stop and faces it.
// Software WebGL: colours are close to, not identical to, a real GPU. Counts only; never a frame rate.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "./npc-shots");
const tag = arg("tag", "now");
const quality = arg("quality", "medium");
mkdirSync(out, { recursive: true });

// [name, zone, npc x, npc z, stand-off bearing (where the player stands, radians from the NPC), distance m, hour]
const VIEWS = [
  ["smith-mara", "over", 9.4, 7.4, -0.9, 4.6, 11],
  ["wright-tanic", "over", -6.2, 9.5, 0.2, 4.6, 11],
  ["guard-bramble", "over", 2.4, 25.5, -0.5, 4.8, 11],
  ["trader-corrin", "over", 4.6, -4.2, 0.3, 4.6, 11],
  ["beekeeper-penn", "over", 18.2, -11.8, 0.4, 4.4, 11],
  ["children", "over", -2.2, 1, 0.6, 5.5, 11],
  ["villagers", "over", -16.5, 4.6, 0.6, 6.5, 11],
  ["castellan-voss", "kingdom", 3.2, 32.6, 0.9, 5, 12],
  ["street-harrenvale", "kingdom", 0, 14, 0.2, 9, 12],
  ["brother-ivo", "kingdom", 12, -18.4, 0.4, 4.6, 12],
  ["wenna-market", "kingdom", -8.6, 8.6, 0.4, 4.6, 12],
];

const only = arg("only", "").split(",").filter(Boolean);
const storage = process.argv.includes("--gobkit") ? { "veyrmarch.ff.gobkit": "1" } : {};
const h = await open({ url, width: 1280, height: 720, quality, seed: 7, storage, query: "?bench=1&tier=" + quality });
try {
  await h.enter("Shots");
  for (const [name, zone, nx, nz, bearing, dist, hour] of VIEWS) {
    if (only.length && !only.includes(name)) continue;
    const d = dist * 0.85, px = nx + Math.sin(bearing) * d, pz = nz + Math.cos(bearing) * d;
    const yaw = Math.atan2(nx - px, nz - pz) + 0.5; // the person off to one side, not behind the player's own back
    await h.view(zone, px, pz, yaw, hour);
    // a large instanced batch (grass and similar scatter) draws as black spikes in software WebGL and hides the people: the capture drops those
    if (process.argv.includes("--no-scatter")) await h.page.evaluate(() => window.__veyr.hideInstanced(500));
    await h.page.waitForFunction(() => window.__veyr.bench?.().loading <= 0, null, { polling: 250 }).catch(() => {});
    await h.settle(24);
    await h.page.screenshot({ path: join(out, `${tag}-${quality}-${name}.png`) });
    console.log("shot", name);
  }
} finally {
  console.log("errors", h.errors.length ? h.errors.slice(0, 5) : "none");
  await h.browser.close();
}
