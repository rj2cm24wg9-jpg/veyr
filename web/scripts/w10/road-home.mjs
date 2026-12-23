// A homestead that already stood beside the road when the root and the toys came: it stays whole, the scenery makes way,
// it is so again after a reload, and what is salvaged gives the road back. Needs the dev server (it seeds a saved homestead).
//   npx vite --host 127.0.0.1 --port 5191 --strictPort &   node scripts/w10/road-home.mjs --url http://127.0.0.1:5191/ --out <dir> [--profile mobile] [--tier high]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "../lib/harness.mjs";
import { PATH_MAIN } from "../../src/game/world/layout.ts";
import { TOYS } from "../../src/game/world/toy-road-line.ts";

const out = arg("out", "/tmp/w10"), tier = arg("tier", "low"), mobile = arg("profile", "desktop") === "mobile";
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5191/"), width: mobile ? 390 : 1280, height: mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, quality: tier, serviceWorkers: "block",
  query: `?bench=1&tier=${tier}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h, name = `home-${mobile ? "mobile" : "desktop"}-${tier}`, toy = TOYS[1];
const road = (z, side = 0) => { const p = PATH_MAIN.reduce((a, b) => (Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a)); return { x: p[0] + side, z: p[1] }; };
const face = (a, b, pitch) => V("face", Math.atan2(b.x - a.x, b.z - a.z), pitch);

// a hut on the wagon and the root beside it, in the world grid's own cells (homestead.ts snapPiece)
const GRID_Z = -1, i = Math.floor(toy.x / 2), j = Math.floor((toy.z - GRID_Z) / 2);
const cells = [-1, 0, 1].flatMap((a) => [-1, 0].map((b) => ({ kind: "floor", turn: 0, i: i + a, j: j + b })));
const hut = [...cells, { kind: "wall", turn: 0, i: i - 1, j: j + 1 }, { kind: "wall", turn: 0, i, j: j + 1 }, { kind: "wall", turn: 1, i: i + 2, j }, { kind: "fence", turn: 1, i: i + 2, j: j - 1 }, { kind: "bench", turn: 0, i: i + 1, j }]
  .map((q) => { const edge = q.kind === "wall" || q.kind === "fence"; return { ...q, x: (q.i + (edge && q.turn % 2 ? 0 : 0.5)) * 2, z: GRID_Z + (q.j + (edge && !(q.turn % 2) ? 0 : 0.5)) * 2 }; });

const begin = async (first) => {
  if (first) await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.id = "lb"; s.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important}"; document.head.append(s); });
    const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(1e6); clearInterval(t); } }, 30);
  });
  await h.enter("Homely");
  await page.evaluate(() => { document.getElementById("lb").remove(); window.dispatchEvent(new Event("resize")); });
  await V("god", true);
  await page.waitForTimeout(1500);
};
const look = async (shot) => {
  const p = road(136.5, 0.5);
  for (let n = 0; n < 2; n++) { await V("setHour", 16.5); await V("teleport", p.x, p.z, "over"); await face(p, { x: toy.x, z: toy.z }, 0.18); if (!n) await V("step", 24); }
  await V("renderMin", 1); await V("step", 2); await V("teleport", p.x, p.z, "over"); await face(p, { x: toy.x, z: toy.z }, 0.18); await V("step", 1);
  await page.screenshot({ path: join(out, `${name}-${shot}.png`), timeout: 120000 });
  await V("renderMin", 1e6);
};
/** How near to the middle of the wagon's place you can walk from the road. */
const nearest = async () => {
  await V("teleport", toy.x - 3.2, toy.z, "over"); await V("step", 6);
  await page.keyboard.down("KeyW");
  let best = 9;
  for (let n = 0; n < 14; n++) { const s = await V("state"); best = Math.min(best, Math.hypot(s.x - toy.x, s.z - toy.z)); if (best < 0.4) break; await face(s, toy, 0.1); await V("step", 4); }
  await page.keyboard.up("KeyW");
  return best;
};

try {
  await begin(true);
  await V("teleport", road(149).x, road(149).z, "over"); await V("step", 10);
  await look("1-road");
  assert.ok(await nearest() > toy.r, "the wagon is solid");
  await V("homesteadReload", hut);
  await look("2-built");
  const through = await nearest();
  assert.ok(through < 0.5, "their own floor, with nothing unseen on it: " + through);
  // the solo save is written a little after the last change (smoke.mjs waits for the same reason)
  await page.waitForTimeout(20000);
  await page.reload();
  await begin(false);
  await look("3-reloaded");
  assert.ok(await nearest() < 0.5, "and so again after a reload");
  await V("homesteadReload", []);
  await look("4-salvaged");
  assert.ok(await nearest() > toy.r, "the wagon is back where the hut was");
  assert.deepEqual(h.errors, []);
  console.log(name, "ok: the hut stays whole and clear, before and after a reload, and the road comes back when it goes");
} finally {
  await h.browser.close();
}
